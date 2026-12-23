/**
 * WhatsApp Automated Reminder Scheduler
 * Uses setInterval — no external cron dependency required.
 *
 * Runs every hour and checks:
 *  1. Bookings with event in exactly 2 days → send event reminders (client + staff),
 *     and again on the event day (assigned staff + professionals only)
 *  2. Pending/enquiry bookings → quotation follow-up: 4 times, once a week, within 30 days of the quotation
 *  3. Clients with outstanding dues → payment follow-up once a week, on Monday from 7 AM IST
 */

const WhatsAppLog = require("../models/WhatsAppLog");
const whatsapp = require("./whatsappService");
const { getClientNetDues } = require("../utils/clientDues");
const {
  generateDuesStatementPdfBuffer,
} = require("../utils/duesStatementPdfGenerator");

function buildBody(params) {
  return {
    type: "body",
    parameters: params.map((p) => ({ type: "text", text: String(p) })),
  };
}

// ─── helpers ────────────────────────────────────────────────────────────────

function fmt(date) {
  if (!date) return "N/A";
  return new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function daysDiff(dateA, dateB) {
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((new Date(dateA) - new Date(dateB)) / msPerDay);
}

// Was an automated message of a given type already sent for this entity today
// (or within the last 2 days for follow-ups)?
async function wasRecentlySent(entityId, automationType, withinDays = 2) {
  const since = new Date();
  since.setDate(since.getDate() - withinDays);

  // Also count sends Meta itself refused (131049 throttling, undeliverable
  // number) — otherwise the hourly job re-sends them every hour, which just
  // hurts the number's quality rating without ever succeeding.
  const log = await WhatsAppLog.findOne({
    entityId,
    automationType,
    createdAt: { $gte: since },
    $or: [
      { status: { $in: ["sent", "delivered", "read"] } },
      {
        status: "failed",
        errorMessage: /ecosystem engagement|undeliverable|131049|131026/i,
      },
    ],
  });
  return !!log;
}

// Current date (YYYY-MM-DD), weekday and hour in India, whatever the server TZ is.
function istNow() {
  const now = new Date();
  const timeZone = "Asia/Kolkata";
  return {
    date: now.toLocaleDateString("en-CA", { timeZone }),
    weekday: now.toLocaleDateString("en-US", { weekday: "long", timeZone }),
    hour: Number(
      now
        .toLocaleTimeString("en-GB", {
          hour: "2-digit",
          hourCycle: "h23",
          timeZone,
        })
        .slice(0, 2),
    ),
  };
}

const EVENT_DAY_SEND_HOUR = 7;
const PAYMENT_FOLLOWUP_SEND_HOUR = 7; // Monday 7 AM IST

// ─── job implementations ─────────────────────────────────────────────────────

// sameDay = false → reminder 2 days ahead; sameDay = true → on the event day.
async function processEventReminders({ sameDay = false } = {}) {
  const today = istNow();
  if (sameDay && today.hour < EVENT_DAY_SEND_HOUR) return;
  // separate log key, so the 2-day reminder doesn't count as the event-day one
  const suffix = sameDay ? "_dayof" : "";
  try {
    const Booking = require("../models/Booking");
    const Staff = require("../models/Staff");

    // Target bookings where event date is 2 days from now (±12-hour window)
    const targetStart = new Date();
    targetStart.setDate(targetStart.getDate() + 1);
    targetStart.setHours(12, 0, 0, 0);

    const targetEnd = new Date();
    targetEnd.setDate(targetEnd.getDate() + 2);
    targetEnd.setHours(23, 59, 59, 999);

    if (sameDay) {
      targetStart.setTime(Date.parse(`${today.date}T00:00:00.000+05:30`));
      targetEnd.setTime(Date.parse(`${today.date}T23:59:59.999+05:30`));
    }

    const bookings = await Booking.find({
      $or: [
        { "functionDetails.date": { $gte: targetStart, $lte: targetEnd } },
        {
          // $elemMatch: BOTH bounds must hold on the SAME service entry.
          // Without it Mongo matched any booking with one service before
          // the window and another after it (e.g. 25 Nov + Feb 2027), so
          // the client got a "your event is in 2 days" message every day.
          functionDetailsList: {
            $elemMatch: { date: { $gte: targetStart, $lte: targetEnd } },
          },
        },
      ],
      status: { $in: ["confirmed", "in_progress"] },
      isDeleted: { $ne: true },
    })
      .populate("client", "name phone whatsapp")
      .populate("staffAssignment.staff", "name phone whatsapp")
      .populate("functionDetailsList.assignedStaff", "name phone whatsapp")
      .populate(
        "functionDetailsList.outsourceStaff.personId",
        "name phone whatsapp",
      )
      .populate(
        "functionDetailsList.outsourceEquipment.rentingFromPersonId",
        "name phone whatsapp",
      )
      .populate("quotation", "status");

    // Undecided quotation statuses — client hasn't accepted or rejected yet,
    // so hold off on the event reminder until they do.
    const UNDECIDED_QUOTATION_STATUSES = [
      "draft",
      "pending",
      "sent",
      "viewed",
      "approved",
      "expired",
    ];

    for (const booking of bookings) {
      if (
        booking.quotation &&
        UNDECIDED_QUOTATION_STATUSES.includes(booking.quotation.status)
      ) {
        continue;
      }

      const client = booking.client;
      // functionDetailsList entries whose own event date falls in the
      // 2-day reminder window (a booking can have multiple services on
      // different dates — only remind for the ones actually due).
      const dueFdEntries = (booking.functionDetailsList || []).filter(
        (entry) =>
          entry.date && entry.date >= targetStart && entry.date <= targetEnd,
      );
      // Safety net: nothing actually due in the window → skip, never fall
      // back to an earlier (already finished) service.
      const legacyDue =
        booking.functionDetails?.date &&
        booking.functionDetails.date >= targetStart &&
        booking.functionDetails.date <= targetEnd;
      if (!dueFdEntries.length && !legacyDue) continue;
      const fd =
        dueFdEntries[0] ||
        booking.functionDetailsList?.[0] ||
        booking.functionDetails ||
        {};
      const date = fmt(fd.date || booking.functionDetails?.date);
      const venue =
        fd.venue?.name || booking.functionDetails?.venue?.name || "Venue";
      const venueAddr =
        fd.venue?.address || booking.functionDetails?.venue?.address || "";
      const venueAndAddress = venueAddr ? `${venue}, ${venueAddr}` : venue;
      const time =
        fd.time?.start || booking.functionDetails?.time?.start || "TBD";
      const eventDateTime = `${date}, ${time}`;
      const serviceTypes = Array.isArray(fd.serviceType)
        ? fd.serviceType.join(", ")
        : fd.serviceType || "";
      const service =
        [fd.service || fd.event || "", serviceTypes]
          .filter(Boolean)
          .join(" - ") || "Photography";
      const bookingNumber = booking.bookingNumber;

      // Crew contacts for client reminder
      const crewSeen = new Set();
      const crewList = [];
      const addCrew = (st) => {
        const ph = st?.phone || st?.whatsapp;
        if (!ph || crewSeen.has(String(ph))) return;
        crewSeen.add(String(ph));
        crewList.push(st.name ? `${st.name} (${ph})` : String(ph));
      };
      (dueFdEntries.length
        ? dueFdEntries
        : booking.functionDetailsList || []
      ).forEach((e) => {
        (e.assignedStaff || []).forEach(addCrew);
        (e.outsourceStaff || []).forEach((o) =>
          addCrew({ name: o.name, phone: o.phone || o.contact }),
        );
      });
      (booking.staffAssignment || []).forEach((a) => addCrew(a.staff));
      const crewContacts = crewList.join(", ") || "-";

      // Client reminder — 6 vars
      if (!sameDay && (client?.whatsapp || client?.phone)) {
        const alreadySent = await wasRecentlySent(
          booking._id,
          "event_reminder_client",
          1,
        );
        if (!alreadySent) {
          await whatsapp.sendTemplate({
            to: client.whatsapp || client.phone,
            recipientName: client.name,
            recipientType: "client",
            entityType: "booking",
            entityId: booking._id,
            templateName: "event_reminder_client_v2",
            components: [
              buildBody([
                client.name,
                bookingNumber,
                eventDateTime,
                service,
                venueAndAddress,
                crewContacts,
              ]),
            ],
            branch: booking.branch,
            automationType: "event_reminder_client",
            metadata: {
              clientName: client.name,
              bookingNumber,
              eventDateTime,
              service,
              venueAndAddress,
              crewContacts,
            },
          });
        }
      }

      // Staff reminders — keep existing 6 vars. Send one reminder per
      // (staff, event) pair so a staff member working multiple services
      // on this booking is reminded about each due event separately.
      const sendStaffReminder = async (
        staff,
        eventDate,
        eventVenue,
        eventTime,
        automationType,
      ) => {
        if (!staff?.whatsapp && !staff?.phone) return;

        const alreadySent = await wasRecentlySent(
          booking._id,
          automationType,
          1,
        );
        if (alreadySent) return;

        await whatsapp.sendTemplate({
          to: staff.whatsapp || staff.phone,
          recipientName: staff.name,
          recipientType: "staff",
          entityType: "booking",
          entityId: booking._id,
          templateName: "event_reminder_staff_v2",
          components: [
            buildBody([
              staff.name,
              client?.name || "Client",
              bookingNumber,
              eventDate,
              eventVenue,
              eventTime,
            ]),
          ],
          branch: booking.branch,
          automationType,
          metadata: {
            staffName: staff.name,
            bookingNumber,
            eventDate,
            venue: eventVenue,
            time: eventTime,
          },
        });
      };

      // Legacy booking-level assignment — no specific service, use the
      // due (or first) event's date/venue as context.
      // On the event day, only when the booking-level date really is today.
      for (const assignment of !sameDay || legacyDue
        ? booking.staffAssignment || []
        : []) {
        await sendStaffReminder(
          assignment.staff,
          date,
          venueAndAddress,
          time,
          `event_reminder_staff_${assignment.staff?._id}${suffix}`,
        );
      }

      // Per-service assignment — only remind for the events actually due
      // in this window, using each event's own date/venue/time.
      for (const entry of dueFdEntries) {
        const entryVenueName = entry.venue?.name || "Venue";
        const entryVenueAddr = entry.venue?.address || "";
        const entryVenueAndAddress = entryVenueAddr
          ? `${entryVenueName}, ${entryVenueAddr}`
          : entryVenueName;
        const entryDate = fmt(entry.date);
        const entryTime = entry.time?.start || "TBD";
        const entryIndex = booking.functionDetailsList.indexOf(entry);

        for (const staff of entry.assignedStaff || []) {
          await sendStaffReminder(
            staff,
            entryDate,
            entryVenueAndAddress,
            entryTime,
            `event_reminder_staff_${staff?._id}_event${entryIndex}${suffix}`,
          );
        }
        // Professional clients (outsourced crew / equipment owners) on this
        // service — one reminder per person per service.
        // Template event_reminder_professional (8 vars): name, bookingNo,
        // date & time, service, venue, client contact, inventory, event.
        const pros = new Map();
        const proOf = (ref, name, phone) => {
          const id = String(ref?._id || ref || phone || name || "");
          const ph = ref?.whatsapp || ref?.phone || phone;
          if (!id || !ph) return null;
          if (!pros.has(id))
            pros.set(id, {
              id,
              name: ref?.name || name || "Sir",
              phone: ph,
              items: [],
            });
          return pros.get(id);
        };
        (entry.outsourceStaff || []).forEach((o) =>
          proOf(o.personId, o.name, o.phone),
        );
        (entry.outsourceEquipment || []).forEach((oe) => {
          const p = proOf(
            oe.rentingFromPersonId,
            oe.rentingFromPersonName,
            oe.rentingFromPersonPhone,
          );
          if (p && oe.name)
            p.items.push(`${oe.name}${oe.qty > 1 ? ` x${oe.qty}` : ""}`);
        });
        const entryService =
          [
            entry.service || "",
            Array.isArray(entry.serviceType)
              ? entry.serviceType.join(", ")
              : entry.serviceType || "",
          ]
            .filter(Boolean)
            .join(" - ") || service;
        const clientContact =
          [client?.name, client?.phone || client?.whatsapp]
            .filter(Boolean)
            .join(" - ") || "-";
        for (const p of pros.values()) {
          const automationType = `event_reminder_professional_${p.id}_event${entryIndex}${suffix}`;
          if (await wasRecentlySent(booking._id, automationType, 3)) continue;
          await whatsapp.sendTemplate({
            to: p.phone,
            recipientName: p.name,
            recipientType: "client",
            entityType: "booking",
            entityId: booking._id,
            templateName: "event_reminder_professional",
            components: [
              buildBody([
                p.name,
                bookingNumber,
                `${entryDate}, ${entryTime}`,
                entryService,
                entryVenueAndAddress,
                clientContact,
                p.items.join(", ") || "-",
                entry.event || "Event",
              ]),
            ],
            branch: booking.branch,
            automationType,
            metadata: {
              professionalName: p.name,
              bookingNumber,
              eventDate: entryDate,
              service: entryService,
            },
          });
        }
      }
    }

    console.log(
      `[WA Scheduler] ${sameDay ? "Event-day" : "Event"} reminders processed: ${bookings.length} bookings checked`,
    );
  } catch (err) {
    console.error("[WA Scheduler] Event reminder error:", err.message);
  }
}

// Quotation follow-ups: after the quotation goes out, send 4 reminders — one
// per week (day 7, 14, 21, 28) — and stop for good 30 days after the quotation.
const QUOTATION_FOLLOWUP_MAX = 4;
const QUOTATION_FOLLOWUP_WINDOW_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const OK_STATUSES = ["sent", "delivered", "read"];

async function processQuotationFollowUps() {
  try {
    const Booking = require("../models/Booking");

    const bookings = await Booking.find({
      status: { $in: ["enquiry", "pending"] },
      isDeleted: { $ne: true },
    }).populate("client", "name phone whatsapp");

    let sentCount = 0;
    for (const booking of bookings) {
      const client = booking.client;
      if (!client?.whatsapp && !client?.phone) continue;

      // Event already over → no point following up on the quotation.
      const eventDates = [
        booking.functionDetails?.date,
        ...(booking.functionDetailsList || []).map((f) => f.date),
      ]
        .filter(Boolean)
        .map((d) => new Date(d).getTime())
        .filter((t) => !isNaN(t));
      if (eventDates.length) {
        const lastEventEnd = new Date(Math.max(...eventDates));
        lastEventEnd.setHours(23, 59, 59, 999);
        if (lastEventEnd.getTime() < Date.now()) continue;
      }

      // Anchor = when the quotation was first sent for this booking
      const firstQuotation = await WhatsAppLog.findOne({
        entityId: booking._id,
        templateName: "booking_quotation",
        status: { $in: OK_STATUSES },
      }).sort({ createdAt: 1 });
      if (!firstQuotation) continue;
      const anchor = new Date(firstQuotation.createdAt).getTime();
      const ageDays = (Date.now() - anchor) / DAY_MS;

      // Lifetime over: 1 month after the quotation was created
      if (ageDays > QUOTATION_FOLLOWUP_WINDOW_DAYS) continue;

      const doneCount = await WhatsAppLog.countDocuments({
        entityId: booking._id,
        automationType: "quotation_followup",
        status: { $in: OK_STATUSES },
      });
      if (doneCount >= QUOTATION_FOLLOWUP_MAX) continue;

      // follow-up #n is due n weeks after the quotation
      if (ageDays < 7 * (doneCount + 1)) continue;

      // don't retry hourly when Meta refused a recent attempt
      if (await wasRecentlySent(booking._id, "quotation_followup", 6)) continue;

      await whatsapp.sendQuotationFollowUp({
        to: client.whatsapp || client.phone,
        recipientName: client.name,
        clientName: client.name,
        bookingNumber: booking.bookingNumber,
        eventDate: fmt(booking.functionDetails?.date),
        totalAmount: `₹${booking.pricing?.totalAmount || 0}`,
        entityId: booking._id,
        branch: booking.branch,
      });
      sentCount++;
    }

    console.log(
      `[WA Scheduler] Quotation follow-ups: ${bookings.length} checked, ${sentCount} sent`,
    );
  } catch (err) {
    console.error("[WA Scheduler] Quotation follow-up error:", err.message);
  }
}

// Payment follow-ups go out once a week, on Monday from 7 AM (India time), for
// as long as the client still owes money.
async function processPaymentFollowUps() {
  const { weekday, hour } = istNow();
  if (weekday !== "Monday" || hour < PAYMENT_FOLLOWUP_SEND_HOUR) return;
  try {
    const Booking = require("../models/Booking");
    // Group all due bookings by client. Status filter matches the dues
    // statement report (duesStatementController.js) so a booking that's
    // "completed" but still has an outstanding balance still gets reminded —
    // previously this only matched confirmed/in_progress, so clients whose
    // bookings had moved to "completed" never received reminders.
    const bookings = await Booking.find({
      status: { $nin: ["enquiry", "cancelled"] },
      paymentStatus: { $in: ["pending", "partial"] },
      isDeleted: { $ne: true },
    }).populate("client", "name phone whatsapp email");

    // Group by client
    const byClient = {};
    for (const b of bookings) {
      if (!b.client?._id) continue;
      const cid = String(b.client._id);
      if (!byClient[cid]) byClient[cid] = { client: b.client, bookings: [] };
      byClient[cid].bookings.push(b);
    }

    for (const { client, bookings: clientBookings } of Object.values(
      byClient,
    )) {
      if (!client?.whatsapp && !client?.phone) continue;

      // Dedup: skip only if ANY of this client's due bookings already got a
      // reminder recently — checking just the first booking let clients with
      // multiple bookings get skipped entirely whenever an unrelated booking
      // of theirs happened to be reminded recently.
      const recentChecks = await Promise.all(
        clientBookings.map((b) =>
          wasRecentlySent(b._id, "payment_followup", 6),
        ),
      );
      if (recentChecks.some(Boolean)) continue;

      const firstBooking = clientBookings[0];

      // Authoritative check: same net-dues formula as the Dues Statement PDF.
      // Per-booking paymentStatus can be stale, so clients with no real dues
      // (fully paid / advance paid) must not be reminded.
      const { totalDuesAmount: totalOutstanding } = await getClientNetDues(
        client._id,
      );
      if (!(totalOutstanding > 0)) continue;

      // payment_followup template carries the dues statement PDF as a
      // document header alongside its text body.
      try {
        const filename = `Dues_Statement_${client.name.replace(/\s+/g, "_")}.pdf`;
        const pdfBuffer = await generateDuesStatementPdfBuffer({
          clientId: client._id,
        });
        const mediaId = await whatsapp.uploadMedia(
          pdfBuffer,
          "application/pdf",
          filename,
        );

        const { getClientDuesBreakdown } = require("../utils/clientDues");
        const bd = await getClientDuesBreakdown(client._id, totalOutstanding);
        await whatsapp.sendPaymentFollowUp({
          breakdown: bd.text,
          to: client.whatsapp || client.phone,
          recipientName: client.name,
          clientName: client.name,
          bookingNumber:
            bd.count > 1
              ? `${firstBooking.bookingNumber} & ${bd.count - 1} other booking(s)`
              : firstBooking.bookingNumber,
          dueAmount: `₹${totalOutstanding.toLocaleString("en-IN")}`,
          dueDate: fmt(
            (() => {
              const d = new Date(
                firstBooking.functionDetails?.startDate ||
                  firstBooking.functionDetails?.date ||
                  0,
              );
              return d > new Date() ? d : new Date(Date.now() + 7 * 86400000);
            })(),
          ),
          entityId: firstBooking._id,
          branch: firstBooking.branch,
          documentMediaId: mediaId,
          documentFilename: filename,
        });
      } catch (pdfErr) {
        console.error(
          `[WA Scheduler] Dues PDF failed for ${client.name}:`,
          pdfErr.message,
        );
      }
    }

    console.log(
      `[WA Scheduler] Payment follow-ups: ${Object.keys(byClient).length} clients checked`,
    );
  } catch (err) {
    console.error("[WA Scheduler] Payment follow-up error:", err.message);
  }
}

// ─── scheduler control ───────────────────────────────────────────────────────

let _interval = null;

async function runAllJobs() {
  console.log("[WA Scheduler] Running scheduled jobs...");
  await processEventReminders();
  await processEventReminders({ sameDay: true });
  await processQuotationFollowUps();
  await processPaymentFollowUps();
}

function start() {
  if (_interval) return; // already started

  // Initial run after 60 seconds (give DB time to connect)
  setTimeout(runAllJobs, 60 * 1000);

  // Then every hour on the hour (+1 min), so "7 AM" jobs go out at 7:01,
  // not at whatever minute the server happened to start.
  const HOUR_MS = 60 * 60 * 1000;
  const untilNextHour = HOUR_MS - (Date.now() % HOUR_MS) + 60 * 1000;
  _interval = setTimeout(() => {
    runAllJobs();
    _interval = setInterval(runAllJobs, HOUR_MS);
  }, untilNextHour);

  console.log("[WA Scheduler] Started — running hourly, on the hour");
}

function stop() {
  if (_interval) {
    clearTimeout(_interval);
    clearInterval(_interval);
    _interval = null;
    console.log("[WA Scheduler] Stopped");
  }
}

module.exports = { start, stop, runAllJobs };

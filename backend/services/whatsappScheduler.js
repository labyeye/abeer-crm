/**
 * WhatsApp Automated Reminder Scheduler
 * Uses setInterval — no external cron dependency required.
 *
 * Runs every hour and checks:
 *  1. Bookings with event in exactly 2 days → send event reminders (client + staff)
 *  2. Pending/enquiry bookings → send quotation follow-up once a week; after 2 unanswered
 *     follow-ups, cancel the booking a week later
 *  3. Clients with net dues > 0 (as in Dues Statement) → payment follow-up twice a week
 */

const WhatsAppLog = require("../models/WhatsAppLog");
const whatsapp = require("./whatsappService");
const { generateDuesStatementPdfBuffer } = require("../utils/duesStatementPdfGenerator");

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
  const since = new Date(Date.now() - withinDays * 24 * 60 * 60 * 1000);

  const log = await WhatsAppLog.findOne({
    entityId,
    automationType,
    status: { $in: ["sent", "delivered", "read"] },
    createdAt: { $gte: since },
  });
  return !!log;
}

// ─── job implementations ─────────────────────────────────────────────────────

async function processEventReminders() {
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

    const bookings = await Booking.find({
      $or: [
        { "functionDetails.date": { $gte: targetStart, $lte: targetEnd } },
        {
          "functionDetailsList.date": { $gte: targetStart, $lte: targetEnd },
        },
      ],
      status: { $in: ["confirmed", "in_progress"] },
      isDeleted: { $ne: true },
    })
      .populate("client", "name phone whatsapp")
      .populate("staffAssignment.staff", "name phone whatsapp")
      .populate("functionDetailsList.assignedStaff", "name phone whatsapp")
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
      const crewContacts =
        (booking.staffAssignment || [])
          .map((a) => a.staff?.phone || a.staff?.whatsapp)
          .filter(Boolean)
          .join(", ") || "-";

      // Client reminder — 6 vars
      if (client?.whatsapp || client?.phone) {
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
            templateName: "event_reminder_client",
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
      const sendStaffReminder = async (staff, eventDate, eventVenue, eventTime, automationType) => {
        if (!staff?.whatsapp && !staff?.phone) return;

        const alreadySent = await wasRecentlySent(booking._id, automationType, 1);
        if (alreadySent) return;

        await whatsapp.sendTemplate({
          to: staff.whatsapp || staff.phone,
          recipientName: staff.name,
          recipientType: "staff",
          entityType: "booking",
          entityId: booking._id,
          templateName: "event_reminder_staff",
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
      for (const assignment of booking.staffAssignment || []) {
        await sendStaffReminder(
          assignment.staff,
          date,
          venueAndAddress,
          time,
          `event_reminder_staff_${assignment.staff?._id}`,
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
            `event_reminder_staff_${staff?._id}_event${entryIndex}`,
          );
        }
      }
    }

    console.log(
      `[WA Scheduler] Event reminders processed: ${bookings.length} bookings checked`,
    );
  } catch (err) {
    console.error("[WA Scheduler] Event reminder error:", err.message);
  }
}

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

      const followUps = await WhatsAppLog.find({
        entityId: booking._id,
        automationType: "quotation_followup",
        status: { $in: ["sent", "delivered", "read"] },
      })
        .sort({ createdAt: -1 })
        .select("createdAt");
      const weekMs = 7 * 24 * 60 * 60 * 1000;
      if (
        followUps.length &&
        Date.now() - new Date(followUps[0].createdAt).getTime() < weekMs
      )
        continue;

      // 2 follow-ups sent, a full week passed, still not accepted → cancel.
      if (followUps.length >= 2) {
        await Booking.updateOne(
          { _id: booking._id },
          { $set: { status: "cancelled" } },
        );
        console.log(
          `[WA Scheduler] Booking ${booking.bookingNumber} auto-cancelled: quotation not accepted after 2 follow-ups`,
        );
        continue;
      }

      // Only follow up once the original quotation has actually been
      // delivered for at least 24 hours — not immediately after sending it.
      const quotationLog = await WhatsAppLog.findOne({
        entityId: booking._id,
        templateName: "booking_quotation",
        status: { $in: ["sent", "delivered", "read"] },
      }).sort({ createdAt: -1 });
      if (!quotationLog) continue;

      const sentAt = quotationLog.deliveredAt || quotationLog.createdAt;
      const oneDayMs = 24 * 60 * 60 * 1000;
      if (Date.now() - new Date(sentAt).getTime() < oneDayMs) continue;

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

async function netDues(clientId) {
  const Booking = require("../models/Booking");
  const DailyExpense = require("../models/DailyExpense");
  const id = String(clientId);
  const all = await Booking.find({
    status: { $nin: ["enquiry", "cancelled"] },
    isDeleted: { $ne: true },
    $or: [
      { client: clientId },
      { "functionDetailsList.outsourceStaff.personId": clientId },
      { "functionDetailsList.outsourceEquipment.rentingFromPersonId": clientId },
    ],
  }).select("client functionDetailsList pricing.remainingAmount");
  let due = 0;
  let rent = 0;
  for (const b of all) {
    if (String(b.client) === id) due += b.pricing?.remainingAmount || 0;
    (b.functionDetailsList || []).forEach((fd) => {
      (fd.outsourceStaff || []).forEach((o) => {
        if (String(o.personId) === id) rent += o.rentingAmount || 0;
      });
      (fd.outsourceEquipment || []).forEach((o) => {
        if (String(o.rentingFromPersonId) === id) rent += o.rentingAmount || 0;
      });
    });
  }
  const paid = await DailyExpense.aggregate([
    { $match: { client: clientId } },
    { $group: { _id: null, t: { $sum: "$amount" } } },
  ]);
  return due - (rent - (paid[0]?.t || 0));
}

async function processPaymentFollowUps() {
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
        clientBookings.map((b) => wasRecentlySent(b._id, "payment_followup", 3.5)),
      );
      if (recentChecks.some(Boolean)) continue;

      const firstBooking = clientBookings[0];

      // Net dues exactly as the Dues Statement computes them: booking dues
      // minus rent owed to this person (as outsourced staff/equipment) net of
      // rent already paid. Skip clients whose net dues are not positive.
      const totalOutstanding = await netDues(client._id);
      if (totalOutstanding <= 0.01) continue;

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

        await whatsapp.sendPaymentFollowUp({
          to: client.whatsapp || client.phone,
          recipientName: client.name,
          clientName: client.name,
          bookingNumber: firstBooking.bookingNumber,
          dueAmount: `₹${totalOutstanding.toLocaleString("en-IN")}`,
          dueDate: fmt(
            firstBooking.functionDetails?.startDate ||
              firstBooking.functionDetails?.date,
          ),
          entityId: firstBooking._id,
          branch: firstBooking.branch,
          documentMediaId: mediaId,
          documentFilename: filename,
        });
      } catch (pdfErr) {
        console.error(`[WA Scheduler] Dues PDF failed for ${client.name}:`, pdfErr.message);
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
  await processQuotationFollowUps();
  await processPaymentFollowUps();
}

function start() {
  if (_interval) return; // already started

  // Initial run after 60 seconds (give DB time to connect)
  setTimeout(runAllJobs, 60 * 1000);

  // Then every hour
  _interval = setInterval(runAllJobs, 60 * 60 * 1000);

  console.log("[WA Scheduler] Started — running hourly");
}

function stop() {
  if (_interval) {
    clearInterval(_interval);
    _interval = null;
    console.log("[WA Scheduler] Stopped");
  }
}

module.exports = { start, stop, runAllJobs };

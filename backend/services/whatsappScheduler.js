/**
 * WhatsApp Automated Reminder Scheduler
 * Uses setInterval — no external cron dependency required.
 *
 * Runs every hour and checks:
 *  1. Bookings with event in exactly 2 days → send event reminders (client + staff)
 *  2. Pending/enquiry bookings → send quotation follow-up every 2 days
 *  3. Confirmed bookings with pending/partial payment → send payment follow-up every 2 days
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
  const since = new Date();
  since.setDate(since.getDate() - withinDays);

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
      "functionDetails.date": { $gte: targetStart, $lte: targetEnd },
      status: { $nin: ["completed", "cancelled"] },
      isDeleted: { $ne: true },
    })
      .populate("client", "name phone whatsapp")
      .populate("staffAssignment.staff", "name phone whatsapp");

    for (const booking of bookings) {
      const client = booking.client;
      const fd =
        booking.functionDetailsList?.[0] || booking.functionDetails || {};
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

      // Staff reminders — keep existing 6 vars
      for (const assignment of booking.staffAssignment || []) {
        const staff = assignment.staff;
        if (!staff?.whatsapp && !staff?.phone) continue;

        const alreadySent = await wasRecentlySent(
          booking._id,
          `event_reminder_staff_${staff._id}`,
          1,
        );
        if (!alreadySent) {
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
                date,
                venueAndAddress,
                time,
              ]),
            ],
            branch: booking.branch,
            automationType: `event_reminder_staff_${staff._id}`,
            metadata: {
              staffName: staff.name,
              bookingNumber,
              eventDate: date,
              venue: venueAndAddress,
              time,
            },
          });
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

      const alreadySent = await wasRecentlySent(
        booking._id,
        "quotation_followup",
        2,
      );
      if (alreadySent) continue;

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

async function processPaymentFollowUps() {
  try {
    const Booking = require("../models/Booking");
    // Group all due bookings by client
    const bookings = await Booking.find({
      status: { $in: ["confirmed", "in_progress"] },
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

      // Use first booking for dedup check
      const firstBooking = clientBookings[0];
      const alreadySent = await wasRecentlySent(
        firstBooking._id,
        "payment_followup",
        2,
      );
      if (alreadySent) continue;

      const totalOutstanding = clientBookings.reduce(
        (s, b) => s + (b.pricing?.remainingAmount || 0),
        0,
      );
      const dueDate = fmt(clientBookings[0].functionDetails?.date);
      const pendingCount = `${clientBookings.length} pending booking(s)`;

      // Build per-booking breakdown for {{5}}
      const breakdown = clientBookings
        .map((b) => `• ${b.bookingNumber} | ${fmt(b.functionDetails?.date)} | ₹${(b.pricing?.remainingAmount || 0).toLocaleString("en-IN")} due`)
        .join("\n");

      const components = [
        buildBody([
          client.name,
          pendingCount,
          totalOutstanding.toLocaleString("en-IN"),
          dueDate,
          breakdown,
        ]),
      ];

      await whatsapp.sendTemplate({
        to: client.whatsapp || client.phone,
        recipientName: client.name,
        recipientType: "client",
        entityType: "booking",
        entityId: firstBooking._id,
        templateName: "payment_followup",
        components,
        branch: firstBooking.branch,
        automationType: "payment_followup",
        metadata: { clientName: client.name, totalOutstanding, dueDate },
      });

      // Send dues statement PDF via send_report template
      try {
        const pdfBuffer = await generateDuesStatementPdfBuffer({
          client: {
            name: client.name,
            phone: client.phone || client.whatsapp,
            email: client.email,
          },
          bookings: clientBookings.map((b) => ({
            bookingNumber: b.bookingNumber,
            eventDate: b.functionDetails?.date,
            totalAmount: b.pricing?.total || 0,
            remainingAmount: b.pricing?.remainingAmount || 0,
            status: b.paymentStatus,
          })),
          totalOutstanding,
        });

        const mediaId = await whatsapp.uploadMedia(pdfBuffer, "application/pdf", `Dues_Statement_${client.name.replace(/\s+/g, "_")}.pdf`);

        await whatsapp.sendTemplate({
          to: client.whatsapp || client.phone,
          recipientName: client.name,
          recipientType: "client",
          entityType: "booking",
          entityId: firstBooking._id,
          templateName: "send_report",
          components: [
            {
              type: "header",
              parameters: [{ type: "document", document: { id: mediaId, filename: `Dues_Statement_${client.name.replace(/\s+/g, "_")}.pdf` } }],
            },
            buildBody([client.name, "Dues Statement", fmt(new Date())]),
          ],
          branch: firstBooking.branch,
          automationType: "payment_followup",
          metadata: { clientName: client.name, totalOutstanding },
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

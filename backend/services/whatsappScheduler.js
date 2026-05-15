/**
 * WhatsApp Automated Reminder Scheduler
 * Uses setInterval — no external cron dependency required.
 *
 * Runs every hour and checks:
 *  1. Bookings with event in exactly 2 days → send event reminders (client + staff)
 *  2. Pending/enquiry bookings → send quotation follow-up every 2 days
 *  3. Confirmed bookings with pending/partial payment → send payment follow-up every 2 days
 */

const WhatsAppLog = require('../models/WhatsAppLog');
const whatsapp = require('./whatsappService');

function buildBody(params) {
  return {
    type: 'body',
    parameters: params.map((p) => ({ type: 'text', text: String(p) })),
  };
}

// ─── helpers ────────────────────────────────────────────────────────────────

function fmt(date) {
  if (!date) return 'N/A';
  return new Date(date).toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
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
    status: { $in: ['sent', 'delivered', 'read'] },
    createdAt: { $gte: since },
  });
  return !!log;
}

// ─── job implementations ─────────────────────────────────────────────────────

async function processEventReminders() {
  try {
    const Booking = require('../models/Booking');
    const Staff = require('../models/Staff');

    // Target bookings where event date is 2 days from now (±12-hour window)
    const targetStart = new Date();
    targetStart.setDate(targetStart.getDate() + 1);
    targetStart.setHours(12, 0, 0, 0);

    const targetEnd = new Date();
    targetEnd.setDate(targetEnd.getDate() + 2);
    targetEnd.setHours(23, 59, 59, 999);

    const bookings = await Booking.find({
      'functionDetails.date': { $gte: targetStart, $lte: targetEnd },
      status: { $nin: ['completed', 'cancelled'] },
      isDeleted: { $ne: true },
    }).populate('client', 'name phone whatsapp')
      .populate('staffAssignment.staff', 'name phone whatsapp');

    for (const booking of bookings) {
      const client = booking.client;
      const date = fmt(booking.functionDetails?.date);
      const venue = booking.functionDetails?.venue?.name || 'Venue';
      const time = booking.functionDetails?.time?.start || 'TBD';
      const bookingNumber = booking.bookingNumber;

      // Client reminder
      if (client?.whatsapp || client?.phone) {
        const alreadySent = await wasRecentlySent(booking._id, 'event_reminder_client', 1);
        if (!alreadySent) {
          await whatsapp.sendEventReminderClient({
            to: client.whatsapp || client.phone,
            recipientName: client.name,
            clientName: client.name,
            bookingNumber,
            eventDate: date,
            venue,
            time,
            entityId: booking._id,
            branch: booking.branch,
          });
        }
      }

      // Staff reminders
      for (const assignment of booking.staffAssignment || []) {
        const staff = assignment.staff;
        if (!staff?.whatsapp && !staff?.phone) continue;

        const alreadySent = await wasRecentlySent(
          booking._id,
          `event_reminder_staff_${staff._id}`,
          1
        );
        if (!alreadySent) {
          await whatsapp.sendTemplate({
            to: staff.whatsapp || staff.phone,
            recipientName: staff.name,
            recipientType: 'staff',
            entityType: 'booking',
            entityId: booking._id,
            templateName: 'event_reminder_staff',
            components: [
              buildBody([
                staff.name,
                client?.name || 'Client',
                bookingNumber,
                date,
                venue,
                time,
              ]),
            ],
            branch: booking.branch,
            automationType: `event_reminder_staff_${staff._id}`,
            metadata: { staffName: staff.name, bookingNumber, eventDate: date, venue, time },
          });
        }
      }
    }

    console.log(`[WA Scheduler] Event reminders processed: ${bookings.length} bookings checked`);
  } catch (err) {
    console.error('[WA Scheduler] Event reminder error:', err.message);
  }
}

async function processQuotationFollowUps() {
  try {
    const Booking = require('../models/Booking');

    const bookings = await Booking.find({
      status: { $in: ['enquiry', 'pending'] },
      isDeleted: { $ne: true },
    }).populate('client', 'name phone whatsapp');

    for (const booking of bookings) {
      const client = booking.client;
      if (!client?.whatsapp && !client?.phone) continue;

      const alreadySent = await wasRecentlySent(booking._id, 'quotation_followup', 2);
      if (alreadySent) continue;

      await whatsapp.sendQuotationFollowUp({
        to: client.whatsapp || client.phone,
        recipientName: client.name,
        clientName: client.name,
        bookingNumber: booking.bookingNumber,
        eventDate: fmt(booking.functionDetails?.date),
        totalAmount: `₹${booking.pricing?.total || 0}`,
        entityId: booking._id,
        branch: booking.branch,
      });
    }

    console.log(`[WA Scheduler] Quotation follow-ups: ${bookings.length} checked`);
  } catch (err) {
    console.error('[WA Scheduler] Quotation follow-up error:', err.message);
  }
}

async function processPaymentFollowUps() {
  try {
    const Booking = require('../models/Booking');

    const bookings = await Booking.find({
      status: { $in: ['confirmed', 'in_progress'] },
      paymentStatus: { $in: ['pending', 'partial'] },
      isDeleted: { $ne: true },
    }).populate('client', 'name phone whatsapp');

    for (const booking of bookings) {
      const client = booking.client;
      if (!client?.whatsapp && !client?.phone) continue;

      const alreadySent = await wasRecentlySent(booking._id, 'payment_followup', 2);
      if (alreadySent) continue;

      await whatsapp.sendPaymentFollowUp({
        to: client.whatsapp || client.phone,
        recipientName: client.name,
        clientName: client.name,
        bookingNumber: booking.bookingNumber,
        dueAmount: `₹${booking.pricing?.remaining || 0}`,
        dueDate: fmt(booking.functionDetails?.date),
        entityId: booking._id,
        branch: booking.branch,
      });
    }

    console.log(`[WA Scheduler] Payment follow-ups: ${bookings.length} checked`);
  } catch (err) {
    console.error('[WA Scheduler] Payment follow-up error:', err.message);
  }
}

// ─── scheduler control ───────────────────────────────────────────────────────

let _interval = null;

async function runAllJobs() {
  console.log('[WA Scheduler] Running scheduled jobs...');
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

  console.log('[WA Scheduler] Started — running hourly');
}

function stop() {
  if (_interval) {
    clearInterval(_interval);
    _interval = null;
    console.log('[WA Scheduler] Stopped');
  }
}

module.exports = { start, stop, runAllJobs };

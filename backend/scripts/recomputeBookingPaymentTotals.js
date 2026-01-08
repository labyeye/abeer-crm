const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const connectDB = require('../config/db');
const mongoose = require('mongoose');

const Booking = require('../models/Booking');
const Payment = require('../models/Payment');

async function recompute() {
  await connectDB();
  try {
    const bookings = await Booking.find({}).select('_id pricing');
    console.log(`Found ${bookings.length} bookings`);

    let updated = 0;
    for (const b of bookings) {
      const bookingId = String(b._id);
      // Sum applied amounts from payments' allocations
      const payments = await Payment.find({
        $or: [ { 'allocations.booking': b._id }, { booking: b._id } ]
      }).select('amount allocations booking');

      let totalReceived = 0;
      let totalAdvance = 0;

      for (const p of payments) {
        if (Array.isArray(p.allocations) && p.allocations.length) {
          for (const al of p.allocations) {
            const aBooking = String(al.booking || al.bookingId || '');
            if (aBooking === bookingId) {
              totalReceived += Number(al.appliedAmount ?? al.applied ?? 0);
              totalAdvance += Number(al.advancedAmount ?? al.advanced ?? 0);
            }
          }
        } else if (p.booking && String(p.booking) === bookingId) {
          // No allocations recorded; assume whole payment applied to booking
          totalReceived += Number(p.amount || 0);
        }
      }

      const totalAmount = Number((b.pricing && b.pricing.totalAmount) || 0);
      const remaining = Math.max(0, totalAmount - totalReceived);

      // Only save if changed
      const prevTotalReceived = Number((b.pricing && b.pricing.totalReceived) || 0);
      const prevRemaining = Number((b.pricing && b.pricing.remainingAmount) || 0);

      if (prevTotalReceived !== totalReceived || prevRemaining !== remaining || (b.pricing && (Number(b.pricing.advanceAmount || 0) !== totalAdvance))) {
        b.pricing = b.pricing || {};
        b.pricing.totalReceived = totalReceived;
        b.pricing.remainingAmount = remaining;
        b.pricing.advanceAmount = totalAdvance;
        await b.save();
        updated++;
        console.log(`Updated booking ${bookingId}: totalReceived=${totalReceived}, remaining=${remaining}, advance=${totalAdvance}`);
      }
    }

    console.log(`Completed. Updated ${updated} bookings.`);
  } catch (err) {
    console.error('Error while recomputing:', err);
  } finally {
    mongoose.connection.close();
  }
}

recompute();

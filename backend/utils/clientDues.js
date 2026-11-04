const Booking = require("../models/Booking");
const Payment = require("../models/Payment");
const DailyExpense = require("../models/DailyExpense");

/**
 * Client-level net dues — SAME formula as the Dues Statement report/PDF
 * (duesStatementController.getPublicDuesStatementData), so reminders never
 * disagree with the statement attached to them.
 *
 *   totalDues = (sum of booking totals − all payments received)
 *             − (rent owed to client − rent paid to client)
 *
 * Per-booking paymentStatus/remainingAmount are NOT used: they go stale when
 * payments are recorded client-wide, as advances, or across bookings.
 */
async function getClientNetDues(clientId) {
  const bookings = await Booking.find({
    client: clientId,
    status: { $nin: ["enquiry", "cancelled"] },
    isDeleted: { $ne: true },
  }).select("functionDetailsList pricing.totalAmount");

  let totalBookingAmount = 0;
  let totalRentAmount = 0;
  bookings.forEach((b) => {
    totalBookingAmount += b.pricing?.totalAmount || 0;
    (b.functionDetailsList || []).forEach((fd) => {
      (fd.outsourceStaff || []).forEach((os) => {
        if (String(os.personId) === String(clientId))
          totalRentAmount += os.rentingAmount || 0;
      });
      (fd.outsourceEquipment || []).forEach((oe) => {
        if (String(oe.rentingFromPersonId) === String(clientId))
          totalRentAmount += oe.rentingAmount || 0;
      });
    });
  });

  const [paidAgg, rentPaidAgg] = await Promise.all([
    Payment.aggregate([
      { $match: { client: clientId } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),
    DailyExpense.aggregate([
      { $match: { client: clientId } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),
  ]);

  const totalPaidAmount = paidAgg[0]?.total || 0;
  const totalRentPaid = rentPaidAgg[0]?.total || 0;
  const totalDuesAmount =
    totalBookingAmount - totalPaidAmount - (totalRentAmount - totalRentPaid);
  return { totalDuesAmount, totalBookingAmount, totalPaidAmount };
}

module.exports = { getClientNetDues };

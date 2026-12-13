const Booking = require("../models/Booking");
const DailyExpense = require("../models/DailyExpense");

/**
 * Client-level net dues — SAME formula as the Dues Statement report/PDF
 * (duesStatementController.getPublicDuesStatementData) and the Booking page,
 * so reminders never disagree with the statement attached to them.
 *
 *   totalDues = (sum of booking remainingAmount)
 *             − (rent owed to client − rent paid to client)
 *
 * Raw payment sums are NOT used: payments left on deleted bookings or
 * overpayments credited as advance would wrongly reduce the dues.
 */
async function getClientNetDues(clientId) {
  // Own bookings, plus any booking where this client is outsource staff /
  // equipment vendor (rent owed to them comes from other clients' bookings).
  const bookings = await Booking.find({
    $or: [
      { client: clientId },
      { "functionDetailsList.outsourceStaff.personId": clientId },
      { "functionDetailsList.outsourceEquipment.rentingFromPersonId": clientId },
    ],
    status: { $nin: ["enquiry", "cancelled"] },
    isDeleted: { $ne: true },
  }).select(
    "client functionDetailsList pricing.totalAmount pricing.remainingAmount",
  );

  let totalBookingAmount = 0;
  let totalBookingDue = 0;
  let totalRentAmount = 0;
  bookings.forEach((b) => {
    if (String(b.client) === String(clientId)) {
      totalBookingAmount += b.pricing?.totalAmount || 0;
      totalBookingDue += b.pricing?.remainingAmount || 0;
    }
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

  const rentPaidAgg = await DailyExpense.aggregate([
    { $match: { client: clientId } },
    { $group: { _id: null, total: { $sum: "$amount" } } },
  ]);

  const totalPaidAmount = totalBookingAmount - totalBookingDue;
  const totalRentPaid = rentPaidAgg[0]?.total || 0;
  const totalDuesAmount = totalBookingDue - (totalRentAmount - totalRentPaid);
  return { totalDuesAmount, totalBookingAmount, totalPaidAmount };
}

/**
 * One-line, newline-free breakdown for the payment_followup template
 * ({{5}}): each unpaid booking with ITS OWN remaining amount, so a client
 * with several bookings never sees the whole account total attributed to a
 * single invoice number.
 */
async function getClientDuesBreakdown(clientId, totalDues) {
  const bookings = await Booking.find({
    client: clientId,
    status: { $nin: ["enquiry", "cancelled"] },
    isDeleted: { $ne: true },
    "pricing.remainingAmount": { $gt: 0 },
  })
    .select("bookingNumber pricing.remainingAmount")
    .sort({ createdAt: 1 })
    .lean();

  const fmt = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;
  const lines = bookings.map(
    (b) => `${b.bookingNumber}: ${fmt(b.pricing.remainingAmount)}`,
  );
  const sum = bookings.reduce((a, b) => a + b.pricing.remainingAmount, 0);

  let text = lines.slice(0, 5).join(" ; ");
  if (lines.length > 5) text += ` ; +${lines.length - 5} more`;
  if (!text) text = `Account balance: ${fmt(totalDues)}`;
  else if (Math.abs(sum - totalDues) > 1)
    text += ` ; Net account balance (all bookings, after payments): ${fmt(totalDues)}`;
  return { text, count: bookings.length };
}

module.exports = { getClientNetDues, getClientDuesBreakdown };

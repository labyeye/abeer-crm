const jwt = require("jsonwebtoken");
const asyncHandler = require("../utils/asyncHandler");
const Booking = require("../models/Booking");
const Client = require("../models/Client");
const Payment = require("../models/Payment");
const DailyExpense = require("../models/DailyExpense");

// GET /api/dues-statement/public-data?token=xxx
// Used by the headless-browser PDF renderer (server-side WhatsApp send)
// and by the public preview page.
const getPublicDuesStatementData = asyncHandler(async (req, res) => {
  const { token } = req.query;
  if (!token) {
    return res
      .status(400)
      .json({ success: false, message: "Token is required" });
  }

  let decoded;
  try {
    decoded = jwt.verify(String(token), process.env.JWT_SECRET);
  } catch {
    return res
      .status(401)
      .json({ success: false, message: "Invalid or expired token" });
  }

  if (!decoded || decoded.purpose !== "dues_statement" || !decoded.clientId) {
    return res
      .status(401)
      .json({ success: false, message: "Invalid token payload" });
  }

  const client = await Client.findById(decoded.clientId).select(
    "name phone whatsapp email",
  );
  if (!client) {
    return res
      .status(404)
      .json({ success: false, message: "Client not found" });
  }

  // Same aggregation used by the "Dues Statement" special report, scoped to
  // this one client, so the client-facing statement matches that template.
  const bookings = await Booking.find({
    client: client._id,
    status: { $nin: ["enquiry", "cancelled"] },
    isDeleted: { $ne: true },
  }).select("functionDetailsList pricing.totalAmount");

  let totalBookingAmount = 0;
  let totalRentAmount = 0;
  bookings.forEach((b) => {
    totalBookingAmount += b.pricing?.totalAmount || 0;
    (b.functionDetailsList || []).forEach((fd) => {
      (fd.outsourceStaff || []).forEach((os) => {
        if (String(os.personId) === String(client._id)) {
          totalRentAmount += os.rentingAmount || 0;
        }
      });
      (fd.outsourceEquipment || []).forEach((oe) => {
        if (String(oe.rentingFromPersonId) === String(client._id)) {
          totalRentAmount += oe.rentingAmount || 0;
        }
      });
    });
  });

  const [paidAgg, rentPaidAgg] = await Promise.all([
    Payment.aggregate([
      { $match: { client: client._id } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),
    DailyExpense.aggregate([
      { $match: { client: client._id } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),
  ]);

  const totalPaidAmount = paidAgg[0]?.total || 0;
  const totalRentPaid = rentPaidAgg[0]?.total || 0;
  const netBookingDue = totalBookingAmount - totalPaidAmount;
  const netRentDue = totalRentAmount - totalRentPaid;
  const totalDuesAmount = netBookingDue - netRentDue;

  res.status(200).json({
    success: true,
    data: [
      {
        clientName: client.name,
        clientPhone: client.phone || client.whatsapp || "-",
        bookingCount: bookings.length,
        totalBookingAmount,
        totalRentAmount,
        totalPaidAmount,
        totalRentPaid,
        totalDuesAmount,
      },
    ],
  });
});

module.exports = { getPublicDuesStatementData };

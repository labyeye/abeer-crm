const jwt = require("jsonwebtoken");
const asyncHandler = require("../utils/asyncHandler");
const Booking = require("../models/Booking");
const Client = require("../models/Client");

// GET /api/dues-statement/public-data?token=xxx
// Used by the headless-browser PDF renderer (server-side WhatsApp send)
// and by the public preview page.
const getPublicDuesStatementData = asyncHandler(async (req, res) => {
  const { token } = req.query;
  if (!token) {
    return res.status(400).json({ success: false, message: "Token is required" });
  }

  let decoded;
  try {
    decoded = jwt.verify(String(token), process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ success: false, message: "Invalid or expired token" });
  }

  if (!decoded || decoded.purpose !== "dues_statement" || !decoded.clientId) {
    return res.status(401).json({ success: false, message: "Invalid token payload" });
  }

  const client = await Client.findById(decoded.clientId).select(
    "name phone whatsapp email",
  );
  if (!client) {
    return res.status(404).json({ success: false, message: "Client not found" });
  }

  const bookings = await Booking.find({
    client: client._id,
    paymentStatus: { $in: ["pending", "partial"] },
    isDeleted: { $ne: true },
  }).select("bookingNumber functionDetails.date pricing.totalAmount pricing.remainingAmount paymentStatus");

  const bookingRows = bookings.map((b) => ({
    bookingNumber: b.bookingNumber,
    eventDate: b.functionDetails?.date,
    totalAmount: b.pricing?.totalAmount || 0,
    remainingAmount: b.pricing?.remainingAmount || 0,
    status: b.paymentStatus,
  }));
  const totalOutstanding = bookingRows.reduce(
    (s, b) => s + (b.remainingAmount || 0),
    0,
  );

  res.status(200).json({
    success: true,
    data: {
      client: {
        name: client.name,
        phone: client.phone || client.whatsapp,
        email: client.email,
      },
      bookings: bookingRows,
      totalOutstanding,
    },
  });
});

module.exports = { getPublicDuesStatementData };

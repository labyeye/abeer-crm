const jwt = require("jsonwebtoken");
const asyncHandler = require("../utils/asyncHandler");
const Booking = require("../models/Booking");
const Client = require("../models/Client");
const Branch = require("../models/Branch");
const {
  generateDuesStatementPdfBuffer,
} = require("../utils/duesStatementPdfGenerator");
const { getDocumentDesign } = require("../utils/documentDesigns");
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

  const client = await Client.findById(decoded.clientId).select("-password");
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
  })
    .select(
      "bookingNumber createdAt functionDetailsList pricing.totalAmount pricing.remainingAmount",
    )
    .lean();

  let totalBookingAmount = 0;
  let totalBookingDue = 0;
  let totalRentAmount = 0;
  // Lifetime ledger: every booking, payment and rent entry for this client.
  // debit = client owes us more, credit = client owes us less. The running
  // balance ends at exactly totalDuesAmount (same formula as getClientNetDues).
  const ledger = [];
  // Other clients' bookings where this client was hired (staff/equipment):
  // the rent owed to them lives there.
  const rentBookings = await Booking.find({
      client: { $ne: client._id },
      status: { $nin: ["enquiry", "cancelled"] },
      isDeleted: { $ne: true },
      $or: [
        { "functionDetailsList.outsourceStaff.personId": client._id },
        {
          "functionDetailsList.outsourceEquipment.rentingFromPersonId":
            client._id,
        },
      ],
    })
      .select("bookingNumber createdAt serviceNeeded functionDetailsList")
      .lean();
  [...bookings, ...rentBookings].forEach((b, i) => {
    const own = i < bookings.length;
    const bookingAmount = own ? b.pricing?.totalAmount || 0 : 0;
    totalBookingAmount += bookingAmount;
    if (own) totalBookingDue += b.pricing?.remainingAmount || 0; // same as Booking page
    let bookingRent = 0;
    const eventDates = [];
    (b.functionDetailsList || []).forEach((fd) => {
      if (fd.date) eventDates.push(new Date(fd.date).getTime());
      (fd.outsourceStaff || []).forEach((os) => {
        if (String(os.personId) === String(client._id)) {
          bookingRent += os.rentingAmount || 0;
        }
      });
      (fd.outsourceEquipment || []).forEach((oe) => {
        if (String(oe.rentingFromPersonId) === String(client._id)) {
          bookingRent += oe.rentingAmount || 0;
        }
      });
    });
    totalRentAmount += bookingRent;
    const date = eventDates.length
      ? new Date(Math.min(...eventDates))
      : b.createdAt;
    if (own)
      ledger.push({
        date,
        particulars: `Booking ${b.bookingNumber || ""}`.trim(),
        reference: b.bookingNumber || "",
        debit: bookingAmount,
        credit: 0,
      });
    if (bookingRent > 0) {
      ledger.push({
        date,
        particulars: `Rent payable to client - ${b.bookingNumber || ""}`.trim(),
        reference: b.bookingNumber || "",
        debit: 0,
        credit: bookingRent,
      });
    }
  });

  const [paymentDocs, rentPaidDocs] = await Promise.all([
    Payment.find({ client: client._id })
      .select("date amount method receiptNumber transactionId reference")
      .lean(),
    DailyExpense.find({ client: client._id })
      .select("date amount purpose paymentMethod transactionId")
      .lean(),
  ]);

  const totalPaidAmount = totalBookingAmount - totalBookingDue;
  const totalRentPaid = rentPaidDocs.reduce((s, p) => s + (p.amount || 0), 0);

  paymentDocs.forEach((p) => {
    ledger.push({
      date: p.date,
      particulars: `Payment received${p.method ? ` (${String(p.method).replace("_", " ")})` : ""}`,
      reference: p.receiptNumber || "",
      transactionId: p.transactionId || p.reference || "",
      debit: 0,
      credit: p.amount || 0,
    });
  });
  rentPaidDocs.forEach((r) => {
    ledger.push({
      date: r.date,
      particulars: `Rent paid to client${r.purpose ? ` - ${r.purpose}` : ""}`,
      reference: "",
      transactionId: r.transactionId || "",
      debit: r.amount || 0,
      credit: 0,
    });
  });

  ledger.sort((a, b) => new Date(a.date || 0) - new Date(b.date || 0));
  let running = 0;
  ledger.forEach((row) => {
    running += row.debit - row.credit;
    row.balance = running;
  });
  const netBookingDue = totalBookingDue;
  const netRentDue = totalRentAmount - totalRentPaid;
  const totalDuesAmount = netBookingDue - netRentDue;

  const ledgerClosing = ledger.length ? ledger[ledger.length - 1].balance : 0;
  const gap = totalDuesAmount - ledgerClosing;
  if (Math.abs(gap) >= 1) {
    ledger.push({
      date: new Date(),
      particulars: "Adjustment (as per booking records)",
      reference: "",
      debit: gap > 0 ? gap : 0,
      credit: gap < 0 ? -gap : 0,
      balance: totalDuesAmount,
    });
  }
  // Full records for the Client Report style statement.
  const [fullBookings, payments, expenses] = await Promise.all([
    Booking.find({
      client: client._id,
      status: { $nin: ["enquiry", "cancelled"] },
      isDeleted: { $ne: true },
    })
      .select(
        "bookingNumber createdAt branch serviceNeeded services functionDetails functionDetailsList pricing",
      )
      .lean(),
    Payment.find({ client: client._id }).lean(),
    DailyExpense.find({ client: client._id }).lean(),
  ]);
  const branchId = fullBookings[fullBookings.length - 1]?.branch;
  const branch = branchId
    ? await Branch.findById(branchId).select("name").lean()
    : null;

  res.status(200).json({
    success: true,
    data: [
      {
        pdfDesign: await getDocumentDesign("report-client"),
        clientName: client.name,
        clientPhone: client.phone || client.whatsapp || "-",
        bookingCount: bookings.length,
        totalBookingAmount,
        totalRentAmount,
        totalPaidAmount,
        totalRentPaid,
        totalDuesAmount,
        ledger,
        report: {
          client: {
            _id: client._id,
            clientCode: client.clientCode,
            name: client.name,
            phone: client.phone,
            whatsapp: client.whatsapp,
            email: client.email,
            address: client.address,
            category: client.category,
            gstNumber: client.gstNumber,
          },
          branch,
          bookings: fullBookings,
          rentBookings,
          payments,
          expenses,
        },
      },
    ],
  });
});

// GET /api/dues-statement/pdf/:clientId — same PDF the automatic reminder sends.
const getDuesStatementPdf = asyncHandler(async (req, res) => {
  const pdf = await generateDuesStatementPdfBuffer({
    clientId: req.params.clientId,
  });
  res.type("application/pdf").send(pdf);
});

module.exports = { getPublicDuesStatementData, getDuesStatementPdf };

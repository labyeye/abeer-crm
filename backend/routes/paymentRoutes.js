const express = require("express");
const router = express.Router();
const { protect, authorize } = require("../middleware/auth");
const jwt = require("jsonwebtoken");

const Payment = require("../models/Payment");
const Booking = require("../models/Booking");
const Counter = require("../models/Counter");
const asyncHandler = require("../utils/asyncHandler");

function computeFinancialYear(date) {
  const value = date ? new Date(date) : new Date();
  const year = value.getFullYear();
  const month = value.getMonth() + 1;

  if (month >= 4) {
    return `${year}-${year + 1}`;
  }

  return `${year - 1}-${year}`;
}

const ensurePaymentReadAccess = async (user, payment) => {
  const userRole = String(user?.role || "")
    .trim()
    .toLowerCase();

  if (userRole === "chairman") {
    return { ok: true };
  }

  if (userRole === "client") {
    const paymentClientId = String(payment.client?._id || payment.client || "");
    const userClientId = String(user?._id || "");
    if (paymentClientId !== userClientId) {
      return {
        ok: false,
        message: "Access denied: You can only view your own receipts",
      };
    }
    return { ok: true };
  }

  if (
    userRole === "admin" ||
    userRole === "branch_admin" ||
    userRole === "manager"
  ) {
    const Branch = require("../models/Branch");
    const userBranch = await Branch.findOne({ admin: user._id });
    const paymentClientBranch = String(payment.client?.branch || "");
    if (
      !userBranch ||
      !paymentClientBranch ||
      paymentClientBranch !== String(userBranch._id)
    ) {
      return {
        ok: false,
        message: "Access denied: You can only view branch receipts",
      };
    }
    return { ok: true };
  }

  return { ok: false, message: "Access denied" };
};

router.get(
  "/public/:id/pdf-data",
  asyncHandler(async (req, res) => {
    const { token } = req.query;

    if (!token) {
      return res.status(400).json({
        success: false,
        message: "Token is required",
      });
    }

    let decoded;
    try {
      decoded = jwt.verify(String(token), process.env.JWT_SECRET, {
      // Printed QR codes must keep working unless an expiry is configured
      ignoreExpiration: !process.env.PAYMENT_PDF_TOKEN_EXPIRES_IN,
    });
    } catch (error) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired token",
      });
    }

    if (
      !decoded ||
      decoded.purpose !== "receive_payment_pdf" ||
      String(decoded.paymentId) !== String(req.params.id)
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid token payload",
      });
    }

    const payment = await Payment.findById(req.params.id)
      .populate({
        path: "client",
        select: "name displayName address phone email gstin branch",
        populate: { path: "branch", select: "name code" },
      })
      .populate({
        path: "booking",
        select: "bookingNumber title functionDetails pricing branch bookingBranch",
        populate: [
          { path: "bookingBranch", select: "name code" },
          { path: "branch", select: "name code" },
        ],
      })
      .populate("bookings", "bookingNumber title functionDetails pricing")
      .populate({
        path: "allocations.booking",
        select: "bookingNumber title functionDetails pricing branch bookingBranch",
        populate: [
          { path: "bookingBranch", select: "name code" },
          { path: "branch", select: "name code" },
        ],
      })
      .populate("branch", "name code")
      .populate("invoice")
      .lean();

    if (!payment) {
      return res.status(404).json({
        success: false,
        message: "Payment not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: payment,
    });
  }),
);

router.use(protect);

router.get(
  "/:id/pdf-share-link",
  authorize("chairman", "admin", "manager", "client"),
  asyncHandler(async (req, res) => {
    const payment = await Payment.findById(req.params.id)
      .select("_id receiptNumber client date amount")
      .populate("client", "_id name displayName branch");

    if (!payment) {
      return res
        .status(404)
        .json({ success: false, message: "Payment not found" });
    }

    const access = await ensurePaymentReadAccess(req.user, payment);
    if (!access.ok) {
      return res.status(403).json({ success: false, message: access.message });
    }

    const token = jwt.sign(
      {
        purpose: "receive_payment_pdf",
        paymentId: String(payment._id),
      },
      process.env.JWT_SECRET,
      process.env.PAYMENT_PDF_TOKEN_EXPIRES_IN
      ? { expiresIn: process.env.PAYMENT_PDF_TOKEN_EXPIRES_IN }
      : {},
    );

    const frontendBase =
      process.env.FRONTEND_PUBLIC_URL || "https://abeerobserver.in";
    const publicUrl = `${frontendBase}/public/receive-payment-pdf/${payment._id}?token=${token}`;

    return res.status(200).json({
      success: true,
      data: {
        paymentId: payment._id,
        receiptNumber: payment.receiptNumber,
        publicUrl,
        token,
        expiresIn: process.env.PAYMENT_PDF_TOKEN_EXPIRES_IN || null,
      },
    });
  }),
);

// POST /api/payments/:id/whatsapp-confirmation
// Generates styled Money Receipt PDF, uploads to WhatsApp Media API, sends payment_confirmation template.
const {
  generateMoneyReceiptPdfBuffer,
} = require("../utils/moneyReceiptPdfGenerator");
const whatsappService = require("../services/whatsappService");

router.post(
  "/:id/whatsapp-confirmation",
  protect,
  authorize("chairman", "admin", "manager"),
  asyncHandler(async (req, res) => {
    const payment = await Payment.findById(req.params.id)
      .populate("client", "name displayName phone whatsapp email address gstin")
      .populate("booking", "bookingNumber pricing")
      .populate("bookings", "bookingNumber pricing")
      .populate("allocations.booking", "bookingNumber pricing");

    if (!payment) {
      return res
        .status(404)
        .json({ success: false, message: "Payment not found" });
    }

    const phone = payment.client?.whatsapp || payment.client?.phone;
    if (!phone) {
      return res
        .status(400)
        .json({ success: false, message: "Client has no phone number" });
    }

    const pdfBuffer = await generateMoneyReceiptPdfBuffer(payment);

    const receiptNumber = payment.receiptNumber || String(payment._id);
    const mediaId = await whatsappService.uploadMedia(
      pdfBuffer,
      "application/pdf",
      `Receipt-${receiptNumber}.pdf`,
    );

    const clientName =
      payment.client?.name || payment.client?.displayName || "";
    const paidAmount = `₹${(payment.amount || 0).toLocaleString("en-IN")}`;
    const paymentDate = payment.date
      ? new Date(payment.date).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : new Date().toLocaleDateString("en-IN");

    const primaryBooking = payment.booking || payment.bookings?.[0];
    const invoiceNo =
      primaryBooking?.bookingNumber ||
      payment.allocations
        ?.map((a) => a.booking?.bookingNumber)
        .filter(Boolean)
        .join(", ") ||
      "-";
    const remainingAmount = `₹${(primaryBooking?.pricing?.remainingAmount || 0).toLocaleString("en-IN")}`;
    const paymentMethod = (payment.method || "cash")
      .replace(/_/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
    const txnId =
      payment.transactionId || payment.chequeNumber || payment.reference || "-";

    const result = await whatsappService.sendTemplate({
      to: phone,
      recipientName: clientName,
      recipientType: "client",
      entityType: "payment",
      entityId: String(payment._id),
      templateName: "payment_confirmation",
      components: [
        {
          type: "header",
          parameters: [
            {
              type: "document",
              document: {
                id: mediaId,
                filename: `Receipt-${receiptNumber}.pdf`,
              },
            },
          ],
        },
        {
          type: "body",
          parameters: [
            { type: "text", text: clientName },
            { type: "text", text: receiptNumber },
            { type: "text", text: invoiceNo },
            { type: "text", text: paidAmount },
            { type: "text", text: remainingAmount },
            { type: "text", text: paymentMethod },
            { type: "text", text: txnId },
            { type: "text", text: paymentDate },
          ],
        },
      ],
      sentBy: req.user?._id,
      branch: req.user?.branch,
      metadata: {
        clientName,
        receiptNumber,
        invoiceNo,
        paidAmount,
        remainingAmount,
        paymentMethod,
        txnId,
        paymentDate,
      },
    });

    return res.status(200).json({ success: result.success, data: result });
  }),
);

router.post(
  "/",
  authorize("chairman", "admin", "manager"),
  asyncHandler(async (req, res) => {
    const {
      client,
      booking,
      bookings: bookingArray,
      amount,
      date,
      method,
      notes,
      allocations,
      invoice,
      useAdvance,
      advanceAmount,
    } = req.body;
    let parsedAllocations;
    try {
      parsedAllocations =
        typeof allocations === "string" ? JSON.parse(allocations) : allocations;
    } catch (e) {
      parsedAllocations = allocations;
    }

    // Guard: total allocation amounts must not exceed payment amount
    if (parsedAllocations && parsedAllocations.length > 0) {
      const totalAllocRequested = parsedAllocations.reduce(
        (s, a) => s + Number(a.amount || 0),
        0,
      );
      if (totalAllocRequested > Number(amount || 0) + 0.01) {
        return res.status(400).json({
          success: false,
          message: `Total allocation amount ₹${totalAllocRequested} cannot exceed payment amount ₹${amount}. Each booking's amount must not add up to more than what was actually received.`,
        });
      }
    }

    if (useAdvance && advanceAmount && client) {
      const Client = require("../models/Client");
      const clientDoc = await Client.findById(client);
      if (clientDoc) {
        const amountToDeduct = Math.min(
          Number(advanceAmount),
          clientDoc.advanceBalance || 0,
        );
        if (amountToDeduct > 0) {
          clientDoc.advanceBalance = Math.max(
            0,
            (clientDoc.advanceBalance || 0) - amountToDeduct,
          );
          await clientDoc.save();
        }
      }
    }

    let receiptNumber;
    try {
      const financialYear = computeFinancialYear(date || new Date());
      const counterKey = `rcp_counter_${financialYear}`;

      let counter = await Counter.findOne({ _id: counterKey });
      let seq;
      if (
        counter &&
        counter.deletedNumbers &&
        counter.deletedNumbers.length > 0
      ) {
        counter.deletedNumbers.sort((a, b) => a - b);
        seq = counter.deletedNumbers[0];
        await Counter.findOneAndUpdate(
          { _id: counterKey },
          { $pull: { deletedNumbers: seq } },
        );
      } else {
        counter = await Counter.findOneAndUpdate(
          { _id: counterKey },
          { $inc: { seq: 1 } },
          { new: true, upsert: true },
        );
        seq = counter.seq || 1;
      }
      const padded = String(seq).padStart(4, "0");
      receiptNumber = `RCP/AMP/${financialYear}/${padded}`;
    } catch (err) {
      console.warn(
        "Failed to allocate receipt sequence counter, falling back to timestamp id",
        err && err.message,
      );
      const financialYear = computeFinancialYear(date || new Date());
      receiptNumber = `RCP/AMP/${financialYear}/${Date.now()}`;
    }

    const payment = await Payment.create({
      client,
      booking,
      bookings: bookingArray || [],
      invoice,
      amount: Number(amount || 0),
      date: date || new Date(),
      method: method || "cash",
      notes: notes || "",
      allocations: parsedAllocations || [],
      advanceCredit: 0,
      receiptNumber,
      transactionId: req.body.transactionId,
      chequeNumber: req.body.chequeNumber,
      reference: req.body.reference,
    });

    let advanceCreditAmount = 0;

    try {
      if (bookingArray && bookingArray.length > 0) {
        let allocs = parsedAllocations || allocations || [];
        if (!allocs || !allocs.length) {
          const share = Number(amount || 0) / bookingArray.length;
          allocs = bookingArray.map((bId) => ({ booking: bId, amount: share }));
        }

        let totalAppliedToBills = 0;
        const updatedAllocations = [];

        for (const a of allocs) {
          try {
            const bId = a.booking || a;
            const b = await Booking.findById(bId);
            const requested = Number(
              a.amount || Number(amount || 0) / bookingArray.length,
            );

            if (b && b.pricing) {
              const bookingTotal = b.pricing.totalAmount || 0;
              const currentTotalReceived = b.pricing.totalReceived || 0;
              const currentRemaining = Math.max(
                0,
                bookingTotal - currentTotalReceived,
              );
              const applied = Math.min(requested, currentRemaining);
              const advanced = Math.max(0, requested - applied);

              b.pricing.totalReceived = currentTotalReceived + applied;

              b.pricing.remainingAmount = Math.max(
                0,
                bookingTotal - b.pricing.totalReceived,
              );

              b.pricing.advanceAmount =
                (b.pricing.advanceAmount || 0) + advanced;

              if (b.pricing.remainingAmount === 0)
                b.paymentStatus = "completed";
              else if (b.pricing.totalReceived > 0) b.paymentStatus = "partial";
              else b.paymentStatus = "pending";
              await b.save();

              totalAppliedToBills += applied;
              updatedAllocations.push({
                booking: b._id,
                amount: requested,
                appliedAmount: applied,
                advancedAmount: advanced,
              });
            } else {
              updatedAllocations.push({
                booking: bId,
                amount: requested,
                appliedAmount: 0,
                advancedAmount: requested,
              });
            }
          } catch (e) {
            console.error(
              "Failed to update one of the bookings after payment:",
              e,
            );
          }
        }

        payment.allocations = updatedAllocations;
        await payment.save();

        const excessAmount =
          Number(amount || 0) -
          totalAppliedToBills -
          (updatedAllocations.reduce(
            (s, a) => s + (a.advancedAmount || 0),
            0,
          ) || 0);

        const additionalExcess = excessAmount > 0 ? excessAmount : 0;
        if (
          (additionalExcess > 0 ||
            updatedAllocations.reduce(
              (s, a) => s + (a.advancedAmount || 0),
              0,
            ) > 0) &&
          client
        ) {
          const Client = require("../models/Client");
          const clientDoc = await Client.findById(client);
          const totalAdvanced =
            (updatedAllocations.reduce(
              (s, a) => s + (a.advancedAmount || 0),
              0,
            ) || 0) + additionalExcess;
          if (clientDoc && totalAdvanced > 0) {
            clientDoc.advanceBalance =
              (clientDoc.advanceBalance || 0) + totalAdvanced;
            await clientDoc.save();
          }

          payment.advanceCredit = totalAdvanced;
          await payment.save();
        }
      } else if (booking) {
        const b = await Booking.findById(booking);
        if (b && b.pricing) {
          const bookingTotal = b.pricing.totalAmount || 0;
          const currentTotalReceived = b.pricing.totalReceived || 0;
          const currentRemaining = Math.max(
            0,
            bookingTotal - currentTotalReceived,
          );
          const requested = Number(amount || 0);
          const applied = Math.min(requested, currentRemaining);
          const advanced = Math.max(0, requested - applied);

          b.pricing.totalReceived = currentTotalReceived + applied;

          b.pricing.remainingAmount = Math.max(
            0,
            bookingTotal - b.pricing.totalReceived,
          );

          b.pricing.advanceAmount = (b.pricing.advanceAmount || 0) + advanced;
          if (b.pricing.remainingAmount === 0) b.paymentStatus = "completed";
          else if (b.pricing.totalReceived > 0) b.paymentStatus = "partial";
          else b.paymentStatus = "pending";
          await b.save();

          payment.allocations = [
            {
              booking: b._id,
              amount: requested,
              appliedAmount: applied,
              advancedAmount: advanced,
            },
          ];
          if (advanced > 0 && client) {
            const Client = require("../models/Client");
            const clientDoc = await Client.findById(client);
            if (clientDoc) {
              clientDoc.advanceBalance =
                (clientDoc.advanceBalance || 0) + advanced;
              await clientDoc.save();
            }
            payment.advanceCredit = advanced;
          }
          await payment.save();
        }
      } else {
        if (client) {
          advanceCreditAmount = Number(amount || 0);
          const Client = require("../models/Client");
          const clientDoc = await Client.findById(client);
          if (clientDoc) {
            clientDoc.advanceBalance =
              (clientDoc.advanceBalance || 0) + Number(amount || 0);
            await clientDoc.save();
          }

          payment.advanceCredit = Number(amount || 0);
          await payment.save();
        }
      }
    } catch (e) {
      console.error(
        "Failed to apply allocations to bookings after payment:",
        e,
      );
    }

    await payment.populate([
      { path: "branch", select: "name code" },
      {
        path: "client",
        select: "name displayName address phone whatsapp email gstin branch",
        populate: { path: "branch", select: "name code" },
      },
      {
        path: "booking",
        select: "bookingNumber title functionDetails pricing branch bookingBranch",
        populate: [
          { path: "bookingBranch", select: "name code" },
          { path: "branch", select: "name code" },
        ],
      },
      {
        path: "bookings",
        select: "bookingNumber title functionDetails pricing",
      },
      {
        path: "allocations.booking",
        select: "bookingNumber title functionDetails pricing branch bookingBranch",
        populate: [
          { path: "bookingBranch", select: "name code" },
          { path: "branch", select: "name code" },
        ],
      },
      { path: "invoice" },
    ]);

    // Auto-send payment_confirmation WhatsApp (fire-and-forget)
    const _payPhone = payment.client?.whatsapp || payment.client?.phone;
    if (_payPhone) {
      (async () => {
        try {
          const {
            generateMoneyReceiptPdfBuffer: _genReceipt,
          } = require("../utils/moneyReceiptPdfGenerator");
          const _pdf = await _genReceipt(payment);
          const _mediaId = await whatsappService.uploadMedia(
            _pdf,
            "application/pdf",
            `Receipt-${payment.receiptNumber || payment._id}.pdf`,
          );
          const _clientName =
            payment.client?.name || payment.client?.displayName || "";
          const _rcpt = payment.receiptNumber || String(payment._id);
          const _paid = `₹${(payment.amount || 0).toLocaleString("en-IN")}`;
          const _payDate = payment.date
            ? new Date(payment.date).toLocaleDateString("en-IN", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              })
            : new Date().toLocaleDateString("en-IN");
          const _primaryBooking = payment.booking || payment.bookings?.[0];
          const _invoiceNo =
            _primaryBooking?.bookingNumber ||
            payment.allocations
              ?.map((a) => a.booking?.bookingNumber)
              .filter(Boolean)
              .join(", ") ||
            "-";
          const _remaining = `₹${(_primaryBooking?.pricing?.remainingAmount || 0).toLocaleString("en-IN")}`;
          const _method = (payment.method || "cash")
            .replace(/_/g, " ")
            .replace(/\b\w/g, (c) => c.toUpperCase());
          const _txnId =
            payment.transactionId ||
            payment.chequeNumber ||
            payment.reference ||
            "-";
          // payment_confirmation has PDF header — 8 body vars: clientName, receiptNo, invoiceNo, paid, remaining, method, txnId, date
          await whatsappService.sendTemplate({
            to: _payPhone,
            recipientName: _clientName,
            recipientType: "client",
            entityType: "payment",
            entityId: String(payment._id),
            templateName: "payment_confirmation",
            components: [
              {
                type: "header",
                parameters: [
                  {
                    type: "document",
                    document: {
                      id: _mediaId,
                      filename: `Receipt-${_rcpt}.pdf`,
                    },
                  },
                ],
              },
              {
                type: "body",
                parameters: [
                  { type: "text", text: _clientName },
                  { type: "text", text: _rcpt },
                  { type: "text", text: _invoiceNo },
                  { type: "text", text: _paid },
                  { type: "text", text: _remaining },
                  { type: "text", text: _method },
                  { type: "text", text: _txnId },
                  { type: "text", text: _payDate },
                ],
              },
            ],
            sentBy: req.user?._id,
            branch: req.user?.branch,
            automationType: "auto_payment_confirmation",
            metadata: {
              clientName: _clientName,
              receiptNumber: _rcpt,
              invoiceNo: _invoiceNo,
              paidAmount: _paid,
              remainingAmount: _remaining,
              paymentMethod: _method,
              txnId: _txnId,
              paymentDate: _payDate,
            },
          });
        } catch (e) {
          console.error("[WA Auto] payment_confirmation failed:", e.message);
        }
      })();
    }

    res.json({ success: true, data: payment });
  }),
);

router.get(
  "/",
  authorize("chairman", "admin", "manager", "client"),
  asyncHandler(async (req, res) => {
    const { client, limit = 100, branch, startDate, endDate } = req.query;
    const q = {};

    const userRole = String(req.user.role || "")
      .trim()
      .toLowerCase();

    if (
      userRole === "admin" ||
      userRole === "branch_admin" ||
      userRole === "manager"
    ) {
      const Branch = require("../models/Branch");
      const userBranch = await Branch.findOne({ admin: req.user._id });
      if (userBranch) {
        const Client = require("../models/Client");
        const branchClients = await Client.find({
          branch: userBranch._id,
          isDeleted: false,
        }).select("_id");
        q.client = { $in: branchClients.map((c) => c._id) };
      }
    } else if (userRole === "chairman") {
      if (branch) {
        const Client = require("../models/Client");
        const branchClients = await Client.find({
          branch,
          isDeleted: false,
        }).select("_id");
        q.client = { $in: branchClients.map((c) => c._id) };
      }
    } else if (userRole === "client") {
      q.client = req.user._id;
    }

    if (client && userRole !== "client") q.client = client;

    if (startDate || endDate) {
      q.date = {};
      if (startDate) {
        const s = new Date(startDate);
        if (!isNaN(s.getTime())) q.date.$gte = s;
      }
      if (endDate) {
        const e = new Date(endDate);
        if (!isNaN(e.getTime())) {
          e.setHours(23, 59, 59, 999);
          q.date.$lte = e;
        }
      }

      if (Object.keys(q.date).length === 0) delete q.date;
    }

    const payments = await Payment.find(q)
      .sort({ date: -1 })
      .limit(Number(limit))
      .populate({
        path: "client",
        select: "name displayName address phone email gstin branch",
        populate: { path: "branch", select: "name code" },
      })
      .populate({
        path: "booking",
        select: "bookingNumber title functionDetails pricing branch bookingBranch",
        populate: [
          { path: "bookingBranch", select: "name code" },
          { path: "branch", select: "name code" },
        ],
      })
      .populate("bookings", "bookingNumber title functionDetails pricing")
      .populate({
        path: "allocations.booking",
        select: "bookingNumber title functionDetails pricing branch bookingBranch",
        populate: [
          { path: "bookingBranch", select: "name code" },
          { path: "branch", select: "name code" },
        ],
      })
      .populate("branch", "name code")
      .populate("invoice");
    res.json(payments);
  }),
);

router.get(
  "/client/:id/bookings",
  authorize("chairman", "admin", "manager"),
  asyncHandler(async (req, res) => {
    const clientId = req.params.id;
    const bookings = await Booking.find({
      client: clientId,
      isDeleted: { $ne: true },
    }).sort({ date: -1 });
    res.json(bookings);
  }),
);

router.put(
  "/:id",
  authorize("chairman", "admin", "manager"),
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    const updates = req.body;
    const payment = await Payment.findById(id);
    if (!payment) return res.status(404).json({ message: "Payment not found" });

    // Guard: total allocation amounts must not exceed payment amount
    if (updates.allocations && updates.allocations.length > 0) {
      const effectiveAmount = Number(updates.amount ?? payment.amount ?? 0);
      const totalAllocRequested = updates.allocations.reduce(
        (s, a) => s + Number(a.amount || 0),
        0,
      );
      if (totalAllocRequested > effectiveAmount + 0.01) {
        return res.status(400).json({
          success: false,
          message: `Total allocation amount ₹${totalAllocRequested} cannot exceed payment amount ₹${effectiveAmount}. Each booking's amount must not add up to more than what was actually received.`,
        });
      }
    }

    const prevAmount = payment.amount;
    const prevBooking = payment.booking ? String(payment.booking) : null;
    const prevBookings = Array.isArray(payment.bookings)
      ? payment.bookings.map((x) => String(x))
      : [];

    const prevAllocations = Array.isArray(payment.allocations)
      ? payment.allocations.map((a) => ({
          booking: String(a.booking),
          amount: Number(a.amount || 0),
          applied: Number(a.appliedAmount || 0),
          advanced: Number(a.advancedAmount || 0),
        }))
      : [];
    const prevInvoice = payment.invoice ? String(payment.invoice) : null;

    Object.assign(payment, updates);
    await payment.save();

    try {
      if (prevAllocations && prevAllocations.length > 0) {
        for (const a of prevAllocations) {
          try {
            const bPrev = await Booking.findById(a.booking);
            if (bPrev && bPrev.pricing) {
              const appliedAmount = Number(a.applied || a.appliedAmount || 0);
              bPrev.pricing.totalReceived = Math.max(
                0,
                (bPrev.pricing.totalReceived || 0) - appliedAmount,
              );
              bPrev.pricing.remainingAmount = Math.max(
                0,
                (bPrev.pricing.totalAmount || 0) -
                  (bPrev.pricing.totalReceived || 0),
              );
              bPrev.pricing.advanceAmount = Math.max(
                0,
                (bPrev.pricing.advanceAmount || 0) -
                  Number(a.advanced || a.advancedAmount || 0),
              );
              await bPrev.save();
            }
          } catch (e) {
            console.error(
              "Failed to revert previous allocation for booking",
              a.booking,
              e,
            );
          }
        }
      } else if (prevBooking) {
        const bPrev = await Booking.findById(prevBooking);
        if (bPrev && bPrev.pricing) {
          bPrev.pricing.totalReceived = Math.max(
            0,
            (bPrev.pricing.totalReceived || 0) - Number(prevAmount || 0),
          );
          bPrev.pricing.remainingAmount = Math.max(
            0,
            (bPrev.pricing.totalAmount || 0) -
              (bPrev.pricing.totalReceived || 0),
          );
          bPrev.pricing.advanceAmount = Math.max(
            0,
            (bPrev.pricing.advanceAmount || 0) - Number(prevAmount || 0),
          );
          await bPrev.save();
        }
      }

      if (payment.allocations && payment.allocations.length > 0) {
        for (const a of payment.allocations) {
          try {
            const bId = a.booking || a;
            const b = await Booking.findById(bId);

            const requested = Number(a.amount || 0);
            let applied = Number(a.appliedAmount || a.applied || 0);
            let advanced = Number(a.advancedAmount || a.advanced || 0);

            if (!applied && !advanced && b && b.pricing) {
              const bookingTotal = b.pricing.totalAmount || 0;
              const currentTotalReceived = b.pricing.totalReceived || 0;
              const currentRemaining = Math.max(
                0,
                bookingTotal - currentTotalReceived,
              );
              applied = Math.min(requested, currentRemaining);
              advanced = Math.max(0, requested - applied);
            }

            if (b && b.pricing) {
              b.pricing.totalReceived = Math.max(
                0,
                (b.pricing.totalReceived || 0) + applied,
              );
              b.pricing.remainingAmount = Math.max(
                0,
                (b.pricing.totalAmount || 0) - (b.pricing.totalReceived || 0),
              );
              b.pricing.advanceAmount =
                (b.pricing.advanceAmount || 0) + advanced;
              if (b.pricing.remainingAmount === 0)
                b.paymentStatus = "completed";
              else if (b.pricing.totalReceived > 0) b.paymentStatus = "partial";
              else b.paymentStatus = "pending";
              await b.save();
            }
          } catch (e) {
            console.error(
              "Failed to apply allocation to booking after payment update",
              e,
            );
          }
        }
      } else if (payment.bookings && payment.bookings.length > 0) {
        const share = Number(payment.amount || 0) / payment.bookings.length;
        for (const bId of payment.bookings) {
          try {
            const b = await Booking.findById(bId);
            if (b && b.pricing) {
              const bookingTotal = b.pricing.totalAmount || 0;
              const currentTotalReceived = b.pricing.totalReceived || 0;
              const currentRemaining = Math.max(
                0,
                bookingTotal - currentTotalReceived,
              );
              const applied = Math.min(share, currentRemaining);
              const advanced = Math.max(0, share - applied);
              b.pricing.totalReceived = currentTotalReceived + applied;
              b.pricing.remainingAmount = Math.max(
                0,
                bookingTotal - b.pricing.totalReceived,
              );
              b.pricing.advanceAmount =
                (b.pricing.advanceAmount || 0) + advanced;
              if (b.pricing.remainingAmount === 0)
                b.paymentStatus = "completed";
              else if (b.pricing.totalReceived > 0) b.paymentStatus = "partial";
              else b.paymentStatus = "pending";
              await b.save();
            }
          } catch (e) {
            console.error(
              "Failed to apply equal-split allocation to booking",
              bId,
              e,
            );
          }
        }
      } else if (payment.booking) {
        const b = await Booking.findById(payment.booking);
        if (b && b.pricing) {
          const bookingTotal = b.pricing.totalAmount || 0;
          const currentTotalReceived = b.pricing.totalReceived || 0;
          const currentRemaining = Math.max(
            0,
            bookingTotal - currentTotalReceived,
          );
          const requested = Number(payment.amount || 0);
          const applied = Math.min(requested, currentRemaining);
          const advanced = Math.max(0, requested - applied);
          b.pricing.totalReceived = currentTotalReceived + applied;
          b.pricing.remainingAmount = Math.max(
            0,
            bookingTotal - b.pricing.totalReceived,
          );
          b.pricing.advanceAmount = (b.pricing.advanceAmount || 0) + advanced;
          if (b.pricing.remainingAmount === 0) b.paymentStatus = "completed";
          else if (b.pricing.totalReceived > 0) b.paymentStatus = "partial";
          else b.paymentStatus = "pending";
          await b.save();
        }
      }
    } catch (e) {
      console.error("Failed to reconcile booking after payment update", e);
    }

    if (prevInvoice || payment.invoice) {
      try {
        const Invoice = require("../models/Invoice");
        if (prevInvoice) {
          const invPrev = await Invoice.findById(prevInvoice);
          if (invPrev && invPrev.pricing) {
            invPrev.pricing.advancePaid = Math.max(
              0,
              (invPrev.pricing.advancePaid || 0) - Number(prevAmount || 0),
            );
            invPrev.pricing.remainingAmount = Math.max(
              0,
              (invPrev.pricing.remainingAmount ||
                invPrev.pricing.finalAmount ||
                0) + Number(prevAmount || 0),
            );
            invPrev.status =
              invPrev.pricing.remainingAmount === 0 ? "paid" : invPrev.status;
            await invPrev.save();
          }
        }
        if (payment.invoice) {
          const inv = await Invoice.findById(payment.invoice);
          if (inv && inv.pricing) {
            inv.pricing.advancePaid =
              (inv.pricing.advancePaid || 0) + Number(payment.amount || 0);
            inv.pricing.remainingAmount = Math.max(
              0,
              (inv.pricing.remainingAmount || inv.pricing.finalAmount || 0) -
                Number(payment.amount || 0),
            );
            if (inv.pricing.remainingAmount === 0) inv.status = "paid";
            await inv.save();
          }
        }
      } catch (e) {
        console.error("Failed to reconcile invoice after payment update", e);
      }
    }

    await payment.populate([
      {
        path: "client",
        select: "name displayName address phone email gstin branch",
        populate: { path: "branch", select: "name code" },
      },
      {
        path: "booking",
        select: "bookingNumber title functionDetails pricing branch bookingBranch",
        populate: [
          { path: "bookingBranch", select: "name code" },
          { path: "branch", select: "name code" },
        ],
      },
      {
        path: "bookings",
        select: "bookingNumber title functionDetails pricing",
      },
      {
        path: "allocations.booking",
        select: "bookingNumber title functionDetails pricing branch bookingBranch",
        populate: [
          { path: "bookingBranch", select: "name code" },
          { path: "branch", select: "name code" },
        ],
      },
      { path: "invoice" },
    ]);

    res.json(payment);
  }),
);

router.delete(
  "/:id",
  authorize("chairman", "admin"),
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    const payment = await Payment.findById(id);
    if (!payment) return res.status(404).json({ message: "Payment not found" });

    try {
      if (payment.allocations && payment.allocations.length > 0) {
        for (const a of payment.allocations) {
          try {
            const b = await Booking.findById(a.booking || a);
            if (b && b.pricing) {
              const applied = Number(a.appliedAmount || a.applied || 0);
              const advanced = Number(a.advancedAmount || a.advanced || 0);
              b.pricing.totalReceived = Math.max(
                0,
                (b.pricing.totalReceived || 0) - applied,
              );
              b.pricing.remainingAmount = Math.max(
                0,
                (b.pricing.totalAmount || 0) - (b.pricing.totalReceived || 0),
              );
              b.pricing.advanceAmount = Math.max(
                0,
                (b.pricing.advanceAmount || 0) - advanced,
              );
              if (b.pricing.remainingAmount === 0)
                b.paymentStatus = "completed";
              else if (b.pricing.totalReceived > 0) b.paymentStatus = "partial";
              else b.paymentStatus = "pending";
              await b.save();
            }
          } catch (e) {
            console.error(
              "Failed to revert allocation during payment deletion for booking",
              a.booking,
              e,
            );
          }
        }
      } else if (payment.bookings && payment.bookings.length > 0) {
        const share = Number(payment.amount || 0) / payment.bookings.length;
        for (const bId of payment.bookings) {
          try {
            const b = await Booking.findById(bId);
            if (b && b.pricing) {
              b.pricing.totalReceived = Math.max(
                0,
                (b.pricing.totalReceived || 0) - share,
              );
              b.pricing.remainingAmount = Math.max(
                0,
                (b.pricing.totalAmount || 0) - (b.pricing.totalReceived || 0),
              );
              b.pricing.advanceAmount = Math.max(
                0,
                (b.pricing.advanceAmount || 0) - share,
              );
              if (b.pricing.remainingAmount === 0)
                b.paymentStatus = "completed";
              else if (b.pricing.totalReceived > 0) b.paymentStatus = "partial";
              else b.paymentStatus = "pending";
              await b.save();
            }
          } catch (e) {
            console.error(
              "Failed to revert equal-split allocation during deletion for booking",
              bId,
              e,
            );
          }
        }
      } else if (payment.booking) {
        const b = await Booking.findById(payment.booking);
        if (b && b.pricing) {
          if (payment.allocations && payment.allocations.length === 1) {
            const a = payment.allocations[0];
            const applied = Number(a.appliedAmount || a.applied || 0);
            const advanced = Number(a.advancedAmount || a.advanced || 0);
            b.pricing.totalReceived = Math.max(
              0,
              (b.pricing.totalReceived || 0) - applied,
            );
            b.pricing.remainingAmount = Math.max(
              0,
              (b.pricing.totalAmount || 0) - (b.pricing.totalReceived || 0),
            );
            b.pricing.advanceAmount = Math.max(
              0,
              (b.pricing.advanceAmount || 0) - advanced,
            );
          } else {
            b.pricing.totalReceived = Math.max(
              0,
              (b.pricing.totalReceived || 0) - Number(payment.amount || 0),
            );
            b.pricing.remainingAmount = Math.max(
              0,
              (b.pricing.totalAmount || 0) - (b.pricing.totalReceived || 0),
            );
            b.pricing.advanceAmount = Math.max(
              0,
              (b.pricing.advanceAmount || 0) - Number(payment.amount || 0),
            );
          }

          if (b.pricing.remainingAmount === 0) b.paymentStatus = "completed";
          else if (b.pricing.totalReceived > 0) b.paymentStatus = "partial";
          else b.paymentStatus = "pending";
          await b.save();
        }
      }
    } catch (e) {
      console.error(
        "Failed to revert linked booking/invoice during payment deletion",
        e,
      );
    }

    // Release the receipt number back so the next create reuses it
    try {
      const rcpMatch = String(payment.receiptNumber || "").match(
        /^RCP\/AMP\/(\d{4}-\d{4})\/(\d+)$/,
      );
      if (rcpMatch) {
        const financialYear = rcpMatch[1];
        const deletedSeq = parseInt(rcpMatch[2], 10);
        const counterKey = `rcp_counter_${financialYear}`;

        const counter = await Counter.findOneAndUpdate(
          { _id: counterKey },
          { $addToSet: { deletedNumbers: deletedSeq } },
          { upsert: true, new: true },
        );

        if (counter) {
          const deletedSet = new Set(counter.deletedNumbers || []);
          let cur = counter.seq;
          const toRemove = [];
          while (cur > 0 && deletedSet.has(cur)) {
            toRemove.push(cur);
            deletedSet.delete(cur);
            cur--;
          }
          if (toRemove.length > 0) {
            await Counter.findOneAndUpdate(
              { _id: counterKey },
              { $set: { seq: cur }, $pullAll: { deletedNumbers: toRemove } },
            );
          }
        }
      }
    } catch (e) {
      console.warn("Failed to release receipt number:", e && e.message);
    }

    await payment.deleteOne();
    res.json({ success: true });
  }),
);

module.exports = router;

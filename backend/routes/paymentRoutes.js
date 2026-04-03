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
    if (!userBranch || !paymentClientBranch || paymentClientBranch !== String(userBranch._id)) {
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
      decoded = jwt.verify(String(token), process.env.JWT_SECRET);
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
      .populate("client", "name displayName address phone email gstin")
      .populate("booking", "bookingNumber title functionDetails pricing")
      .populate("bookings", "bookingNumber title functionDetails pricing")
      .populate(
        "allocations.booking",
        "bookingNumber title functionDetails pricing",
      )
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

// All routes require authentication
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
      { expiresIn: process.env.PAYMENT_PDF_TOKEN_EXPIRES_IN || "30d" },
    );

    const frontendBase = process.env.FRONTEND_PUBLIC_URL || "https://abeerobserver.in";
    const publicUrl = `${frontendBase}/public/receive-payment-pdf/${payment._id}?token=${token}`;

    return res.status(200).json({
      success: true,
      data: {
        paymentId: payment._id,
        receiptNumber: payment.receiptNumber,
        publicUrl,
        token,
        expiresIn: process.env.PAYMENT_PDF_TOKEN_EXPIRES_IN || "30d",
      },
    });
  }),
);

// Create a payment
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

    // If using advance, deduct from client's advance balance first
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

    // Allocate receipt number: RCP/AMP/{financialYear}/000X
    let receiptNumber;
    try {
      const financialYear = computeFinancialYear(date || new Date());
      const counterKey = `rcp_counter_${financialYear}`;

      // Check for deleted numbers to reuse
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
      advanceCredit: 0, // Will be updated below if there's excess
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

        // Track total amount actually applied to bookings (only the portion that
        // reduced the booking remainingAmount). Any per-booking leftover will be
        // treated as advance for that booking.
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

              // Update cumulative received amount
              b.pricing.totalReceived = currentTotalReceived + applied;
              // Calculate remaining amount based on cumulative received
              b.pricing.remainingAmount = Math.max(
                0,
                bookingTotal - b.pricing.totalReceived,
              );
              // Track overpayment separately
              b.pricing.advanceAmount =
                (b.pricing.advanceAmount || 0) + advanced;
              // Update payment status based on whether remaining balance exists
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
              // Booking not found: treat entire requested as advanced (client credit)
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

        // Save back enriched allocations (with applied/advanced breakdown)
        payment.allocations = updatedAllocations;
        await payment.save();

        // Any remainder not applied to bookings should be credited to client advance
        const excessAmount =
          Number(amount || 0) -
          totalAppliedToBills -
          (updatedAllocations.reduce(
            (s, a) => s + (a.advancedAmount || 0),
            0,
          ) || 0);
        // Note: above formula should normally be zero because advancedAmount in allocations
        // already accounts for per-booking leftovers. Still, handle any unexpected remainder.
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
          // Update payment with advance credit amount
          payment.advanceCredit = totalAdvanced;
          await payment.save();
        }
      } else if (booking) {
        // legacy single booking behavior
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

          // Update cumulative received amount
          b.pricing.totalReceived = currentTotalReceived + applied;
          // Calculate remaining amount based on cumulative received
          b.pricing.remainingAmount = Math.max(
            0,
            bookingTotal - b.pricing.totalReceived,
          );
          // Track overpayment separately
          b.pricing.advanceAmount = (b.pricing.advanceAmount || 0) + advanced;
          if (b.pricing.remainingAmount === 0) b.paymentStatus = "completed";
          else if (b.pricing.totalReceived > 0) b.paymentStatus = "partial";
          else b.paymentStatus = "pending";
          await b.save();

          // Persist allocation breakdown on the payment for correct future reverts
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
        // Payment with no booking - entire amount goes to client advance
        if (client) {
          advanceCreditAmount = Number(amount || 0);
          const Client = require("../models/Client");
          const clientDoc = await Client.findById(client);
          if (clientDoc) {
            clientDoc.advanceBalance =
              (clientDoc.advanceBalance || 0) + Number(amount || 0);
            await clientDoc.save();
          }
          // Update payment with advance credit amount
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
      { path: "client", select: "name displayName address phone email gstin" },
      { path: "booking", select: "bookingNumber title functionDetails pricing" },
      { path: "bookings", select: "bookingNumber title functionDetails pricing" },
      {
        path: "allocations.booking",
        select: "bookingNumber title functionDetails pricing",
      },
      { path: "invoice" },
    ]);

    res.json({ success: true, data: payment });
  }),
);

// List payments (optionally filter by client)
router.get(
  "/",
  authorize("chairman", "admin", "manager", "client"),
  asyncHandler(async (req, res) => {
    const { client, limit = 100, branch, startDate, endDate } = req.query;
    const q = {};

    // RBAC: Role-based filtering
    const userRole = String(req.user.role || "")
      .trim()
      .toLowerCase();

    // Branch Admin: Only payments for clients in their branch
    if (
      userRole === "admin" ||
      userRole === "branch_admin" ||
      userRole === "manager"
    ) {
      const Branch = require("../models/Branch");
      const userBranch = await Branch.findOne({ admin: req.user._id });
      if (userBranch) {
        // Need to find clients in this branch and filter payments
        const Client = require("../models/Client");
        const branchClients = await Client.find({
          branch: userBranch._id,
          isDeleted: false,
        }).select("_id");
        q.client = { $in: branchClients.map((c) => c._id) };
      }
    } else if (userRole === "chairman") {
      // Chairman can filter by branch or client
      if (branch) {
        const Client = require("../models/Client");
        const branchClients = await Client.find({
          branch,
          isDeleted: false,
        }).select("_id");
        q.client = { $in: branchClients.map((c) => c._id) };
      }
    } else if (userRole === "client") {
      // Client can only view their own payments
      q.client = req.user._id;
    }

    if (client && userRole !== "client") q.client = client;

    // Date range filtering for payments
    if (startDate || endDate) {
      q.date = {};
      if (startDate) {
        const s = new Date(startDate);
        if (!isNaN(s.getTime())) q.date.$gte = s;
      }
      if (endDate) {
        const e = new Date(endDate);
        if (!isNaN(e.getTime())) {
          // include entire day for endDate
          e.setHours(23, 59, 59, 999);
          q.date.$lte = e;
        }
      }
      // remove empty date if both conversions failed
      if (Object.keys(q.date).length === 0) delete q.date;
    }

    const payments = await Payment.find(q)
      .sort({ date: -1 })
      .limit(Number(limit))
      .populate("client", "name displayName address phone email gstin")
      .populate("booking", "bookingNumber title functionDetails pricing")
      .populate("bookings", "bookingNumber title functionDetails pricing")
      .populate(
        "allocations.booking",
        "bookingNumber title functionDetails pricing",
      )
      .populate("invoice");
    res.json(payments);
  }),
);

// Helper: list bookings for a client (convenience endpoint)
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

// Update a payment
router.put(
  "/:id",
  authorize("chairman", "admin", "manager"),
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    const updates = req.body;
    const payment = await Payment.findById(id);
    if (!payment) return res.status(404).json({ message: "Payment not found" });

    // store previous values to adjust booking/invoice if needed
    const prevAmount = payment.amount;
    const prevBooking = payment.booking ? String(payment.booking) : null;
    const prevBookings = Array.isArray(payment.bookings)
      ? payment.bookings.map((x) => String(x))
      : [];
    // previous allocations include applied/advanced breakdown when available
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

    // If booking changed or amount changed, try to reconcile booking pricing
    try {
      // if payment previously allocated to multiple bookings, revert each allocation first
      if (prevAllocations && prevAllocations.length > 0) {
        for (const a of prevAllocations) {
          try {
            const bPrev = await Booking.findById(a.booking);
            if (bPrev && bPrev.pricing) {
              // revert only what was applied to bill and what was recorded as advanced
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
        // legacy single booking revert
        const bPrev = await Booking.findById(prevBooking);
        if (bPrev && bPrev.pricing) {
          // revert: reduce total received and recalculate remaining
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

      // Now apply allocations from the updated payment (if any)
      if (payment.allocations && payment.allocations.length > 0) {
        for (const a of payment.allocations) {
          try {
            const bId = a.booking || a;
            const b = await Booking.findById(bId);
            // use applied/advanced if provided, otherwise compute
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
        // if bookings array provided without explicit allocations, split equally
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

    // If invoice linked, update invoice pricing by recalculating paymentHistory roughly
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
      { path: "client", select: "name displayName address phone email gstin" },
      { path: "booking", select: "bookingNumber title functionDetails pricing" },
      { path: "bookings", select: "bookingNumber title functionDetails pricing" },
      {
        path: "allocations.booking",
        select: "bookingNumber title functionDetails pricing",
      },
      { path: "invoice" },
    ]);

    res.json(payment);
  }),
);

// Delete a payment
router.delete(
  "/:id",
  authorize("chairman", "admin"),
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    const payment = await Payment.findById(id);
    if (!payment) return res.status(404).json({ message: "Payment not found" });

    // Before deleting, revert booking/invoice pricing
    try {
      // If payment had allocations, revert each allocation on the booking
      if (payment.allocations && payment.allocations.length > 0) {
        for (const a of payment.allocations) {
          try {
            const b = await Booking.findById(a.booking || a);
            if (b && b.pricing) {
              // revert applied amount and advanced amount separately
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
        // split amount equally across bookings when allocations absent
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
          // If allocation breakdown exists, revert that; otherwise revert legacy whole amount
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
          // adjust paymentStatus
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

    await payment.deleteOne();
    res.json({ success: true });
  }),
);

module.exports = router;

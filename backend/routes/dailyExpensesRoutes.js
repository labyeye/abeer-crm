const express = require("express");
const router = express.Router();
const { protect, authorize } = require("../middleware/auth");
const Counter = require("../models/Counter");
const DailyExpense = require("../models/DailyExpense");
const DailyExpensePurpose = require("../models/DailyExpensePurpose");
const Staff = require("../models/Staff");
const FixedExpense = require("../models/FixedExpense");

// Attach staff photos to the user who paid, when a staff profile exists.
// Photos are large base64 strings, so each one is sent once, keyed by user id,
// instead of being repeated on every expense row.
async function payerPhotos(userIds) {
  const staff = await Staff.find({ user: { $in: userIds.filter(Boolean) } }).select("user avatarUrl").lean();
  return Object.fromEntries(
    staff.filter((person) => person.avatarUrl).map((person) => [String(person.user), person.avatarUrl]),
  );
}

const { updateBranchStats } = require("../utils/branchUtils");

function computeFinancialYear(date) {
  const value = date ? new Date(date) : new Date();
  const year = value.getFullYear();
  const month = value.getMonth() + 1;

  if (month >= 4) {
    return `${year}-${year + 1}`;
  }

  return `${year - 1}-${year}`;
}


// Validation problems (missing UPI/bank reference, bad amount...) are the
// user's to fix: answer 400 with the reason instead of a bare "Server Error".
const sendError = (res, error) => {
  if (error && error.name === "ValidationError") {
    const message = Object.values(error.errors || {}).map((e) => e.message).join("; ");
    return res.status(400).json({ success: false, message: message || "Invalid expense details" });
  }
  if (error && error.name === "CastError") {
    return res.status(400).json({ success: false, message: `Invalid value for ${error.path}` });
  }
  return res.status(500).json({ success: false, message: "Server Error" });
};

router.get(
  "/",
  protect,
  authorize([
    "chairman",
    "company_admin",
    "branch_head",
    "branch_staff",
    "client",
  ]),
  async (req, res) => {
    try {
      const query = {};
      const userRole = String(req.user.role || "")
        .trim()
        .toLowerCase();

      if (userRole === "client") {
        query.client = req.user._id;
      } else if (userRole !== "chairman") {
        if (req.user.branchId) query.branch = req.user.branchId;
      } else if (req.query.branch) {
        query.branch = req.query.branch;
      }
      const { startDate, endDate, client } = req.query || {};
      if (startDate && endDate) {
        query.date = { $gte: new Date(startDate), $lte: new Date(endDate) };
      }

      if (client) {
        query.client = client;
      }

      // ?photos=only: just the payer photos for this list, loaded after the rows.
      if (req.query.photos === "only") {
        const userIds = await DailyExpense.distinct("paidBy", query);
        return res.status(200).json({ success: true, photos: await payerPhotos(userIds) });
      }

      const expenses = await DailyExpense.find(query)
        .populate("paidBy", "name")
        .populate("client", "name email phone")
        .populate("branch", "name code")
        .sort({ date: -1 })
        .lean();

      res.status(200).json({ success: true, data: expenses });
    } catch (error) {
      console.error("Daily expenses fetch error:", error);
      res.status(500).json({ success: false, message: "Server Error" });
    }
  },
);

router.get(
  "/summary/fixed",
  protect,
  authorize(["chairman", "company_admin", "branch_head", "branch_staff"]),
  async (req, res) => {
    try {
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      const query = { isActive: true, startDate: { $lt: next },
        $or: [{ endDate: { $exists: false } }, { endDate: null }, { endDate: { $gte: start } }] };
      if (String(req.user.role).toLowerCase() !== "chairman") {
        const branch = req.user.branchId || req.user.branch;
        if (!branch) return res.status(400).json({ success: false, message: "Branch unavailable" });
        query.branch = branch;
      }
      const items = await FixedExpense.find(query).lean();
      let total = 0;
      let paid = 0;
      for (const item of items) {
        const first = new Date(item.startDate);
        const months = (now.getFullYear() - first.getFullYear()) * 12 + now.getMonth() - first.getMonth();
        const due = item.recurrence === "one-time" ? months === 0
          : item.recurrence === "yearly" ? months >= 0 && months % 12 === 0 : months >= 0;
        if (!due) continue;
        const amount = Number(item.amount) || 0;
        total += amount;
        const payment = (item.payments || []).find(p => {
          if (!p.month || !p.paid) return false;
          const month = new Date(p.month);
          return month.getUTCFullYear() === now.getUTCFullYear() && month.getUTCMonth() === now.getUTCMonth();
        });
        if (payment) paid += Number(payment.amount) || amount;
      }
      res.json({ success: true, data: { total, paid } });
    } catch (error) {
      res.status(500).json({ success: false, message: "Failed to load fixed expense summary" });
    }
  }
);

router.get(
  "/purposes",
  protect,
  authorize(["chairman", "company_admin", "branch_head", "branch_staff"]),
  async (req, res) => {
    try {
      const purposes = await DailyExpensePurpose.find({}).sort({ name: 1 });
      res.status(200).json({ success: true, data: purposes });
    } catch (error) {
      console.error("Failed to fetch daily expense purposes", error);
      res.status(500).json({ success: false, message: "Server Error" });
    }
  },
);

router.post(
  "/purposes",
  protect,
  authorize(["chairman", "company_admin", "branch_head", "branch_staff"]),
  async (req, res) => {
    try {
      const { name } = req.body;
      if (!name || !String(name).trim()) {
        return res
          .status(400)
          .json({ success: false, message: "Purpose name is required" });
      }

      const existing = await DailyExpensePurpose.findOne({
        name: String(name).trim(),
      });
      if (existing) {
        return res
          .status(409)
          .json({ success: false, message: "Purpose already exists" });
      }

      const created = await DailyExpensePurpose.create({
        name: String(name).trim(),
        createdBy: req.user._id,
      });
      res.status(201).json({ success: true, data: created });
    } catch (error) {
      console.error("Failed to create daily expense purpose", error);
      res.status(500).json({ success: false, message: "Server Error" });
    }
  },
);

router.put(
  "/purposes/:id",
  protect,
  authorize(["chairman", "company_admin", "branch_head", "branch_staff"]),
  async (req, res) => {
    try {
      const { id } = req.params;
      const { name } = req.body;
      if (!name || !String(name).trim()) {
        return res
          .status(400)
          .json({ success: false, message: "Purpose name is required" });
      }

      const existing = await DailyExpensePurpose.findOne({
        name: String(name).trim(),
        _id: { $ne: id },
      });
      if (existing) {
        return res.status(409).json({
          success: false,
          message: "Purpose with this name already exists",
        });
      }

      const updated = await DailyExpensePurpose.findByIdAndUpdate(
        id,
        { name: String(name).trim() },
        { new: true },
      );
      if (!updated)
        return res
          .status(404)
          .json({ success: false, message: "Purpose not found" });

      res.status(200).json({ success: true, data: updated });
    } catch (error) {
      console.error("Failed to update daily expense purpose", error);
      res.status(500).json({ success: false, message: "Server Error" });
    }
  },
);

router.post(
  "/",
  protect,
  authorize(["chairman", "company_admin", "branch_head", "branch_staff"]),
  async (req, res) => {
    try {
      const {
        date,
        purpose,
        amount,
        paidBy,
        notes,
        branch,
        client,
        paymentMethod,
        transactionId,
        chequeNumber,
      } = req.body;

      if (!purpose || !amount) {
        return res
          .status(400)
          .json({ success: false, message: "Purpose and amount are required" });
      }

      let expenseBranch = null;
      if (req.user && req.user.role === "chairman") {
        expenseBranch = branch || null;
      } else {
        expenseBranch = req.user.branchId || null;
      }

      let voucherNumber;
      try {
        const financialYear = computeFinancialYear(date || new Date());
        const counterKey = `pv_counter_${financialYear}`;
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
        voucherNumber = `PV/AMP/${financialYear}/${padded}`;
      } catch (err) {
        console.warn(
          "Failed to allocate voucher number, falling back to timestamp",
          err && err.message,
        );
        const financialYear = computeFinancialYear(date || new Date());
        voucherNumber = `PV/AMP/${financialYear}/${Date.now()}`;
      }

      const created = await DailyExpense.create({
        voucherNumber,
        date: date || new Date(),
        purpose,
        amount: Number(amount),
        notes: notes || "",
        paidBy: paidBy || req.user._id,
        client: client || null,
        branch: expenseBranch,
        paymentMethod: paymentMethod || "cash",
        transactionId,
        chequeNumber,
        createdBy: req.user._id,
      });

      const populated = await DailyExpense.findById(created._id)
        .populate("paidBy", "name")
        .populate("client", "name email phone whatsapp")
        .populate("branch", "name code");

      try {
        if (expenseBranch) await updateBranchStats(expenseBranch);
      } catch (err) {
        console.error(
          "Failed to update branch stats after creating expense",
          err,
        );
      }

      // Auto-send expense_confirmation WhatsApp to professional client (fire-and-forget)
      const _expPhone = populated.client?.whatsapp || populated.client?.phone;
      if (_expPhone) {
        (async () => {
          try {
            const {
              generateExpensePdfBuffer,
            } = require("../utils/expensePdfGenerator");
            const _expWA = require("../services/whatsappService");
            const _pdf = await generateExpensePdfBuffer(populated);
            const _vn =
              populated.voucherNumber ||
              String(populated._id).slice(-8).toUpperCase();
            const _mediaId = await _expWA.uploadMedia(
              _pdf,
              "application/pdf",
              `Payout-${_vn}.pdf`,
            );
            const _name = populated.client?.name || "";
            const _purpose = populated.purpose || "";
            const _amount = `₹${(populated.amount || 0).toLocaleString("en-IN")}`;
            const _date = populated.date
              ? new Date(populated.date).toLocaleDateString("en-IN", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })
              : new Date().toLocaleDateString("en-IN");
            const _method = (populated.paymentMethod || "cash")
              .replace(/_/g, " ")
              .replace(/\b\w/g, (c) => c.toUpperCase());
            const _txnId =
              populated.transactionId || populated.chequeNumber || "-";
            // expense_confirmation has PDF header — 6 body vars: name, purpose, amount, date, method, txnId
            await _expWA.sendTemplate({
              to: _expPhone,
              recipientName: _name,
              recipientType: "client",
              entityType: "expense",
              entityId: String(populated._id),
              templateName: "expense_confirmation",
              components: [
                {
                  type: "header",
                  parameters: [
                    {
                      type: "document",
                      document: { id: _mediaId, filename: `Payout-${_vn}.pdf` },
                    },
                  ],
                },
                {
                  type: "body",
                  parameters: [
                    { type: "text", text: _name },
                    { type: "text", text: _purpose },
                    { type: "text", text: _amount },
                    { type: "text", text: _date },
                    { type: "text", text: _method },
                    { type: "text", text: _txnId },
                  ],
                },
              ],
              branch: expenseBranch,
              automationType: "auto_expense_confirmation",
              metadata: {
                recipientName: _name,
                purpose: _purpose,
                amount: _amount,
                date: _date,
                paymentMethod: _method,
                txnId: _txnId,
              },
            });
          } catch (e) {
            console.error("[WA Auto] expense_confirmation failed:", e.message);
          }
        })();
      }

      res.status(201).json({ success: true, data: populated });
    } catch (error) {
      console.error("Daily expenses create error:", error);
      sendError(res, error);
    }
  },
);

router.put(
  "/:id",
  protect,
  authorize(["chairman", "company_admin", "branch_head", "branch_staff"]),
  async (req, res) => {
    try {
      const { id } = req.params;
      const updates = req.body;

      const updated = await DailyExpense.findByIdAndUpdate(id, updates, {
        new: true,
      })
        .populate("paidBy", "name")
        .populate("client", "name email phone")
        .populate("branch", "name code");

      try {
        if (updated && updated.branch)
          await updateBranchStats(updated.branch._id || updated.branch);
      } catch (err) {
        console.error(
          "Failed to update branch stats after updating expense",
          err,
        );
      }

      res.status(200).json({ success: true, data: updated });
    } catch (error) {
      console.error("Daily expenses update error:", error);
      sendError(res, error);
    }
  },
);

router.delete(
  "/:id",
  protect,
  authorize(["chairman", "company_admin", "branch_head"]),
  async (req, res) => {
    try {
      const { id } = req.params;

      const expense = await DailyExpense.findById(id);
      const branchId = expense ? expense.branch : null;

      // Release the voucher number back so the next create reuses it
      try {
        const pvMatch = String(expense?.voucherNumber || "").match(
          /^PV\/AMP\/(\d{4}-\d{4})\/(\d+)$/,
        );
        if (pvMatch) {
          const financialYear = pvMatch[1];
          const deletedSeq = parseInt(pvMatch[2], 10);
          const counterKey = `pv_counter_${financialYear}`;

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
        console.warn("Failed to release voucher number:", e && e.message);
      }

      await DailyExpense.findByIdAndDelete(id);

      try {
        if (branchId) await updateBranchStats(branchId);
      } catch (err) {
        console.error(
          "Failed to update branch stats after deleting expense",
          err,
        );
      }

      res.status(200).json({ success: true, message: "Expense deleted" });
    } catch (error) {
      console.error("Daily expenses delete error:", error);
      res.status(500).json({ success: false, message: "Server Error" });
    }
  },
);

router.get(
  "/stats",
  protect,
  authorize(["chairman", "company_admin", "branch_head"]),
  async (req, res) => {
    try {
      const stats = {
        totalExpenses: 1200,
        averagePerDay: 80,
        topPurposes: [
          { purpose: "Tea", amount: 400 },
          { purpose: "Stationery", amount: 300 },
        ],
      };

      res.status(200).json({ success: true, data: stats });
    } catch (error) {
      console.error("Daily expenses stats error:", error);
      res.status(500).json({ success: false, message: "Server Error" });
    }
  },
);

// POST /api/daily-expenses/:id/whatsapp-payout
// Generate payout voucher PDF, upload to WhatsApp Media API, send expense_confirmation template.
const { generateExpensePdfBuffer } = require("../utils/expensePdfGenerator");
const whatsappService = require("../services/whatsappService");
const asyncHandler = require("../utils/asyncHandler");

router.post(
  "/:id/whatsapp-payout",
  protect,
  authorize(["chairman", "company_admin", "branch_head", "admin"]),
  asyncHandler(async (req, res) => {
    const expense = await DailyExpense.findById(req.params.id)
      .populate("client", "name displayName phone whatsapp email address")
      .populate("paidBy", "name")
      .populate("branch", "name");

    if (!expense) {
      return res
        .status(404)
        .json({ success: false, message: "Expense not found" });
    }

    const phone = expense.client?.whatsapp || expense.client?.phone;
    if (!phone) {
      return res.status(400).json({
        success: false,
        message: "Professional client has no phone number",
      });
    }

    const pdfBuffer = await generateExpensePdfBuffer(expense);

    const voucherNumber =
      expense.voucherNumber || String(expense._id).slice(-8).toUpperCase();
    const mediaId = await whatsappService.uploadMedia(
      pdfBuffer,
      "application/pdf",
      `Payout-${voucherNumber}.pdf`,
    );

    const recipientName =
      expense.client?.name || expense.client?.displayName || "";
    const purpose = expense.purpose || "";
    const amount = `₹${(expense.amount || 0).toLocaleString("en-IN")}`;
    const dateStr = expense.date
      ? new Date(expense.date).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : new Date().toLocaleDateString("en-IN");
    const paymentMethod = (expense.paymentMethod || "cash")
      .replace(/_/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
    const txnId = expense.transactionId || expense.chequeNumber || "-";

    const result = await whatsappService.sendTemplate({
      to: phone,
      recipientName,
      recipientType: "client",
      entityType: "expense",
      entityId: String(expense._id),
      templateName: "expense_confirmation",
      components: [
        {
          type: "header",
          parameters: [
            {
              type: "document",
              document: {
                id: mediaId,
                filename: `Payout-${voucherNumber}.pdf`,
              },
            },
          ],
        },
        {
          type: "body",
          parameters: [
            { type: "text", text: recipientName },
            { type: "text", text: purpose },
            { type: "text", text: amount },
            { type: "text", text: dateStr },
            { type: "text", text: paymentMethod },
            { type: "text", text: txnId },
          ],
        },
      ],
      sentBy: req.user?._id,
      branch: req.user?.branch,
      metadata: {
        recipientName,
        purpose,
        amount,
        dateStr,
        paymentMethod,
        txnId,
        voucherNumber,
      },
    });

    return res.status(200).json({ success: result.success, data: result });
  }),
);

module.exports = router;

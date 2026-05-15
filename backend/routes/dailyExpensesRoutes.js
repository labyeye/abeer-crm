const express = require("express");
const router = express.Router();
const { protect, authorize } = require("../middleware/auth");
const Counter = require("../models/Counter");
const DailyExpense = require("../models/DailyExpense");
const DailyExpensePurpose = require("../models/DailyExpensePurpose");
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

      const expenses = await DailyExpense.find(query)
        .populate("paidBy", "name")
        .populate("client", "name email phone")
        .populate("branch", "name code")
        .sort({ date: -1 });

      res.status(200).json({ success: true, data: expenses });
    } catch (error) {
      console.error("Daily expenses fetch error:", error);
      res.status(500).json({ success: false, message: "Server Error" });
    }
  },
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
        .populate("client", "name email phone")
        .populate("branch", "name code");

      
      try {
        if (expenseBranch) await updateBranchStats(expenseBranch);
      } catch (err) {
        console.error(
          "Failed to update branch stats after creating expense",
          err,
        );
      }

      res.status(201).json({ success: true, data: populated });
    } catch (error) {
      console.error("Daily expenses create error:", error);
      res.status(500).json({ success: false, message: "Server Error" });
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
      res.status(500).json({ success: false, message: "Server Error" });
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

module.exports = router;

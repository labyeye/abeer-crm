const Advance = require("../models/Advance");
const Staff = require("../models/Staff");
const asyncHandler = require("../utils/asyncHandler");

const createAdvance = asyncHandler(async (req, res) => {
  const staffId = req.params.staffId || req.body.staff;
  if (!staffId)
    return res
      .status(400)
      .json({ success: false, message: "Staff id required" });

  const staff = await Staff.findById(staffId);
  if (!staff)
    return res.status(404).json({ success: false, message: "Staff not found" });
  const userRole = String(req.user.role || "")
    .trim()
    .toLowerCase();
  if (userRole === "staff") {
    const staffRecord = await Staff.findOne({ user: req.user._id });
    if (!staffRecord || staffRecord._id.toString() !== staffId) {
      return res.status(403).json({
        success: false,
        message: "Access denied: You can only request advance for yourself",
      });
    }
  }
  if (userRole === "client") {
    return res.status(403).json({
      success: false,
      message: "Access denied: Clients cannot create advances",
    });
  }
  if (
    userRole === "admin" ||
    userRole === "branch_admin" ||
    userRole === "manager"
  ) {
    const Branch = require("../models/Branch");
    const userBranch = await Branch.findOne({ admin: req.user._id });
    if (!userBranch || staff.branch.toString() !== userBranch._id.toString()) {
      return res.status(403).json({
        success: false,
        message:
          "Access denied: You can only give advance to staff in your branch",
      });
    }
  }

  /* MODIFIED: Capture target month/year and set status */
  const targetMonth = req.body.targetMonth
    ? Number(req.body.targetMonth)
    : new Date().getMonth() + 1;
  const targetYear = req.body.targetYear
    ? Number(req.body.targetYear)
    : new Date().getFullYear();

  const applyTo = req.body.applyToSalary;
  const createSalary =
    req.body.createSalary === true || req.body.createSalary === "true";

  const status = applyTo && createSalary ? "deducted" : "pending";

  const adv = await Advance.create({
    company: req.user.company || req.user.companyId,
    branch: staff.branch,
    staff: staffId,
    amount,
    remaining: amount,
    notes: req.body.notes || "",
    date: req.body.date ? new Date(req.body.date) : undefined,
    createdBy: req.user.id,

    // New fields
    status,
    targetMonth,
    targetYear,
    history: [
      {
        status,
        updatedBy: req.user.id,
        date: new Date(),
        remarks: "Advance created",
      },
    ],
  });

  let appliedSalary = null;
  if (applyTo && createSalary) {
    const salary = await require("../models/Salary").findOne({
      staff: staffId,
      month: targetMonth,
      year: targetYear,
      isDeleted: false,
    });

    if (salary) {
      const prevAdvance = Number(salary.deductions?.advance || 0);
      const newAdvance = prevAdvance + amount;
      const prevTotal = Number(salary.deductions?.total || 0);
      const newTotal = prevTotal + amount;
      salary.deductions = {
        ...salary.deductions,
        advance: newAdvance,
        total: newTotal,
      };
      salary.netSalary =
        Number(salary.basicSalary || 0) +
        Number(salary.allowances || 0) -
        newTotal +
        Number(salary.performance?.bonus || 0) -
        Number(salary.performance?.penalty || 0);
      try {
        await salary.save();
        appliedSalary = salary;
      } catch (err) {
        console.error("Failed to apply advance to existing salary:", err);
        // We created the advance but failed to update salary.
        // Should we rollback advance? For now just log.
      }
    } else {
      const basic = Number(req.body.basicSalary ?? staff.salary ?? 0);
      const allowances = Number(req.body.allowances ?? 0);
      const totalDeductions = Number(amount);
      const net = basic + allowances - totalDeductions;
      const Salary = require("../models/Salary");
      try {
        appliedSalary = await Salary.create({
          company: req.user.company || req.user.companyId,
          branch: staff.branch,
          staff: staffId,
          month: targetMonth,
          year: targetYear,
          basicSalary: basic,
          allowances,
          deductions: { advance: amount, total: totalDeductions },
          netSalary: net,
          paymentStatus: "partial",
          period: `${new Date(Number(targetYear), Number(targetMonth) - 1).toLocaleString("default", { month: "long" })} ${targetYear}`,
        });
      } catch (err) {
        console.error("Failed to create salary when applying advance:", err);
      }
    }
  }

  if (appliedSalary) {
    adv.salary = appliedSalary._id;
    await adv.save();
  }

  res.status(201).json({ success: true, data: adv, appliedSalary });
});

const listAdvances = asyncHandler(async (req, res) => {
  const staffId = req.params.staffId;
  const query = { isDeleted: false };
  const userRole = String(req.user.role || "")
    .trim()
    .toLowerCase();
  if (userRole === "staff") {
    const staffRecord = await Staff.findOne({ user: req.user._id });
    if (!staffRecord) {
      return res
        .status(403)
        .json({ success: false, message: "Staff record not found" });
    }
    query.staff = staffRecord._id;
  } else if (userRole === "client") {
    const Client = require("../models/Client");
    const clientRecord = await Client.findOne({ email: req.user.email });
    if (!clientRecord) {
      return res
        .status(403)
        .json({ success: false, message: "Client record not found" });
    }
    if (clientRecord.category !== "professional") {
      return res.status(403).json({
        success: false,
        message: "Only professional clients can view advances",
      });
    }
    query.branch = clientRecord.branch;
  } else if (
    userRole === "admin" ||
    userRole === "branch_admin" ||
    userRole === "manager"
  ) {
    const Branch = require("../models/Branch");
    const userBranch = await Branch.findOne({ admin: req.user._id });
    if (!userBranch) {
      return res
        .status(403)
        .json({ success: false, message: "Branch not found" });
    }
    query.branch = userBranch._id;
  } else {
    if (staffId) query.staff = staffId;
    if (req.query.branch) query.branch = req.query.branch;
  }

  const advs = await Advance.find(query)
    .populate("staff", "name designation")
    .sort({ createdAt: -1 })
    .limit(200);
  res.status(200).json({ success: true, count: advs.length, data: advs });
});

const updateAdvance = asyncHandler(async (req, res) => {
  const advId = req.params.id;
  if (!advId)
    return res
      .status(400)
      .json({ success: false, message: "Advance id required" });
  const adv = await Advance.findById(advId);
  if (!adv)
    return res
      .status(404)
      .json({ success: false, message: "Advance not found" });
  const userRole = String(req.user.role || "").toLowerCase();
  if (userRole === "staff") {
    const staffRecord = await Staff.findOne({ user: req.user._id });
    if (!staffRecord || adv.staff.toString() !== staffRecord._id.toString()) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }
  }

  if (req.body.remaining !== undefined)
    adv.remaining = Number(req.body.remaining) || 0;
  if (req.body.repaymentStatus) adv.repaymentStatus = req.body.repaymentStatus;
  if (req.body.notes !== undefined) adv.notes = req.body.notes;
  if (req.body.amount !== undefined)
    adv.amount = Number(req.body.amount) || adv.amount;
  if (req.body.date !== undefined) {
    try {
      adv.date = req.body.date ? new Date(req.body.date) : undefined;
    } catch (e) {}
  }

  if (adv.remaining <= 0) adv.repaymentStatus = "paid";
  else if (adv.remaining < adv.amount) adv.repaymentStatus = "partial";
  else adv.repaymentStatus = adv.repaymentStatus || "not_repaid";

  // Handle Status Change
  if (req.body.status && req.body.status !== adv.status) {
    const oldStatus = adv.status;
    const newStatus = req.body.status;

    // Add to history
    if (!adv.history) adv.history = [];
    adv.history.push({
      status: newStatus,
      updatedBy: req.user.id,
      date: new Date(),
      remarks:
        req.body.remarks || `Status updated from ${oldStatus} to ${newStatus}`,
    });

    adv.status = newStatus;

    // Logic for Returned Back
    if (newStatus === "returned") {
      // Clear remaining balance
      adv.remaining = 0;
      adv.repaymentStatus = "paid";

      // Update Salary Report (Reverse Deduction)
      // Attempt to find linked salary
      const Salary = require("../models/Salary");
      let salaryRecord = null;

      if (adv.salary) {
        salaryRecord = await Salary.findById(adv.salary);
      }

      // Fallback search
      if (!salaryRecord && (adv.targetMonth || adv.date)) {
        const m = adv.targetMonth || new Date(adv.date).getMonth() + 1;
        const y = adv.targetYear || new Date(adv.date).getFullYear();

        salaryRecord = await Salary.findOne({
          staff: adv.staff,
          month: m,
          year: y,
          isDeleted: false,
        });
      }

      if (salaryRecord) {
        // Reverse the deduction. detailed logic:
        // We assume the amount in 'adv.amount' was the intended deduction.
        const amountToReverse = adv.amount;
        const currentDeduction = Number(salaryRecord.deductions?.advance || 0);
        const finalDeduction = Math.max(0, currentDeduction - amountToReverse);
        const diff = currentDeduction - finalDeduction;

        if (diff > 0) {
          salaryRecord.deductions.advance = finalDeduction;
          salaryRecord.deductions.total =
            Number(salaryRecord.deductions.total || 0) - diff;

          salaryRecord.netSalary =
            Number(salaryRecord.basicSalary || 0) +
            Number(salaryRecord.allowances || 0) -
            salaryRecord.deductions.total +
            Number(salaryRecord.performance?.bonus || 0) -
            Number(salaryRecord.performance?.penalty || 0);

          await salaryRecord.save();
        }
      }
    }
  }

  await adv.save();
  res.status(200).json({ success: true, data: adv });
});

const deleteAdvance = asyncHandler(async (req, res) => {
  const advId = req.params.id;
  if (!advId)
    return res
      .status(400)
      .json({ success: false, message: "Advance id required" });
  const adv = await Advance.findById(advId);
  if (!adv)
    return res
      .status(404)
      .json({ success: false, message: "Advance not found" });

  const userRole = String(req.user.role || "").toLowerCase();
  if (userRole === "staff") {
    const staffRecord = await Staff.findOne({ user: req.user._id });
    if (!staffRecord || adv.staff.toString() !== staffRecord._id.toString()) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }
  }

  adv.isDeleted = true;
  await adv.save();
  res.status(200).json({ success: true, message: "Advance deleted" });
});

module.exports = { createAdvance, listAdvances, updateAdvance, deleteAdvance };

const Advance = require('../models/Advance');
const Staff = require('../models/Staff');
const asyncHandler = require('../utils/asyncHandler');
const ErrorResponse = require('../utils/ErrorResponse');

const createAdvance = asyncHandler(async (req, res) => {
  const staffId = req.params.staffId || req.body.staff;
  if (!staffId) return res.status(400).json({ success: false, message: 'Staff id required' });

  const staff = await Staff.findById(staffId);
  if (!staff) return res.status(404).json({ success: false, message: 'Staff not found' });
  
  // RBAC: Role-based access control
  const userRole = String(req.user.role || "").trim().toLowerCase();
  
  // Staff can request advance for themselves only
  if (userRole === "staff") {
    const staffRecord = await Staff.findOne({ user: req.user._id });
    if (!staffRecord || staffRecord._id.toString() !== staffId) {
      return res.status(403).json({ success: false, message: 'Access denied: You can only request advance for yourself' });
    }
  }
  
  // Client cannot request advance
  if (userRole === "client") {
    return res.status(403).json({ success: false, message: 'Access denied: Clients cannot create advances' });
  }
  
  // Branch Admin can only give advance to staff in their branch
  if (userRole === "admin" || userRole === "branch_admin" || userRole === "manager") {
    const Branch = require('../models/Branch');
    const userBranch = await Branch.findOne({ admin: req.user._id });
    if (!userBranch || staff.branch.toString() !== userBranch._id.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied: You can only give advance to staff in your branch' });
    }
  }

  const amount = Number(req.body.amount || req.body.advance || 0);
  if (!amount || amount <= 0) return res.status(400).json({ success: false, message: 'Amount must be > 0' });

  const adv = await Advance.create({
    company: req.user.company || req.user.companyId,
    branch: staff.branch,
    staff: staffId,
    amount,
    remaining: amount,
    notes: req.body.notes || '',
    // accept a provided date from the client when creating an advance
    date: req.body.date ? new Date(req.body.date) : undefined,
    createdBy: req.user.id
  });

  // Optionally apply the advance to a salary for a given month/year
  // For safety: do NOT create or modify Salary records by default when an advance is recorded.
  // Older behavior auto-applied advance to salary when `applyToSalary` was truthy. That caused
  // advances to appear in salary history immediately. To avoid that, we only apply to a salary
  // when the caller explicitly passes `createSalary: true` alongside `applyToSalary`.
  const applyTo = req.body.applyToSalary;
  const createSalary = req.body.createSalary === true || req.body.createSalary === 'true';
  let appliedSalary = null;
  if (applyTo && createSalary) {
    const targetMonth = Number(req.body.targetMonth || (new Date().getMonth() + 1));
    const targetYear = Number(req.body.targetYear || new Date().getFullYear());

    // Find existing salary or create a pending one
    const salary = await require('../models/Salary').findOne({ staff: staffId, month: targetMonth, year: targetYear, isDeleted: false });
    if (salary) {
      // update deductions and netSalary
      const prevAdvance = Number(salary.deductions?.advance || 0);
      const newAdvance = prevAdvance + amount;
      const prevTotal = Number(salary.deductions?.total || 0);
      const newTotal = prevTotal + amount;
      salary.deductions = { ...salary.deductions, advance: newAdvance, total: newTotal };
      salary.netSalary = Number(salary.basicSalary || 0) + Number(salary.allowances || 0) - newTotal + Number(salary.performance?.bonus || 0) - Number(salary.performance?.penalty || 0);
      try {
        await salary.save();
        appliedSalary = salary;
      } catch (err) {
        console.error('Failed to apply advance to existing salary:', err);
        return res.status(500).json({ success: false, message: 'Failed to apply advance to salary', error: err.message });
      }
    } else {
      // Create a minimal salary doc with this advance applied
      const basic = Number(req.body.basicSalary ?? staff.salary ?? 0);
      const allowances = Number(req.body.allowances ?? 0);
      const totalDeductions = Number(amount);
      const net = basic + allowances - totalDeductions;
      const Salary = require('../models/Salary');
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
          paymentStatus: 'partial',
          period: `${new Date(Number(targetYear), Number(targetMonth) - 1).toLocaleString('default', { month: 'long' })} ${targetYear}`
        });
      } catch (err) {
        console.error('Failed to create salary when applying advance:', err);
        return res.status(500).json({ success: false, message: 'Failed to create salary when applying advance', error: err.message });
      }
    }
  }

  res.status(201).json({ success: true, data: adv, appliedSalary });
});

// List advances for a staff member
const listAdvances = asyncHandler(async (req, res) => {
  const staffId = req.params.staffId;
  const query = { isDeleted: false };
  
  // RBAC: Role-based filtering
  const userRole = String(req.user.role || "").trim().toLowerCase();
  
  // Staff can only view their own advances
  if (userRole === "staff") {
    const staffRecord = await Staff.findOne({ user: req.user._id });
    if (!staffRecord) {
      return res.status(403).json({ success: false, message: 'Staff record not found' });
    }
    query.staff = staffRecord._id;
  } else if (userRole === "client") {
    // Professional clients can view advances (typically for their outsource staff)
    const Client = require('../models/Client');
    const clientRecord = await Client.findOne({ email: req.user.email });
    if (!clientRecord) {
      return res.status(403).json({ success: false, message: 'Client record not found' });
    }
    if (clientRecord.category !== 'professional') {
      return res.status(403).json({ success: false, message: 'Only professional clients can view advances' });
    }
    query.branch = clientRecord.branch;
  } else if (userRole === "admin" || userRole === "branch_admin" || userRole === "manager") {
    // Branch Admin: Only advances for staff in their branch
    const Branch = require('../models/Branch');
    const userBranch = await Branch.findOne({ admin: req.user._id });
    if (!userBranch) {
      return res.status(403).json({ success: false, message: 'Branch not found' });
    }
    query.branch = userBranch._id;
  } else {
    // Chairman: can filter by branch or staff
    if (staffId) query.staff = staffId;
    if (req.query.branch) query.branch = req.query.branch;
  }

  const advs = await Advance.find(query)
    .populate('staff', 'name designation')
    .sort({ createdAt: -1 })
    .limit(200); // limit to prevent too many
  res.status(200).json({ success: true, count: advs.length, data: advs });
});

// Update an advance (remaining, repaymentStatus, notes, amount)
const updateAdvance = asyncHandler(async (req, res) => {
  const advId = req.params.id;
  if (!advId) return res.status(400).json({ success: false, message: 'Advance id required' });
  const adv = await Advance.findById(advId);
  if (!adv) return res.status(404).json({ success: false, message: 'Advance not found' });

  // RBAC: staff can only update their own advances
  const userRole = String(req.user.role || '').toLowerCase();
  if (userRole === 'staff') {
    const staffRecord = await Staff.findOne({ user: req.user._id });
    if (!staffRecord || adv.staff.toString() !== staffRecord._id.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
  }

  // apply updates
  if (req.body.remaining !== undefined) adv.remaining = Number(req.body.remaining) || 0;
  if (req.body.repaymentStatus) adv.repaymentStatus = req.body.repaymentStatus;
  if (req.body.notes !== undefined) adv.notes = req.body.notes;
  if (req.body.amount !== undefined) adv.amount = Number(req.body.amount) || adv.amount;
  if (req.body.date !== undefined) {
    try {
      adv.date = req.body.date ? new Date(req.body.date) : undefined;
    } catch (e) {
      // ignore invalid date formats
    }
  }

  // normalize repaymentStatus based on remaining
  if (adv.remaining <= 0) adv.repaymentStatus = 'paid';
  else if (adv.remaining < adv.amount) adv.repaymentStatus = 'partial';
  else adv.repaymentStatus = adv.repaymentStatus || 'not_repaid';

  await adv.save();
  res.status(200).json({ success: true, data: adv });
});

// Soft-delete an advance
const deleteAdvance = asyncHandler(async (req, res) => {
  const advId = req.params.id;
  if (!advId) return res.status(400).json({ success: false, message: 'Advance id required' });
  const adv = await Advance.findById(advId);
  if (!adv) return res.status(404).json({ success: false, message: 'Advance not found' });

  // RBAC: staff can only delete their own advances
  const userRole = String(req.user.role || '').toLowerCase();
  if (userRole === 'staff') {
    const staffRecord = await Staff.findOne({ user: req.user._id });
    if (!staffRecord || adv.staff.toString() !== staffRecord._id.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
  }

  adv.isDeleted = true;
  await adv.save();
  res.status(200).json({ success: true, message: 'Advance deleted' });
});

module.exports = { createAdvance, listAdvances, updateAdvance, deleteAdvance };

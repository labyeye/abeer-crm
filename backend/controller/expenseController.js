const Expense = require("../models/Expense");
const DailyExpense = require("../models/DailyExpense");
const Booking = require("../models/Booking");
const Reimbursement = require("../models/Reimbursement");
const Inventory = require("../models/Inventory");
const FixedExpense = require("../models/FixedExpense");
const Loan = require("../models/Loan");
const asyncHandler = require("../utils/asyncHandler");

exports.getExpenses = asyncHandler(async (req, res) => {
  const { company, branch, startDate, endDate } = req.query;
  let query = { isDeleted: false };

  // RBAC: Role-based filtering
  const userRole = String(req.user.role || "")
    .trim()
    .toLowerCase();

  // Branch Admin: Only expenses in their branch
  if (
    userRole === "admin" ||
    userRole === "branch_admin" ||
    userRole === "manager"
  ) {
    const Branch = require("../models/Branch");
    const userBranch = await Branch.findOne({ admin: req.user._id });
    if (userBranch) {
      query.branch = userBranch._id;
    }
  } else if (userRole === "chairman") {
    // Chairman can filter
    if (company) query.company = company;
    if (branch) query.branch = branch;
  }

  if (startDate && endDate) {
    query.expenseDate = { $gte: new Date(startDate), $lte: new Date(endDate) };
  }
  const expenses = await Expense.find(query).sort({ expenseDate: -1 });
  res
    .status(200)
    .json({ success: true, count: expenses.length, data: expenses });
});

exports.getFinanceAnalytics = asyncHandler(async (req, res) => {
  const { company, startDate, endDate } = req.query;

  const expenseMatch = { isDeleted: false };
  if (company) expenseMatch.company = company;
  if (startDate && endDate)
    expenseMatch.expenseDate = {
      $gte: new Date(startDate),
      $lte: new Date(endDate),
    };

  const expensesAgg = await Expense.aggregate([
    { $match: expenseMatch },
    { $group: { _id: "$branch", totalExpenses: { $sum: "$amount" } } },
  ]);

  // also aggregate DailyExpense (small daily expenses) by branch for the same date window
  // Note: DailyExpense schema does not use isDeleted/company fields like Expense, so avoid those filters.
  const dailyMatch = {};
  // If a date window is provided, filter by DailyExpense.date
  if (startDate && endDate)
    dailyMatch.date = { $gte: new Date(startDate), $lte: new Date(endDate) };
  // If a company-level filter was provided, we don't map it directly for DailyExpense (no company field).
  // Branch scoping is handled later when merging (Expense._id and DailyExpense._id correspond to branch ids).

  const dailyAgg = await DailyExpense.aggregate([
    { $match: dailyMatch },
    { $group: { _id: "$branch", totalDailyExpenses: { $sum: "$amount" } } },
  ]);

  // Aggregate approved reimbursements (only approved items count as expenses)
  const reimbursementMatch = {};
  if (startDate && endDate) {
    reimbursementMatch.createdAt = {
      $gte: new Date(startDate),
      $lte: new Date(endDate),
    };
  }

  const reimbursementAgg = await Reimbursement.aggregate([
    { $match: reimbursementMatch },
    { $unwind: "$items" },
    { $match: { "items.status": "approved" } },
    {
      $group: {
        _id: "$branch",
        totalReimbursements: { $sum: "$items.amount" },
      },
    },
  ]);

  // Merge expensesAgg, dailyAgg, and reimbursementAgg into a single per-branch total
  const mergedMap = new Map();
  (expensesAgg || []).forEach((e) => {
    const key = e._id ? String(e._id) : "null";
    mergedMap.set(key, {
      _id: e._id,
      totalExpenses: Number(e.totalExpenses || 0),
      totalDailyExpenses: 0,
      totalReimbursements: 0,
    });
  });
  (dailyAgg || []).forEach((d) => {
    const key = d._id ? String(d._id) : "null";
    const existing = mergedMap.get(key);
    if (existing) {
      existing.totalDailyExpenses = Number(d.totalDailyExpenses || 0);
    } else {
      mergedMap.set(key, {
        _id: d._id,
        totalExpenses: 0,
        totalDailyExpenses: Number(d.totalDailyExpenses || 0),
        totalReimbursements: 0,
      });
    }
  });
  (reimbursementAgg || []).forEach((r) => {
    const key = r._id ? String(r._id) : "null";
    const existing = mergedMap.get(key);
    if (existing) {
      existing.totalReimbursements = Number(r.totalReimbursements || 0);
    } else {
      mergedMap.set(key, {
        _id: r._id,
        totalExpenses: 0,
        totalDailyExpenses: 0,
        totalReimbursements: Number(r.totalReimbursements || 0),
      });
    }
  });

  const combinedExpensesAgg = Array.from(mergedMap.values()).map((v) => ({
    _id: v._id,
    totalExpenses:
      Number(v.totalExpenses || 0) +
      Number(v.totalDailyExpenses || 0) +
      Number(v.totalReimbursements || 0),
    breakdown: {
      expenses: Number(v.totalExpenses || 0),
      dailyExpenses: Number(v.totalDailyExpenses || 0),
      reimbursements: Number(v.totalReimbursements || 0),
    },
  }));
  const dateFilter =
    startDate && endDate
      ? { start: new Date(startDate), end: new Date(endDate) }
      : null;

  const bookingMatch = { isDeleted: false };
  if (company) bookingMatch.company = company;

  const matchStage = { $match: bookingMatch };
  const addMatchStage = dateFilter
    ? {
        $match: {
          $or: [
            { "functionDetails.date": dateFilter },
            { "functionDetailsList.date": dateFilter },
          ],
        },
      }
    : null;

  const pipeline = [matchStage];
  if (addMatchStage) pipeline.push(addMatchStage);
  pipeline.push({
    $group: { _id: "$branch", totalRevenue: { $sum: "$pricing.totalAmount" } },
  });

  const bookingsAgg = await Booking.aggregate(pipeline);

  // Build per-category detailed lists for expense statement (frontend expects these keys)

  // 1) Inventory purchases within date window
  let inventoryList = [];
  try {
    const invQuery = {};
    if (req.query.branch) invQuery.branch = req.query.branch;
    if (dateFilter)
      invQuery.purchaseDate = { $gte: dateFilter.start, $lte: dateFilter.end };
    inventoryList = await Inventory.find(invQuery)
      .select("name category purchasePrice quantity purchaseDate branch")
      .lean();
  } catch (e) {
    inventoryList = [];
  }

  // 2) Fixed expenses payments within date window
  let fixedList = [];
  try {
    const fixedQuery = {};
    if (req.query.branch) fixedQuery.branch = req.query.branch;
    const fixedDocs = await FixedExpense.find(fixedQuery).lean();
    (fixedDocs || []).forEach((fx) => {
      if (Array.isArray(fx.payments)) {
        fx.payments.forEach((p) => {
          const paidAt =
            p && p.paidAt
              ? new Date(p.paidAt)
              : p && p.month
              ? new Date(p.month)
              : null;
          if (
            !dateFilter ||
            (paidAt && paidAt >= dateFilter.start && paidAt <= dateFilter.end)
          ) {
            fixedList.push({
              name: fx.title || fx.name || "",
              category: fx.category || "",
              frequency: fx.recurrence || fx.frequency || "",
              date: paidAt || p.date || p.month || null,
              amount: p.amount || fx.amount || 0,
            });
          }
        });
      }
    });
  } catch (e) {
    fixedList = [];
  }

  // 3) Loan repayments within date window
  let loanList = [];
  try {
    const loanQuery = { isDeleted: false };
    if (req.query.branch) loanQuery.branch = req.query.branch;
    const loans = await Loan.find(loanQuery).lean();
    (loans || []).forEach((ln) => {
      if (Array.isArray(ln.repayments)) {
        ln.repayments.forEach((r) => {
          const paidAt = r && r.date ? new Date(r.date) : null;
          if (
            !dateFilter ||
            (paidAt && paidAt >= dateFilter.start && paidAt <= dateFilter.end)
          ) {
            const loanName =
              ln.type === "bank"
                ? ln.bankName
                : (ln.client && ln.client.name) || "";
            loanList.push({
              loanName,
              date: paidAt || r.date || null,
              amount: r.amount || 0,
            });
          }
        });
      }
    });
  } catch (e) {
    loanList = [];
  }

  // 4) Outsource (from bookings) within date window: collect outsourceStaff and outsourceEquipment renting amounts
  let outsourceList = [];
  try {
    const bookingQuery = { isDeleted: false };
    if (req.query.branch) bookingQuery.branch = req.query.branch;
    if (dateFilter)
      bookingQuery["functionDetailsList.date"] = {
        $gte: dateFilter.start,
        $lte: dateFilter.end,
      };
    const bookings = await Booking.find(bookingQuery)
      .select("bookingNumber functionDetailsList")
      .lean();
    (bookings || []).forEach((b) => {
      const fdl = Array.isArray(b.functionDetailsList)
        ? b.functionDetailsList
        : [];
      fdl.forEach((svc) => {
        // check date filter explicitly if not matched via query
        const svcDate = svc && svc.date ? new Date(svc.date) : null;
        if (
          dateFilter &&
          svcDate &&
          (svcDate < dateFilter.start || svcDate > dateFilter.end)
        )
          return;
        if (Array.isArray(svc.outsourceStaff)) {
          svc.outsourceStaff.forEach((s) => {
            outsourceList.push({
              type: "Staff",
              booking: b.bookingNumber,
              name: s.name,
              date: svcDate || svc.date || null,
              amount: s.rentingAmount || 0,
            });
          });
        }
        if (Array.isArray(svc.outsourceEquipment)) {
          svc.outsourceEquipment.forEach((eq) => {
            outsourceList.push({
              type: "Equipment",
              booking: b.bookingNumber,
              name: eq.name || eq.modelNo,
              date: svcDate || svc.date || null,
              amount: eq.rentingAmount || 0,
            });
          });
        }
      });
    });
  } catch (e) {
    outsourceList = [];
  }

  // 5) Daily expenses list (detailed)
  let dailyList = [];
  try {
    const dailyQuery = {};
    if (req.query.branch) dailyQuery.branch = req.query.branch;
    if (dateFilter)
      dailyQuery.date = { $gte: dateFilter.start, $lte: dateFilter.end };
    // Include notes and paidBy; populate references so frontend can display names
    dailyList = await DailyExpense.find(dailyQuery)
      .select("date purpose amount notes paidBy branch")
      .populate("paidBy", "name")
      .populate("branch", "name")
      .lean();
  } catch (e) {
    dailyList = [];
  }

  // 6) Salary: placeholder - staff salaries are managed by staff service; include empty placeholder if nothing found here.
  let salaryList = [];

  // Ensure each category is present. If empty, include a placeholder entry so front-end can render "--" values.
  const ensurePlaceholder = (arr) =>
    Array.isArray(arr) && arr.length ? arr : [{ _placeholder: true }];

  const expenseCategories = {
    inventory: ensurePlaceholder(inventoryList),
    fixed: ensurePlaceholder(fixedList),
    loan: ensurePlaceholder(loanList),
    outsource: ensurePlaceholder(outsourceList),
    daily: ensurePlaceholder(dailyList),
    salary: ensurePlaceholder(salaryList),
  };

  res
    .status(200)
    .json({
      success: true,
      data: {
        expenses: combinedExpensesAgg,
        revenue: bookingsAgg,
        expenseCategories,
      },
    });
});

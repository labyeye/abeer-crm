const express = require("express");
const router = express.Router();
const {
  getAllStaff,
  getStaff,
  createStaff,
  updateStaff,
  deleteStaff,
  getStaffAttendance,
  getStaffPerformance,
  updateStaffPerformance,
  getAllSalaries,
  getStaffSalary,
  createStaffSalary,
  getUnpaidBookingsForStaff,
  getStaffPaymentSummary,
  getStaffDailySalaries,
  getUnpaidTasksForStaff,
  updateSalary,
  deleteSalary,
} = require("../controller/staffController");
const { markBookingsPaid } = require("../controller/staffController");
const { protect, authorize } = require("../middleware/auth");

router.use(protect);

router
  .route("/")
  .get(authorize("chairman", "admin", "manager", "staff"), getAllStaff)
  .post(authorize("chairman", "admin", "manager"), createStaff);

router
  .route("/salaries")
  .get(
    authorize("chairman", "admin", "manager", "company_admin", "branch_head"),
    getAllSalaries,
  );

router
  .route("/:id")
  .get(authorize("chairman", "admin", "manager", "staff"), getStaff)
  .put(authorize("chairman", "admin", "manager"), updateStaff)
  .delete(authorize("chairman", "admin"), deleteStaff);

router
  .route("/:id/attendance")
  .get(authorize("chairman", "admin", "manager"), getStaffAttendance);

router
  .route("/:id/performance")
  .get(authorize("chairman", "admin", "manager"), getStaffPerformance)
  .put(authorize("chairman", "admin", "manager"), updateStaffPerformance);

router
  .route("/:id/salary")
  .get(authorize("chairman", "admin", "manager", "staff"), getStaffSalary)
  .post(authorize("chairman", "admin", "manager"), createStaffSalary);

router
  .route("/salary/:salaryId")
  .put(authorize("chairman", "admin", "manager"), updateSalary)
  .delete(authorize("chairman", "admin"), deleteSalary);

router
  .route("/:id/daily-salaries")
  .get(authorize("chairman", "admin", "manager"), getStaffDailySalaries);

router
  .route("/:id/pay-bookings")
  .post(authorize("chairman", "admin", "manager"), markBookingsPaid);

router
  .route("/:id/unpaid-bookings")
  .get(
    authorize("chairman", "admin", "manager", "staff"),
    getUnpaidBookingsForStaff,
  );

router
  .route("/:id/payment-summary")
  .get(
    authorize("chairman", "admin", "manager", "staff"),
    getStaffPaymentSummary,
  );

router
  .route("/:id/unpaid-tasks")
  .get(
    authorize("chairman", "admin", "manager", "staff"),
    getUnpaidTasksForStaff,
  );

// POST /api/staff/salary/:salaryId/whatsapp  — generate salary slip PDF, upload, send salary_paid template
// POST /api/staff/salary/:salaryId/whatsapp-advance — same for salary_advance template
const Salary = require("../models/Salary");
const asyncHandler = require("../utils/asyncHandler");
const whatsappService = require("../services/whatsappService");

router.post(
  "/salary/:salaryId/whatsapp",
  authorize("chairman", "admin", "manager"),
  asyncHandler(async (req, res) => {
    const salary = await Salary.findById(req.params.salaryId).populate(
      "staff",
      "name phone whatsapp staffType",
    );

    if (!salary)
      return res
        .status(404)
        .json({ success: false, message: "Salary record not found" });

    const phone = salary.staff?.whatsapp || salary.staff?.phone;
    if (!phone)
      return res
        .status(400)
        .json({ success: false, message: "Staff has no phone number" });

    const staffName = salary.staff?.name || "";
    const paymentDate = salary.paymentDate
      ? new Date(salary.paymentDate).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : new Date().toLocaleDateString("en-IN");
    const netSalary = `₹${(salary.netSalary || 0).toLocaleString("en-IN")}`;
    const method = (salary.paymentMethod || "bank_transfer")
      .replace(/_/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
    const txnRef =
      salary.transactionId ||
      salary.chequeNumber ||
      salary.paymentReference ||
      "-";

    // Build descriptive period: monthly → "Nov 2025" | per-task → "Nov 2025 (5 Tasks)" | per-day → "Nov 2025 (25 Days)"
    const _sType = (salary.staff?.staffType || "monthly")
      .toString()
      .toLowerCase();
    let period = salary.period || "-";
    if (_sType === "per_task" || _sType.includes("task")) {
      const taskCount = (salary.paidTasks || []).reduce(
        (s, t) => s + (Number(t.taskCount) || 1),
        0,
      );
      if (taskCount > 0) period = `${period} (${taskCount} Tasks)`;
    } else if (/daily|per_day|per-day|day/.test(_sType)) {
      const days = salary.attendance?.presentDays || 0;
      if (days > 0) period = `${period} (${days} Days)`;
    }

    // Template salary_paid has NO header — 6 body vars: staffName, paymentDate, netSalary, method, txnRef, period
    const result = await whatsappService.sendTemplate({
      to: phone,
      recipientName: staffName,
      recipientType: "staff",
      entityType: "salary",
      entityId: String(salary._id),
      templateName: "salary_paid",
      components: [
        {
          type: "body",
          parameters: [
            { type: "text", text: staffName },
            { type: "text", text: paymentDate },
            { type: "text", text: netSalary },
            { type: "text", text: method },
            { type: "text", text: txnRef },
            { type: "text", text: period },
          ],
        },
      ],
      sentBy: req.user?._id,
      branch: req.user?.branch,
      metadata: { staffName, paymentDate, netSalary, method, txnRef, period },
    });

    return res.status(200).json({ success: result.success, data: result });
  }),
);

router.post(
  "/salary/:salaryId/whatsapp-advance",
  authorize("chairman", "admin", "manager"),
  asyncHandler(async (req, res) => {
    const salary = await Salary.findById(req.params.salaryId).populate(
      "staff",
      "name phone whatsapp",
    );

    if (!salary)
      return res
        .status(404)
        .json({ success: false, message: "Salary record not found" });

    const phone = salary.staff?.whatsapp || salary.staff?.phone;
    if (!phone)
      return res
        .status(400)
        .json({ success: false, message: "Staff has no phone number" });

    const staffName = salary.staff?.name || "";
    const advanceAmount = `₹${(salary.advance?.amount || salary.netSalary || 0).toLocaleString("en-IN")}`;
    const advDate = salary.paymentDate
      ? new Date(salary.paymentDate).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : new Date().toLocaleDateString("en-IN");
    const advMethod = (salary.paymentMethod || "cash")
      .replace(/_/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
    const advTxnId = salary.transactionId || salary.chequeNumber || "-";
    const advType = salary.advance?.type;
    const status =
      advType === "return"
        ? "Salary Return"
        : advType === "settle"
          ? "Settlement"
          : "Advance Given";
    const advNotes = salary.notes || "-";

    // Template salary_advance has NO header — 7 body vars: staffName, amount, date, method, txnId, status, notes
    const result = await whatsappService.sendTemplate({
      to: phone,
      recipientName: staffName,
      recipientType: "staff",
      entityType: "salary",
      entityId: String(salary._id),
      templateName: "salary_advance",
      components: [
        {
          type: "body",
          parameters: [
            { type: "text", text: staffName },
            { type: "text", text: advanceAmount },
            { type: "text", text: advDate },
            { type: "text", text: advMethod },
            { type: "text", text: advTxnId },
            { type: "text", text: status },
            { type: "text", text: advNotes },
          ],
        },
      ],
      sentBy: req.user?._id,
      branch: req.user?.branch,
      metadata: {
        staffName,
        advanceAmount,
        advDate,
        advMethod,
        advTxnId,
        status,
        advNotes,
      },
    });

    return res.status(200).json({ success: result.success, data: result });
  }),
);

module.exports = router;

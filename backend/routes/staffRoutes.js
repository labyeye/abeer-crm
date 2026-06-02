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
const { generateSalaryPdfBuffer } = require("../utils/salaryPdfGenerator");
const whatsappService = require("../services/whatsappService");

router.post(
  "/salary/:salaryId/whatsapp",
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

    const pdfBuffer = await generateSalaryPdfBuffer(salary, "salary");
    const mediaId = await whatsappService.uploadMedia(
      pdfBuffer,
      "application/pdf",
      `Salary-Slip-${salary._id}.pdf`,
    );

    const staffName = salary.staff?.name || "";
    const period = salary.period || "-";
    const netSalary = `₹${(salary.netSalary || 0).toLocaleString("en-IN")}`;
    const method = (salary.paymentMethod || "bank_transfer")
      .replace(/_/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
    const staffTypeRaw = (salary.staffType || "monthly").toLowerCase();
    const paymentType = staffTypeRaw.includes("task")
      ? "Per Task"
      : staffTypeRaw.includes("day")
        ? "Per Day"
        : "Monthly";

    // Template salary_paid has 5 vars: {{1}}staffName {{2}}period {{3}}netSalary {{4}}method {{5}}paymentType
    const result = await whatsappService.sendTemplate({
      to: phone,
      recipientName: staffName,
      recipientType: "staff",
      entityType: "salary",
      entityId: String(salary._id),
      templateName: "salary_paid",
      components: [
        {
          type: "header",
          parameters: [
            {
              type: "document",
              document: {
                id: mediaId,
                filename: `Salary-Slip-${salary._id}.pdf`,
              },
            },
          ],
        },
        {
          type: "body",
          parameters: [
            { type: "text", text: staffName },
            { type: "text", text: period },
            { type: "text", text: netSalary },
            { type: "text", text: method },
            { type: "text", text: paymentType },
          ],
        },
      ],
      sentBy: req.user?._id,
      branch: req.user?.branch,
      metadata: { staffName, period, netSalary, method, paymentType },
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

    const pdfBuffer = await generateSalaryPdfBuffer(salary, "advance");
    const mediaId = await whatsappService.uploadMedia(
      pdfBuffer,
      "application/pdf",
      `Advance-Voucher-${salary._id}.pdf`,
    );

    const staffName = salary.staff?.name || "";
    const advanceAmount = `₹${(salary.advance?.amount || salary.netSalary || 0).toLocaleString("en-IN")}`;
    const advDate = salary.paymentDate
      ? new Date(salary.paymentDate).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : new Date().toLocaleDateString("en-IN");
    const advType = salary.advance?.type;
    const status =
      advType === "return"
        ? "Salary Return"
        : advType === "settle"
          ? "Settlement"
          : "Advance Given";

    // Template salary_advance has 4 vars: {{1}}staffName {{2}}amount {{3}}date {{4}}status
    const result = await whatsappService.sendTemplate({
      to: phone,
      recipientName: staffName,
      recipientType: "staff",
      entityType: "salary",
      entityId: String(salary._id),
      templateName: "salary_advance",
      components: [
        {
          type: "header",
          parameters: [
            {
              type: "document",
              document: {
                id: mediaId,
                filename: `Advance-Voucher-${salary._id}.pdf`,
              },
            },
          ],
        },
        {
          type: "body",
          parameters: [
            { type: "text", text: staffName },
            { type: "text", text: advanceAmount },
            { type: "text", text: advDate },
            { type: "text", text: status },
          ],
        },
      ],
      sentBy: req.user?._id,
      branch: req.user?.branch,
      metadata: { staffName, advanceAmount, advDate, status },
    });

    return res.status(200).json({ success: result.success, data: result });
  }),
);

module.exports = router;

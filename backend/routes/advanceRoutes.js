const express = require("express");
const router = express.Router();
const {
  createAdvance,
  listAdvances,
  updateAdvance,
  deleteAdvance,
} = require("../controller/advanceController");
const { protect, authorize } = require("../middleware/auth");

router.use(protect);

router
  .route("/staff/:staffId")
  .post(authorize("chairman", "admin", "manager", "staff"), createAdvance)
  .get(
    authorize("chairman", "admin", "manager", "staff", "client"),
    listAdvances,
  );

router
  .route("/:id")
  .put(authorize("chairman", "admin", "manager", "staff"), updateAdvance)
  .delete(authorize("chairman", "admin", "manager", "staff"), deleteAdvance);

router
  .route("/")
  .get(authorize("chairman", "admin", "manager", "client"), listAdvances);

// POST /api/advances/:id/whatsapp — send salary_advance template with PDF
const Advance = require("../models/Advance");
const asyncHandler = require("../utils/asyncHandler");
const { generateSalaryPdfBuffer } = require("../utils/salaryPdfGenerator");
const whatsappService = require("../services/whatsappService");

router.post(
  "/:id/whatsapp",
  authorize("chairman", "admin", "manager"),
  asyncHandler(async (req, res) => {
    const advance = await Advance.findById(req.params.id).populate(
      "staff",
      "name phone whatsapp",
    );

    if (!advance)
      return res
        .status(404)
        .json({ success: false, message: "Advance not found" });

    const phone = advance.staff?.whatsapp || advance.staff?.phone;
    if (!phone)
      return res
        .status(400)
        .json({ success: false, message: "Staff has no phone number" });

    // Build a salary-like object for the PDF generator
    const salaryLike = {
      _id: advance._id,
      staff: advance.staff,
      netSalary: advance.amount,
      paymentDate: advance.date,
      paymentMethod: advance.paymentMethod || "cash",
      transactionId: advance.transactionId || null,
      notes: advance.notes || "",
      advance: {
        amount: advance.amount,
        type: advance.repaymentStatus === "paid" ? "return" : "advance",
      },
    };

    const pdfBuffer = await generateSalaryPdfBuffer(salaryLike, "advance");
    const mediaId = await whatsappService.uploadMedia(
      pdfBuffer,
      "application/pdf",
      `Advance-${advance._id}.pdf`,
    );

    const staffName = advance.staff?.name || "";
    const amount = `₹${(advance.amount || 0).toLocaleString("en-IN")}`;
    const date = advance.date
      ? new Date(advance.date).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : new Date().toLocaleDateString("en-IN");
    const method = (advance.paymentMethod || "cash")
      .replace(/_/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
    const txnId = advance.transactionId || "-";
    const statusMap = {
      paid: "Salary Return",
      partial: "Partial Return",
      not_repaid: "Advance Given",
    };
    const status = statusMap[advance.repaymentStatus] || "Advance Given";
    const notes = advance.notes || "-";

    const result = await whatsappService.sendTemplate({
      to: phone,
      recipientName: staffName,
      recipientType: "staff",
      entityType: "salary",
      entityId: String(advance._id),
      templateName: "salary_advance",
      components: [
        {
          type: "header",
          parameters: [
            {
              type: "document",
              document: { id: mediaId, filename: `Advance-${advance._id}.pdf` },
            },
          ],
        },
        {
          type: "body",
          parameters: [
            { type: "text", text: staffName },
            { type: "text", text: amount },
            { type: "text", text: date },
            { type: "text", text: method },
            { type: "text", text: txnId },
            { type: "text", text: status },
            { type: "text", text: notes },
          ],
        },
      ],
      sentBy: req.user?._id,
      branch: req.user?.branch,
      metadata: { staffName, amount, date, method, txnId, status, notes },
    });

    return res.status(200).json({ success: result.success, data: result });
  }),
);

module.exports = router;

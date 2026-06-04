const express = require("express");
const router = express.Router();
const multer = require("multer");
const { protect, authorize } = require("../middleware/auth");
const {
  verifyWebhook,
  handleWebhook,
  sendMessage,
  sendWithPdf,
  sendGeneralNotice,
  getLogs,
  getLog,
  getStats,
} = require("../controller/whatsappController");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

// ── Meta webhook endpoints (no auth — Meta calls these directly) ───────────
router.get("/webhook", verifyWebhook);
router.post("/webhook", handleWebhook);

// ── Authenticated CRM endpoints ───────────────────────────────────────────
router.post(
  "/send",
  protect,
  authorize("chairman", "admin", "staff"),
  sendMessage,
);

router.post(
  "/send-with-pdf",
  protect,
  authorize("chairman", "admin", "staff"),
  upload.single("pdf"),
  sendWithPdf,
);
router.post(
  "/general-notice",
  protect,
  authorize("chairman", "admin"),
  sendGeneralNotice,
);

router.get("/logs", protect, authorize("chairman", "admin"), getLogs);

router.get("/stats", protect, authorize("chairman", "admin"), getStats);

router.get("/logs/:id", protect, authorize("chairman", "admin"), getLog);

// ── WhatsApp Feedback ──────────────────────────────────────────────────────
const WhatsAppFeedback = require("../models/WhatsAppFeedback");
const asyncHandler = require("../utils/asyncHandler");

router.get(
  "/feedback",
  protect,
  authorize("chairman", "admin"),
  asyncHandler(async (req, res) => {
    const { startDate, endDate, rating, page = 1, limit = 50 } = req.query;
    const query = {};
    if (rating) query.rating = rating;
    if (startDate || endDate) {
      query.receivedAt = {};
      if (startDate) query.receivedAt.$gte = new Date(startDate);
      if (endDate) {
        const e = new Date(endDate);
        e.setHours(23, 59, 59, 999);
        query.receivedAt.$lte = e;
      }
    }
    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.min(200, parseInt(limit, 10));
    const [data, total] = await Promise.all([
      WhatsAppFeedback.find(query)
        .populate("bookingId", "bookingNumber client")
        .sort({ receivedAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      WhatsAppFeedback.countDocuments(query),
    ]);
    res.json({ success: true, data, total, page: pageNum, limit: limitNum });
  }),
);

module.exports = router;

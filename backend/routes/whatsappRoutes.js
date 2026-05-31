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

module.exports = router;

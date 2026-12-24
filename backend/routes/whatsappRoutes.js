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
  retryFailed,
  getTemplateHealth,
} = require("../controller/whatsappController");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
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

router.post(
  "/logs/retry",
  protect,
  authorize("chairman", "admin"),
  retryFailed,
);
router.get(
  "/templates",
  protect,
  authorize("chairman", "admin"),
  getTemplateHealth,
);

router.get("/stats", protect, authorize("chairman", "admin"), getStats);

router.get("/logs/:id", protect, authorize("chairman", "admin"), getLog);

// Delete logs: { ids: [...] } for selected rows, or { all: true } to clear every log.
// Note: the scheduler de-duplicates reminders using these logs, so deleting
// recent sent logs can cause those reminders to be sent again.
router.delete(
  "/logs",
  protect,
  authorize("chairman", "admin"),
  require("../utils/asyncHandler")(async (req, res) => {
    const WhatsAppLog = require("../models/WhatsAppLog");
    const { ids, all } = req.body || {};
    let filter;
    if (all === true) filter = {};
    else if (Array.isArray(ids) && ids.length) filter = { _id: { $in: ids } };
    else
      return res
        .status(400)
        .json({ success: false, message: "No logs selected" });
    const { deletedCount } = await WhatsAppLog.deleteMany(filter);
    res.json({
      success: true,
      message: `${deletedCount} log(s) deleted successfully`,
      deletedCount,
    });
  }),
);

// CRM inbox conversations and replies.
const InboxMessage = require("../models/WhatsAppInboxMessage");
const whatsappService = require("../services/whatsappService");
const inboxHandler = require("../utils/asyncHandler");

router.get("/inbox", protect, authorize("chairman", "admin"), inboxHandler(async (req, res) => {
  const conversations = await InboxMessage.aggregate([
    { $sort: { sentAt: -1 } },
    { $group: { _id: "$phone", latest: { $first: "$$ROOT" },
      unread: { $sum: { $cond: [{ $and: [
        { $eq: ["$direction", "incoming"] }, { $eq: [{ $ifNull: ["$readAt", null] }, null] }
      ] }, 1, 0] } } } },
    { $sort: { "latest.sentAt": -1 } },
  ]);
  // WhatsApp does not provide profile photos in incoming webhooks. Use a
  // matching CRM client or staff photo when one is available.
  const Staff = require("../models/Staff");
  const normalizePhone = value => {
    const digits = String(value || "").replace(/\D/g, "");
    return digits.length === 10 ? `91${digits}` : digits;
  };
  const staff = await Staff.find({ avatarUrl: { $exists: true, $ne: "" } })
    .select("phone avatarUrl").lean();
  const clients = await require("../models/Client")
    .find({ isDeleted: false, avatarUrl: { $exists: true, $nin: ["", null] } })
    .select("phone whatsapp +avatarUrl").lean();
  const photos = new Map([
    ...clients.flatMap(person => [person.phone, person.whatsapp].filter(Boolean)
      .map(phone => [normalizePhone(phone), person.avatarUrl])),
    ...staff.map(person => [normalizePhone(person.phone), person.avatarUrl]),
  ]);
  res.json({ success: true, data: conversations.map(conversation => ({
    ...conversation, avatarUrl: photos.get(normalizePhone(conversation._id)) || "",
  })) });
}));

router.get("/inbox/:phone", protect, authorize("chairman", "admin"), inboxHandler(async (req, res) => {
  const phone = req.params.phone;
  if (!/^\d{7,15}$/.test(phone)) return res.status(400).json({ success: false, message: "Invalid phone" });
  const messages = await InboxMessage.find({ phone }).sort({ sentAt: -1 }).limit(200).lean();
  await InboxMessage.updateMany({ phone, direction: "incoming", readAt: null }, { $set: { readAt: new Date() } });
  res.json({ success: true, data: messages.reverse() });
}));

router.post("/inbox/:phone", protect, authorize("chairman", "admin"), inboxHandler(async (req, res) => {
  const phone = req.params.phone;
  const text = typeof req.body.text === "string" ? req.body.text.trim() : "";
  if (!/^\d{7,15}$/.test(phone) || !text || text.length > 4096)
    return res.status(400).json({ success: false, message: "Enter a valid message" });
  try {
    const result = await whatsappService.sendInboxText(phone, text);
    const messageId = result?.messages?.[0]?.id;
    if (!messageId) return res.status(502).json({ success: false, message: "WhatsApp did not confirm the send" });
    const previous = await InboxMessage.findOne({ phone, contactName: { $nin: [null, ""] } }).sort({ sentAt: -1 });
    const message = await InboxMessage.create({ phone, text, messageId, direction: "outgoing",
      type: "text", contactName: previous?.contactName || "", sentAt: new Date() });
    res.json({ success: true, data: message });
  } catch (error) {
    res.status(502).json({ success: false, message: "Could not send WhatsApp reply. Check the conversation window and WhatsApp configuration." });
  }
}));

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

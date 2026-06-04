const asyncHandler = require("../utils/asyncHandler");
const ErrorResponse = require("../utils/ErrorResponse");
const WhatsAppLog = require("../models/WhatsAppLog");
const whatsapp = require("../services/whatsappService");

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/whatsapp/webhook  — Meta webhook verification
// ─────────────────────────────────────────────────────────────────────────────
exports.verifyWebhook = (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === process.env.WA_WEBHOOK_VERIFY_TOKEN) {
    console.log("[WhatsApp Webhook] Verified successfully");
    return res.status(200).send(challenge);
  }
  console.warn("[WhatsApp Webhook] Verification failed — token mismatch");
  return res.sendStatus(403);
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/whatsapp/webhook  — Receive delivery status updates from Meta
// ─────────────────────────────────────────────────────────────────────────────
exports.handleWebhook = asyncHandler(async (req, res) => {
  const body = req.body;

  if (body.object !== "whatsapp_business_account") {
    return res.sendStatus(404);
  }

  for (const entry of body.entry || []) {
    for (const change of entry.changes || []) {
      const value = change.value;
      if (!value) continue;

      // Process delivery status updates (sent → delivered → read / failed)
      for (const status of value.statuses || []) {
        const {
          id: waMessageId,
          status: statusValue,
          timestamp,
          errors,
        } = status;
        if (!waMessageId) continue;

        const ts = new Date(parseInt(timestamp, 10) * 1000);
        const update = {};

        switch (statusValue) {
          case "sent":
            update.status = "sent";
            update.sentAt = ts;
            break;
          case "delivered":
            update.status = "delivered";
            update.deliveredAt = ts;
            break;
          case "read":
            update.status = "read";
            update.readAt = ts;
            break;
          case "failed":
            update.status = "failed";
            update.failedAt = ts;
            update.errorMessage = errors?.[0]?.message || "Delivery failed";
            break;
          default:
            break;
        }

        if (Object.keys(update).length > 0) {
          await WhatsAppLog.findOneAndUpdate({ waMessageId }, update);
        }
      }

      // Process incoming messages (button replies from clients)
      for (const message of value.messages || []) {
        const from = message.from;
        if (!from) continue;

        if (
          message.type === "interactive" &&
          message.interactive?.type === "button_reply"
        ) {
          const buttonId = message.interactive.button_reply?.id;

          if (buttonId === "ACCEPT_QUOTATION") {
            await whatsapp.sendTextReply(
              from,
              "Thank you for accepting! 🎉 We will share the booking invoice and confirmation shortly. Looking forward to capturing your special moments!",
            );
          } else if (buttonId === "DENY_QUOTATION") {
            await whatsapp.sendTextReply(
              from,
              "We understand. Could you please let us know the reason for not proceeding? Your feedback helps us serve you better. 🙏",
            );
          } else if (
            buttonId === "FEEDBACK_5" ||
            buttonId === "FEEDBACK_4" ||
            buttonId === "FEEDBACK_3"
          ) {
            // Save feedback to DB
            const WhatsAppFeedback = require("../models/WhatsAppFeedback");
            const ratingMap = {
              FEEDBACK_5: { label: "Excellent", score: 5 },
              FEEDBACK_4: { label: "Good", score: 4 },
              FEEDBACK_3: { label: "Average", score: 3 },
            };
            const r = ratingMap[buttonId];

            // Try to find the most recent booking for this phone
            const WhatsAppLog = require("../models/WhatsAppLog");
            const lastLog = await WhatsAppLog.findOne({
              recipientPhone: from,
              templateName: "feedback_request",
            }).sort({ createdAt: -1 });

            await WhatsAppFeedback.create({
              phone: from,
              rating: r.label,
              ratingScore: r.score,
              bookingId: lastLog?.entityId || undefined,
              branch: lastLog?.branch || undefined,
              receivedAt: new Date(),
            });

            await whatsapp.sendTextReply(
              from,
              `Thank you for your ${r.label} rating! 🙏 Your feedback means a lot to us. — Abeer Motion`,
            );
          }
        }
      }
    }
  }

  res.sendStatus(200);
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/whatsapp/send  — Send a WhatsApp message from a CRM module
// ─────────────────────────────────────────────────────────────────────────────
exports.sendMessage = asyncHandler(async (req, res, next) => {
  const {
    to,
    recipientName,
    recipientType,
    entityType,
    entityId,
    templateName,
    languageCode,
    components,
    messageType,
    metadata,
  } = req.body;

  if (!to)
    return next(new ErrorResponse("Recipient phone number is required", 400));
  if (!templateName)
    return next(new ErrorResponse("templateName is required", 400));
  if (!entityType)
    return next(new ErrorResponse("entityType is required", 400));

  const result = await whatsapp.sendTemplate({
    to,
    recipientName: recipientName || "",
    recipientType: recipientType || "custom",
    entityType,
    entityId: entityId || undefined,
    templateName,
    languageCode: languageCode || "en",
    components: components || [],
    messageType: messageType || "template",
    sentBy: req.user?._id,
    branch: req.user?.branch,
    metadata: metadata || {},
  });

  if (result.success) {
    return res.status(200).json({ success: true, data: result });
  }
  // Message failed (API error) — return 200 with error flag so frontend shows it
  return res.status(200).json({ success: false, data: result });
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/whatsapp/general-notice  — Send general_notice template to any phone
// Body: { to, recipientName, recipientType, noticeText }
// ─────────────────────────────────────────────────────────────────────────────
exports.sendGeneralNotice = asyncHandler(async (req, res, next) => {
  const { to, recipientName, recipientType, noticeText } = req.body;
  if (!to) return next(new ErrorResponse("Recipient phone is required", 400));
  if (!noticeText)
    return next(new ErrorResponse("noticeText is required", 400));

  const result = await whatsapp.sendTemplate({
    to,
    recipientName: recipientName || "",
    recipientType: recipientType || "custom",
    entityType: "general",
    templateName: "general_notice",
    components: [
      {
        type: "body",
        parameters: [
          { type: "text", text: recipientName || "Sir/Madam" },
          { type: "text", text: noticeText },
        ],
      },
    ],
    sentBy: req.user?._id,
    branch: req.user?.branch,
    metadata: { recipientName, noticeText },
  });

  if (result.success)
    return res.status(200).json({ success: true, data: result });
  return res.status(200).json({ success: false, data: result });
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/whatsapp/send-with-pdf  — Upload PDF blob + send template
// Accepts multipart/form-data: pdf (file), to, recipientName, recipientType,
// entityType, entityId, templateName, languageCode, bodyParams (JSON array of strings)
// ─────────────────────────────────────────────────────────────────────────────
exports.sendWithPdf = asyncHandler(async (req, res, next) => {
  if (!req.file) return next(new ErrorResponse("PDF file is required", 400));

  const {
    to,
    recipientName,
    recipientType,
    entityType,
    entityId,
    templateName,
    languageCode,
    bodyParams,
  } = req.body;

  if (!to)
    return next(new ErrorResponse("Recipient phone number is required", 400));
  if (!templateName)
    return next(new ErrorResponse("templateName is required", 400));

  const mediaId = await whatsapp.uploadMedia(
    req.file.buffer,
    "application/pdf",
    req.file.originalname || "document.pdf",
  );

  const parsedBodyParams = bodyParams ? JSON.parse(bodyParams) : [];

  const components = [
    {
      type: "header",
      parameters: [
        {
          type: "document",
          document: {
            id: mediaId,
            filename: req.file.originalname || "document.pdf",
          },
        },
      ],
    },
    {
      type: "body",
      parameters: parsedBodyParams.map((t) => ({
        type: "text",
        text: String(t),
      })),
    },
  ];

  const result = await whatsapp.sendTemplate({
    to,
    recipientName: recipientName || "",
    recipientType: recipientType || "custom",
    entityType: entityType || "report",
    entityId: entityId || undefined,
    templateName,
    languageCode: languageCode || "en",
    components,
    sentBy: req.user?._id,
    branch: req.user?.branch,
    metadata: { to, recipientName, templateName },
  });

  if (result.success)
    return res.status(200).json({ success: true, data: result });
  return res.status(200).json({ success: false, data: result });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/whatsapp/logs  — Paginated log list with filters
// ─────────────────────────────────────────────────────────────────────────────
exports.getLogs = asyncHandler(async (req, res) => {
  const {
    status,
    entityType,
    recipientType,
    search,
    startDate,
    endDate,
    page = 1,
    limit = 50,
  } = req.query;

  const query = {};

  if (status && status !== "all") query.status = status;
  if (entityType && entityType !== "all") query.entityType = entityType;
  if (recipientType && recipientType !== "all")
    query.recipientType = recipientType;

  if (search) {
    query.$or = [
      { recipientName: { $regex: search, $options: "i" } },
      { recipientPhone: { $regex: search, $options: "i" } },
      { templateName: { $regex: search, $options: "i" } },
    ];
  }

  if (startDate || endDate) {
    query.createdAt = {};
    if (startDate) query.createdAt.$gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      query.createdAt.$lte = end;
    }
  }

  const pageNum = Math.max(1, parseInt(page, 10));
  const limitNum = Math.min(200, parseInt(limit, 10));
  const skip = (pageNum - 1) * limitNum;

  const [logs, total] = await Promise.all([
    WhatsAppLog.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .populate("sentBy", "name email")
      .populate("branch", "name code")
      .lean(),
    WhatsAppLog.countDocuments(query),
  ]);

  res.status(200).json({
    success: true,
    data: logs,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      pages: Math.ceil(total / limitNum),
    },
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/whatsapp/logs/:id  — Single log
// ─────────────────────────────────────────────────────────────────────────────
exports.getLog = asyncHandler(async (req, res, next) => {
  const log = await WhatsAppLog.findById(req.params.id)
    .populate("sentBy", "name email")
    .populate("branch", "name code");

  if (!log) return next(new ErrorResponse("Log not found", 404));

  res.status(200).json({ success: true, data: log });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/whatsapp/stats  — Quick summary stats for dashboard
// ─────────────────────────────────────────────────────────────────────────────
exports.getStats = asyncHandler(async (req, res) => {
  const stats = await WhatsAppLog.aggregate([
    {
      $group: {
        _id: "$status",
        count: { $sum: 1 },
      },
    },
  ]);

  const summary = {
    pending: 0,
    sent: 0,
    delivered: 0,
    read: 0,
    failed: 0,
    total: 0,
  };
  for (const s of stats) {
    summary[s._id] = s.count;
    summary.total += s.count;
  }

  res.status(200).json({ success: true, data: summary });
});

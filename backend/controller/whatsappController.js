const asyncHandler = require("../utils/asyncHandler");
const ErrorResponse = require("../utils/ErrorResponse");
const WhatsAppLog = require("../models/WhatsAppLog");
const WhatsAppInboxMessage = require("../models/WhatsAppInboxMessage");
const whatsapp = require("../services/whatsappService");

// Meta's WhatsApp Manager "Custom" quick-reply buttons don't expose a
// separate payload field — the webhook returns the exact button text as the
// payload. These must stay byte-for-byte in sync with the "feedback_request"
// template's Quick Reply button text in WhatsApp Manager.
const FEEDBACK_LOW_TEXT = "1-2 (Poor/Fair)";
const FEEDBACK_MID_TEXT = "3 (Okay)";
const FEEDBACK_HIGH_TEXT = "4-5 (Good/Excellent)";

const BUTTON_RATING_MAP = {
  FEEDBACK_1: { label: "Poor", score: 1 },
  FEEDBACK_2: { label: "Fair", score: 2 },
  [FEEDBACK_MID_TEXT]: { label: "Okay", score: 3 },
  FEEDBACK_4: { label: "Good", score: 4 },
  FEEDBACK_5: { label: "Excellent", score: 5 },
};

async function _saveFeedbackAndNotify({ from, buttonId, rating, lastLog }) {
  const WhatsAppFeedback = require("../models/WhatsAppFeedback");

  const r = rating || BUTTON_RATING_MAP[buttonId];
  if (!r) return;

  const log =
    lastLog ||
    (await WhatsAppLog.findOne({
      recipientPhone: from,
      templateName: "feedback_request",
    }).sort({ createdAt: -1 }));

  await WhatsAppFeedback.create({
    phone: from,
    rating: r.label,
    ratingScore: r.score,
    bookingId: log?.entityId || undefined,
    branch: log?.branch || undefined,
    receivedAt: new Date(),
  });

  await whatsapp.sendTextReply(
    from,
    `Thank you for your ${r.label} rating! 🙏 Your feedback means a lot to us. — Abeer Motion`,
  );

  whatsapp
    .notifyAdmin({
      eventTitle: "New Feedback Received",
      details: `${r.score}/5 — ${r.label} | from: ${from}${log?.entityId ? " | Booking: " + log.entityId : ""}`,
      branch: log?.branch,
    })
    .catch(() => {});
}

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
            // Notify admin once per message, and only for delivered ones.
            // Read the previous state BEFORE the update below overwrites it.
            try {
              const dLog = await WhatsAppLog.findOne({ waMessageId });
              if (dLog && !["delivered", "read"].includes(dLog.status)) {
                whatsapp._notifyAdminOfSend({
                  recipientType: dLog.recipientType,
                  recipientName: dLog.recipientName,
                  templateName: dLog.templateName,
                  automationType: dLog.automationType,
                  sentBy: dLog.sentBy,
                  branch: dLog.branch,
                });
              }
            } catch (e) {}
            break;
          case "read":
            update.status = "read";
            update.readAt = ts;
            break;
          case "failed":
            update.status = "failed";
            update.failedAt = ts;
            update.errorMessage = errors?.[0]?.code
              ? `(#${errors[0].code}) ${errors[0].message || errors[0].title || "Delivery failed"}`
              : errors?.[0]?.message || "Delivery failed";
            if (errors?.[0]?.code) update.errorCode = Number(errors[0].code);

            // no admin notification for failed deliveries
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

        // Keep incoming messages for the CRM inbox while preserving automated replies.
        if (message.id) {
          const contact = (value.contacts || []).find(c => String(c.wa_id) === String(from));
          const text = message.text?.body || message.button?.text ||
            message.interactive?.button_reply?.title || message.interactive?.list_reply?.title ||
            message[message.type]?.caption || `[${message.type || "message"}]`;
          const timestamp = Number(message.timestamp) * 1000;
          try {
            await WhatsAppInboxMessage.updateOne({ messageId: message.id }, {
              $setOnInsert: {
                phone: String(from).replace(/\D/g, ""), contactName: contact?.profile?.name || "",
                direction: "incoming", type: message.type || "text", text,
                sentAt: Number.isFinite(timestamp) && timestamp > 0 ? new Date(timestamp) : new Date(),
              }
            }, { upsert: true });
          } catch (err) {
            console.error("Failed to save WhatsApp inbox message:", err.message);
          }
        }

        // Resolve button ID from either interactive messages or template quick-reply buttons
        let buttonId = null;
        if (
          message.type === "interactive" &&
          message.interactive?.type === "button_reply"
        ) {
          buttonId = message.interactive.button_reply?.id;
        } else if (message.type === "button") {
          buttonId = message.button?.payload;
        }

        if (buttonId) {
          if (buttonId === "ACCEPT_QUOTATION") {
            // Ask again before confirming — a stray tap must not confirm the
            // booking, send the invoice and alert staff.
            await whatsapp.sendInteractiveButtons(
              from,
              "Please confirm: do you want to accept this quotation and confirm your booking?",
              [
                { id: "CONFIRM_ACCEPT_QUOTATION", title: "Yes, Confirm" },
                { id: "CANCEL_ACCEPT_QUOTATION", title: "No, Go Back" },
              ],
            );
          } else if (buttonId === "CANCEL_ACCEPT_QUOTATION") {
            await whatsapp.sendTextReply(
              from,
              "No problem — your booking has not been confirmed. Reach out to us anytime if you would like to proceed or change anything. 🙏",
            );
          } else if (buttonId === "CONFIRM_ACCEPT_QUOTATION") {
            await whatsapp.sendTextReply(
              from,
              "Thank you for accepting! 🎉 We will share the booking invoice and confirmation shortly. Looking forward to capturing your special moments!",
            );

            // Find the quotation linked to this phone's last quotation template
            try {
              const quotationLog = await WhatsAppLog.findOne({
                recipientPhone: {
                  $in: [from, `+${from}`, from.replace(/^\+/, "")],
                },
                templateName: {
                  $in: ["booking_quotation", "quotation_followup"],
                },
              }).sort({ createdAt: -1 });

              if (quotationLog?.entityId) {
                const Booking = require("../models/Booking");

                // booking_quotation/quotation_followup are sent with
                // entityType "booking" and entityId = the Booking's own _id
                // (not a separate Quotation document) — look there first.
                let booking = await Booking.findById(quotationLog.entityId);

                if (!booking) {
                  // Fall back to the standalone Quotation module flow.
                  const Quotation = require("../models/Quotation");
                  const quotation = await Quotation.findById(
                    quotationLog.entityId,
                  );
                  if (
                    quotation &&
                    quotation.status !== "accepted" &&
                    quotation.status !== "converted"
                  ) {
                    quotation.status = "accepted";
                    await quotation.save();
                  }
                  booking = await Booking.findOne({
                    $or: [
                      { _id: quotation?.convertedToBooking },
                      { quotation: quotationLog.entityId },
                    ],
                  });
                }

                if (booking && booking.status !== "confirmed") {
                  const {
                    autoSendBookingConfirmationWA,
                    notifyAssignedStaffForBooking,
                    reallocateBookingNumberForStatus,
                    releaseBookingNumber,
                  } = require("./bookingController");

                  let numberToRelease = null;
                  try {
                    numberToRelease = await reallocateBookingNumberForStatus(
                      booking,
                      "confirmed",
                    );
                  } catch (err) {
                    console.error(
                      "[WhatsApp] ACCEPT_QUOTATION — failed to reallocate booking number:",
                      err.message,
                    );
                  }

                  booking.status = "confirmed";
                  await booking.save();

                  if (numberToRelease) {
                    releaseBookingNumber(numberToRelease).catch((err) =>
                      console.error(
                        "[WhatsApp] ACCEPT_QUOTATION — failed to release old booking number:",
                        err.message,
                      ),
                    );
                  }
                  autoSendBookingConfirmationWA(booking._id).catch((err) =>
                    console.error(
                      "[WA] Auto confirmation send (via accept webhook) failed:",
                      err.message,
                    ),
                  );
                  notifyAssignedStaffForBooking(booking._id).catch((err) =>
                    console.error(
                      "[WA] Staff assignment notify (via accept webhook) failed:",
                      err.message,
                    ),
                  );
                }

                whatsapp
                  .notifyAdmin({
                    eventTitle: "Quotation Accepted ✅",
                    details: `Phone: ${from}${quotationLog.entityId ? " | Quotation: " + quotationLog.entityId : ""}${booking ? " | Booking: " + (booking.bookingNumber || booking._id) : ""}`,
                    branch: quotationLog.branch,
                  })
                  .catch(() => {});
              } else {
                whatsapp
                  .notifyAdmin({
                    eventTitle: "Quotation Accepted ✅",
                    details: `Phone: ${from} | No linked quotation found`,
                  })
                  .catch(() => {});
              }
            } catch (err) {
              console.error(
                "[WhatsApp] ACCEPT_QUOTATION — failed to update booking status:",
                err.message,
              );
            }
          } else if (buttonId === "DENY_QUOTATION") {
            await whatsapp.sendTextReply(
              from,
              "We understand. Could you please let us know the reason for not proceeding? Your feedback helps us serve you better. 🙏",
            );

            whatsapp
              .notifyAdmin({
                eventTitle: "Quotation Denied ❌",
                details: `Phone: ${from}`,
              })
              .catch(() => {});
          } else if (buttonId === FEEDBACK_LOW_TEXT) {
            await whatsapp.sendInteractiveButtons(
              from,
              "Got it — which number best describes your experience?",
              [
                { id: "FEEDBACK_1", title: "1 - Poor" },
                { id: "FEEDBACK_2", title: "2 - Fair" },
              ],
            );
          } else if (buttonId === FEEDBACK_HIGH_TEXT) {
            await whatsapp.sendInteractiveButtons(
              from,
              "Great to hear! Which number best describes your experience?",
              [
                { id: "FEEDBACK_4", title: "4 - Good" },
                { id: "FEEDBACK_5", title: "5 - Excellent" },
              ],
            );
          } else if (
            buttonId === FEEDBACK_MID_TEXT ||
            buttonId === "FEEDBACK_1" ||
            buttonId === "FEEDBACK_2" ||
            buttonId === "FEEDBACK_4" ||
            buttonId === "FEEDBACK_5"
          ) {
            await _saveFeedbackAndNotify({ from, buttonId });
          }
        }

        // Handle text replies as feedback (client types after receiving feedback_request)
        if (message.type === "text") {
          const text = (message.text?.body || "").trim().toLowerCase();
          const textRatingMap = {
            5: { label: "Excellent", score: 5 },
            excellent: { label: "Excellent", score: 5 },
            4: { label: "Good", score: 4 },
            good: { label: "Good", score: 4 },
            3: { label: "Okay", score: 3 },
            okay: { label: "Okay", score: 3 },
            ok: { label: "Okay", score: 3 },
            average: { label: "Okay", score: 3 },
            2: { label: "Fair", score: 2 },
            fair: { label: "Fair", score: 2 },
            1: { label: "Poor", score: 1 },
            poor: { label: "Poor", score: 1 },
          };
          const matched = textRatingMap[text];
          if (matched) {
            // Only treat as feedback if we recently sent them a feedback_request
            const recentFeedbackLog = await WhatsAppLog.findOne({
              recipientPhone: from,
              templateName: "feedback_request",
              createdAt: {
                $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
              },
            }).sort({ createdAt: -1 });

            if (recentFeedbackLog) {
              await _saveFeedbackAndNotify({
                from,
                rating: matched,
                lastLog: recentFeedbackLog,
              });
            }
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
  if (req.query.category && req.query.category !== "all")
    query.category = req.query.category;
  if (req.query.templateName) query.templateName = req.query.templateName;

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

  const {
    getCategory,
    getErrorHint,
    parseErrorCode,
  } = require("../services/templateCategories");
  const data = logs.map((l) => {
    const code = l.errorCode || parseErrorCode(l.errorMessage);
    return {
      ...l,
      category: l.category || getCategory(l.templateName),
      errorCode: code,
      errorHint:
        l.status === "failed" ? getErrorHint(code, l.errorMessage) : undefined,
      canRetry:
        l.status === "failed" &&
        !l.retriedAt &&
        Array.isArray(l.requestComponents),
    };
  });

  res.status(200).json({
    success: true,
    data,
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

  let message = null;
  try {
    const { buildMessagePreview } = require("../services/templatePreview");
    message = await buildMessagePreview(log);
  } catch (err) {
    console.warn("[WhatsApp] Message preview unavailable:", err.message);
  }

  res.status(200).json({ success: true, data: { ...log.toObject(), message } });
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

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/whatsapp/logs/retry — Re-send failed messages
// body: { ids?: string[], category?: "utility"|"marketing", all?: boolean }
// ─────────────────────────────────────────────────────────────────────────────
exports.retryFailed = asyncHandler(async (req, res) => {
  const { ids, category, all } = req.body || {};
  const q = { status: "failed", retriedAt: { $exists: false } };
  if (Array.isArray(ids) && ids.length) q._id = { $in: ids };
  else if (all) {
    // Bulk retry only covers recent failures so stale reminders never go out.
    q.createdAt = { $gte: new Date(Date.now() - 3 * 24 * 3600 * 1000) };
    if (category && category !== "all") q.category = category;
  } else {
    return res
      .status(400)
      .json({ success: false, message: "Provide ids or all: true" });
  }

  const logs = await WhatsAppLog.find(q).sort({ createdAt: 1 }).limit(200);
  const results = {
    total: logs.length,
    sent: 0,
    failed: 0,
    skipped: 0,
    items: [],
  };

  for (const l of logs) {
    if (!Array.isArray(l.requestComponents)) {
      results.skipped++;
      results.items.push({
        id: l._id,
        ok: false,
        error: "Old log without saved content — resend from the booking/page",
      });
      continue;
    }
    const r = await whatsapp.sendTemplate({
      to: l.recipientPhone,
      recipientName: l.recipientName,
      recipientType: l.recipientType,
      entityType: l.entityType,
      entityId: l.entityId,
      templateName: l.templateName,
      languageCode: l.languageCode,
      components: l.requestComponents,
      sentBy: req.user?._id,
      branch: l.branch,
      metadata: { ...(l.metadata || {}), retryOf: String(l._id) },
      automationType: l.automationType,
    });
    await WhatsAppLog.findByIdAndUpdate(l._id, {
      retriedAt: new Date(),
      retryLogId: r.logId,
    });
    if (r.success) results.sent++;
    else results.failed++;
    results.items.push({ id: l._id, ok: !!r.success, error: r.error });
    await new Promise((resolve) => setTimeout(resolve, 150));
  }

  res.status(200).json({ success: true, data: results });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/whatsapp/templates — per-template category + delivery health
// Uses live Meta data when WA_BUSINESS_ACCOUNT_ID is set, else static map.
// ─────────────────────────────────────────────────────────────────────────────
exports.getTemplateHealth = asyncHandler(async (req, res) => {
  const {
    TEMPLATE_CATEGORY,
    getCategory,
  } = require("../services/templateCategories");
  const agg = await WhatsAppLog.aggregate([
    {
      $group: {
        _id: { t: "$templateName", s: "$status" },
        count: { $sum: 1 },
        lastError: { $last: "$errorMessage" },
        lastCode: { $last: "$errorCode" },
      },
    },
  ]);
  const map = {};
  const ensure = (n) =>
    (map[n] ||= {
      name: n,
      category: getCategory(n),
      source: "local",
      sent: 0,
      delivered: 0,
      read: 0,
      failed: 0,
      pending: 0,
      lastError: undefined,
    });
  Object.keys(TEMPLATE_CATEGORY).forEach(ensure);
  for (const a of agg) {
    const t = ensure(a._id.t);
    t[a._id.s] = (t[a._id.s] || 0) + a.count;
    if (a._id.s === "failed") t.lastError = a.lastError;
  }

  let metaOk = false;
  const wabaId = process.env.WA_BUSINESS_ACCOUNT_ID || process.env.WA_WABA_ID;
  if (wabaId && process.env.WA_ACCESS_TOKEN) {
    try {
      const v = process.env.WA_API_VERSION || "v18.0";
      const r = await fetch(
        `https://graph.facebook.com/${v}/${wabaId}/message_templates?fields=name,category,status,quality_score&limit=200`,
        { headers: { Authorization: `Bearer ${process.env.WA_ACCESS_TOKEN}` } },
      );
      const j = await r.json();
      for (const m of j.data || []) {
        const t = ensure(m.name);
        t.category =
          String(m.category || "").toLowerCase() === "marketing"
            ? "marketing"
            : "utility";
        t.metaCategory = m.category;
        t.metaStatus = m.status;
        t.quality = m.quality_score?.score;
        t.source = "meta";
      }
      metaOk = !j.error;
    } catch (e) {}
  }

  res.status(200).json({
    success: true,
    metaConnected: metaOk,
    data: Object.values(map).sort((a, b) =>
      a.category.localeCompare(b.category),
    ),
  });
});

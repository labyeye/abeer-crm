const mongoose = require("mongoose");

const whatsAppLogSchema = new mongoose.Schema(
  {
    entityType: {
      type: String,
      enum: [
        "booking",
        "payment",
        "expense",
        "salary",
        "report",
        "photo_selection",
        "general",
      ],
      required: true,
    },
    entityId: { type: mongoose.Schema.Types.ObjectId },

    // Recipient info
    recipientType: {
      type: String,
      enum: ["client", "staff", "admin", "custom"],
      required: true,
    },
    recipientName: { type: String },
    recipientPhone: { type: String, required: true },

    // Template info
    templateName: { type: String, required: true },
    languageCode: { type: String, default: "en" },
    messageType: {
      type: String,
      enum: ["template", "text", "document", "image"],
      default: "template",
    },

    // WhatsApp Cloud API message ID (returned after successful send)
    waMessageId: { type: String },

    // Status tracking
    status: {
      type: String,
      enum: ["pending", "sent", "delivered", "read", "failed"],
      default: "pending",
    },
    sentAt: { type: Date },
    deliveredAt: { type: Date },
    readAt: { type: Date },
    failedAt: { type: Date },
    errorMessage: { type: String },

    // Context
    sentBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    branch: { type: mongoose.Schema.Types.ObjectId, ref: "Branch" },

    // Extra metadata (e.g. template variables snapshot for audit)
    metadata: { type: mongoose.Schema.Types.Mixed },

    // Meta template category + failure details (for filtering / retry)
    category: {
      type: String,
      enum: ["utility", "marketing"],
      default: "utility",
    },
    errorCode: { type: Number },
    requestComponents: { type: mongoose.Schema.Types.Mixed },
    retriedAt: { type: Date },
    retryLogId: { type: mongoose.Schema.Types.ObjectId },

    // For automated messages — prevent duplicate sends
    automationType: { type: String }, // e.g. 'event_reminder', 'quotation_followup', 'payment_followup'
  },
  { timestamps: true },
);

whatsAppLogSchema.index({ waMessageId: 1 });
whatsAppLogSchema.index({ entityType: 1, entityId: 1 });
whatsAppLogSchema.index({ status: 1 });
whatsAppLogSchema.index({ category: 1 });
whatsAppLogSchema.index({ createdAt: -1 });
whatsAppLogSchema.index({ entityId: 1, automationType: 1 });

module.exports = mongoose.model("WhatsAppLog", whatsAppLogSchema);

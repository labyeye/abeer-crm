const mongoose = require("mongoose");

const WhatsAppFeedbackSchema = new mongoose.Schema(
  {
    phone: { type: String, required: true },
    recipientName: { type: String, default: "" },
    rating: { type: String, default: "" }, // "EXCELLENT", "GOOD", "AVERAGE"
    ratingScore: { type: Number, default: 0 }, // 5, 4, 3
    bookingId: { type: mongoose.Schema.Types.ObjectId, ref: "Booking" },
    templateName: { type: String, default: "" }, // which message triggered the feedback request
    receivedAt: { type: Date, default: Date.now },
    branch: { type: mongoose.Schema.Types.ObjectId, ref: "Branch" },
  },
  { timestamps: true },
);

WhatsAppFeedbackSchema.index({ receivedAt: -1 });

module.exports =mongoose.model("WhatsAppFeedback", WhatsAppFeedbackSchema);

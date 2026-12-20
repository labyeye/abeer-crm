const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  phone: { type: String, required: true, index: true },
  contactName: String,
  direction: { type: String, enum: ["incoming", "outgoing"], required: true },
  type: { type: String, default: "text" },
  text: String,
  messageId: { type: String, required: true, unique: true },
  sentAt: { type: Date, default: Date.now },
  readAt: Date,
}, { timestamps: true });

schema.index({ phone: 1, sentAt: -1 });
module.exports = mongoose.model("WhatsAppInboxMessage", schema);

const mongoose = require("mongoose");

const activityLogSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, index: true },
    userName: String,
    userEmail: String,
    role: String,
    branch: mongoose.Schema.Types.ObjectId,
    // login | login_failed | logout | create | update | delete | action
    action: { type: String, index: true },
    entity: { type: String, index: true },
    entityId: String,
    label: String,
    summary: String,
    method: String,
    path: String,
    statusCode: Number,
    success: Boolean,
    fields: [String],
    ip: String,
    userAgent: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
activityLogSchema.index({ createdAt: -1 });

module.exports = mongoose.model("ActivityLog", activityLogSchema);

const mongoose = require("mongoose");

const advanceSchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
    },
    branch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Branch",
    },
    staff: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Staff",
      required: true,
    },
    amount: {
      type: Number,
      required: true,
    },
    remaining: {
      type: Number,
      required: true,
    },
    date: {
      type: Date,
      default: Date.now,
    },
    notes: String,
    repaymentStatus: {
      type: String,
      enum: ["not_repaid", "partial", "paid"],
      default: "not_repaid",
    },
    status: {
      type: String,
      enum: ["pending", "deducted", "returned", "rejected"],
      default: "pending",
    },
    history: [
      {
        status: String,
        updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        date: { type: Date, default: Date.now },
        remarks: String,
      },
    ],
    salary: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Salary",
    },
    targetMonth: Number,
    targetYear: Number,
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true },
);

advanceSchema.index({ staff: 1 });
advanceSchema.index({ branch: 1 });

advanceSchema.index({ createdAt: -1 });

module.exports = mongoose.model("Advance", advanceSchema);

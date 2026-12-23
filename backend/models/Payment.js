const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: "Company" },
    branch: { type: mongoose.Schema.Types.ObjectId, ref: "Branch" },
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Client",
      required: true,
    },
    booking: { type: mongoose.Schema.Types.ObjectId, ref: "Booking" },

    bookings: [{ type: mongoose.Schema.Types.ObjectId, ref: "Booking" }],

    allocations: [
      {
        booking: { type: mongoose.Schema.Types.ObjectId, ref: "Booking" },
        amount: Number,
        appliedAmount: { type: Number, default: 0 },
        advancedAmount: { type: Number, default: 0 },
      },
    ],
    invoice: { type: mongoose.Schema.Types.ObjectId, ref: "Invoice" },
    receiptNumber: { type: String },
    amount: { type: Number, required: true },
    advanceCredit: {
      type: Number,
      default: 0,
      comment: "Excess amount credited to client advance balance",
    },
    date: { type: Date, required: true },
    method: {
      type: String,
      enum: ["cash", "cheque", "bank_transfer", "upi", "card", "other"],
      default: "cash",
    },
    reference: String,
    transactionId: String,
    chequeNumber: String,
    notes: String,
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

paymentSchema.pre("validate", function (next) {
  if (this.method === "upi" && !this.transactionId) {
    this.invalidate(
      "transactionId",
      "Transaction ID is required for UPI payments",
    );
  }
  if (this.method === "bank_transfer" && !this.transactionId) {
    this.invalidate(
      "transactionId",
      "Transaction ID / Reference Number is required for Bank Transfer",
    );
  }
  if (this.method === "cheque" && !this.chequeNumber) {
    this.invalidate(
      "chequeNumber",
      "Cheque Number is required for Cheque payments",
    );
  }
  next();
});

paymentSchema.index({ client: 1 });
paymentSchema.index({ booking: 1 });
paymentSchema.index({ invoice: 1 });

paymentSchema.index({ date: -1 });
paymentSchema.index({ client: 1, date: -1 });

module.exports = mongoose.model("Payment", paymentSchema);

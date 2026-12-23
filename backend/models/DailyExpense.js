const mongoose = require("mongoose");

const DailyExpenseSchema = new mongoose.Schema(
  {
    voucherNumber: {
      type: String,
      unique: true,
      sparse: true,
    },
    date: {
      type: Date,
      default: Date.now,
    },
    paymentMethod: {
      type: String,
      enum: ["cash", "cheque", "bank_transfer", "upi"],
      default: "cash",
    },
    transactionId: String,
    chequeNumber: String,
    purpose: {
      type: String,
      required: [true, "Purpose is required"],
    },
    amount: {
      type: Number,
      required: [true, "Amount is required"],
    },
    notes: {
      type: String,
    },
    paidBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Client",
    },
    branch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Branch",
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true },
);

DailyExpenseSchema.pre("validate", function (next) {
  if (this.paymentMethod === "upi" && !this.transactionId) {
    this.invalidate(
      "transactionId",
      "Transaction ID is required for UPI payments",
    );
  }
  if (this.paymentMethod === "bank_transfer" && !this.transactionId) {
    this.invalidate(
      "transactionId",
      "Transaction ID / Reference Number is required for Bank Transfer",
    );
  }
  if (this.paymentMethod === "cheque" && !this.chequeNumber) {
    this.invalidate(
      "chequeNumber",
      "Cheque Number is required for Cheque payments",
    );
  }
  next();
});

DailyExpenseSchema.index({ date: -1 });

module.exports = mongoose.model("DailyExpense", DailyExpenseSchema);

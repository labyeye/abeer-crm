const mongoose = require("mongoose");

const BankAccountSchema = new mongoose.Schema(
  {
    holderName: {
      type: String,
      trim: true,
    },
    bankName: {
      type: String,
      trim: true,
    },
    accountNumber: {
      type: String,
      trim: true,
    },
    ifscCode: {
      type: String,
      trim: true,
      uppercase: true,
    },
  },
  { _id: false },
);

const ReimbursementItemSchema = new mongoose.Schema(
  {
    purpose: {
      type: String,
      required: [true, "Purpose is required"],
      trim: true,
    },
    qty: {
      type: Number,
      required: [true, "Quantity is required"],
      min: [1, "Quantity must be at least 1"],
      default: 1,
    },
    amount: {
      type: Number,
      required: [true, "Amount is required"],
      min: [0, "Amount cannot be negative"],
    },
    reimbursementType: {
      type: String,
      required: [true, "Reimbursement type is required"],
      enum: {
        values: ["bank transfer", "upi", "cash"],
        message: "Reimbursement type must be bank transfer, upi, or cash",
      },
      default: "cash",
    },
    status: {
      type: String,
      required: [true, "Status is required"],
      enum: {
        values: ["pending", "approved", "rejected"],
        message: "Status must be pending, approved, or rejected",
      },
      default: "pending",
    },
    bankAccountDetails: {
      type: BankAccountSchema,
      required: function () {
        return this.reimbursementType === "bank transfer";
      },
    },
    upiId: {
      type: String,
      trim: true,
      required: function () {
        return this.reimbursementType === "upi";
      },
    },
    date: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true },
);

const ReimbursementSchema = new mongoose.Schema(
  {
    staff: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Staff",
      required: false,
      index: true,
    },
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Client",
      required: false,
      index: true,
    },
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Booking",
      index: true,
    },
    items: {
      type: [ReimbursementItemSchema],
      required: [true, "At least one reimbursement item is required"],
      validate: {
        validator: function (items) {
          return items && items.length > 0;
        },
        message: "At least one reimbursement item is required",
      },
    },
    totalQty: {
      type: Number,
      default: 0,
    },
    totalAmount: {
      type: Number,
      default: 0,
    },
    notes: {
      type: String,
      trim: true,
    },
    branch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Branch",
      index: true,
    },
  },
  {
    timestamps: true,
  },
);

// Pre-save middleware to calculate totals
ReimbursementSchema.pre("save", function (next) {
  if (this.items && this.items.length > 0) {
    this.totalQty = this.items.reduce((sum, item) => sum + (item.qty || 0), 0);
    this.totalAmount = this.items.reduce(
      (sum, item) => sum + (item.amount || 0),
      0,
    );
  } else {
    this.totalQty = 0;
    this.totalAmount = 0;
  }
  next();
});

// Indexes for efficient queries
ReimbursementSchema.index({ createdAt: -1 });
ReimbursementSchema.index({ "items.status": 1 });
ReimbursementSchema.index({ staff: 1, createdAt: -1 });

module.exports = mongoose.model("Reimbursement", ReimbursementSchema);

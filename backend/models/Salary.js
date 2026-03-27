const mongoose = require("mongoose");

const salarySchema = new mongoose.Schema({
  company: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Company",
    // company may be optional in some deployments where branch is primary
    // keep it nullable to avoid validation errors when company id isn't available on the user
    required: false,
  },
  branch: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Branch",
    required: true,
  },
  staff: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Staff",
    required: true,
  },
  month: {
    type: Number,
    required: function () {
      return !this.date;
    }, // required if not daily
  },
  year: {
    type: Number,
    required: function () {
      return !this.date;
    }, // required if not daily
  },
  date: {
    type: Date, // for daily salaries
    required: false,
  },
  // For per_task staff: track which tasks/services are being paid
  paidTasks: [
    {
      taskKey: String,
      taskId: String,
      booking: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Booking",
      },
      bookingNumber: String,
      service: String,
      serviceType: [String],
      taskDate: Date,
      taskRate: Number,
      taskCount: {
        type: Number,
        default: 1,
      },
      amount: Number,
      paymentDate: Date, // Payment date for this specific task
      transactionId: String,
      paymentMethod: String,
      paymentReference: String,
    },
  ],
  basicSalary: {
    type: Number,
    required: true,
  },
  allowances: {
    type: Number,
    default: 0,
  },
  overtime: {
    hours: {
      type: Number,
      default: 0,
    },
    rate: {
      type: Number,
      default: 0,
    },
    amount: {
      type: Number,
      default: 0,
    },
  },
  deductions: {
    loan: {
      type: Number,
      default: 0,
    },
    emi: {
      type: Number,
      default: 0,
    },
    advance: {
      type: Number,
      default: 0,
    },
    other: {
      type: Number,
      default: 0,
    },
    total: {
      type: Number,
      default: 0,
    },
  },
  attendance: {
    totalDays: {
      type: Number,
      default: 0,
    },
    presentDays: {
      type: Number,
      default: 0,
    },
    absentDays: {
      type: Number,
      default: 0,
    },
    lateDays: {
      type: Number,
      default: 0,
    },
    halfDays: {
      type: Number,
      default: 0,
    },
  },
  performance: {
    score: {
      type: Number,
      default: 100,
    },
    bonus: {
      type: Number,
      default: 0,
    },
    penalty: {
      type: Number,
      default: 0,
    },
  },
  netSalary: {
    type: Number,
    required: true,
  },
  // Human readable period, e.g. "September 2025"
  period: {
    type: String,
  },
  advanceSchedule: {
    total: { type: Number, default: 0 },
    months: { type: Number, default: 0 },
    monthly: { type: Number, default: 0 },
  },
  paymentStatus: {
    type: String,
    enum: ["pending", "paid", "partial"],
    default: "pending",
  },
  paymentDate: Date,
  paymentMethod: {
    type: String,
    enum: ["cash", "bank_transfer", "cheque", "upi", "other"],
    default: "bank_transfer",
  },
  transactionId: String,
  chequeNumber: String,
  paymentReference: String,
  notes: String,
  isDeleted: {
    type: Boolean,
    default: false,
  },
});

salarySchema.pre("validate", function (next) {
  // Validation for payment details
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

salarySchema.index({ company: 1, branch: 1 });
salarySchema.index({ staff: 1 });
salarySchema.index({ month: 1, year: 1 });
salarySchema.index({ paymentStatus: 1 });

salarySchema.index(
  { staff: 1, month: 1, year: 1 },
  { unique: true, sparse: true },
);
salarySchema.index({ staff: 1, date: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model("Salary", salarySchema);

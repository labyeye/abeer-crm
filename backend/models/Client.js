const mongoose = require("mongoose");
const { nextClientCode } = require("../utils/clientCode");

const clientSchema = new mongoose.Schema(
  {
    branch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Branch",
      required: true,
    },
    // Shown to people as "Client ID", e.g. LABH20261223A. Never changes.
    clientCode: { type: String, unique: true, sparse: true, immutable: true },
    name: {
      type: String,
      required: true,
    },
    phone: {
      type: String,
      required: true,
    },
    email: String,
    alternatePhone: { type: String, trim: true },
    whatsapp: String,
    // Small data URL. Left out of queries unless asked for, so bookings,
    // payments and client lists stay light: use GET /clients?photos=only.
    avatarUrl: {
      type: String,
      select: false,
      maxlength: [400000, "Photo is too large. Choose a smaller one."],
      validate: {
        validator: (v) =>
          !v || /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(v),
        message: "Photo must be a JPG, PNG or WebP image",
      },
    },
    address: {
      street: String,
      city: String,
      state: String,
      pincode: String,
    },
    reference: {
      source: String,
      name: String,
      phone: String,
    },
    category: {
      type: String,
      enum: ["individual", "professional"],
      default: "individual",
    },
    password: {
      type: String,
      required: true,
      minlength: 6,
    },
    status: {
      type: String,
      enum: ["active", "inactive", "blacklisted", "lead"],
      default: "active",
    },
    totalBookings: {
      type: Number,
      default: 0,
    },
    totalSpent: {
      type: Number,
      default: 0,
    },
    advanceBalance: {
      type: Number,
      default: 0,
      comment: "Credit balance when client pays more than booking amount",
    },
    lastBookingDate: Date,
    notes: String,
    tags: [String],

    aadharNumber: String,
    panNumber: String,
    gstNumber: String,
    isDeleted: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  },
);

clientSchema.index({ branch: 1 });
clientSchema.index({ phone: 1 });
clientSchema.index({ email: 1 });

clientSchema.index({ createdAt: -1 });
clientSchema.index({ branch: 1, createdAt: -1 });

clientSchema.pre("save", async function () {
  if (this.isNew && !this.clientCode)
    this.clientCode = await nextClientCode(this.name, this.createdAt);
});

module.exports = mongoose.model("Client", clientSchema);

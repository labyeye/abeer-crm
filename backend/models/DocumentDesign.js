const mongoose = require("mongoose");

// Saved designs: ID cards (many, by name) and per-document customisations
// such as "invoice" (one each, named "default").
const documentDesignSchema = new mongoose.Schema(
  {
    type: { type: String, required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    design: { type: mongoose.Schema.Types.Mixed, required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, minimize: false },
);

documentDesignSchema.index({ type: 1, name: 1 }, { unique: true });

module.exports = mongoose.model("DocumentDesign", documentDesignSchema);

const mongoose = require("mongoose");

const ServiceCategorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true },

    types: { type: [String], default: [] },

    type: { type: String },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    company: { type: mongoose.Schema.Types.ObjectId, ref: "Branch" },
  },
  { timestamps: true },
);

module.exports = mongoose.model("ServiceCategory", ServiceCategorySchema);

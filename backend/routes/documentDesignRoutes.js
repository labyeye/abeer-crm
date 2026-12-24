const express = require("express");
const router = express.Router();
const asyncHandler = require("../utils/asyncHandler");
const DocumentDesign = require("../models/DocumentDesign");
const { DESIGN_TYPES } = require("../utils/documentDesigns");
const { protect, authorize } = require("../middleware/auth");

const canEdit = authorize("chairman", "admin", "company_admin", "branch_admin");
const MAX_BYTES = 8 * 1024 * 1024; // MongoDB documents are capped at 16 MB

const checkType = (req, res, next) =>
  DESIGN_TYPES.includes(req.params.type)
    ? next()
    : res.status(400).json({ success: false, message: "Unknown design type" });

router.get(
  "/:type",
  protect,
  checkType,
  asyncHandler(async (req, res) => {
    const data = await DocumentDesign.find({ type: req.params.type })
      .select("name design updatedAt")
      .sort({ name: 1 })
      .lean();
    res.json({ success: true, data });
  }),
);

router.put(
  "/:type",
  protect,
  canEdit,
  checkType,
  asyncHandler(async (req, res) => {
    const { name, design } = req.body || {};
    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 120 ||
      !design ||
      typeof design !== "object" ||
      Array.isArray(design)
    ) {
      return res
        .status(400)
        .json({ success: false, message: "Design name and content are required" });
    }
    if (
      req.params.type.startsWith("receipt-") &&
      (name.trim() !== "default" ||
        !Array.isArray(design.fields) ||
        typeof design.template !== "string")
    ) {
      return res
        .status(400)
        .json({ success: false, message: "Receipt template is not valid" });
    }
    if (Buffer.byteLength(JSON.stringify(design)) > MAX_BYTES) {
      return res.status(413).json({
        success: false,
        message: "Design is too large. Use smaller images.",
      });
    }
    const data = await DocumentDesign.findOneAndUpdate(
      { type: req.params.type, name: name.trim() },
      { $set: { design, updatedBy: req.user._id } },
      { new: true, upsert: true, runValidators: true },
    ).lean();
    res.json({ success: true, data });
  }),
);

router.delete(
  "/:type",
  protect,
  canEdit,
  checkType,
  asyncHandler(async (req, res) => {
    await DocumentDesign.deleteOne({
      type: req.params.type,
      name: String(req.query.name || ""),
    });
    res.json({ success: true });
  }),
);

module.exports = router;

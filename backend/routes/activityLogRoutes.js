const express = require("express");
const router = express.Router();
const { protect, authorize } = require("../middleware/auth");
const asyncHandler = require("../utils/asyncHandler");
const ActivityLog = require("../models/ActivityLog");

// GET /api/activity-logs?action=&entity=&success=&search=&startDate=&endDate=&page=&limit=
router.get(
  "/",
  protect,
  authorize("chairman", "admin"),
  asyncHandler(async (req, res) => {
    const {
      action,
      entity,
      success,
      search,
      startDate,
      endDate,
      page = 1,
      limit = 50,
    } = req.query;
    const q = {};
    if (action && action !== "all") q.action = action;
    if (entity && entity !== "all") q.entity = entity;
    if (success === "true" || success === "false")
      q.success = success === "true";
    if (search) {
      const rx = {
        $regex: String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        $options: "i",
      };
      q.$or = [
        { userName: rx },
        { userEmail: rx },
        { summary: rx },
        { label: rx },
      ];
    }
    if (startDate || endDate) {
      q.createdAt = {};
      if (startDate) q.createdAt.$gte = new Date(startDate);
      if (endDate) {
        const e = new Date(endDate);
        e.setHours(23, 59, 59, 999);
        q.createdAt.$lte = e;
      }
    }
    const p = Math.max(1, parseInt(page, 10));
    const l = Math.min(200, parseInt(limit, 10) || 50);
    const [data, total, entities] = await Promise.all([
      ActivityLog.find(q)
        .sort({ createdAt: -1 })
        .skip((p - 1) * l)
        .limit(l)
        .lean(),
      ActivityLog.countDocuments(q),
      ActivityLog.distinct("entity"),
    ]);
    res.json({
      success: true,
      data,
      entities: entities.filter(Boolean).sort(),
      pagination: {
        total,
        page: p,
        limit: l,
        pages: Math.max(1, Math.ceil(total / l)),
      },
    });
  }),
);

module.exports = router;

const express = require("express");
const router = express.Router();
const {
  createReimbursement,
  getReimbursements,
  getReimbursementById,
  updateReimbursement,
  deleteReimbursement,
  updateItemStatus,
} = require("../controller/reimbursementController");
const { protect } = require("../middleware/auth");

// All routes require authentication
router.use(protect);

// Main CRUD routes
router.route("/").post(createReimbursement).get(getReimbursements);

router
  .route("/:id")
  .get(getReimbursementById)
  .put(updateReimbursement)
  .delete(deleteReimbursement);

// Update item status
router.patch("/:id/item/:itemId/status", updateItemStatus);

module.exports = router;

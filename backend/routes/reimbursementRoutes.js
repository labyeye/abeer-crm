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


router.use(protect);


router.route("/").post(createReimbursement).get(getReimbursements);

router
  .route("/:id")
  .get(getReimbursementById)
  .put(updateReimbursement)
  .delete(deleteReimbursement);


router.patch("/:id/item/:itemId/status", updateItemStatus);

module.exports = router;

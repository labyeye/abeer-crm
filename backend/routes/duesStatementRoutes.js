const express = require("express");
const router = express.Router();
const {
  getPublicDuesStatementData,
  getDuesStatementPdf,
} = require("../controller/duesStatementController");
const { protect, authorize } = require("../middleware/auth");

router.get("/public-data", getPublicDuesStatementData);

router.get(
  "/pdf/:clientId",
  protect,
  authorize("chairman", "company_admin", "branch_admin"),
  getDuesStatementPdf,
);

module.exports = router;

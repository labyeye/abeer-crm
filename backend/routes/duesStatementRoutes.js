const express = require("express");
const router = express.Router();
const {
  getPublicDuesStatementData,
} = require("../controller/duesStatementController");

router.get("/public-data", getPublicDuesStatementData);

module.exports = router;

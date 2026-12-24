const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/auth");
const {
  register,
  login,
  getMe,
  switchRole,
  changePassword,
  updateMyPhoto,
} = require("../controller/authController");

router.post("/register", register);
router.post("/login", login);
router.get("/me", protect, getMe);
router.post("/switch-role", protect, switchRole);
router.put("/change-password", protect, changePassword);
router.put("/photo", protect, updateMyPhoto);

module.exports = router;

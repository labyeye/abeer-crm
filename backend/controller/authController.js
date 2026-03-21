const User = require("../models/User");
const Client = require("../models/Client");
const Staff = require("../models/Staff");
const bcrypt = require("bcryptjs");
const { generateToken } = require("../config/jwt");
const asyncHandler = require("../utils/asyncHandler");

exports.register = asyncHandler(async (req, res, next) => {
  const { name, email, password, phone, role } = req.body;

  const userExists = await User.findOne({ email });
  if (userExists) {
    return res
      .status(400)
      .json({ success: false, message: "User already exists" });
  }

  const user = await User.create({
    name,
    email,
    password,
    phone,
    role: role || "staff",
  });

  const token = generateToken(user._id, user.role);

  res.status(201).json({
    success: true,
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
    },
  });
});

exports.login = asyncHandler(async (req, res, next) => {
  const { email, password } = req.body;

  console.log("🔐 Login attempt for email:", email);
  let user = await User.findOne({ email }).select("+password");
  if (user) {
    console.log("✅ User found:", user.name, "Role:", user.role);
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      console.log("❌ Password mismatch for user:", user.name);
      return res
        .status(401)
        .json({ success: false, message: "Invalid credentials" });
    }

    user.lastLogin = Date.now();
    await user.save();
    let availableRoles = [user.role];
    let staffRecord = null;
    let effectiveRole = user.role;
    if (user.role === "staff") {
      staffRecord = await Staff.findOne({ user: user._id });
      if (staffRecord) {
        const addRoles = Array.isArray(staffRecord.additionalRoles)
          ? staffRecord.additionalRoles.map((r) =>
              String(r || "").toLowerCase(),
            )
          : [];
        if (addRoles.length > 0) {
          if (addRoles.includes("chairman")) {
            effectiveRole = "chairman";
          } else {
            effectiveRole = addRoles[0];
          }
          availableRoles = [
            effectiveRole,
            "staff",
            ...addRoles.filter((r) => r !== effectiveRole),
          ];
        } else {
          const designation = String(
            staffRecord.designation || "",
          ).toLowerCase();
          if (designation.includes("chairman")) {
            effectiveRole = "chairman";
            availableRoles = [
              "chairman",
              ...(staffRecord.additionalRoles || []),
            ];
          }
        }
      }
    }

    const token = generateToken(user._id, effectiveRole);
    console.log(
      "🎫 Token generated for user:",
      user.name,
      "Effective Role:",
      effectiveRole,
      "Available roles:",
      availableRoles,
    );

    return res.status(200).json({
      success: true,
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: effectiveRole,
        phone: user.phone,
        branchId: user.branch,
        availableRoles: availableRoles,
        additionalRoles: staffRecord ? staffRecord.additionalRoles || [] : [],
        staffId: staffRecord ? staffRecord._id : null,
      },
    });
  }
  const client = await Client.findOne({ email }).select("+password");
  if (!client) {
    console.log("❌ No user or client found for email:", email);
    return res
      .status(401)
      .json({ success: false, message: "Invalid credentials" });
  }

  const matchClient = await bcrypt.compare(password, client.password);
  if (!matchClient) {
    console.log("❌ Password mismatch for client:", client.name);
    return res
      .status(401)
      .json({ success: false, message: "Invalid credentials" });
  }
  const clientToken = generateToken(client._id, "client");
  client.lastLogin = Date.now();
  await client.save();

  return res.status(200).json({
    success: true,
    token: clientToken,
    user: {
      id: client._id,
      name: client.name,
      email: client.email,
      role: "client",
      phone: client.phone,
      branchId: client.branch,
      category: client.category,
    },
  });
});

exports.getMe = asyncHandler(async (req, res, next) => {
  const user = req.user;

  if (!user) {
    return res.status(401).json({ success: false, message: "Not authorized" });
  }

  let availableRoles = [user.role || "client"];
  let staffRecord = null;
  let effectiveRole = user.role || "client";
  if (user.role === "staff") {
    staffRecord = await Staff.findOne({ user: user._id });
    if (staffRecord) {
      const addRoles = Array.isArray(staffRecord.additionalRoles)
        ? staffRecord.additionalRoles.map((r) => String(r || "").toLowerCase())
        : [];
      if (addRoles.length > 0) {
        if (addRoles.includes("chairman")) {
          effectiveRole = "chairman";
        } else {
          effectiveRole = addRoles[0];
        }
        availableRoles = [
          effectiveRole,
          "staff",
          ...addRoles.filter((r) => r !== effectiveRole),
        ];
      } else {
        const designation = String(staffRecord.designation || "").toLowerCase();
        if (designation.includes("chairman")) {
          effectiveRole = "chairman";
          availableRoles = ["chairman", ...(staffRecord.additionalRoles || [])];
        }
      }
    }
  }

  res.status(200).json({
    success: true,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: effectiveRole,
      phone: user.phone,
      branchId: user.branch || user.branchId,
      availableRoles: availableRoles,
      additionalRoles: staffRecord ? staffRecord.additionalRoles || [] : [],
      staffId: staffRecord ? staffRecord._id : null,
      category: user.category,
    },
  });
});
exports.changePassword = asyncHandler(async (req, res, next) => {
  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword) {
    return res.status(400).json({ success: false, message: 'Please provide current and new password' });
  }

  if (newPassword.length < 6) {
    return res.status(400).json({ success: false, message: 'New password must be at least 6 characters' });
  }

  // Handle both staff/admin/chairman (User model) and client (Client model)
  let account = await User.findById(req.user.id).select('+password');

  if (!account) {
    account = await Client.findById(req.user.id).select('+password');
    if (!account) {
      return res.status(404).json({ success: false, message: 'Account not found' });
    }

    const isMatch = await bcrypt.compare(currentPassword, account.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Current password is incorrect' });
    }

    account.password = await bcrypt.hash(newPassword, 10);
    await account.save();
    return res.status(200).json({ success: true, message: 'Password updated successfully' });
  }

  const isMatch = await account.comparePassword(currentPassword);
  if (!isMatch) {
    return res.status(401).json({ success: false, message: 'Current password is incorrect' });
  }

  account.password = newPassword; // User model pre-save hook will hash it
  await account.save();

  res.status(200).json({ success: true, message: 'Password updated successfully' });
});

exports.switchRole = asyncHandler(async (req, res, next) => {
  const { newRole } = req.body;
  const user = await User.findById(req.user.id);
  if (!user) {
    return res.status(404).json({ success: false, message: "User not found" });
  }
  const staffRecord = await Staff.findOne({ user: user._id });
  if (!staffRecord) {
    return res
      .status(403)
      .json({ success: false, message: "Only staff can switch roles" });
  }
  const addRoles = staffRecord.additionalRoles || [];
  const designation = String(staffRecord.designation || "").toLowerCase();
  const availableRoles = ["staff", ...addRoles];
  if (
    designation.includes("chairman") &&
    !availableRoles.includes("chairman")
  ) {
    availableRoles.unshift("chairman");
  }
  if (!availableRoles.includes(newRole)) {
    return res.status(403).json({
      success: false,
      message: "You do not have access to this role",
      availableRoles,
    });
  }
  user.role = newRole;
  await user.save();
  const token = generateToken(user._id, newRole);
  res.status(200).json({
    success: true,
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: newRole,
      phone: user.phone,
      branchId: user.branch,
      availableRoles: availableRoles,
      staffId: staffRecord._id,
    },
  });
});

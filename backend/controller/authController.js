const User = require('../models/User');
const Client = require('../models/Client');
const Staff = require('../models/Staff');
const bcrypt = require('bcryptjs');
const { generateToken } = require('../config/jwt');
const asyncHandler = require('../utils/asyncHandler');




exports.register = asyncHandler(async (req, res, next) => {
  const { name, email, password, phone, role } = req.body;

  
  const userExists = await User.findOne({ email });
  if (userExists) {
    return res.status(400).json({ success: false, message: 'User already exists' });
  }

  
  const user = await User.create({
    name,
    email,
    password,
    phone,
    role: role || 'staff' 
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
      phone: user.phone
    }
  });
});




exports.login = asyncHandler(async (req, res, next) => {
  const { email, password } = req.body;

  console.log('🔐 Login attempt for email:', email);

  
  // Try to find in User collection first
  let user = await User.findOne({ email }).select('+password');
  if (user) {
    console.log('✅ User found:', user.name, 'Role:', user.role);
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      console.log('❌ Password mismatch for user:', user.name);
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    user.lastLogin = Date.now();
    await user.save();

    // Determine effective role to return: if this user is a staff member whose
    // designation contains 'chairman' (case-insensitive), treat them as 'chairman'
    // and grant full access. We still fetch the staff record for metadata.
    let availableRoles = [user.role];
    let staffRecord = null;
    let effectiveRole = user.role;
    if (user.role === 'staff') {
      staffRecord = await Staff.findOne({ user: user._id });
      if (staffRecord) {
        const addRoles = Array.isArray(staffRecord.additionalRoles)
          ? staffRecord.additionalRoles.map((r) => String(r || '').toLowerCase())
          : [];

        // Priority 1: If explicit additional roles exist, use them (prefer 'chairman' when present).
        if (addRoles.length > 0) {
          if (addRoles.includes('chairman')) {
            effectiveRole = 'chairman';
          } else {
            // Use the first additional role as the effective role
            effectiveRole = addRoles[0];
          }
          availableRoles = [effectiveRole, 'staff', ...addRoles.filter((r) => r !== effectiveRole)];
        } else {
          // Priority 2: Fallback to designation text
          const designation = String(staffRecord.designation || '').toLowerCase();
          if (designation.includes('chairman')) {
            effectiveRole = 'chairman';
            availableRoles = ['chairman', ...(staffRecord.additionalRoles || [])];
          }
        }
      }
    }

    const token = generateToken(user._id, effectiveRole);
    console.log('🎫 Token generated for user:', user.name, 'Effective Role:', effectiveRole, 'Available roles:', availableRoles);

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
        staffId: staffRecord ? staffRecord._id : null
      }
    });
  }

  // Fallback: try Client login (clients have their own password field)
  const client = await Client.findOne({ email }).select('+password');
  if (!client) {
    console.log('❌ No user or client found for email:', email);
    return res.status(401).json({ success: false, message: 'Invalid credentials' });
  }

  const matchClient = await bcrypt.compare(password, client.password);
  if (!matchClient) {
    console.log('❌ Password mismatch for client:', client.name);
    return res.status(401).json({ success: false, message: 'Invalid credentials' });
  }

  // generate a token for client users with role 'client'
  const clientToken = generateToken(client._id, 'client');
  client.lastLogin = Date.now();
  await client.save();

  return res.status(200).json({
    success: true,
    token: clientToken,
    user: {
      id: client._id,
      name: client.name,
      email: client.email,
      role: 'client',
      phone: client.phone,
      branchId: client.branch
    }
  });
});




exports.getMe = asyncHandler(async (req, res, next) => {
  const user = await User.findById(req.user.id);
  
  // Check if user is staff and has additional roles. If the staff's designation
  // contains 'chairman', expose role as 'chairman' so frontend treats them with full access.
  let availableRoles = [user.role];
  let staffRecord = null;
  let effectiveRole = user.role;
  if (user.role === 'staff') {
    staffRecord = await Staff.findOne({ user: user._id });
    if (staffRecord) {
      const addRoles = Array.isArray(staffRecord.additionalRoles)
        ? staffRecord.additionalRoles.map((r) => String(r || '').toLowerCase())
        : [];

      // Prioritize additionalRoles first
      if (addRoles.length > 0) {
        if (addRoles.includes('chairman')) {
          effectiveRole = 'chairman';
        } else {
          effectiveRole = addRoles[0];
        }
        availableRoles = [effectiveRole, 'staff', ...addRoles.filter((r) => r !== effectiveRole)];
      } else {
        const designation = String(staffRecord.designation || '').toLowerCase();
        if (designation.includes('chairman')) {
          effectiveRole = 'chairman';
          availableRoles = ['chairman', ...(staffRecord.additionalRoles || [])];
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
      branchId: user.branch,
      availableRoles: availableRoles,
      staffId: staffRecord ? staffRecord._id : null
    }
  });
});

// Switch role for staff with additional roles
exports.switchRole = asyncHandler(async (req, res, next) => {
  const { newRole } = req.body;
  
  const user = await User.findById(req.user.id);
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found' });
  }

  // Check if user is staff
  const staffRecord = await Staff.findOne({ user: user._id });
  if (!staffRecord) {
    return res.status(403).json({ success: false, message: 'Only staff can switch roles' });
  }

  // Build availableRoles: always include 'staff', plus any additionalRoles.
  // If the staff's designation contains 'chairman', expose 'chairman' as well.
  const addRoles = staffRecord.additionalRoles || [];
  const designation = String(staffRecord.designation || '').toLowerCase();
  const availableRoles = ['staff', ...addRoles];
  if (designation.includes('chairman') && !availableRoles.includes('chairman')) {
    availableRoles.unshift('chairman');
  }

  // Validate newRole
  if (!availableRoles.includes(newRole)) {
    return res.status(403).json({ 
      success: false, 
      message: 'You do not have access to this role',
      availableRoles 
    });
  }

  // Update user role
  user.role = newRole;
  await user.save();

  // Generate new token with updated role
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
      staffId: staffRecord._id
    }
  });
});
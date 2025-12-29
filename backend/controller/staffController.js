const Staff = require("../models/Staff");
const User = require("../models/User");
const Branch = require("../models/Branch");
const Attendance = require("../models/Attendance");
const Salary = require("../models/Salary");
const Advance = require("../models/Advance");
const mongoose = require("mongoose");
const asyncHandler = require("../utils/asyncHandler");
const ErrorResponse = require("../utils/ErrorResponse");
const { updateBranchEmployeeCount } = require("../utils/branchUtils");

const getExpectedSalaryForStaff = (staff) => {
  if (!staff) return 0;
  const sType = (staff.staffType || "").toString().toLowerCase();
  const isDaily = /daily|per_day|per-day|day/.test(sType);
  if (isDaily) {
    return Number(staff.dailyRate || 0);
  }
  if (sType === "per_task") return 0;
  return Number(staff.salary?.basic || staff.salary || staff.rate || 0);
};

const getAllStaff = asyncHandler(async (req, res) => {
  const { branch, status, department, search } = req.query;

  let query = {};

  // RBAC: Role-based filtering
  const userRole = String(req.user.role || "").trim().toLowerCase();
  
  console.log("🔍 getAllStaff called");
  console.log("👤 User role:", userRole);
  console.log("📋 Query params:", req.query);
  console.log("🆔 User ID:", req.user._id);
  console.log("📧 User email:", req.user.email);
  
  // Staff role: Only return their own record
  if (userRole === "staff") {
    const staffRecord = await Staff.findOne({ user: req.user._id });
    if (!staffRecord) {
      return res.status(403).json({ success: false, message: "Staff record not found" });
    }
    return res.status(200).json({
      success: true,
      count: 1,
      data: [staffRecord],
    });
  }
  
  // Client role: No access to staff list
  if (userRole === "client") {
    return res.status(403).json({ success: false, message: "Clients cannot view staff data" });
  }

  // Branch Admin: Only their branch staff
  if (userRole === "admin" || userRole === "branch_admin" || userRole === "manager") {
    const userBranch = await Branch.findOne({ admin: req.user.id });
    if (userBranch) {
      query.branch = userBranch._id;
      console.log("Branch admin filtering staff for branch:", userBranch._id);
    } else {
      return res.status(403).json({ success: false, message: "Branch not found for admin" });
    }
  }

  // Chairman: Can filter by branch or see all
  if (userRole === "chairman") {
    console.log("✅ Chairman detected - no default branch filter");
    if (branch) {
      console.log("🏢 Chairman filtering by branch:", branch);
      query.branch = branch;
    } else {
      console.log("🌍 Chairman seeing ALL staff (no branch filter)");
    }
  }

  if (status) query.status = status;
  if (department) query.department = department;

  if (search) {
    query.$or = [
      { employeeId: { $regex: search, $options: "i" } },
      { designation: { $regex: search, $options: "i" } },
      { department: { $regex: search, $options: "i" } },
    ];
  }

  console.log("🔎 Final MongoDB query:", JSON.stringify(query, null, 2));

  const staff = await Staff.find(query)
    .populate("user", "name email phone")
    .populate("branch", "name code companyName")
    .sort({ createdAt: -1 });

  console.log("📊 Staff found:", staff.length);

  res.status(200).json({
    success: true,
    count: staff.length,
    data: staff,
  });
});

const getStaff = asyncHandler(async (req, res, next) => {
  const staff = await Staff.findById(req.params.id)
    .populate("user", "name email phone")
    .populate("branch", "name code companyName");

  if (!staff) {
    return next(new ErrorResponse("Staff not found", 404));
  }

  // RBAC: Role-based access control
  const userRole = String(req.user.role || "").trim().toLowerCase();
  
  // Staff can only view their own record
  if (userRole === "staff") {
    if (staff.user._id.toString() !== req.user._id.toString()) {
      return next(new ErrorResponse("Access denied: You can only view your own profile", 403));
    }
  }
  
  // Client cannot view staff
  if (userRole === "client") {
    return next(new ErrorResponse("Access denied: Clients cannot view staff data", 403));
  }
  
  // Branch Admin can only view staff in their branch
  if (userRole === "admin" || userRole === "branch_admin" || userRole === "manager") {
    const userBranch = await Branch.findOne({ admin: req.user.id });
    if (!userBranch || staff.branch._id.toString() !== userBranch._id.toString()) {
      return next(new ErrorResponse("Access denied: You can only view staff in your branch", 403));
    }
  }

  res.status(200).json({
    success: true,
    data: staff,
  });
});

const createStaff = asyncHandler(async (req, res, next) => {
  const {
    employeeId,
    staffType,
    designation,
    department,
    joiningDate,
    salary,
    bankDetails,
    contactInfo,
    documents,
    maritalStatus,
    children,
    grandfatherName,
    education,
    branch,
    name,
    email,
    phone,
    password,
    address,
    fatherName,
    motherName,
    aadharNumbers,
    contacts,
    referredBy,
  } = req.body;
  
  // RBAC: Only Chairman and Branch Admin can create staff
  const userRole = String(req.user.role || "").trim().toLowerCase();
  
  if (userRole === "staff") {
    return next(new ErrorResponse("Access denied: Staff cannot create other staff", 403));
  }
  
  if (userRole === "client") {
    return next(new ErrorResponse("Access denied: Clients cannot create staff", 403));
  }
  
  // accept structured experience array if provided
  let experience = req.body.experience;
  if (experience && Array.isArray(experience)) {
    experience = experience.map((exp) => ({
      company: exp.company || exp.companyName || exp.company_name || "",
      role: exp.role || exp.position || "",
      location: exp.location || "",
      startDate: exp.startDate
        ? new Date(exp.startDate)
        : exp.start
        ? new Date(exp.start)
        : undefined,
      endDate: exp.endDate
        ? new Date(exp.endDate)
        : exp.end
        ? new Date(exp.end)
        : undefined,
      description: exp.description || "",
    }));
  } else {
    experience = [];
  }
  // normalize education array if provided (support subject-wise marks or legacy marks field)
  let normalizedEducation = [];
  if (education && Array.isArray(education)) {
    normalizedEducation = education.map((ed) => {
      const subjectsRaw = ed.subjects;
      let subjects = [];
      if (Array.isArray(subjectsRaw)) {
        subjects = subjectsRaw
          .map((s) => ({
            name: s.name || s.subject || s.subjectName || "",
            marks:
              s.marks !== undefined
                ? Number(s.marks)
                : s.score !== undefined
                ? Number(s.score)
                : undefined,
          }))
          .filter((s) => s.name);
      } else if (ed.marks !== undefined) {
        // legacy single marks field -> convert to a single subject entry
        subjects = [
          { name: ed.subjectName || "Overall", marks: Number(ed.marks) },
        ];
      }

      // Determine institution and type (type is required by schema)
      const institution =
        ed.institution || ed.school || ed.college || ed.institutionName || "";
      // Infer type from ed.type or degree keywords, default to 'college'
      let t = (ed.type || "").toString().toLowerCase();
      if (!["school", "college", "university"].includes(t)) {
        const degreeGuess = (ed.degree || ed.class || "")
          .toString()
          .toLowerCase();
        if (/school|class|ssc|hs|10th|12th/i.test(degreeGuess)) t = "school";
        else if (
          /college|bachelor|bs|ba|bsc|btech|ba|diploma/i.test(degreeGuess)
        )
          t = "college";
        else if (/master|ms|ma|mtech|phd|university/i.test(degreeGuess))
          t = "university";
        else t = "college";
      }

      return {
        degree: ed.degree || ed.class || ed.qualification || "",
        institution:
          institution ||
          (ed.degree
            ? String(ed.degree).substring(0, 100)
            : "Unknown Institution"),
        type: t,
        year: ed.year
          ? Number(ed.year)
          : ed.passedYear
          ? Number(ed.passedYear)
          : undefined,
        subjects,
      };
    });
  } else {
    normalizedEducation = [];
  }

  const existingEmployeeId = await Staff.findOne({
    employeeId,
  });
  if (existingEmployeeId) {
    return next(new ErrorResponse("Employee ID already exists", 400));
  }

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    return next(new ErrorResponse("User email already exists", 400));
  }

  const newUser = await User.create({
    name,
    email,
    phone,
    password,
    role: "staff",
    company: req.user.company,
  });

  let branchId = branch;

  // RBAC: Branch Admin can only add staff to their own branch
  if (userRole === "admin" || userRole === "branch_admin" || userRole === "manager") {
    const userBranch = await Branch.findOne({ admin: req.user.id });
    if (userBranch) {
      branchId = userBranch._id;
      console.log(
        "Branch admin auto-assigning staff to branch:",
        userBranch._id
      );
    } else {
      return next(new ErrorResponse("Branch not found for admin user", 400));
    }
  } else if (userRole === "chairman") {
    if (!branchId) {
      return next(
        new ErrorResponse(
          "Branch is required for chairman to create staff",
          400
        )
      );
    }

    if (branchId && !mongoose.Types.ObjectId.isValid(branchId)) {
      const branchDoc = await Branch.findOne({ code: branchId });
      if (!branchDoc) {
        return next(new ErrorResponse("Branch code not found", 400));
      }
      branchId = branchDoc._id;
    }
  }

  // Set branch for new user
  newUser.branch = branchId;
  await newUser.save();

  const staffData = {
    user: newUser._id,
    branch: branchId,
    employeeId,
    staffType,
    designation,
    department,
    joiningDate,
    salary: salary.basic + (salary.allowances || 0),
    bankDetails,
    contactInfo,
    documents,
    maritalStatus,
    children,
    grandfatherName,
    education: normalizedEducation,
    name,
    phone,
    address,
    fatherName,
    motherName,
    aadharNumbers,
    contacts,
    referredBy,
    experience,
  };

  // Handle additional roles (e.g., chairman, company_admin)
  if (req.body.additionalRoles && Array.isArray(req.body.additionalRoles)) {
    const validRoles = ['chairman', 'company_admin', 'branch_head', 'admin'];
    staffData.additionalRoles = req.body.additionalRoles.filter(role => validRoles.includes(role));
  }

  // allow avatarUrl (base64 or remote url) to be set from the frontend
  if (req.body.avatarUrl) {
    staffData.avatarUrl = req.body.avatarUrl;
  }

  const staff = await Staff.create(staffData);

  await updateBranchEmployeeCount(staff.branch);

  res.status(201).json({
    success: true,
    data: staff,
  });
});

const updateStaff = asyncHandler(async (req, res, next) => {
  const staff = await Staff.findById(req.params.id);

  if (!staff || staff.isDeleted) {
    return next(new ErrorResponse("Staff not found", 404));
  }

  // RBAC: Role-based access control
  const userRole = String(req.user.role || "").trim().toLowerCase();
  
  // Staff can only update their own profile (limited fields)
  if (userRole === "staff") {
    if (staff.user.toString() !== req.user._id.toString()) {
      return next(new ErrorResponse("Access denied: You can only update your own profile", 403));
    }
    // Staff can only update specific fields
    const allowedFields = ['phone', 'address', 'avatarUrl'];
    const updates = {};
    allowedFields.forEach(field => {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    });
    const updatedStaff = await Staff.findByIdAndUpdate(
      req.params.id,
      updates,
      { new: true, runValidators: true }
    );
    return res.status(200).json({
      success: true,
      data: updatedStaff,
    });
  }
  
  // Client cannot update staff
  if (userRole === "client") {
    return next(new ErrorResponse("Access denied: Clients cannot update staff data", 403));
  }

  // Branch Admin can only update staff in their branch
  if (userRole === "admin" || userRole === "branch_admin" || userRole === "manager") {
    const userBranch = await Branch.findOne({ admin: req.user.id });
    if (!userBranch || staff.branch.toString() !== userBranch._id.toString()) {
      return next(
        new ErrorResponse(
          "Access denied. Can only update staff in your branch.",
          403
        )
      );
    }

    delete req.body.branch;
  }

  if (req.body.salary) {
    // Accept either an object { basic, allowances } from the frontend or a direct numeric value.
    if (typeof req.body.salary === "object") {
      const { basic = 0, allowances = 0 } = req.body.salary;
      // store numeric salary to match Staff schema (salary is a Number)
      req.body.salary = Number(basic) + Number(allowances || 0);
    } else {
      // try to coerce to number if a primitive was sent
      req.body.salary = Number(req.body.salary);
    }
  }
  // sanitize experience array if present
  if (req.body.experience && Array.isArray(req.body.experience)) {
    req.body.experience = req.body.experience.map((exp) => ({
      company: exp.company || exp.companyName || exp.company_name || "",
      role: exp.role || exp.position || "",
      location: exp.location || "",
      startDate: exp.startDate
        ? new Date(exp.startDate)
        : exp.start
        ? new Date(exp.start)
        : undefined,
      endDate: exp.endDate
        ? new Date(exp.endDate)
        : exp.end
        ? new Date(exp.end)
        : undefined,
      description: exp.description || "",
    }));
  }
  // avatarUrl (base64 data or hosted URL) may be provided in req.body and will be persisted by the findByIdAndUpdate below
  // normalize education payload if present
  if (req.body.education && Array.isArray(req.body.education)) {
    req.body.education = req.body.education.map((ed) => {
      const subjectsRaw = ed.subjects;
      let subjects = [];
      if (Array.isArray(subjectsRaw)) {
        subjects = subjectsRaw
          .map((s) => ({
            name: s.name || s.subject || s.subjectName || "",
            marks:
              s.marks !== undefined
                ? Number(s.marks)
                : s.score !== undefined
                ? Number(s.score)
                : undefined,
          }))
          .filter((s) => s.name);
      } else if (ed.marks !== undefined) {
        subjects = [
          { name: ed.subjectName || "Overall", marks: Number(ed.marks) },
        ];
      }

      const institution =
        ed.institution || ed.school || ed.college || ed.institutionName || "";
      let t = (ed.type || "").toString().toLowerCase();
      if (!["school", "college", "university"].includes(t)) {
        const degreeGuess = (ed.degree || ed.class || "")
          .toString()
          .toLowerCase();
        if (/school|class|ssc|hs|10th|12th/i.test(degreeGuess)) t = "school";
        else if (
          /college|bachelor|bs|ba|bsc|btech|ba|diploma/i.test(degreeGuess)
        )
          t = "college";
        else if (/master|ms|ma|mtech|phd|university/i.test(degreeGuess))
          t = "university";
        else t = "college";
      }

      return {
        degree: ed.degree || ed.class || ed.qualification || "",
        institution:
          institution ||
          (ed.degree
            ? String(ed.degree).substring(0, 100)
            : "Unknown Institution"),
        type: t,
        year: ed.year
          ? Number(ed.year)
          : ed.passedYear
          ? Number(ed.passedYear)
          : undefined,
        subjects,
      };
    });
  }

  // Remove empty string fields to avoid casting failures
  const safePayload = {};
  Object.keys(req.body || {}).forEach((k) => {
    const v = req.body[k];
    if (v === "" || v === undefined) return;
    safePayload[k] = v;
  });

  // Handle additional roles update
  if (req.body.additionalRoles && Array.isArray(req.body.additionalRoles)) {
    const validRoles = ['chairman', 'company_admin', 'branch_head', 'admin'];
    safePayload.additionalRoles = req.body.additionalRoles.filter(role => validRoles.includes(role));
  }

  // If email/password/name/phone provided, update the linked User document
  if (req.body.email || req.body.password || req.body.name || req.body.phone || req.body.additionalRoles) {
    try {
      const userDoc = await User.findById(staff.user).select('+password');
      if (userDoc) {
        // handle email change: ensure uniqueness
        if (req.body.email && req.body.email !== userDoc.email) {
          const existing = await User.findOne({ email: req.body.email });
          if (existing && existing._id.toString() !== userDoc._id.toString()) {
            return next(new ErrorResponse('User email already exists', 400));
          }
          userDoc.email = req.body.email;
        }
        if (req.body.password) userDoc.password = req.body.password;
        if (req.body.name) userDoc.name = req.body.name;
        if (req.body.phone) userDoc.phone = req.body.phone;
        
        // CRITICAL FIX: When promoting staff to an administrative role, update User.role
        // Priority: If additionalRoles contains 'chairman', promote User role to 'chairman'
        if (req.body.additionalRoles && Array.isArray(req.body.additionalRoles)) {
          const validAdminRoles = ['chairman', 'company_admin', 'branch_head', 'admin'];
          const hasAdminRole = req.body.additionalRoles.some(role => 
            validAdminRoles.includes(String(role || '').toLowerCase())
          );
          
          if (hasAdminRole) {
            // Promote to the first valid admin role (prefer 'chairman')
            if (req.body.additionalRoles.includes('chairman')) {
              userDoc.role = 'chairman';
              console.log(`[ROLE UPDATE] User ${userDoc._id} promoted to chairman role`);
            } else {
              const firstAdminRole = req.body.additionalRoles.find(role => 
                validAdminRoles.includes(String(role || '').toLowerCase())
              );
              if (firstAdminRole) {
                userDoc.role = firstAdminRole;
                console.log(`[ROLE UPDATE] User ${userDoc._id} promoted to ${firstAdminRole} role`);
              }
            }
            
            // For admin/chairman, branch field is optional (they see all branches)
            // Clear it if they're being promoted to a company-wide role
            if (userDoc.role === 'chairman' || userDoc.role === 'company_admin') {
              userDoc.branch = null;
              console.log(`[BRANCH UPDATE] Cleared branch for ${userDoc.role} user ${userDoc._id}`);
            }
          }
        }
        
        await userDoc.save();
        console.log(`[USER UPDATE] User document saved for ${userDoc._id}`);
      }
    } catch (e) {
      console.error('Failed to update linked User record:', e);
      return next(new ErrorResponse('Failed to update linked user', 500));
    }

    // remove user-specific fields so they are not written into Staff document
    delete safePayload.email;
    delete safePayload.password;
    delete safePayload.name;
    delete safePayload.phone;
  }

  const updatedStaff = await Staff.findByIdAndUpdate(
    req.params.id,
    safePayload,
    { new: true, runValidators: true }
  );

  if (req.body.branch && req.body.branch !== staff.branch.toString()) {
    await Promise.all([
      updateBranchEmployeeCount(staff.branch),
      updateBranchEmployeeCount(req.body.branch),
    ]);
  } else {
    await updateBranchEmployeeCount(updatedStaff.branch);
  }

  res.status(200).json({
    success: true,
    data: updatedStaff,
  });
});

const deleteStaff = asyncHandler(async (req, res) => {
  const staff = await Staff.findById(req.params.id);

  if (!staff) {
    return next(new ErrorResponse("Staff not found", 404));
  }

  staff.isActive = false;
  await staff.save();

  await updateBranchEmployeeCount(staff.branch);

  res.status(200).json({
    success: true,
    data: {},
  });
});

const getStaffAttendance = asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;

  let query = { staff: req.params.id };

  if (startDate && endDate) {
    query.date = {
      $gte: new Date(startDate),
      $lte: new Date(endDate),
    };
  }

  const attendance = await Attendance.find(query).sort({ date: -1 });

  res.status(200).json({
    success: true,
    count: attendance.length,
    data: attendance,
  });
});

const getStaffPerformance = asyncHandler(async (req, res) => {
  const { month, year } = req.query;

  const staff = await Staff.findById(req.params.id);
  if (!staff || staff.isDeleted) {
    return next(new ErrorResponse("Staff not found", 404));
  }

  let attendanceQuery = { staff: req.params.id, isDeleted: false };
  if (month && year) {
    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0);
    attendanceQuery.date = { $gte: startDate, $lte: endDate };
  }

  const attendance = await Attendance.find(attendanceQuery);

  const performance = {
    totalDays: attendance.length,
    presentDays: attendance.filter((a) => a.status === "present").length,
    absentDays: attendance.filter((a) => a.status === "absent").length,
    lateDays: attendance.filter((a) => a.status === "late").length,
    halfDays: attendance.filter((a) => a.status === "half_day").length,
    totalWorkingHours: attendance.reduce(
      (sum, a) => sum + (a.workingHours || 0),
      0
    ),
    totalOvertime: attendance.reduce((sum, a) => sum + (a.overtime || 0), 0),
    currentScore: staff.performance.score,
  };

  res.status(200).json({
    success: true,
    data: performance,
  });
});

const updateStaffPerformance = asyncHandler(async (req, res) => {
  const { score, reason } = req.body;

  const staff = await Staff.findById(req.params.id);
  if (!staff || staff.isDeleted) {
    return next(new ErrorResponse("Staff not found", 404));
  }

  staff.performance.score = score;
  if (reason) {
    staff.performance.notes = reason;
  }

  await staff.save();

  res.status(200).json({
    success: true,
    data: staff.performance,
  });
});

const getAllSalaries = asyncHandler(async (req, res) => {
  const { year, limit = 100 } = req.query;

  let query = {};
  
  // RBAC: Role-based filtering
  const userRole = String(req.user.role || "").trim().toLowerCase();
  
  // Staff: Only their own salary records
  if (userRole === "staff") {
    const staffRecord = await Staff.findOne({ user: req.user._id });
    if (!staffRecord) {
      return res.status(403).json({ success: false, message: "Staff record not found" });
    }
    query.staff = staffRecord._id;
  }
  
  // Client: No access
  if (userRole === "client") {
    return res.status(403).json({ success: false, message: "Clients cannot view salary data" });
  }
  
  // Branch Admin: Only salaries for staff in their branch
  if (userRole === "admin" || userRole === "branch_admin" || userRole === "manager") {
    const userBranch = await Branch.findOne({ admin: req.user.id });
    if (!userBranch) {
      return res.status(403).json({ success: false, message: "Branch not found" });
    }
    query.branch = userBranch._id;
  }
  
  if (year) {
    query.year = parseInt(year);
  }

  const salaries = await Salary.find(query)
    .populate('staff', 'name designation staffType')
    .sort({ year: -1, month: -1, createdAt: -1 })
    .limit(parseInt(limit));

  res.status(200).json({
    success: true,
    count: salaries.length,
    data: salaries,
  });
});

const getStaffSalary = asyncHandler(async (req, res, next) => {
  const { year } = req.query;

  // RBAC: Access control
  const userRole = String(req.user.role || "").trim().toLowerCase();
  const staffId = req.params.id;
  
  // Staff can only view their own salary
  if (userRole === "staff") {
    const staffRecord = await Staff.findOne({ user: req.user._id });
    if (!staffRecord || staffRecord._id.toString() !== staffId) {
      return next(new ErrorResponse("Access denied: You can only view your own salary", 403));
    }
  }
  
  // Client cannot view salary
  if (userRole === "client") {
    return next(new ErrorResponse("Access denied: Clients cannot view salary data", 403));
  }
  
  // Branch Admin: Can only view salary for staff in their branch
  if (userRole === "admin" || userRole === "branch_admin" || userRole === "manager") {
    const staff = await Staff.findById(staffId);
    if (!staff) {
      return next(new ErrorResponse("Staff not found", 404));
    }
    const userBranch = await Branch.findOne({ admin: req.user.id });
    if (!userBranch || staff.branch.toString() !== userBranch._id.toString()) {
      return next(new ErrorResponse("Access denied: Can only view salary for staff in your branch", 403));
    }
  }

  let query = { staff: staffId };
  if (year) {
    query.year = parseInt(year);
  }

  const salary = await Salary.find(query).sort({ year: -1, month: -1 });

  res.status(200).json({
    success: true,
    count: salary.length,
    data: salary,
  });
});

// Create a salary/payment record for a staff member (mark salary as paid or record advance)
const createStaffSalary = asyncHandler(async (req, res) => {
  const staffId = req.params.id;
  const staff = await Staff.findById(staffId);
  if (!staff || staff.isDeleted) {
    return next(new ErrorResponse("Staff not found", 404));
  }

  console.log("=== createStaffSalary REQUEST BODY ===");
  console.log("Full req.body:", JSON.stringify(req.body, null, 2));

  const companyId = req.user.company || req.user.companyId || undefined;

  // Accept either a full salary object or a minimal payment/advance record
  const payload = req.body || {};

  const sType = (staff.staffType || "").toString().toLowerCase();
  const isDaily = /daily|per_day|per-day|day/.test(sType);

  // Accept either a full salary object or a minimal payment/advance record
  const paymentAmount = Number(payload.basicSalary || 0);

  // For daily staff, require date; for monthly, require month and year
  if (isDaily && !payload.date) {
    return res
      .status(400)
      .json({ success: false, message: "Date is required for daily salary" });
  }
  if (!isDaily && (!payload.month || !payload.year)) {
    return res
      .status(400)
      .json({ success: false, message: "Month and year are required for monthly salary" });
  }

  // Prevent creating duplicate salary records
  let existingQuery = { staff: staffId, isDeleted: false };
  if (isDaily) {
    existingQuery.date = new Date(payload.date);
  } else {
    existingQuery.month = Number(payload.month);
    existingQuery.year = Number(payload.year);
  }
  const existingSalary = await Salary.findOne(existingQuery);
  const expected = getExpectedSalaryForStaff(staff);
  const currentPaid = existingSalary ? existingSalary.basicSalary : 0;
  const remaining = Math.max(0, expected - currentPaid);
  const salaryToAdd = Math.min(paymentAmount, remaining);
  const advanceToAdd = Math.max(0, paymentAmount - remaining);

  // If this is a daily salary, ensure attendance exists for that date. If not,
  // return a warning flag so the frontend can prompt the user. If the frontend
  // sends `forceAdvance: true`, create an Advance record instead.
  if (isDaily) {
    const dateStart = new Date(payload.date);
    dateStart.setHours(0, 0, 0, 0);
    const dateEnd = new Date(payload.date);
    dateEnd.setHours(23, 59, 59, 999);
    const attendance = await Attendance.findOne({
      staff: staffId,
      date: { $gte: dateStart, $lte: dateEnd },
      isDeleted: false,
      'checkIn.time': { $exists: true },
      'checkOut.time': { $exists: true }
    });

    if (!attendance) {
      // If caller explicitly requested to create an advance despite no attendance,
      // create Advance and return success. Otherwise return a warning flag.
      if (payload.forceAdvance) {
        const Advance = require('../models/Advance');
        const adv = await Advance.create({
          company: companyId,
          branch: staff.branch,
          staff: staffId,
          amount: paymentAmount,
          remaining: paymentAmount,
          date: new Date(),
          notes: payload.notes || 'Recorded as advance: staff absent on date',
          createdBy: req.user.id,
        });
        return res.status(200).json({ success: true, data: adv, createdAsAdvance: true });
      }

      return res.status(400).json({
        success: false,
        code: 'NO_ATTENDANCE',
        message: 'Attendance not found for the provided date',
        canCreateAdvance: true
      });
    }
  }
  if (existingSalary) {
    if (existingSalary.paymentStatus === "paid" && existingSalary.basicSalary >= expected) {
      // Signal to frontend so it can offer advance-for-next-month flow
      return res
        .status(409)
        .json({
          success: false,
          code: "ALREADY_PAID",
          message: "Salary already paid for this month",
        });
    }
    // Update the existing salary record with incoming payload (marking paid or updating amounts)
    try {
      // Auto-deduct outstanding advances against the salary portion being paid
      try {
        const outstandingAdvances = await Advance.find({
          staff: staffId,
          remaining: { $gt: 0 },
          isDeleted: false,
        }).sort({ date: 1 });
        let totalOutstanding = outstandingAdvances.reduce((s, a) => s + (a.remaining || 0), 0);
        const deductable = Math.min(salaryToAdd, totalOutstanding);
        let remainingToDeduct = deductable;
        const incomingDeductions = payload.deductions || {};
        if (deductable > 0) {
          for (const adv of outstandingAdvances) {
            if (remainingToDeduct <= 0) break;
            const deduct = Math.min(remainingToDeduct, adv.remaining || 0);
            adv.remaining = (adv.remaining || 0) - deduct;
            remainingToDeduct -= deduct;
            await adv.save();
          }
          // ensure advance deduction is included in incoming deductions
          incomingDeductions.advance = (incomingDeductions.advance || 0) + deductable;
        }
        // attach modified incomingDeductions back to payload so later calculations include it
        payload.deductions = incomingDeductions;
      } catch (e) {
        console.error('Advance auto-deduction failed:', e.message || e);
      }

      // merge amounts by adding for partial payments
      existingSalary.basicSalary = Number(existingSalary.basicSalary || 0) + salaryToAdd;
      existingSalary.allowances = Number(payload.allowances ?? existingSalary.allowances ?? 0);
      const incomingDeductions = payload.deductions || {};
      existingSalary.deductions = {
        loan: Number(existingSalary.deductions?.loan || 0) + Number(incomingDeductions.loan || 0),
        emi: Number(existingSalary.deductions?.emi || 0) + Number(incomingDeductions.emi || 0),
        advance: Number(existingSalary.deductions?.advance || 0) + Number(incomingDeductions.advance || 0),
        other: Number(existingSalary.deductions?.other || 0) + Number(incomingDeductions.other || 0),
        total: 0,
      };
      existingSalary.deductions.total =
        Number(existingSalary.deductions.loan || 0) +
        Number(existingSalary.deductions.emi || 0) +
        Number(existingSalary.deductions.advance || 0) +
        Number(existingSalary.deductions.other || 0);
      existingSalary.performance =
        payload.performance || existingSalary.performance || {};
      existingSalary.netSalary =
        Number(existingSalary.basicSalary || 0) +
        Number(existingSalary.allowances || 0) -
        Number(existingSalary.deductions.total || 0) +
        Number(existingSalary.performance?.bonus || 0) -
        Number(existingSalary.performance?.penalty || 0);
      existingSalary.paymentStatus =
        payload.paymentStatus || existingSalary.paymentStatus || "pending";
      if (existingSalary.basicSalary >= expected) {
        existingSalary.paymentStatus = 'paid';
      }
      // Always set paymentDate if provided in payload
      existingSalary.paymentDate = payload.paymentDate
        ? new Date(payload.paymentDate)
        : existingSalary.paymentDate || 
          (existingSalary.paymentStatus === "paid" ? new Date() : null);
      existingSalary.advanceSchedule = payload.advanceSchedule ||
        existingSalary.advanceSchedule || { total: 0, months: 0, monthly: 0 };
      existingSalary.paymentMethod =
        payload.paymentMethod ||
        existingSalary.paymentMethod ||
        "bank_transfer";
      existingSalary.paymentReference =
        payload.paymentReference || existingSalary.paymentReference || "";
      existingSalary.notes = payload.notes || existingSalary.notes || "";
      await existingSalary.save();
      // Create advance if excess payment (skip for per_task staff)
      if (advanceToAdd > 0 && sType !== 'per_task') {
        const Advance = require('../models/Advance');
        await Advance.create({
          company: companyId,
          branch: staff.branch,
          staff: staffId,
          amount: advanceToAdd,
          remaining: advanceToAdd,
          date: new Date(),
          notes: 'Auto-recorded advance from salary payment',
          createdBy: req.user.id,
        });
      }
      return res.status(200).json({ success: true, data: existingSalary });
    } catch (err) {
      console.error("Failed to update existing salary:", err);
      return res
        .status(500)
        .json({
          success: false,
          message: "Failed to update existing salary",
          details: err.message,
        });
    }
  }

  // Basic fields
  const basicSalary = salaryToAdd;
  // Auto-deduct any outstanding advances against the salary portion
  try {
    const outstandingAdvances = await Advance.find({
      staff: staffId,
      remaining: { $gt: 0 },
      isDeleted: false,
    }).sort({ date: 1 });
    let totalOutstanding = outstandingAdvances.reduce((s, a) => s + (a.remaining || 0), 0);
    const deductable = Math.min(basicSalary, totalOutstanding);
    let remainingToDeduct = deductable;
    if (deductable > 0) {
      for (const adv of outstandingAdvances) {
        if (remainingToDeduct <= 0) break;
        const deduct = Math.min(remainingToDeduct, adv.remaining || 0);
        adv.remaining = (adv.remaining || 0) - deduct;
        remainingToDeduct -= deduct;
        await adv.save();
      }
      // ensure the payload's deductions include the auto-deduction
      payload.deductions = payload.deductions || {};
      payload.deductions.advance = (payload.deductions.advance || 0) + deductable;
    }
  } catch (e) {
    console.error('Advance auto-deduction failed:', e.message || e);
  }
  const allowances = Number(payload.allowances ?? 0);
  const deductions = payload.deductions || {
    advance: 0,
    loan: 0,
    emi: 0,
    other: 0,
  };

  const totalDeductions =
    Number(deductions.advance || 0) +
    Number(deductions.loan || 0) +
    Number(deductions.emi || 0) +
    Number(deductions.other || 0);

  const netSalary =
    basicSalary +
    Number(allowances || 0) -
    totalDeductions +
    Number(payload.performance?.bonus || 0) -
    Number(payload.performance?.penalty || 0);

  const periodStr = isDaily
    ? new Date(payload.date).toLocaleDateString()
    : `${new Date(
        Number(payload.year),
        Number(payload.month) - 1
      ).toLocaleString("default", { month: "long" })} ${payload.year}`;

  // If paymentDate is provided, use it. Otherwise, only set to now if status is "paid"
  const paymentDateValue = payload.paymentDate
    ? new Date(payload.paymentDate)
    : payload.paymentStatus === "paid"
    ? new Date()
    : null; // Use null instead of undefined for consistency

  console.log("DEBUG createStaffSalary:", {
    sType: sType,
    payloadPaymentDate: payload.paymentDate,
    payloadPaymentStatus: payload.paymentStatus,
    computedPaymentDateValue: paymentDateValue,
    hasPaidTasks: payload.paidTasks && Array.isArray(payload.paidTasks),
    paidTasksCount: payload.paidTasks?.length || 0,
  });

  let salaryDoc;
  try {
    const salaryData = {
      company: companyId,
      branch: staff.branch,
      staff: staffId,
      ...(isDaily ? { date: new Date(payload.date) } : { month: Number(payload.month), year: Number(payload.year) }),
      basicSalary,
      allowances,
      overtime: payload.overtime || { hours: 0, rate: 0, amount: 0 },
      deductions: {
        loan: Number(deductions.loan || 0),
        emi: Number(deductions.emi || 0),
        advance: Number(deductions.advance || 0),
        other: Number(deductions.other || 0),
        total: totalDeductions,
      },
      attendance: payload.attendance || {},
      performance: payload.performance || {},
      netSalary: Number(netSalary),
      paymentStatus: payload.paymentStatus || "pending",
      paymentDate: paymentDateValue,
      period: periodStr,
      advanceSchedule: payload.advanceSchedule || {
        total: 0,
        months: 0,
        monthly: 0,
      },
      paymentMethod: payload.paymentMethod || "bank_transfer",
      paymentReference: payload.paymentReference || "",
      notes: payload.notes || "",
    };

    // For per_task staff, include paidTasks if provided
    if (sType === 'per_task' && payload.paidTasks && Array.isArray(payload.paidTasks)) {
      console.log("Creating paidTasks for per_task staff:", {
        paymentDateValue: paymentDateValue,
        taskCount: payload.paidTasks.length,
      });
      
      salaryData.paidTasks = payload.paidTasks.map((task, idx) => {
        const taskObj = {
          booking: task.bookingId,
          bookingNumber: task.bookingNumber,
          service: task.service,
          serviceType: task.serviceType,
          taskDate: task.taskDate ? new Date(task.taskDate) : undefined,
          taskRate: Number(task.taskRate || 0),
          taskCount: Number(task.taskCount || 1),
          amount: Number(task.amount || 0),
          paymentDate: paymentDateValue, // Set payment date for each task
        };
        console.log(`Task ${idx}:`, { taskObj });
        return taskObj;
      });
    }

    salaryDoc = await Salary.create(salaryData);
  } catch (err) {
    console.error("Salary.create failed:", err);
    if (err.name === "ValidationError") {
      const details = Object.keys(err.errors || {}).reduce((acc, k) => {
        acc[k] = err.errors[k].message;
        return acc;
      }, {});
      return res
        .status(400)
        .json({ success: false, message: "Salary validation failed", details });
    }
    return res
      .status(500)
      .json({
        success: false,
        message: err.message || "Failed to create salary",
      });
  }
  // Adjust paymentStatus based on expected
  if (salaryDoc.basicSalary >= expected) {
    salaryDoc.paymentStatus = 'paid';
  } else {
    salaryDoc.paymentStatus = 'partial';
  }
  await salaryDoc.save();
  // Create advance if excess payment (skip for per_task staff)
  if (advanceToAdd > 0 && sType !== 'per_task') {
    const Advance = require('../models/Advance');
    await Advance.create({
      company: companyId,
      branch: staff.branch,
      staff: staffId,
      amount: advanceToAdd,
      remaining: advanceToAdd,
      date: new Date(),
      notes: 'Auto-recorded advance from salary payment',
      createdBy: req.user.id,
    });
  }
  // If the salary included an advance deduction, consume outstanding advances
  try {
    const advToConsume = Number(salaryDoc.deductions?.advance || 0);
    if (advToConsume > 0) {
      const Advance = require('../models/Advance');
      // fetch advances oldest-first which have remaining > 0
      const advs = await Advance.find({ staff: staffId, isDeleted: false, remaining: { $gt: 0 } }).sort({ createdAt: 1 });
      let applied = 0;
      for (const a of advs) {
        if (applied >= advToConsume) break;
        const canTake = Math.min(a.remaining, advToConsume - applied);
        if (canTake <= 0) continue;
        a.remaining = Number(a.remaining) - Number(canTake);
        applied += canTake;
        a.repaymentStatus = a.remaining <= 0 ? 'paid' : 'partial';
        await a.save();
      }
    }
  } catch (e) {
    console.error('Failed to apply advance deduction to advances:', e);
    // non-fatal: continue
  }

  res.status(201).json({ success: true, data: salaryDoc });
});

// Mark specific bookings as paid for a per_task staff member.
// Payload: { bookings: [bookingId], month, year, paymentMethod, paymentDate }
const markBookingsPaid = asyncHandler(async (req, res) => {
  const staffId = req.params.id;
  const {
    bookings,
    month,
    year,
    paymentMethod,
    paymentDate,
    applyAdvance,
    customAdvanceAmount,
  } = req.body;
  if (!Array.isArray(bookings) || bookings.length === 0)
    return res
      .status(400)
      .json({ success: false, message: "bookings array required" });
  const Staff = require("../models/Staff");
  const Booking = require("../models/Booking");
  const Advance = require("../models/Advance");
  const staff = await Staff.findById(staffId);
  if (!staff)
    return res.status(404).json({ success: false, message: "Staff not found" });

  // compute amount for each booking. bookings[] may contain ids or objects { bookingId, amount }
  let totalAmount = 0;
  const processedBookings = [];
  for (const bEntry of bookings) {
    let bId = null;
    let providedAmount = null;
    if (typeof bEntry === "string" || typeof bEntry === "number") {
      bId = bEntry;
    } else if (typeof bEntry === "object" && bEntry !== null) {
      bId = bEntry.bookingId || bEntry.booking || bEntry.id || null;
      providedAmount =
        bEntry.amount !== undefined ? Number(bEntry.amount) : null;
    }
    if (!bId) continue;
    // allow passing booking _id or bookingNumber
    let b = null;
    if (mongoose.Types.ObjectId.isValid(bId)) {
      b = await Booking.findById(bId);
    }
    if (!b) {
      // try bookingNumber lookup
      b = await Booking.findOne({ bookingNumber: bId });
    }
    if (!b) continue;

    let amountForBooking = 0;
    if (providedAmount !== null) {
      amountForBooking = providedAmount;
    } else {
      // compute expected count for this staff in booking
      let count = 0;
      if (Array.isArray(b.functionDetailsList)) {
        b.functionDetailsList.forEach((fd) => {
          if (Array.isArray(fd.assignedStaff)) {
            fd.assignedStaff.forEach((as) => {
              const id = as && (as._id || (as && as.toString && as.toString()));
              if (id && id.toString() === staffId.toString()) count += 1;
            });
          }
        });
      }
      // fallback top-level assignment
      if (count === 0 && Array.isArray(b.staffAssignment)) {
        b.staffAssignment.forEach((sa) => {
          if (sa.staff && sa.staff.toString() === staffId.toString())
            count += 1;
        });
      }
      const rate = Number(
        staff.salary && typeof staff.salary === "number"
          ? staff.salary
          : staff.rate || 0
      );
      amountForBooking = count * rate;
    }

    if (amountForBooking > 0) {
      totalAmount += amountForBooking;
      processedBookings.push({
        bookingId: b._id,
        bookingNumber: b.bookingNumber,
        amount: amountForBooking,
      });
    }
  }

  // Now apply advances: fetch advances ordered oldest first. We support optional customAdvanceAmount and applyAdvance flag.
  let remainingToPay = totalAmount;
  const advs = await Advance.find({ staff: staffId, isDeleted: false }).sort({
    createdAt: 1,
  });
  const advanceUpdates = [];
  // Determine how much advance to apply
  let advanceToApply = 0;
  const totalAvailableAdvance = advs.reduce(
    (s, a) => s + Number(a.remaining || 0),
    0
  );
  if (applyAdvance) {
    if (customAdvanceAmount !== undefined && customAdvanceAmount !== null) {
      advanceToApply = Math.min(
        Number(customAdvanceAmount) || 0,
        totalAvailableAdvance,
        remainingToPay
      );
    } else {
      // default behaviour: consume advances up to remainingToPay
      advanceToApply = Math.min(totalAvailableAdvance, remainingToPay);
    }
  } else {
    advanceToApply = 0;
  }

  let advanceAppliedSoFar = 0;
  for (const a of advs) {
    if (advanceAppliedSoFar >= advanceToApply) break;
    if (a.remaining <= 0) continue;
    const canTake = Math.min(a.remaining, advanceToApply - advanceAppliedSoFar);
    if (canTake <= 0) continue;
    a.remaining = Number(a.remaining) - Number(canTake);
    advanceAppliedSoFar += canTake;
    if (a.remaining <= 0) a.repaymentStatus = "paid";
    else a.repaymentStatus = "partial";
    advanceUpdates.push({
      id: a._id,
      remaining: a.remaining,
      repaymentStatus: a.repaymentStatus,
      taken: canTake,
    });
    await a.save();
  }

  const advanceConsumed = advanceAppliedSoFar;
  remainingToPay = Math.max(0, totalAmount - advanceConsumed);

  // Create a salary record representing this per-task payment (month/year required)
  const Salary = require("../models/Salary");
  // compute advanceConsumed and create salary doc where basicSalary equals totalAmount
  // advanceConsumed was computed above as advanceAppliedSoFar
  const deductions = {
    advance: advanceConsumed,
    loan: 0,
    emi: 0,
    other: 0,
    total: advanceConsumed,
  };

  // Amount actually paid to staff now = totalAmount - advanceConsumed (advances reduce immediate cash outflow)
  const amountPaidNow = Math.max(0, totalAmount - advanceConsumed);

  const sal = await Salary.create({
    company: req.user.company || req.user.companyId,
    branch: staff.branch,
    staff: staffId,
    month: Number(month) || new Date().getMonth() + 1,
    year: Number(year) || new Date().getFullYear(),
    basicSalary: totalAmount,
    allowances: 0,
    deductions,
    netSalary: Number(totalAmount) - Number(deductions.total || 0),
    paymentStatus: remainingToPay > 0 ? "partial" : "paid",
    paymentDate: paymentDate ? new Date(paymentDate) : null,
    paymentMethod: paymentMethod || "cash",
    period: `${new Date(
      Number(year || new Date().getFullYear()),
      Number(month || new Date().getMonth() + 1) - 1
    ).toLocaleString("default", { month: "long" })} ${
      year || new Date().getFullYear()
    }`,
    notes: `Per-task payment for bookings: ${processedBookings
      .map((p) => p.bookingNumber || p.bookingId)
      .join(", ")}`,
  });

  // For each processed booking, record payment entry on the Booking.document with amount paid proportionally to booking amount
  for (const pb of processedBookings) {
    const bdoc = await Booking.findById(pb.bookingId || pb.bookingNumber);
    if (!bdoc) continue;
    // calculate paid portion for this booking: if advanceConsumed covered only part of total, we record the cash paid now
    // Distribute the advanceConsumed proportionally across bookings by their amount
    const advanceShare =
      advanceConsumed > 0
        ? (Number(pb.amount) / Number(totalAmount || 1)) * advanceConsumed
        : 0;
    const paidNowForBooking = Number(pb.amount) - advanceShare;
    bdoc.staffPayments = bdoc.staffPayments || [];
    bdoc.staffPayments.push({
      staff: staffId,
      amount: paidNowForBooking,
      date: new Date(),
      note: `Per-task payment (salaryId:${sal._id})`,
    });
    // If advance fully covered this booking (paidNowForBooking <= 0) then amount recorded is 0 and booking remains as 'paid' in terms of advance logic
    await bdoc.save();
  }

  // Return details of what was paid and advance adjustments
  res
    .status(200)
    .json({
      success: true,
      data: { totalAmount, processedBookings, advanceUpdates, salary: sal },
    });
});

// Return unpaid bookings for a staff member (bookings where staff hasn't been fully paid for assigned tasks)
const getUnpaidBookingsForStaff = asyncHandler(async (req, res) => {
  const staffId = req.params.id;
  const Booking = require("../models/Booking");
  const staff = await Staff.findById(staffId);
  if (!staff)
    return res.status(404).json({ success: false, message: "Staff not found" });

  // Find bookings that include this staff in functionDetailsList assignedStaff or staffAssignment
  const bookings = await Booking.find({ isDeleted: false }).sort({
    "functionDetailsList.date": -1,
  });

  const unpaid = [];
  for (const b of bookings) {
    // compute expected count for this staff in booking
    let count = 0;
    if (Array.isArray(b.functionDetailsList)) {
      b.functionDetailsList.forEach((fd) => {
        if (Array.isArray(fd.assignedStaff)) {
          fd.assignedStaff.forEach((as) => {
            const id = as && (as._id || (as && as.toString && as.toString()));
            if (id && id.toString() === staffId.toString()) count += 1;
          });
        }
      });
    }
    if (count === 0 && Array.isArray(b.staffAssignment)) {
      b.staffAssignment.forEach((sa) => {
        if (sa.staff && sa.staff.toString() === staffId.toString()) count += 1;
      });
    }
    if (count === 0) continue;

    // expected amount for this booking for staff
    const rate = Number(
      staff.salary && typeof staff.salary === "number"
        ? staff.salary
        : staff.rate || 0
    );
    const expected = count * rate;

    // compute already paid amount in booking.staffPayments for this staff
    const alreadyPaid = Array.isArray(b.staffPayments)
      ? b.staffPayments
          .filter(
            (sp) => sp.staff && sp.staff.toString() === staffId.toString()
          )
          .reduce((s, p) => s + Number(p.amount || 0), 0)
      : 0;

    if (alreadyPaid < expected) {
      unpaid.push({
        bookingId: b._id,
        bookingNumber: b.bookingNumber,
        date: b.functionDetailsList?.[0]?.date || b.createdAt,
        expected,
        alreadyPaid,
        remaining: expected - alreadyPaid,
      });
    }
  }

  res.status(200).json({ success: true, count: unpaid.length, data: unpaid });
});

// Return a quick payment summary for a staff member used for the 4 cards
const getStaffPaymentSummary = asyncHandler(async (req, res) => {
  const staffId = req.params.id;
  const Advance = require("../models/Advance");
  const Booking = require("../models/Booking");
  const Salary = require("../models/Salary");

  const staff = await Staff.findById(staffId);
  if (!staff)
    return res.status(404).json({ success: false, message: "Staff not found" });

  // Total assigned amount across unpaid bookings (compute here to avoid calling controller which writes to res)
  const bookings = await Booking.find({ isDeleted: false }).sort({
    "functionDetailsList.date": -1,
  });
  const unpaidList = [];
  for (const b of bookings) {
    let count = 0;
    if (Array.isArray(b.functionDetailsList)) {
      b.functionDetailsList.forEach((fd) => {
        if (Array.isArray(fd.assignedStaff)) {
          fd.assignedStaff.forEach((as) => {
            const id = as && (as._id || (as && as.toString && as.toString()));
            if (id && id.toString() === staffId.toString()) count += 1;
          });
        }
      });
    }
    if (count === 0 && Array.isArray(b.staffAssignment)) {
      b.staffAssignment.forEach((sa) => {
        if (sa.staff && sa.staff.toString() === staffId.toString()) count += 1;
      });
    }
    if (count === 0) continue;
    const rate = Number(
      staff.salary && typeof staff.salary === "number"
        ? staff.salary
        : staff.rate || 0
    );
    const expected = count * rate;
    const alreadyPaid = Array.isArray(b.staffPayments)
      ? b.staffPayments
          .filter(
            (sp) => sp.staff && sp.staff.toString() === staffId.toString()
          )
          .reduce((s, p) => s + Number(p.amount || 0), 0)
      : 0;
    if (alreadyPaid < expected) {
      unpaidList.push({
        bookingId: b._id,
        bookingNumber: b.bookingNumber,
        date: b.functionDetailsList?.[0]?.date || b.createdAt,
        expected,
        alreadyPaid,
        remaining: expected - alreadyPaid,
      });
    }
  }

  const totalAssigned = unpaidList.reduce(
    (s, b) => s + Number(b.expected || 0),
    0
  );

  // total given: sum of Salary records already paid for per-task (we'll consider Salary.basicSalary with notes containing 'Per-task')
  const salaries = await Salary.find({ staff: staffId, isDeleted: false });
  const totalGiven = salaries.reduce(
    (s, sal) => s + Number(sal.netSalary || 0),
    0
  );

  // total advance taken and remaining
  const advs = await Advance.find({ staff: staffId, isDeleted: false });
  const totalAdvanceTaken = advs.reduce((s, a) => s + Number(a.amount || 0), 0);
  const totalAdvanceRemaining = advs.reduce(
    (s, a) => s + Number(a.remaining || 0),
    0
  );

  const toPayNow = Math.max(0, totalAssigned - totalAdvanceRemaining);

  res
    .status(200)
    .json({
      success: true,
      data: {
        totalAssigned,
        totalGiven,
        totalAdvanceTaken,
        totalAdvanceRemaining,
        toPayNow,
      },
    });
});

const getStaffDailySalaries = asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;
  const staffId = req.params.id;

  const staff = await Staff.findById(staffId);
  if (!staff || staff.isDeleted) {
    return res.status(404).json({ success: false, message: "Staff not found" });
  }

  const sType = (staff.staffType || "").toString().toLowerCase();
  const isDaily = /daily|per_day|per-day|day/.test(sType);
  if (!isDaily) {
    return res.status(400).json({ success: false, message: "Staff is not daily wage staff" });
  }

  const dailyRate = Number(staff.dailyRate || getExpectedSalaryForStaff(staff));
  if (dailyRate <= 0) {
    return res.status(400).json({ success: false, message: "Daily rate not set" });
  }

  const start = new Date(startDate);
  const end = new Date(endDate);
  const days = [];

  // Get all attendances in the range
  const attendances = await Attendance.find({
    staff: staffId,
    date: { $gte: start, $lte: end },
    isDeleted: false,
    'checkIn.time': { $exists: true },
    'checkOut.time': { $exists: true }
  });

  // Get all paid salaries in the range
  const paidSalaries = await Salary.find({
    staff: staffId,
    date: { $gte: start, $lte: end },
    paymentStatus: 'paid',
    isDeleted: false
  });

  const paidDates = new Set(paidSalaries.map(s => s.date.toISOString().split('T')[0]));

  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const dateStr = d.toISOString().split('T')[0];
    const attendance = attendances.find(a => a.date.toISOString().split('T')[0] === dateStr);
    const isPaid = paidDates.has(dateStr);
    const salary = attendance && !isPaid ? dailyRate : 0;
    days.push({
      date: dateStr,
      attendance: !!attendance,
      salary: salary,
      paid: isPaid
    });
  }

  res.status(200).json({
    success: true,
    data: days,
    dailyRate: dailyRate
  });
});

// Get unpaid tasks/services for per_task staff with payment details
const getUnpaidTasksForStaff = asyncHandler(async (req, res) => {
  const staffId = req.params.id;
  console.log('🔍 getUnpaidTasksForStaff called for staff ID:', staffId);
  
  const staff = await Staff.findById(staffId);
  if (!staff) {
    console.log('❌ Staff not found');
    return res.status(404).json({ success: false, message: "Staff not found" });
  }
  
  console.log('✅ Staff found:', staff.name, '- Type:', staff.staffType);

  // Get staff's per-task rate from salary field
  const taskRate = Number(
    staff.salary && typeof staff.salary === "object"
      ? staff.salary.basic || staff.salary.rate || 0
      : staff.salary || staff.rate || 0
  );
  console.log('💰 Task rate:', taskRate);

  // Get all bookings where this staff is assigned
  const Booking = require("../models/Booking");
  const bookings = await Booking.find({
    $or: [
      { "functionDetailsList.assignedStaff": staff._id }
    ],
    isDeleted: false,
  })
    .populate("client", "name phone")
    .populate("branch", "name code")
    .sort({ "functionDetails.date": -1 });

  console.log('📋 Found bookings count:', bookings.length);
  console.log('📋 Bookings:', bookings.map(b => ({ 
    number: b.bookingNumber, 
    detailsListLength: b.functionDetailsList?.length 
  })));

  // Get all salary records for this staff to find already paid tasks
  const paidTaskIds = new Set();
  const salaryRecords = await Salary.find({
    staff: staffId,
    isDeleted: false,
    "paidTasks.0": { $exists: true }
  });
  
  console.log('💳 Paid salary records with tasks:', salaryRecords.length);

  salaryRecords.forEach(sal => {
    if (sal.paidTasks && Array.isArray(sal.paidTasks)) {
      sal.paidTasks.forEach(task => {
        if (task.booking) {
          const key = `${task.booking.toString()}_${task.service}_${task.taskDate ? task.taskDate.toISOString() : ''}`;
          paidTaskIds.add(key);
        }
      });
    }
  });

  // Build task list
  const tasks = [];
  bookings.forEach(booking => {
    if (booking.functionDetailsList && Array.isArray(booking.functionDetailsList)) {
      console.log(`📦 Processing booking ${booking.bookingNumber} with ${booking.functionDetailsList.length} function details`);
      booking.functionDetailsList.forEach(fd => {
        console.log(`   - Function detail: ${fd.service}, assignedStaff:`, fd.assignedStaff?.map(s => s._id?.toString()));
        if (fd.assignedStaff && Array.isArray(fd.assignedStaff)) {
          const isAssigned = fd.assignedStaff.some(
            s => s._id && s._id.toString() === staffId.toString()
          );
          console.log(`   - Is staff ${staffId} assigned?`, isAssigned);
          if (isAssigned) {
            const taskKey = `${booking._id.toString()}_${fd.service}_${fd.date ? fd.date.toISOString() : ''}`;
            const isPaid = paidTaskIds.has(taskKey);
            
            tasks.push({
              bookingId: booking._id,
              bookingNumber: booking.bookingNumber,
              clientName: booking.client?.name || "Unknown",
              service: fd.service || "Unknown Service",
              serviceType: fd.serviceType || [],
              taskDate: fd.date,
              venue: fd.venue?.name || "",
              taskRate: taskRate,
              amount: taskRate,
              isPaid: isPaid,
              taskKey: taskKey
            });
            console.log('   ✅ Task added:', taskKey);
          }
        }
      });
    }
  });
  
  console.log('📊 Total tasks found:', tasks.length);
  console.log('📊 Tasks:', tasks);

  res.status(200).json({
    success: true,
    count: tasks.length,
    data: tasks,
    taskRate: taskRate
  });
});

module.exports = {
  getAllStaff,
  getStaff,
  createStaff,
  updateStaff,
  deleteStaff,
  getStaffAttendance,
  getStaffPerformance,
  updateStaffPerformance,
  getAllSalaries,
  getStaffSalary,
  createStaffSalary,
  markBookingsPaid,
  getUnpaidBookingsForStaff,
  getStaffPaymentSummary,
  getStaffDailySalaries,
  getUnpaidTasksForStaff,
};

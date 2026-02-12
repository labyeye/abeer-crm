const Reimbursement = require("../models/Reimbursement");
const Expense = require("../models/Expense");
const Counter = require("../models/Counter");
const asyncHandler = require("../utils/asyncHandler");
const ErrorResponse = require("../utils/ErrorResponse");
const Notification = require("../models/Notification");
const User = require("../models/User");

// @desc    Create new reimbursement
// @route   POST /api/reimbursement
// @access  Private
exports.createReimbursement = asyncHandler(async (req, res, next) => {
  const { staff, client, booking, items, notes, branch } = req.body;

  // RBAC: Role-based access control
  const userRole = String(req.user.role || "")
    .trim()
    .toLowerCase();
  const Staff = require("../models/Staff");
  const Client = require("../models/Client");
  let branchToUse = branch;

  // Staff can only create reimbursement for themselves
  if (userRole === "staff") {
    const staffRecord = await Staff.findOne({ user: req.user._id });
    if (!staffRecord) {
      return next(new ErrorResponse("Staff record not found", 403));
    }
    if (staff && staff !== staffRecord._id.toString()) {
      return next(
        new ErrorResponse(
          "Access denied: You can only create reimbursement for yourself",
          403,
        ),
      );
    }
    branchToUse = staffRecord.branch;

    // Verify staff is assigned to the booking (only if booking is provided)
    if (booking) {
      const Booking = require("../models/Booking");
      const bookingRecord = await Booking.findById(booking);
      if (!bookingRecord) {
        return next(new ErrorResponse("Booking not found", 404));
      }

      const isAssigned =
        (bookingRecord.functionDetailsList &&
          bookingRecord.functionDetailsList.some(
            (fd) =>
              fd.assignedStaff &&
              fd.assignedStaff.some(
                (s) => s.toString() === staffRecord._id.toString(),
              ),
          )) ||
        (bookingRecord.staffAssignment &&
          bookingRecord.staffAssignment.some(
            (sa) =>
              sa.staff && sa.staff.toString() === staffRecord._id.toString(),
          ));

      if (!isAssigned) {
        return next(
          new ErrorResponse(
            "Access denied: You are not assigned to this booking",
            403,
          ),
        );
      }
    }
  } else if (userRole === "client") {
    // Professional clients can request reimbursement
    const clientRecord = await Client.findOne({ email: req.user.email });
    if (!clientRecord || clientRecord.category !== "professional") {
      return next(
        new ErrorResponse(
          "Access denied: Only professional clients can request reimbursements",
          403,
        ),
      );
    }
    branchToUse = clientRecord.branch;

    // Verify client is assigned to the booking (only if booking is provided)
    if (booking) {
      const Booking = require("../models/Booking");
      const bookingRecord = await Booking.findById(booking);
      if (!bookingRecord) {
        return next(new ErrorResponse("Booking not found", 404));
      }

      const isAssigned =
        bookingRecord.functionDetailsList &&
        bookingRecord.functionDetailsList.some(
          (fd) =>
            (fd.outsourceStaff &&
              fd.outsourceStaff.some(
                (os) =>
                  os.personId &&
                  os.personId.toString() === clientRecord._id.toString(),
              )) ||
            (fd.outsourceEquipment &&
              fd.outsourceEquipment.some(
                (oe) =>
                  oe.rentingFromPersonId &&
                  oe.rentingFromPersonId.toString() ===
                    clientRecord._id.toString(),
              )),
        );

      if (!isAssigned) {
        return next(
          new ErrorResponse(
            "Access denied: You are not assigned to this booking",
            403,
          ),
        );
      }
    }
  } else if (
    userRole === "admin" ||
    userRole === "branch_admin" ||
    userRole === "manager"
  ) {
    // Branch Admin: Can only create for their branch
    const Branch = require("../models/Branch");
    const userBranch = await Branch.findOne({ admin: req.user._id });
    if (!userBranch) {
      return next(new ErrorResponse("Branch not found for admin user", 400));
    }
    branchToUse = userBranch._id;
  }

  // Validation
  if (!staff && !client) {
    return next(new ErrorResponse("Staff or Client is required", 400));
  }

  if (!items || !Array.isArray(items) || items.length === 0) {
    return next(
      new ErrorResponse("At least one reimbursement item is required", 400),
    );
  }

  // Validate each item
  for (const item of items) {
    if (!item.purpose || !item.amount || !item.reimbursementType) {
      return next(
        new ErrorResponse(
          "Each item must have purpose, amount, and reimbursement type",
          400,
        ),
      );
    }

    // Validate bank details if type is bank transfer
    if (item.reimbursementType === "bank transfer") {
      if (
        !item.bankAccountDetails ||
        !item.bankAccountDetails.holderName ||
        !item.bankAccountDetails.bankName ||
        !item.bankAccountDetails.accountNumber ||
        !item.bankAccountDetails.ifscCode
      ) {
        return next(
          new ErrorResponse(
            "Bank account details are required for bank transfer",
            400,
          ),
        );
      }
    }

    // Validate UPI ID if type is UPI
    if (item.reimbursementType === "upi" && !item.upiId) {
      return next(new ErrorResponse("UPI ID is required for UPI payment", 400));
    }
  }

  const reimbursement = await Reimbursement.create({
    staff: staff || undefined,
    client: client || undefined,
    booking,
    items,
    notes,
    branch: branchToUse || req.user?.branchId,
  });

  // Populate staff and booking details
  await reimbursement.populate([
    { path: "staff", select: "name employeeId designation phone email" },
    { path: "client", select: "name phone email" },
    { path: "booking", select: "bookingNumber functionDetails client" },
    { path: "branch", select: "name code" },
  ]);

  // Notify Chairman/Admin
  try {
    // Find all users with role 'chairman' or 'admin'
    const adminUsers = await User.find({
      role: { $in: ["chairman", "admin"] },
    });

    // Find staff with additionalRole 'chairman'
    const chairmanStaff = await Staff.find({
      additionalRoles: "chairman",
      user: { $exists: true },
    });

    const recipientIds = new Set();

    adminUsers.forEach((u) => recipientIds.add(u._id.toString()));
    chairmanStaff.forEach((s) => {
      if (s.user) recipientIds.add(s.user.toString());
    });

    // Remove the creator if they are in the list
    if (req.user?._id) recipientIds.delete(req.user._id.toString());

    const notifications = [];
    // Get requester name for message
    let requesterName = "Staff Member";
    if (reimbursement.staff && reimbursement.staff.name) {
      requesterName = reimbursement.staff.name;
    } else if (reimbursement.client && reimbursement.client.name) {
      requesterName = reimbursement.client.name;
    }

    const totalAmount = items.reduce(
      (sum, i) => sum + (Number(i.amount) || 0),
      0,
    );

    for (const recipientId of recipientIds) {
      notifications.push({
        company: req.user?.company,
        branch: branchToUse,
        type: "reimbursement_request",
        recipient: {
          type: "staff",
          user: recipientId,
        },
        message: `${requesterName} has requested a reimbursement of ₹${totalAmount.toLocaleString()}`,
        relatedTo: {
          reimbursement: reimbursement._id,
        },
      });
    }

    if (notifications.length > 0) {
      await Notification.insertMany(notifications);
    }
  } catch (error) {
    console.error("Error sending notifications:", error);
    // Don't fail the request if notification fails
  }

  res.status(201).json({
    success: true,
    data: reimbursement,
  });
});

// @desc    Get all reimbursements
// @route   GET /api/reimbursement
// @access  Private
exports.getReimbursements = asyncHandler(async (req, res, next) => {
  const {
    staff,
    client,
    booking,
    status,
    reimbursementType,
    startDate,
    endDate,
    branch,
    page = 1,
    limit = 50,
  } = req.query;

  // Build filter
  const filter = {};

  // RBAC: Role-based filtering
  const userRole = String(req.user.role || "")
    .trim()
    .toLowerCase();
  const Staff = require("../models/Staff");
  const Client = require("../models/Client");

  if (userRole === "staff") {
    // Staff can only view their own reimbursements
    const staffRecord = await Staff.findOne({ user: req.user._id });
    if (!staffRecord) {
      return next(new ErrorResponse("Staff record not found", 403));
    }

    // RBAC: If staff has additionalRole 'chairman', they can view all records
    const isChairman =
      staffRecord.additionalRoles &&
      staffRecord.additionalRoles.includes("chairman");

    if (!isChairman) {
      filter.staff = staffRecord._id;
    }
  } else if (userRole === "client") {
    // Professional clients can view their own reimbursements
    const clientRecord = await Client.findOne({ email: req.user.email });
    if (!clientRecord) {
      return next(new ErrorResponse("Client record not found", 403));
    }

    // Find all bookings where this client is assigned as outsource staff or equipment provider
    const Booking = require("../models/Booking");
    const assignedBookings = await Booking.find({
      $or: [
        { "functionDetailsList.outsourceStaff.personId": clientRecord._id },
        {
          "functionDetailsList.outsourceEquipment.rentingFromPersonId":
            clientRecord._id,
        },
      ],
    }).select("_id");
    const bookingIds = assignedBookings.map((b) => b._id);

    // Only show reimbursements where they are the recipient OR linked to an assigned booking
    filter.$or = [
      { client: clientRecord._id },
      { booking: { $in: bookingIds } },
    ];
  } else if (
    userRole === "admin" ||
    userRole === "branch_admin" ||
    userRole === "manager"
  ) {
    // Branch Admin: Only reimbursements for their branch
    const Branch = require("../models/Branch");
    const userBranch = await Branch.findOne({ admin: req.user._id });
    if (!userBranch) {
      return next(new ErrorResponse("Branch not found", 403));
    }
    filter.branch = userBranch._id;
  } else {
    // Chairman: can filter
    if (staff) filter.staff = staff;
    if (client) filter.client = client;
    if (branch) filter.branch = branch;
  }

  if (booking) filter.booking = booking;
  if (status) filter["items.status"] = status;
  if (reimbursementType) filter["items.reimbursementType"] = reimbursementType;

  // Date range filter
  if (startDate || endDate) {
    filter.createdAt = {};
    if (startDate) filter.createdAt.$gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      filter.createdAt.$lte = end;
    }
  }

  const skip = (parseInt(page) - 1) * parseInt(limit);

  const reimbursements = await Reimbursement.find(filter)
    .populate("staff", "name employeeId designation phone email")
    .populate("client", "name phone email")
    .populate("booking", "bookingNumber functionDetails client")
    .populate("branch", "name code")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(parseInt(limit));

  const total = await Reimbursement.countDocuments(filter);

  res.status(200).json({
    success: true,
    count: reimbursements.length,
    total,
    page: parseInt(page),
    pages: Math.ceil(total / parseInt(limit)),
    data: reimbursements,
  });
});

// @desc    Get single reimbursement by ID
// @route   GET /api/reimbursement/:id
// @access  Private
exports.getReimbursementById = asyncHandler(async (req, res, next) => {
  const reimbursement = await Reimbursement.findById(req.params.id)
    .populate("staff", "name employeeId designation phone email")
    .populate("client", "name phone email")
    .populate({
      path: "booking",
      select: "bookingNumber functionDetails client pricing",
      populate: { path: "client", select: "name phone email" },
    })
    .populate("branch", "name code");

  if (!reimbursement) {
    return next(new ErrorResponse("Reimbursement not found", 404));
  }

  // Branch access control
  if (
    req.user?.branchId &&
    req.user?.role !== "chairman" &&
    reimbursement.branch?.toString() !== req.user.branchId.toString()
  ) {
    return next(
      new ErrorResponse("Not authorized to access this reimbursement", 403),
    );
  }

  res.status(200).json({
    success: true,
    data: reimbursement,
  });
});

// @desc    Update reimbursement
// @route   PUT /api/reimbursement/:id
// @access  Private
exports.updateReimbursement = asyncHandler(async (req, res, next) => {
  let reimbursement = await Reimbursement.findById(req.params.id);

  if (!reimbursement) {
    return next(new ErrorResponse("Reimbursement not found", 404));
  }

  // Branch access control
  if (
    req.user?.branchId &&
    req.user?.role !== "chairman" &&
    reimbursement.branch?.toString() !== req.user.branchId.toString()
  ) {
    return next(
      new ErrorResponse("Not authorized to update this reimbursement", 403),
    );
  }

  const { staff, client, booking, items, notes, branch } = req.body;

  // Validate items if provided
  if (items) {
    if (!Array.isArray(items) || items.length === 0) {
      return next(
        new ErrorResponse("At least one reimbursement item is required", 400),
      );
    }

    for (const item of items) {
      if (!item.purpose || !item.amount || !item.reimbursementType) {
        return next(
          new ErrorResponse(
            "Each item must have purpose, amount, and reimbursement type",
            400,
          ),
        );
      }

      if (item.reimbursementType === "bank transfer") {
        if (
          !item.bankAccountDetails ||
          !item.bankAccountDetails.holderName ||
          !item.bankAccountDetails.bankName ||
          !item.bankAccountDetails.accountNumber ||
          !item.bankAccountDetails.ifscCode
        ) {
          return next(
            new ErrorResponse(
              "Bank account details are required for bank transfer",
              400,
            ),
          );
        }
      }

      if (item.reimbursementType === "upi" && !item.upiId) {
        return next(
          new ErrorResponse("UPI ID is required for UPI payment", 400),
        );
      }
    }
  }

  reimbursement = await Reimbursement.findByIdAndUpdate(
    req.params.id,
    { staff, client, booking, items, notes, branch },
    {
      new: true,
      runValidators: true,
    },
  )
    .populate("staff", "name employeeId designation phone email")
    .populate("client", "name phone email")
    .populate("booking", "bookingNumber functionDetails client")
    .populate("branch", "name code");

  res.status(200).json({
    success: true,
    data: reimbursement,
  });
});

// @desc    Delete reimbursement
// @route   DELETE /api/reimbursement/:id
// @access  Private
exports.deleteReimbursement = asyncHandler(async (req, res, next) => {
  const reimbursement = await Reimbursement.findById(req.params.id);

  if (!reimbursement) {
    return next(new ErrorResponse("Reimbursement not found", 404));
  }

  // Branch access control
  if (
    req.user?.branchId &&
    req.user?.role !== "chairman" &&
    reimbursement.branch?.toString() !== req.user.branchId.toString()
  ) {
    return next(
      new ErrorResponse("Not authorized to delete this reimbursement", 403),
    );
  }

  await reimbursement.deleteOne();

  res.status(200).json({
    success: true,
    data: {},
    message: "Reimbursement deleted successfully",
  });
});

// @desc    Update reimbursement item status
// @route   PATCH /api/reimbursement/:id/item/:itemId/status
// @access  Private
exports.updateItemStatus = asyncHandler(async (req, res, next) => {
  const { status } = req.body;
  const { id, itemId } = req.params;

  if (!["pending", "approved", "rejected"].includes(status)) {
    return next(new ErrorResponse("Invalid status value", 400));
  }

  const reimbursement =
    await Reimbursement.findById(id).populate("staff client");

  if (!reimbursement) {
    return next(new ErrorResponse("Reimbursement not found", 404));
  }

  // Find and update the specific item
  const item = reimbursement.items.id(itemId);
  if (!item) {
    return next(new ErrorResponse("Reimbursement item not found", 404));
  }

  const previousStatus = item.status;
  item.status = status;
  await reimbursement.save();

  // If status changed to "approved", create an expense entry
  if (status === "approved" && previousStatus !== "approved") {
    try {
      // Generate expense number
      const year = new Date().getFullYear();
      const fy = `${year}-${year + 1}`;
      const counterKey = `expense_${fy}`;

      let counter = await Counter.findOneAndUpdate(
        { _id: counterKey },
        { $inc: { seq: 1 } },
        { new: true, upsert: true },
      );

      const seq = counter.seq || 1;
      const expenseNumber = `EXP-${fy}-${String(seq).padStart(4, "0")}`;

      // Determine payment method from reimbursement type
      let paymentMethod = "cash";
      if (item.reimbursementType === "bank transfer") {
        paymentMethod = "bank_transfer";
      } else if (item.reimbursementType === "upi") {
        paymentMethod = "upi";
      }

      // Create expense entry
      const expense = await Expense.create({
        company: req.user?.company,
        branch: reimbursement.branch,
        expenseNumber,
        category: "other",
        subCategory: "Reimbursement",
        title: `Reimbursement: ${item.purpose}`,
        description: `Reimbursement for ${
          reimbursement.staff?.name || reimbursement.client?.name || "Member"
        } - ${item.purpose}`,
        amount: item.amount,
        expenseDate: item.date || new Date(),
        submittedBy: req.user?._id,
        approvedBy: req.user?._id,
        status: "approved",
        paymentMethod,
        paymentDate: new Date(),
        booking: reimbursement.booking,
        notes: `Auto-created from reimbursement ${reimbursement._id} - Item: ${item._id}`,
      });

      console.log(
        `Expense ${expenseNumber} created for approved reimbursement item`,
      );
    } catch (error) {
      console.error("Error creating expense from reimbursement:", error);
      // Don't fail the status update if expense creation fails
    }
  }

  await reimbursement.populate([
    { path: "staff", select: "name employeeId designation phone email" },
    { path: "client", select: "name phone email" },
    { path: "booking", select: "bookingNumber functionDetails client" },
    { path: "branch", select: "name code" },
  ]);

  res.status(200).json({
    success: true,
    data: reimbursement,
  });
});

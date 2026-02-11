const Client = require("../models/Client");
const Booking = require("../models/Booking");
const Quotation = require("../models/Quotation");
const Invoice = require("../models/Invoice");
const asyncHandler = require("../utils/asyncHandler");
const ErrorResponse = require("../utils/ErrorResponse");

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const getAllClients = asyncHandler(async (req, res) => {
  const { branch, status, category, search } = req.query;

  let query = { isDeleted: false };

  // RBAC: Role-based filtering
  const userRole = String(req.user.role || "")
    .trim()
    .toLowerCase();
  const Branch = require("../models/Branch");

  // Staff: Can only see clients in their branch
  if (userRole === "staff") {
    const Staff = require("../models/Staff");
    const staffRecord = await Staff.findOne({ user: req.user._id });
    if (!staffRecord || !staffRecord.branch) {
      return res
        .status(403)
        .json({ success: false, message: "Staff branch not found" });
    }
    query.branch = staffRecord.branch;
  }

  // Client: Only their own record
  if (userRole === "client") {
    const clientRecord = await Client.findOne({
      email: req.user.email,
      isDeleted: false,
    });
    if (!clientRecord) {
      return res
        .status(403)
        .json({ success: false, message: "Client record not found" });
    }
    return res.status(200).json({
      success: true,
      count: 1,
      data: [clientRecord],
    });
  }

  // Branch Admin: Only clients in their branch
  if (
    userRole === "admin" ||
    userRole === "branch_admin" ||
    userRole === "manager"
  ) {
    const userBranch = await Branch.findOne({ admin: req.user._id });
    if (!userBranch) {
      return res
        .status(403)
        .json({ success: false, message: "Branch not found for admin" });
    }
    query.branch = userBranch._id;
  }

  // Chairman: Can filter by branch or see all
  if (userRole === "chairman") {
    if (branch) query.branch = branch;
  }

  if (status) query.status = status;
  if (category) query.category = category;

  if (search) {
    query.$or = [
      { name: { $regex: search, $options: "i" } },
      { phone: { $regex: search, $options: "i" } },
      { email: { $regex: search, $options: "i" } },
      { "address.city": { $regex: search, $options: "i" } },
    ];
  }

  const clients = await Client.find(query)
    .populate("branch", "name code")
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    count: clients.length,
    data: clients,
  });
});

const getClient = asyncHandler(async (req, res, next) => {
  const client = await Client.findById(req.params.id).populate(
    "branch",
    "name code",
  );

  if (!client || client.isDeleted) {
    return next(new ErrorResponse("Client not found", 404));
  }

  // RBAC: Role-based access control
  const userRole = String(req.user.role || "")
    .trim()
    .toLowerCase();
  const Branch = require("../models/Branch");

  // Staff: Can view if in same branch
  if (userRole === "staff") {
    const Staff = require("../models/Staff");
    const staffRecord = await Staff.findOne({ user: req.user._id });
    if (
      !staffRecord ||
      !staffRecord.branch ||
      !client.branch ||
      staffRecord.branch.toString() !== client.branch._id.toString()
    ) {
      return next(
        new ErrorResponse(
          "Access denied: You can only view clients in your branch",
          403,
        ),
      );
    }
  }

  // Client: Only their own record
  if (userRole === "client") {
    if (client.email !== req.user.email) {
      return next(
        new ErrorResponse(
          "Access denied: You can only view your own profile",
          403,
        ),
      );
    }
  }

  // Branch Admin: Only clients in their branch
  if (
    userRole === "admin" ||
    userRole === "branch_admin" ||
    userRole === "manager"
  ) {
    const userBranch = await Branch.findOne({ admin: req.user._id });
    if (
      !userBranch ||
      !client.branch ||
      client.branch._id.toString() !== userBranch._id.toString()
    ) {
      return next(
        new ErrorResponse(
          "Access denied: You can only view clients in your branch",
          403,
        ),
      );
    }
  }

  res.status(200).json({
    success: true,
    data: client,
  });
});

const createClient = asyncHandler(async (req, res, next) => {
  const {
    name,
    phone,
    email,
    whatsapp,
    address,
    reference,
    gstStatus,
    gstNumber,
    category,
    aadharNumber,
    panNumber,
    userId,
    password,
  } = req.body;

  // RBAC: Only Chairman and Branch Admin can create clients
  const userRole = String(req.user.role || "")
    .trim()
    .toLowerCase();

  if (userRole === "staff") {
    return next(
      new ErrorResponse("Access denied: Staff cannot create clients", 403),
    );
  }

  if (userRole === "client") {
    return next(
      new ErrorResponse(
        "Access denied: Clients cannot create other clients",
        403,
      ),
    );
  }

  let branchToUse = req.body.branch;
  const Branch = require("../models/Branch");

  // Branch Admin: Can only add clients to their own branch
  if (
    userRole === "admin" ||
    userRole === "branch_admin" ||
    userRole === "manager"
  ) {
    const userBranch = await Branch.findOne({ admin: req.user._id });
    if (!userBranch) {
      return next(new ErrorResponse("Branch not found for admin user", 400));
    }
    branchToUse = userBranch._id;
  } else if (userRole === "chairman") {
    // Chairman can specify branch id or branch code
    if (branchToUse && !mongoose.Types.ObjectId.isValid(branchToUse)) {
      const branchDoc = await Branch.findOne({ code: branchToUse });
      if (!branchDoc)
        return next(
          new ErrorResponse("Branch not found for provided code", 400),
        );
      branchToUse = branchDoc._id;
    }
    if (!branchToUse) {
      return next(
        new ErrorResponse("Branch is required for creating client", 400),
      );
    }
  }

  const existingClient = await Client.findOne({
    phone,
    branch: branchToUse,
    isDeleted: false,
  });

  if (existingClient) {
    return next(
      new ErrorResponse(
        "Client with this phone number already exists in this branch",
        400,
      ),
    );
  }

  const clientData = {
    name,
    phone,
    email,
    whatsapp,
    address,
    reference,
    gstStatus: gstStatus || "without_gst",
    gstNumber,
    category: category || "individual",
    aadharNumber,
    panNumber,
    userId,
    // we'll store hashed password for clients
    password: password ? await bcrypt.hash(String(password), 12) : undefined,
    branch: branchToUse,
  };

  const client = await Client.create(clientData);

  res.status(201).json({
    success: true,
    data: client,
  });
});

const updateClient = asyncHandler(async (req, res) => {
  const client = await Client.findById(req.params.id);

  if (!client || client.isDeleted) {
    return next(new ErrorResponse("Client not found", 404));
  }

  // Validate unique phone if changing
  if (req.body.phone && req.body.phone !== client.phone) {
    const existingClient = await Client.findOne({
      phone: req.body.phone,
      _id: { $ne: req.params.id },
      isDeleted: false,
    });
    if (existingClient) {
      return next(
        new ErrorResponse("Client with this phone number already exists", 400),
      );
    }
  }

  // Build sanitized payload: remove empty strings and undefined
  const payload = {};
  Object.keys(req.body || {}).forEach((k) => {
    const v = req.body[k];
    if (v === "" || v === undefined) return; // skip empty values
    payload[k] = v;
  });

  // Prevent non-chairman from changing branch
  if (req.user.role !== "chairman" && payload.branch) delete payload.branch;

  // If chairman provided branch as code, resolve it
  if (
    payload.branch &&
    !mongoose.Types.ObjectId.isValid(String(payload.branch))
  ) {
    const Branch = require("../models/Branch");
    const branchDoc = await Branch.findOne({ code: payload.branch });
    if (!branchDoc)
      return next(new ErrorResponse("Branch not found for provided code", 400));
    payload.branch = branchDoc._id;
  }

  // If password is being updated, hash it before saving
  if (payload.password) {
    payload.password = await bcrypt.hash(String(payload.password), 12);
  }

  // Apply updates on the document and save (runs validators)
  Object.assign(client, payload);
  const saved = await client.save();

  res.status(200).json({
    success: true,
    data: saved,
  });
});

const deleteClient = asyncHandler(async (req, res) => {
  const client = await Client.findById(req.params.id);

  if (!client || client.isDeleted) {
    return next(new ErrorResponse("Client not found", 404));
  }

  client.isDeleted = true;
  await client.save();

  res.status(200).json({
    success: true,
    data: {},
  });
});

const getClientBookings = asyncHandler(async (req, res) => {
  const { status, startDate, endDate } = req.query;

  let query = {
    $or: [
      { client: req.params.id },
      { "functionDetailsList.outsourceStaff.personId": req.params.id },
      {
        "functionDetailsList.outsourceEquipment.rentingFromPersonId":
          req.params.id,
      },
    ],
    isDeleted: false,
  };

  // Ensure client belongs to the requester's branch (unless chairman)
  const userBranchForBookingCheck =
    req.user && (req.user.branchId || req.user.branch)
      ? String(req.user.branchId || req.user.branch)
      : null;
  if (req.user.role !== "chairman" && userBranchForBookingCheck) {
    const clientDoc = await Client.findById(req.params.id).select("branch");
    if (!clientDoc || clientDoc.isDeleted)
      return next(new ErrorResponse("Client not found", 404));
    if (
      !clientDoc.branch ||
      clientDoc.branch.toString() !== userBranchForBookingCheck
    ) {
      return next(
        new ErrorResponse(
          "Not authorized to view bookings for this client",
          403,
        ),
      );
    }
  }

  if (status) {
    // Apply status globally to all $or branches
    query = {
      $and: [{ $or: query.$or }, { status, isDeleted: false }],
    };
  }

  if (startDate && endDate) {
    query.$or = [
      {
        "functionDetails.date": {
          $gte: new Date(startDate),
          $lte: new Date(endDate),
        },
      },
      {
        "functionDetailsList.date": {
          $gte: new Date(startDate),
          $lte: new Date(endDate),
        },
      },
    ];
  }

  const bookings = await Booking.find(query)
    .populate("branch", "name code")
    .sort({ "functionDetails.date": -1 });

  res.status(200).json({
    success: true,
    count: bookings.length,
    data: bookings,
  });
});

const getClientQuotations = asyncHandler(async (req, res) => {
  const { status } = req.query;

  let query = { client: req.params.id, isDeleted: false };

  // Ensure client belongs to the requester's branch (unless chairman)
  const userBranchForQuotationCheck =
    req.user && (req.user.branchId || req.user.branch)
      ? String(req.user.branchId || req.user.branch)
      : null;
  if (req.user.role !== "chairman" && userBranchForQuotationCheck) {
    const clientDoc = await Client.findById(req.params.id).select("branch");
    if (!clientDoc || clientDoc.isDeleted)
      return next(new ErrorResponse("Client not found", 404));
    if (
      !clientDoc.branch ||
      clientDoc.branch.toString() !== userBranchForQuotationCheck
    ) {
      return next(
        new ErrorResponse(
          "Not authorized to view quotations for this client",
          403,
        ),
      );
    }
  }

  if (status) query.status = status;

  const quotations = await Quotation.find(query)
    .populate("company", "name")
    .populate("branch", "name code")
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    count: quotations.length,
    data: quotations,
  });
});

const getClientInvoices = asyncHandler(async (req, res) => {
  const { status } = req.query;

  let query = { client: req.params.id, isDeleted: false };

  // Ensure client belongs to the requester's branch (unless chairman)
  const userBranchForInvoiceCheck =
    req.user && (req.user.branchId || req.user.branch)
      ? String(req.user.branchId || req.user.branch)
      : null;
  if (req.user.role !== "chairman" && userBranchForInvoiceCheck) {
    const clientDoc = await Client.findById(req.params.id).select("branch");
    if (!clientDoc || clientDoc.isDeleted)
      return next(new ErrorResponse("Client not found", 404));
    if (
      !clientDoc.branch ||
      clientDoc.branch.toString() !== userBranchForInvoiceCheck
    ) {
      return next(
        new ErrorResponse(
          "Not authorized to view invoices for this client",
          403,
        ),
      );
    }
  }

  if (status) query.status = status;

  const invoices = await Invoice.find(query)
    .populate("company", "name")
    .populate("branch", "name code")
    .sort({ invoiceDate: -1 });

  res.status(200).json({
    success: true,
    count: invoices.length,
    data: invoices,
  });
});

const getClientSummary = asyncHandler(async (req, res) => {
  const client = await Client.findById(req.params.id);

  if (!client || client.isDeleted) {
    return next(new ErrorResponse("Client not found", 404));
  }

  const bookings = await Booking.find({
    client: req.params.id,
    isDeleted: false,
  });

  const quotations = await Quotation.find({
    client: req.params.id,
    isDeleted: false,
  });

  const invoices = await Invoice.find({
    client: req.params.id,
    isDeleted: false,
  });

  const summary = {
    totalBookings: bookings.length,
    completedBookings: bookings.filter((b) => b.status === "completed").length,
    pendingBookings: bookings.filter((b) => b.status === "pending").length,
    totalQuotations: quotations.length,
    acceptedQuotations: quotations.filter((q) => q.status === "accepted")
      .length,
    totalInvoices: invoices.length,
    paidInvoices: invoices.filter((i) => i.status === "paid").length,
    totalRevenue: invoices.reduce((sum, i) => sum + i.pricing.totalAmount, 0),
    totalPaid: invoices.reduce((sum, i) => {
      return sum + i.paymentHistory.reduce((pSum, p) => pSum + p.amount, 0);
    }, 0),
    lastBookingDate: client.lastBookingDate,
    totalSpent: client.totalSpent,
  };

  res.status(200).json({
    success: true,
    data: summary,
  });
});

const searchClients = asyncHandler(async (req, res) => {
  const { query } = req.params;

  const clients = await Client.find({
    $or: [
      { name: { $regex: query, $options: "i" } },
      { phone: { $regex: query, $options: "i" } },
      { email: { $regex: query, $options: "i" } },
    ],
    company: req.user.companyId,
    isDeleted: false,
  })
    .select("name phone email")
    .limit(10);

  res.status(200).json({
    success: true,
    count: clients.length,
    data: clients,
  });
});

module.exports = {
  getAllClients,
  getClient,
  createClient,
  updateClient,
  deleteClient,
  getClientBookings,
  getClientQuotations,
  getClientInvoices,
  getClientSummary,
  searchClients,
};

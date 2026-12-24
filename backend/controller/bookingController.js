const Booking = require("../models/Booking");
const Client = require("../models/Client");
const Staff = require("../models/Staff");
const Inventory = require("../models/Inventory");
const Branch = require("../models/Branch");
const jwt = require("jsonwebtoken");
const automatedMessaging = require("../services/automatedMessaging");
const asyncHandler = require("../utils/asyncHandler");
const { updateBranchStats } = require("../utils/branchUtils");

const getBookings = asyncHandler(async (req, res) => {
  const { company, branch, client, status, search, startDate, endDate } =
    req.query;

  const page = Math.max(1, parseInt(req.query.page || "1", 10));
  const limit = Math.min(
    1000,
    Math.max(1, parseInt(req.query.limit || "100", 10)),
  );
  const skip = (page - 1) * limit;

  let query = { isDeleted: false };

  const userRole = String(req.user.role || "")
    .trim()
    .toLowerCase();

  if (userRole === "staff") {
    const staffRecord = await Staff.findOne({ user: req.user._id });
    if (!staffRecord) {
      return res
        .status(403)
        .json({ success: false, message: "Staff record not found" });
    }
    query.$or = [
      { "functionDetailsList.assignedStaff": staffRecord._id },
      { "staffAssignment.staff": staffRecord._id },
    ];
  } else if (userRole === "client") {
    const clientRecord = await Client.findOne({ email: req.user.email });
    if (!clientRecord) {
      return res
        .status(403)
        .json({ success: false, message: "Client record not found" });
    }

    query.$or = [
      { client: clientRecord._id },
      { "functionDetailsList.outsourceStaff.personId": clientRecord._id },
      {
        "functionDetailsList.outsourceEquipment.rentingFromPersonId":
          clientRecord._id,
      },
    ];
  } else if (
    userRole === "admin" ||
    userRole === "branch_admin" ||
    userRole === "manager"
  ) {
    const userBranch = await Branch.findOne({ admin: req.user._id });
    if (userBranch) {
      query.branch = userBranch._id;
    }
  } else {
    if (company) query.company = company;
    if (branch) query.branch = branch;
  }

  if (client && userRole === "chairman") query.client = client;
  if (status) query.status = status;
  if (startDate && endDate) {
    if (query.$or) {
      const existingOr = query.$or;
      delete query.$or;
      query.$and = [
        { $or: existingOr },
        {
          $or: [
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
          ],
        },
      ];
    } else {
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
  }
  if (search) {
    const searchConditions = [
      { bookingNumber: { $regex: search, $options: "i" } },
      { "functionDetails.venue.name": { $regex: search, $options: "i" } },
    ];

    if (query.$or) {
      const existingOr = query.$or;
      delete query.$or;

      query.$and = query.$and || [];
      query.$and.push({ $or: existingOr });
      query.$and.push({ $or: searchConditions });
    } else {
      if (query.$and) {
        query.$and.push({ $or: searchConditions });
      } else {
        query.$or = searchConditions;
      }
    }
  }

  let total;
  if (page === 1) {
    try {
      total = await Booking.countDocuments(query);
    } catch (err) {
      console.warn(
        "Failed to count bookings for pagination:",
        err && err.message,
      );
      total = undefined;
    }
  }
  let bookings = await Booking.find(query)
    .populate("branch", "name code gstNumber")
    .populate("client", "name phone email address gstNumber")
    .populate("functionDetailsList.assignedStaff", "name employeeId")
    .populate("functionDetailsList.outsourceStaff.personId", "name phone email")
    .populate(
      "functionDetailsList.outsourceEquipment.rentingFromPersonId",
      "name phone",
    )
    .populate("functionDetailsList.inventorySelection", "name category")
    .populate("staffAssignment.staff", "user name")
    .populate("equipmentAssignment.equipment", "name sku category")
    .populate("invoice", "_id")
    .sort({ "functionDetails.date": -1 })
    .skip(skip)
    .limit(limit)
    .lean();
  if (userRole === "staff") {
    bookings = bookings.map((booking) => ({
      ...booking,
      pricing: undefined,
      balanceAmount: undefined,
      payments: undefined,
      advance: undefined,
      totalAmount: undefined,
    }));
  }

  res.status(200).json({
    success: true,
    count: bookings.length,
    total,
    page,
    limit,
    data: bookings,
  });
});

const getBooking = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id)
    .populate("branch", "name code gstNumber")
    .populate("client", "name phone email address gstNumber")
    .populate(
      "functionDetailsList.assignedStaff",
      "name designation employeeId",
    )
    .populate(
      "functionDetailsList.inventorySelection",
      "name category quantity",
    )
    .populate("functionDetailsList.outsourceStaff.personId", "name phone email")
    .populate(
      "functionDetailsList.outsourceEquipment.rentingFromPersonId",
      "name phone",
    )
    .populate("staffAssignment.staff", "user designation department")
    .populate("equipmentAssignment.equipment", "name sku category")
    .populate("invoice");
  if (!booking || booking.isDeleted) {
    return res
      .status(404)
      .json({ success: false, message: "Booking not found" });
  }

  const userRole = String(req.user.role || "")
    .trim()
    .toLowerCase();

  if (userRole === "staff") {
    const staffRecord = await Staff.findOne({ user: req.user._id });
    if (!staffRecord) {
      return res
        .status(403)
        .json({ success: false, message: "Staff record not found" });
    }
    const isAssigned =
      booking.functionDetailsList?.some((fd) =>
        fd.assignedStaff?.some(
          (s) => s._id.toString() === staffRecord._id.toString(),
        ),
      ) ||
      booking.staffAssignment?.some(
        (sa) => sa.staff?._id.toString() === staffRecord._id.toString(),
      );

    if (!isAssigned) {
      return res.status(403).json({
        success: false,
        message: "Access denied: You can only view bookings assigned to you",
      });
    }

    const bookingObj = booking.toObject();
    delete bookingObj.pricing;
    delete bookingObj.balanceAmount;
    delete bookingObj.payments;
    delete bookingObj.advance;
    delete bookingObj.totalAmount;
    return res.status(200).json({ success: true, data: bookingObj });
  }

  if (userRole === "client") {
    const clientRecord = await Client.findOne({ email: req.user.email });
    if (!clientRecord) {
      return res.status(403).json({
        success: false,
        message: "Client record not found",
      });
    }

    const isOwner =
      booking.client._id.toString() === clientRecord._id.toString();
    const isAssigned = booking.functionDetailsList?.some(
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
              oe.rentingFromPersonId.toString() === clientRecord._id.toString(),
          )),
    );

    if (!isOwner && !isAssigned) {
      return res.status(403).json({
        success: false,
        message: "Access denied: You are not authorized to view this booking",
      });
    }
  }

  if (
    userRole === "admin" ||
    userRole === "branch_admin" ||
    userRole === "manager"
  ) {
    const userBranch = await Branch.findOne({ admin: req.user._id });
    if (
      !userBranch ||
      booking.branch._id.toString() !== userBranch._id.toString()
    ) {
      return res.status(403).json({
        success: false,
        message: "Access denied: You can only view bookings in your branch",
      });
    }
  }

  res.status(200).json({ success: true, data: booking });
});

const ensureBookingReadAccess = async (user, booking) => {
  const userRole = String(user?.role || "")
    .trim()
    .toLowerCase();

  if (userRole === "staff") {
    const staffRecord = await Staff.findOne({ user: user._id });
    if (!staffRecord) {
      return { ok: false, message: "Staff record not found" };
    }

    const isAssigned =
      booking.functionDetailsList?.some((fd) =>
        fd.assignedStaff?.some(
          (s) => String(s._id || s) === String(staffRecord._id),
        ),
      ) ||
      booking.staffAssignment?.some(
        (sa) => String(sa.staff?._id || sa.staff) === String(staffRecord._id),
      );

    if (!isAssigned) {
      return {
        ok: false,
        message: "Access denied: You can only view bookings assigned to you",
      };
    }
  }

  if (userRole === "client") {
    const clientRecord = await Client.findOne({ email: user.email });
    if (!clientRecord) {
      return { ok: false, message: "Client record not found" };
    }

    const isOwner =
      String(booking.client?._id || booking.client) ===
      String(clientRecord._id);
    const isAssigned = booking.functionDetailsList?.some(
      (fd) =>
        (fd.outsourceStaff &&
          fd.outsourceStaff.some(
            (os) =>
              os.personId &&
              String(os.personId._id || os.personId) ===
                String(clientRecord._id),
          )) ||
        (fd.outsourceEquipment &&
          fd.outsourceEquipment.some(
            (oe) =>
              oe.rentingFromPersonId &&
              String(oe.rentingFromPersonId._id || oe.rentingFromPersonId) ===
                String(clientRecord._id),
          )),
    );

    if (!isOwner && !isAssigned) {
      return {
        ok: false,
        message: "Access denied: You are not authorized to view this booking",
      };
    }
  }

  if (
    userRole === "admin" ||
    userRole === "branch_admin" ||
    userRole === "manager"
  ) {
    const userBranch = await Branch.findOne({ admin: user._id });
    if (
      !userBranch ||
      String(booking.branch?._id || booking.branch) !== String(userBranch._id)
    ) {
      return {
        ok: false,
        message: "Access denied: You can only view bookings in your branch",
      };
    }
  }

  return { ok: true };
};

const getBookingPdfShareLink = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id)
    .select(
      "_id bookingNumber client branch functionDetailsList staffAssignment",
    )
    .populate("client", "_id name email")
    .populate("branch", "_id name code");

  if (!booking || booking.isDeleted) {
    return res
      .status(404)
      .json({ success: false, message: "Booking not found" });
  }

  const access = await ensureBookingReadAccess(req.user, booking);
  if (!access.ok) {
    return res.status(403).json({ success: false, message: access.message });
  }

  const token = jwt.sign(
    {
      purpose: "booking_pdf",
      bookingId: String(booking._id),
    },
    process.env.JWT_SECRET,
  );

  const frontendBase = "https://abeerobserver.in";

  const publicUrl = `${frontendBase}/public/booking-pdf/${booking._id}?token=${token}`;

  res.status(200).json({
    success: true,
    data: {
      bookingId: booking._id,
      bookingNumber: booking.bookingNumber,
      publicUrl,
      token,
      expiresIn: null,
    },
  });
});

const getPublicBookingPdfData = asyncHandler(async (req, res) => {
  const { token } = req.query;

  if (!token) {
    return res.status(400).json({
      success: false,
      message: "Token is required",
    });
  }

  let decoded;
  try {
    decoded = jwt.verify(String(token), process.env.JWT_SECRET, {
      // Printed booking QR codes never expire
      ignoreExpiration: true,
    });
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token",
    });
  }

  if (
    !decoded ||
    decoded.purpose !== "booking_pdf" ||
    String(decoded.bookingId) !== String(req.params.id)
  ) {
    return res.status(401).json({
      success: false,
      message: "Invalid token payload",
    });
  }

  const booking = await Booking.findById(req.params.id)
    .populate("branch", "name code gstNumber")
    .populate("bookingBranch", "name code")
    .populate("client", "name phone email address gstNumber")
    .lean();

  if (!booking || booking.isDeleted) {
    return res.status(404).json({
      success: false,
      message: "Booking not found",
    });
  }

  return res.status(200).json({
    success: true,
    data: {
      ...booking,
      pdfDesign: await getDocumentDesign(bookingDesignType(booking)),
    },
  });
});

const {
  getDocumentDesign,
  bookingDesignType,
} = require("../utils/documentDesigns");
const {
  generateBookingPdf,
  generateBookingPdfBuffer,
} = require("../utils/bookingPdfGenerator");
const {
  generateDuesStatementPdfBuffer,
} = require("../utils/duesStatementPdfGenerator");
const whatsappService = require("../services/whatsappService");

// GET /api/bookings/public/:id/pdf-file?token=xxx  — stream PDF (used by WhatsApp document header)
const getBookingPdfFile = asyncHandler(async (req, res) => {
  const { token } = req.query;

  if (!token) {
    return res
      .status(400)
      .json({ success: false, message: "Token is required" });
  }

  let decoded;
  try {
    decoded = jwt.verify(String(token), process.env.JWT_SECRET, {
      // Printed booking QR codes never expire
      ignoreExpiration: true,
    });
  } catch {
    return res
      .status(401)
      .json({ success: false, message: "Invalid or expired token" });
  }

  if (
    !decoded ||
    decoded.purpose !== "booking_pdf" ||
    String(decoded.bookingId) !== String(req.params.id)
  ) {
    return res
      .status(401)
      .json({ success: false, message: "Invalid token payload" });
  }

  const booking = await Booking.findById(req.params.id)
    .populate("branch", "name code gstNumber")
    .populate("bookingBranch", "name code")
    .populate("client", "name phone email address gstNumber")
    .lean();

  if (!booking || booking.isDeleted) {
    return res
      .status(404)
      .json({ success: false, message: "Booking not found" });
  }

  await generateBookingPdf(booking, res);
});

// ─────────────────────────────────────────────────────────────────────────────
// Shared WhatsApp helpers (used by both HTTP handlers and auto-triggers)
// ─────────────────────────────────────────────────────────────────────────────

async function _wasAutoSentRecently(
  bookingId,
  automationType,
  withinMinutes = 5,
) {
  const WhatsAppLog = require("../models/WhatsAppLog");
  const since = new Date(Date.now() - withinMinutes * 60 * 1000);
  const log = await WhatsAppLog.findOne({
    entityId: bookingId,
    automationType,
    createdAt: { $gte: since },
  });
  return !!log;
}

async function _autoSendQuotationWA(bookingId, sentBy, branchId) {
  // Dedup: if already sent in the last 5 min (multi-service bookings fire this multiple times)
  if (await _wasAutoSentRecently(bookingId, "auto_quotation")) return;

  const b = await Booking.findById(bookingId)
    .populate("branch", "name code gstNumber")
    .populate("bookingBranch", "name code")
    .populate("client", "name phone whatsapp email address gstNumber")
    .lean();
  if (!b || b.isDeleted) return;
  const phone = b.client?.whatsapp || b.client?.phone;
  if (!phone) return;

  const clientName = b.client?.name || "";
  const bookingNumber = b.bookingNumber || "";
  const totalAmount = `₹${(b.pricing?.totalAmount || 0).toLocaleString("en-IN")}`;

  const _pdfQ = await generateBookingPdfBuffer(b);
  const _midQ = await whatsappService.uploadMedia(
    _pdfQ,
    "application/pdf",
    `Booking-Quotation-${bookingNumber || b._id}.pdf`,
  );

  await whatsappService.sendTemplate({
    to: phone,
    recipientName: clientName,
    recipientType: "client",
    entityType: "booking",
    entityId: String(b._id),
    templateName: "booking_quotation",
    components: [
      {
        type: "header",
        parameters: [
          {
            type: "document",
            document: {
              id: _midQ,
              filename: `Booking-Quotation-${(bookingNumber || String(b._id)).replace(/\//g, "-")}.pdf`,
            },
          },
        ],
      },
      {
        type: "body",
        // booking_quotation has 3 params: clientName, bookingNumber, totalAmount
        parameters: [
          { type: "text", text: clientName },
          { type: "text", text: bookingNumber },
          { type: "text", text: totalAmount },
        ],
      },
      {
        type: "button",
        sub_type: "quick_reply",
        index: "0",
        parameters: [{ type: "payload", payload: "ACCEPT_QUOTATION" }],
      },
      {
        type: "button",
        sub_type: "quick_reply",
        index: "1",
        parameters: [{ type: "payload", payload: "DENY_QUOTATION" }],
      },
    ],
    sentBy,
    branch: branchId,
    automationType: "auto_quotation",
    metadata: { clientName, bookingNumber, totalAmount },
  });
}

async function _autoSendConfirmationWA(bookingId, sentBy, branchId) {
  // Dedup: prevent duplicate sends when multi-service bookings trigger this multiple times
  if (await _wasAutoSentRecently(bookingId, "auto_confirmation")) return;

  const b = await Booking.findById(bookingId)
    .populate("branch", "name code gstNumber")
    .populate("bookingBranch", "name code")
    .populate("client", "name phone whatsapp email address gstNumber")
    .lean();
  if (!b || b.isDeleted) return;
  const phone = b.client?.whatsapp || b.client?.phone;
  if (!phone) return;

  const clientName = b.client?.name || "";
  const bookingNumber = b.bookingNumber || "";
  const totalAmount = `₹${(b.pricing?.totalAmount || 0).toLocaleString("en-IN")}`;

  // Total outstanding across ALL active bookings for this client
  const allDue = await Booking.find({
    client: b.client._id,
    paymentStatus: { $in: ["pending", "partial"] },
    isDeleted: { $ne: true },
  }).select("pricing.remainingAmount");
  const totalOutstanding = allDue.reduce(
    (s, x) => s + (x.pricing?.remainingAmount || 0),
    0,
  );
  const dueAmount = `₹${totalOutstanding.toLocaleString("en-IN")}`;

  const _pdfC = await generateBookingPdfBuffer(b);
  const _midC = await whatsappService.uploadMedia(
    _pdfC,
    "application/pdf",
    `Booking-Invoice-${bookingNumber || b._id}.pdf`,
  );

  // Template booking_confirmation: {{1}}clientName {{2}}bookingNo {{3}}totalAmount {{4}}dueAmount
  await whatsappService.sendTemplate({
    to: phone,
    recipientName: clientName,
    recipientType: "client",
    entityType: "booking",
    entityId: String(b._id),
    templateName: "booking_confirmation",
    components: [
      {
        type: "header",
        parameters: [
          {
            type: "document",
            document: {
              id: _midC,
              filename: `Booking-Invoice-${(bookingNumber || String(b._id)).replace(/\//g, "-")}.pdf`,
            },
          },
        ],
      },
      {
        type: "body",
        parameters: [
          { type: "text", text: clientName },
          { type: "text", text: bookingNumber },
          { type: "text", text: totalAmount },
          { type: "text", text: dueAmount },
        ],
      },
    ],
    sentBy,
    branch: branchId,
    automationType: "auto_confirmation",
    metadata: {
      clientName,
      bookingNumber,
      totalAmount,
      dueAmount,
    },
  });
}

function _formatEventInfoForStaffMessage(fd) {
  const eventDate = fd.date
    ? new Date(fd.date).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "TBD";
  const eventTime = fd.time?.start || "TBD";
  const eventDateTime = `${eventDate}, ${eventTime}`;
  const venueName = fd.venue?.name || "TBD";
  const venueAddr = fd.venue?.address || "";
  const venueAndAddress = venueAddr ? `${venueName}, ${venueAddr}` : venueName;
  const serviceTypes = Array.isArray(fd.serviceType)
    ? fd.serviceType.join(", ")
    : fd.serviceType || "";
  const service =
    [fd.service || fd.event || "", serviceTypes].filter(Boolean).join(" - ") ||
    "Photography";
  return { eventDateTime, venueAndAddress, service };
}

// Professional clients hired on one service: outsourced crew and the owners of
// rented equipment. Someone who is both is listed once, with their items.
function _outsourcePeople(fd) {
  const people = new Map();
  const add = (ref, name, phone) => {
    const id = String(ref?._id || ref || phone || "");
    if (!id) return null;
    if (!people.has(id))
      people.set(id, {
        _id: id,
        name: ref?.name || name || "Sir",
        phone: ref?.whatsapp || ref?.phone || phone || "",
        items: [],
      });
    return people.get(id);
  };
  (fd?.outsourceStaff || []).forEach((o) => add(o.personId, o.name, o.phone));
  (fd?.outsourceEquipment || []).forEach((oe) => {
    const person = add(
      oe.rentingFromPersonId,
      oe.rentingFromPersonName,
      oe.rentingFromPersonPhone,
    );
    if (person && oe.name)
      person.items.push(`${oe.name}${oe.qty > 1 ? ` x${oe.qty}` : ""}`);
  });
  return [...people.values()];
}

// Everyone working on a booking: in-house staff and outsourced professionals.
const _assignedPeopleIds = (booking) =>
  [
    ...(booking.staffAssignment || []).map((a) =>
      String(a.staff?._id || a.staff || ""),
    ),
    ...(booking.functionDetailsList || []).flatMap((fd) => [
      ...(fd.assignedStaff || []).map((s) => String(s?._id || s || "")),
      ..._outsourcePeople(fd).map((p) => p._id),
    ]),
  ].filter(Boolean);

// Sends the staff_assignment template to any assigned staff who haven't
// been notified yet. Staff assigned to multiple services/events within the
// same booking (via functionDetailsList[].assignedStaff) get one message
// per service, each with that service's own date/time/venue. Safe to call
// repeatedly — dedups per (booking, staff, event) via WhatsAppLog, and
// no-ops while the booking is still an "enquiry" (staff shouldn't be
// pinged before the client confirms).
async function notifyAssignedStaffForBooking(bookingId) {
  const booking = await Booking.findById(bookingId)
    .populate("client", "name phone whatsapp")
    .populate("staffAssignment.staff", "name phone whatsapp")
    .populate("functionDetailsList.assignedStaff", "name phone whatsapp")
    .populate("functionDetailsList.inventorySelection", "name")
    .populate(
      "functionDetailsList.outsourceStaff.personId",
      "name phone whatsapp",
    )
    .populate(
      "functionDetailsList.outsourceEquipment.rentingFromPersonId",
      "name phone whatsapp",
    )
    .populate("branch", "name code gstNumber");
  if (!booking || booking.isDeleted) return;
  if (booking.status === "enquiry") return;

  const clientName = booking.client?.name || "Client";
  const clientPhone = booking.client?.phone || booking.client?.whatsapp || "-";
  // Inventory is chosen per event (functionDetailsList[].inventorySelection).
  const inventoryFor = (fd) =>
    (fd?.inventorySelection || [])
      .map((i) => i?.name)
      .filter(Boolean)
      .map((name, idx) => `${idx + 1}. ${name}`)
      .join(", ") || "-";

  const WhatsAppLog = require("../models/WhatsAppLog");

  const sendIfNotAlready = async (staff, fd, automationType, extra = {}) => {
    if (!staff?._id) return;
    const phone = staff.whatsapp || staff.phone;
    if (!phone) return;

    // Only a message that actually went out counts — a failed attempt must
    // not block every later retry (e.g. after fixing the template/number).
    const alreadyNotified = await WhatsAppLog.findOne({
      entityId: booking._id,
      automationType,
      status: { $in: ["pending", "sent", "delivered", "read"] },
    });
    if (alreadyNotified) return;

    const { eventDateTime, venueAndAddress, service } =
      _formatEventInfoForStaffMessage(fd);

    await whatsappService.sendStaffAssignment({
      to: phone,
      recipientName: staff.name,
      staffName: staff.name,
      bookingNumber: booking.bookingNumber || "-",
      eventDateTime,
      service,
      venueAndAddress,
      clientName,
      clientPhone,
      inventory: inventoryFor(fd),
      entityId: booking._id,
      branch: booking.branch,
      automationType,
      ...extra,
    });
  };

  const fdList = booking.functionDetailsList || [];
  const primaryFd = fdList[0] || booking.functionDetails || {};

  // Legacy booking-level assignment (e.g. auto task assignment) — no
  // specific service, so use the booking's primary event as context.
  for (const assignment of booking.staffAssignment || []) {
    await sendIfNotAlready(
      assignment.staff,
      primaryFd,
      `staff_assignment_${assignment.staff?._id}`,
    );
  }

  // Per-service assignment — one message per (staff, event) pair so a
  // staff member working multiple services on the same booking is told
  // about each one individually.
  for (let i = 0; i < fdList.length; i++) {
    const eventFd = fdList[i];
    for (const staff of eventFd.assignedStaff || []) {
      const automationType =
        fdList.length > 1
          ? `staff_assignment_${staff?._id}_event${i}`
          : `staff_assignment_${staff?._id}`;
      await sendIfNotAlready(staff, eventFd, automationType);
    }

    // Outsourced crew and equipment owners. An outsource entry added after the
    // event is only book-keeping, so nobody is messaged about a past date.
    const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
    const eventDay =
      eventFd.date &&
      new Date(new Date(eventFd.date).getTime() + 5.5 * 3600e3)
        .toISOString()
        .slice(0, 10);
    if (eventDay && eventDay < today) continue;
    for (const person of _outsourcePeople(eventFd)) {
      await sendIfNotAlready(
        person,
        eventFd,
        `staff_assignment_${person._id}_event${i}`,
        {
          recipientType: "client",
          inventory: person.items.join(", ") || "-",
        },
      );
    }
  }
}

// Tell the client (and any staff who were already notified) that a booking was
// cancelled. Client is only messaged if they had actually been given a
// confirmed booking — cancelling a mere enquiry/quotation stays silent.
async function notifyBookingCancelled(bookingId, oldStatus, sentBy) {
  const WhatsAppLog = require("../models/WhatsAppLog");
  const booking = await Booking.findById(bookingId)
    .populate("client", "name phone whatsapp")
    .lean();
  if (!booking) return;
  const bookingNumber = booking.bookingNumber || "";

  const alreadyDone = await WhatsAppLog.findOne({
    entityId: booking._id,
    automationType: /^booking_cancelled_/,
  });
  if (alreadyDone) return;

  if (["confirmed", "in_progress", "completed"].includes(oldStatus)) {
    const phone = booking.client?.whatsapp || booking.client?.phone;
    if (phone) {
      await whatsappService.sendBookingCancelled({
        to: phone,
        recipientName: booking.client?.name,
        clientName: booking.client?.name || "Customer",
        bookingNumber,
        entityId: booking._id,
        branch: booking.branch,
        sentBy,
      });
    }
  }

  // staff who received an assignment message for this booking
  const assigned = await WhatsAppLog.find({
    entityId: booking._id,
    automationType: /^staff_assignment_/,
    status: { $in: ["sent", "delivered", "read"] },
  }).lean();
  const seen = new Set();
  for (const l of assigned) {
    if (!l.recipientPhone || seen.has(l.recipientPhone)) continue;
    seen.add(l.recipientPhone);
    await whatsappService.sendStaffBookingCancelled({
      to: l.recipientPhone,
      recipientName: l.recipientName,
      staffName: l.recipientName || "Team",
      bookingNumber,
      entityId: booking._id,
      branch: booking.branch,
      sentBy,
      automationType: `booking_cancelled_staff_${l.recipientPhone}`,
    });
  }
}

// Staff who were told about a booking and have since been removed from it get
// a "you've been unassigned" message.
async function notifyRemovedStaff(bookingId, removedIds, sentBy) {
  const WhatsAppLog = require("../models/WhatsAppLog");
  const booking = await Booking.findById(bookingId).lean();
  if (!booking) return;
  const bookingNumber = booking.bookingNumber || "";

  for (const id of removedIds) {
    const lastAssign = await WhatsAppLog.findOne({
      entityId: booking._id,
      automationType: new RegExp(`^staff_assignment_${id}`),
      status: { $in: ["sent", "delivered", "read"] },
    }).sort({ createdAt: -1 });
    if (!lastAssign?.recipientPhone) continue;

    // already told after the most recent assignment message?
    const told = await WhatsAppLog.findOne({
      entityId: booking._id,
      automationType: `staff_unassigned_${id}`,
      createdAt: { $gt: lastAssign.createdAt },
    });
    if (told) continue;

    await whatsappService.sendStaffUnassigned({
      to: lastAssign.recipientPhone,
      recipientName: lastAssign.recipientName,
      staffName: lastAssign.recipientName || "Team",
      bookingNumber,
      // same details the staff member was originally told
      clientName: lastAssign.metadata?.clientName,
      eventDateTime: lastAssign.metadata?.eventDateTime,
      service: lastAssign.metadata?.service,
      venueAndAddress: lastAssign.metadata?.venueAndAddress,
      clientPhone: lastAssign.metadata?.clientPhone,
      entityId: booking._id,
      branch: booking.branch,
      sentBy,
      automationType: `staff_unassigned_${id}`,
    });
  }
}

async function _autoSendDataCollectionWA(bookingId, sentBy, branchId) {
  if (await _wasAutoSentRecently(bookingId, "auto_data_collection", 60)) return;

  const b = await Booking.findById(bookingId)
    .populate("client", "name phone whatsapp")
    .lean();
  if (!b || b.isDeleted) return;
  const phone = b.client?.whatsapp || b.client?.phone;
  if (!phone) return;

  const clientName = b.client?.name || "";
  const bookingNumber = b.bookingNumber || "";
  const deadline = new Date(
    Date.now() + 7 * 24 * 60 * 60 * 1000,
  ).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  await whatsappService.sendTemplate({
    to: phone,
    recipientName: clientName,
    recipientType: "client",
    entityType: "booking",
    entityId: String(b._id),
    templateName: "data_collection_reminder",
    components: [
      {
        type: "body",
        parameters: [
          { type: "text", text: clientName },
          { type: "text", text: bookingNumber },
          { type: "text", text: deadline },
        ],
      },
    ],
    sentBy,
    branch: branchId,
    automationType: "auto_data_collection",
    metadata: { clientName, bookingNumber, deadline },
  });
}

async function _autoSendCompletionFeedbackWA(bookingId, branchId) {
  // Ask for feedback only once the booking is actually completed
  if (await _wasAutoSentRecently(bookingId, "feedback_request", 24 * 60))
    return;

  const b = await Booking.findById(bookingId)
    .populate("client", "name phone whatsapp")
    .lean();
  if (!b || b.isDeleted) return;
  const phone = b.client?.whatsapp || b.client?.phone;
  if (!phone) return;

  setTimeout(() => {
    whatsappService
      .sendFeedbackRequest({
        to: phone,
        recipientName: b.client?.name || "",
        bookingId: String(bookingId),
        entityId: String(bookingId),
        branch: branchId,
      })
      .catch((e) =>
        console.error(
          "[WA Auto] feedback_request (post-completion) failed:",
          e.message,
        ),
      );
  }, 5000);
}

async function _autoSendWorkDeliverWA(bookingId, sentBy, branchId) {
  if (await _wasAutoSentRecently(bookingId, "auto_work_deliver", 60)) return;

  const b = await Booking.findById(bookingId)
    .populate("branch", "name code gstNumber")
    .populate("bookingBranch", "name code")
    .populate("client", "name phone whatsapp email address gstNumber")
    .lean();
  if (!b || b.isDeleted) return;
  const phone = b.client?.whatsapp || b.client?.phone;
  if (!phone) return;

  const clientName = b.client?.name || "";
  const bookingNumber = b.bookingNumber || "";
  const deliveryDate = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const pdfBuf = await generateBookingPdfBuffer(b);
  const mediaId = await whatsappService.uploadMedia(
    pdfBuf,
    "application/pdf",
    `Invoice-${(bookingNumber || String(b._id)).replace(/\//g, "-")}.pdf`,
  );

  await whatsappService.sendTemplate({
    to: phone,
    recipientName: clientName,
    recipientType: "client",
    entityType: "booking",
    entityId: String(b._id),
    templateName: "work_deliver",
    components: [
      {
        type: "header",
        parameters: [
          {
            type: "document",
            document: {
              id: mediaId,
              filename: `Invoice-${(bookingNumber || String(b._id)).replace(/\//g, "-")}.pdf`,
            },
          },
        ],
      },
      {
        type: "body",
        parameters: [
          { type: "text", text: clientName },
          { type: "text", text: bookingNumber },
          { type: "text", text: deliveryDate },
        ],
      },
    ],
    sentBy,
    branch: branchId,
    automationType: "auto_work_deliver",
    metadata: { clientName, bookingNumber, deliveryDate },
  });
}

// POST /api/bookings/:id/whatsapp-quotation
// Generates PDF in memory, uploads to WhatsApp Media API, sends template.
const sendBookingWhatsAppQuotation = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id)
    .populate("branch", "name code gstNumber")
    .populate("bookingBranch", "name code")
    .populate("client", "name phone whatsapp email address gstNumber")
    .lean();

  if (!booking || booking.isDeleted) {
    return res
      .status(404)
      .json({ success: false, message: "Booking not found" });
  }

  const phone = booking.client?.whatsapp || booking.client?.phone;
  if (!phone) {
    return res
      .status(400)
      .json({ success: false, message: "Client has no phone number" });
  }

  const clientName = booking.client?.name || "";
  const bookingNumber = booking.bookingNumber || "";
  const totalAmount = `₹${(booking.pricing?.totalAmount || 0).toLocaleString("en-IN")}`;

  const pdfBufQ = await generateBookingPdfBuffer(booking);
  const mediaIdQ = await whatsappService.uploadMedia(
    pdfBufQ,
    "application/pdf",
    `Booking-Quotation-${bookingNumber || booking._id}.pdf`,
  );

  const result = await whatsappService.sendTemplate({
    to: phone,
    recipientName: clientName,
    recipientType: "client",
    entityType: "booking",
    entityId: String(booking._id),
    templateName: "booking_quotation",
    components: [
      {
        type: "header",
        parameters: [
          {
            type: "document",
            document: {
              id: mediaIdQ,
              filename: `Booking-Quotation-${(bookingNumber || String(booking._id)).replace(/\//g, "-")}.pdf`,
            },
          },
        ],
      },
      {
        type: "body",
        parameters: [
          { type: "text", text: clientName },
          { type: "text", text: bookingNumber },
          { type: "text", text: totalAmount },
        ],
      },
      {
        type: "button",
        sub_type: "quick_reply",
        index: "0",
        parameters: [{ type: "payload", payload: "ACCEPT_QUOTATION" }],
      },
      {
        type: "button",
        sub_type: "quick_reply",
        index: "1",
        parameters: [{ type: "payload", payload: "DENY_QUOTATION" }],
      },
    ],
    sentBy: req.user?._id,
    branch: req.user?.branch,
    metadata: { clientName, bookingNumber, totalAmount },
  });

  return res.status(200).json({ success: result.success, data: result });
});

// POST /api/bookings/:id/whatsapp-confirmation
const sendBookingWhatsAppConfirmation = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id)
    .populate("branch", "name code gstNumber")
    .populate("bookingBranch", "name code")
    .populate("client", "name phone whatsapp email address gstNumber")
    .lean();

  if (!booking || booking.isDeleted) {
    return res
      .status(404)
      .json({ success: false, message: "Booking not found" });
  }

  const phone = booking.client?.whatsapp || booking.client?.phone;
  if (!phone) {
    return res
      .status(400)
      .json({ success: false, message: "Client has no phone number" });
  }

  const clientName = booking.client?.name || "";
  const bookingNumber = booking.bookingNumber || "";
  const totalAmount = `₹${(booking.pricing?.totalAmount || 0).toLocaleString("en-IN")}`;

  // Total outstanding across ALL active bookings for this client
  const allDue2 = await Booking.find({
    client: booking.client._id,
    paymentStatus: { $in: ["pending", "partial"] },
    isDeleted: { $ne: true },
  }).select("pricing.remainingAmount");
  const totalOutstanding2 = allDue2.reduce(
    (s, x) => s + (x.pricing?.remainingAmount || 0),
    0,
  );
  const dueAmount = `₹${totalOutstanding2.toLocaleString("en-IN")}`;

  const pdfBufConf = await generateBookingPdfBuffer(booking);
  const mediaIdConf = await whatsappService.uploadMedia(
    pdfBufConf,
    "application/pdf",
    `Booking-Invoice-${bookingNumber || booking._id}.pdf`,
  );

  // Template booking_confirmation: {{1}}clientName {{2}}bookingNo {{3}}totalAmount {{4}}dueAmount
  const result = await whatsappService.sendTemplate({
    to: phone,
    recipientName: clientName,
    recipientType: "client",
    entityType: "booking",
    entityId: String(booking._id),
    templateName: "booking_confirmation",
    components: [
      {
        type: "header",
        parameters: [
          {
            type: "document",
            document: {
              id: mediaIdConf,
              filename: `Booking-Invoice-${(bookingNumber || String(booking._id)).replace(/\//g, "-")}.pdf`,
            },
          },
        ],
      },
      {
        type: "body",
        parameters: [
          { type: "text", text: clientName },
          { type: "text", text: bookingNumber },
          { type: "text", text: totalAmount },
          { type: "text", text: dueAmount },
        ],
      },
    ],
    sentBy: req.user?._id,
    branch: req.user?.branch,
    metadata: {
      clientName,
      bookingNumber,
      totalAmount,
      dueAmount,
    },
  });

  return res.status(200).json({ success: result.success, data: result });
});

// ─── Helper: populate booking for WhatsApp notification endpoints ─────────────
async function _getBookingForWA(id) {
  return Booking.findById(id)
    .populate("client", "name phone whatsapp email address gstNumber")
    .lean();
}

// POST /api/bookings/:id/whatsapp-data-collection
const sendDataCollectionReminder = asyncHandler(async (req, res) => {
  const booking = await _getBookingForWA(req.params.id);
  if (!booking || booking.isDeleted)
    return res
      .status(404)
      .json({ success: false, message: "Booking not found" });

  const phone = booking.client?.whatsapp || booking.client?.phone;
  if (!phone)
    return res
      .status(400)
      .json({ success: false, message: "Client has no phone number" });

  const clientName = booking.client?.name || "";
  const bookingNumber = booking.bookingNumber || "";
  const { deletionDeadline } = req.body;
  const deadline =
    deletionDeadline ||
    new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

  const result = await whatsappService.sendTemplate({
    to: phone,
    recipientName: clientName,
    recipientType: "client",
    entityType: "booking",
    entityId: String(booking._id),
    templateName: "data_collection_reminder",
    components: [
      {
        type: "body",
        parameters: [
          { type: "text", text: clientName },
          { type: "text", text: bookingNumber },
          { type: "text", text: deadline },
        ],
      },
    ],
    sentBy: req.user?._id,
    branch: req.user?.branch,
    metadata: { clientName, bookingNumber, deadline },
  });
  return res.status(200).json({ success: result.success, data: result });
});

// POST /api/bookings/:id/whatsapp-work-complete
const sendWorkComplete = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id)
    .populate("branch", "name code gstNumber")
    .populate("bookingBranch", "name code")
    .populate("client", "name phone whatsapp email address gstNumber")
    .lean();
  if (!booking || booking.isDeleted)
    return res
      .status(404)
      .json({ success: false, message: "Booking not found" });

  const phone = booking.client?.whatsapp || booking.client?.phone;
  if (!phone)
    return res
      .status(400)
      .json({ success: false, message: "Client has no phone number" });

  const clientName = booking.client?.name || "";
  const bookingNumber = booking.bookingNumber || "";
  const outstanding = `₹${(booking.pricing?.remainingAmount || 0).toLocaleString("en-IN")}`;

  const pdfBufWC = await generateBookingPdfBuffer(booking);
  const mediaIdWC = await whatsappService.uploadMedia(
    pdfBufWC,
    "application/pdf",
    `Invoice-${bookingNumber || booking._id}.pdf`,
  );

  const result = await whatsappService.sendTemplate({
    to: phone,
    recipientName: clientName,
    recipientType: "client",
    entityType: "booking",
    entityId: String(booking._id),
    templateName: "work_complete",
    components: [
      {
        type: "header",
        parameters: [
          {
            type: "document",
            document: {
              id: mediaIdWC,
              filename: `Invoice-${(bookingNumber || String(booking._id)).replace(/\//g, "-")}.pdf`,
            },
          },
        ],
      },
      {
        type: "body",
        parameters: [
          { type: "text", text: clientName },
          { type: "text", text: bookingNumber },
          { type: "text", text: outstanding },
        ],
      },
    ],
    sentBy: req.user?._id,
    branch: req.user?.branch,
    metadata: { clientName, bookingNumber, outstanding },
  });

  return res.status(200).json({ success: result.success, data: result });
});

// POST /api/bookings/:id/whatsapp-work-deliver
const sendWorkDeliver = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id)
    .populate("branch", "name code gstNumber")
    .populate("bookingBranch", "name code")
    .populate("client", "name phone whatsapp email address gstNumber")
    .lean();
  if (!booking || booking.isDeleted)
    return res
      .status(404)
      .json({ success: false, message: "Booking not found" });

  const phone = booking.client?.whatsapp || booking.client?.phone;
  if (!phone)
    return res
      .status(400)
      .json({ success: false, message: "Client has no phone number" });

  const clientName = booking.client?.name || "";
  const bookingNumber = booking.bookingNumber || "";
  const deliveryDate = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  let pdfBufWD, mediaIdWD;
  try {
    pdfBufWD = await generateBookingPdfBuffer(booking);
    mediaIdWD = await whatsappService.uploadMedia(
      pdfBufWD,
      "application/pdf",
      `Invoice-${bookingNumber || booking._id}.pdf`,
    );
  } catch (err) {
    const WhatsAppLog = require("../models/WhatsAppLog");
    const errorMessage = `Invoice PDF generation/upload failed: ${err?.message || "Unknown error"}`;
    console.error(
      `[WhatsApp] sendWorkDeliver failed for booking ${booking._id} —`,
      errorMessage,
    );
    const failedLog = await WhatsAppLog.create({
      entityType: "booking",
      entityId: booking._id,
      recipientType: "client",
      recipientName: clientName,
      recipientPhone: phone,
      templateName: "work_deliver",
      status: "failed",
      sentBy: req.user?._id,
      branch: req.user?.branch,
      metadata: { clientName, bookingNumber, deliveryDate },
      errorMessage,
      failedAt: new Date(),
    });
    return res.status(200).json({
      success: false,
      data: {
        success: false,
        logId: failedLog._id.toString(),
        error: errorMessage,
      },
    });
  }

  const result = await whatsappService.sendTemplate({
    to: phone,
    recipientName: clientName,
    recipientType: "client",
    entityType: "booking",
    entityId: String(booking._id),
    templateName: "work_deliver",
    components: [
      {
        type: "header",
        parameters: [
          {
            type: "document",
            document: {
              id: mediaIdWD,
              filename: `Invoice-${(bookingNumber || String(booking._id)).replace(/\//g, "-")}.pdf`,
            },
          },
        ],
      },
      {
        type: "body",
        parameters: [
          { type: "text", text: clientName },
          { type: "text", text: bookingNumber },
          { type: "text", text: deliveryDate },
        ],
      },
    ],
    sentBy: req.user?._id,
    branch: req.user?.branch,
    metadata: { clientName, bookingNumber, deliveryDate },
  });

  return res.status(200).json({ success: result.success, data: result });
});

// POST /api/bookings/:id/whatsapp-payment-reminder
const sendPaymentReminder = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id)
    .populate("branch", "name code gstNumber")
    .populate("bookingBranch", "name code")
    .populate("client", "name phone whatsapp email address gstNumber")
    .lean();
  if (!booking || booking.isDeleted)
    return res
      .status(404)
      .json({ success: false, message: "Booking not found" });

  const phone = booking.client?.whatsapp || booking.client?.phone;
  if (!phone)
    return res
      .status(400)
      .json({ success: false, message: "Client has no phone number" });

  const clientName = booking.client?.name || "";
  const bookingNumber = booking.bookingNumber || "";
  const { getClientNetDues } = require("../utils/clientDues");
  const { totalDuesAmount } = await getClientNetDues(booking.client._id);
  if (!(totalDuesAmount > 0)) {
    return res.status(200).json({
      success: false,
      data: {
        success: false,
        error: `${clientName} has no pending dues (net dues ₹${Math.round(totalDuesAmount).toLocaleString("en-IN")}). Reminder not sent.`,
      },
    });
  }
  const dueAmount = `₹${totalDuesAmount.toLocaleString("en-IN")}`;
  const functionDate =
    booking.functionDetails?.startDate || booking.functionDetails?.date;
  const fdDate = functionDate ? new Date(functionDate) : null;
  const dueDateObj =
    fdDate && fdDate > new Date()
      ? fdDate
      : new Date(Date.now() + 7 * 86400000);
  const dueDate = dueDateObj
    ? dueDateObj.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "soon";
  const filename = `Dues_Statement_${clientName.replace(/\s+/g, "_") || booking.client?._id}.pdf`;

  let pdfBuffer, mediaId;
  try {
    pdfBuffer = await generateDuesStatementPdfBuffer({
      clientId: booking.client?._id,
    });
    mediaId = await whatsappService.uploadMedia(
      pdfBuffer,
      "application/pdf",
      filename,
    );
  } catch (err) {
    const WhatsAppLog = require("../models/WhatsAppLog");
    const errorMessage = `Dues statement PDF generation/upload failed: ${err?.message || "Unknown error"}`;
    console.error(
      `[WhatsApp] sendPaymentReminder failed for booking ${booking._id} —`,
      errorMessage,
    );
    const failedLog = await WhatsAppLog.create({
      entityType: "booking",
      entityId: booking._id,
      recipientType: "client",
      recipientName: clientName,
      recipientPhone: phone,
      templateName: "payment_followup",
      status: "failed",
      sentBy: req.user?._id,
      branch: req.user?.branch,
      metadata: { clientName, bookingNumber, dueAmount, dueDate },
      errorMessage,
      failedAt: new Date(),
    });
    return res.status(200).json({
      success: false,
      data: {
        success: false,
        logId: failedLog._id.toString(),
        error: errorMessage,
      },
    });
  }

  const { getClientDuesBreakdown } = require("../utils/clientDues");
  const bd = await getClientDuesBreakdown(booking.client._id, totalDuesAmount);
  const result = await whatsappService.sendPaymentFollowUp({
    breakdown: bd.text,
    to: phone,
    recipientName: clientName,
    clientName,
    bookingNumber,
    dueAmount,
    dueDate,
    entityId: String(booking._id),
    sentBy: req.user?._id,
    branch: req.user?.branch,
    documentMediaId: mediaId,
    documentFilename: filename,
  });

  return res.status(200).json({ success: result.success, data: result });
});

const Counter = require("../models/Counter");

const INVOICE_PREFIX = "INV/AMP";
const GST_INVOICE_PREFIX = "AMP";
const NON_INVOICE_PREFIX = "QUT/AMP";

function computeFinancialYear(date) {
  const d = date ? new Date(date) : new Date();

  if (isNaN(d.getTime())) return computeFinancialYear(null);
  const year = d.getFullYear();
  const month = d.getMonth() + 1;
  if (month >= 4) {
    return `${year}-${year + 1}`;
  }
  return `${year - 1}-${year}`;
}

function getCounterKey(prefix, financialYear) {
  return `${prefix.toLowerCase().replace(/\//g, "_")}_${financialYear}`;
}

function isInvoiceEligibleStatus(status) {
  const normalized = String(status || "").toLowerCase();
  return normalized !== "enquiry" && normalized !== "cancelled";
}

function isInvoicePrefix(prefix) {
  return prefix === INVOICE_PREFIX || prefix === GST_INVOICE_PREFIX;
}

function getBookingPrefix({ status, applyGST }) {
  if (!isInvoiceEligibleStatus(status)) {
    return NON_INVOICE_PREFIX;
  }
  return applyGST ? GST_INVOICE_PREFIX : INVOICE_PREFIX;
}

function parseBookingNumber(bookingNumber) {
  const normalized = String(bookingNumber || "");
  const match = normalized.match(
    /^((?:INV\/AMP|QUT\/AMP|AMP))\/(\d{4}-\d{4})\/(\d{4})$/,
  );
  if (!match) return null;

  const prefix = match[1];
  const financialYear = match[2];
  const seq = Number.parseInt(match[3], 10);
  if (!Number.isFinite(seq)) return null;

  return {
    prefix,
    financialYear,
    seq,
    counterKey: getCounterKey(prefix, financialYear),
  };
}

async function allocateBookingNumber({ status, functionDate, applyGST }) {
  const financialYear = computeFinancialYear(functionDate);
  const prefix = getBookingPrefix({ status, applyGST });
  const counterKey = getCounterKey(prefix, financialYear);

  // Reuse the lowest deleted (gap-fill) number if available; otherwise increment
  let counter = await Counter.findOne({ _id: counterKey });
  let seq;

  if (counter && counter.deletedNumbers && counter.deletedNumbers.length > 0) {
    counter.deletedNumbers.sort((a, b) => a - b);
    seq = counter.deletedNumbers[0];
    await Counter.findOneAndUpdate(
      { _id: counterKey },
      { $pull: { deletedNumbers: seq } },
    );
  } else {
    counter = await Counter.findOneAndUpdate(
      { _id: counterKey },
      { $inc: { seq: 1 } },
      { new: true, upsert: true },
    );
    seq = counter.seq || 1;
  }

  return {
    prefix,
    financialYear,
    seq,
    bookingNumber: `${prefix}/${financialYear}/${String(seq).padStart(4, "0")}`,
  };
}

async function releaseBookingNumber(bookingNumber) {
  const parsed = parseBookingNumber(bookingNumber);
  if (!parsed) return false;

  // Add deleted seq to deletedNumbers and get latest counter state
  const counter = await Counter.findOneAndUpdate(
    { _id: parsed.counterKey },
    { $addToSet: { deletedNumbers: parsed.seq } },
    { upsert: true, new: true },
  );

  if (!counter) return true;

  // Cascading decrement: if the deleted number is at the top of the counter,
  // pull the counter back so the next create reuses this freed number.
  const deleted = new Set(counter.deletedNumbers || []);
  let currentSeq = counter.seq;
  const toRemove = [];

  while (currentSeq > 0 && deleted.has(currentSeq)) {
    toRemove.push(currentSeq);
    deleted.delete(currentSeq);
    currentSeq--;
  }

  if (toRemove.length > 0) {
    await Counter.findOneAndUpdate(
      { _id: parsed.counterKey },
      { $set: { seq: currentSeq }, $pullAll: { deletedNumbers: toRemove } },
    );
  }

  return true;
}

// Reallocates booking.bookingNumber in place if `nextStatus` requires a
// different number prefix (e.g. QUT/AMP -> AMP on enquiry -> confirmed).
// Mutates `booking.bookingNumber` but does NOT save — caller must save.
// Returns the released (old) number to release afterwards on success, or null.
async function reallocateBookingNumberForStatus(booking, nextStatus, applyGST) {
  const oldParsedNumber = parseBookingNumber(booking.bookingNumber);
  const resolvedApplyGST =
    applyGST !== undefined ? !!applyGST : !!booking.pricing?.applyGST;
  const nextPrefix = getBookingPrefix({
    status: nextStatus,
    applyGST: resolvedApplyGST,
  });
  const prefixChanged =
    !oldParsedNumber || oldParsedNumber.prefix !== nextPrefix;
  if (!prefixChanged) return null;

  const functionDate =
    (booking.functionDetails && booking.functionDetails.date) ||
    (booking.functionDetailsList &&
      booking.functionDetailsList[0] &&
      booking.functionDetailsList[0].date) ||
    new Date().toISOString();

  const allocated = await allocateBookingNumber({
    status: nextStatus,
    functionDate,
    applyGST: resolvedApplyGST,
  });
  const oldNumber = booking.bookingNumber;
  booking.bookingNumber = allocated.bookingNumber;
  return oldNumber;
}

const createBooking = asyncHandler(async (req, res) => {
  const { videoOutput, photoOutput, rawOutput, notes } = req.body;

  if (videoOutput !== undefined && typeof videoOutput !== "string") {
    return res
      .status(400)
      .json({ success: false, message: "Video output must be a string" });
  }
  if (photoOutput !== undefined && typeof photoOutput !== "string") {
    return res
      .status(400)
      .json({ success: false, message: "Photo output must be a string" });
  }
  if (rawOutput !== undefined && typeof rawOutput !== "string") {
    return res
      .status(400)
      .json({ success: false, message: "Raw output must be a string" });
  }
  try {
    const p = req.body.pricing || {};
    p.discountAmount = Number(p.discountAmount) || 0;
    p.manualTotal = !!p.manualTotal;
    p.applyGST = !!p.applyGST;
    p.gstRate = Number(p.gstRate) || 0;
    p.gstAmount = Number(p.gstAmount) || 0;
    p.subtotal = Number(p.subtotal) || 0;
    p.totalAmount =
      typeof p.totalAmount === "number"
        ? Number(p.totalAmount)
        : p.subtotal + p.gstAmount - p.discountAmount;
    p.totalReceived = Number(p.totalReceived) || 0;
    p.advanceAmount = Number(p.advanceAmount) || 0;
    p.remainingAmount =
      Math.max(0, Number(p.totalAmount) - Number(p.totalReceived)) || 0;
    req.body.pricing = p;
  } catch (err) {
    req.body.pricing = {
      subtotal: 0,
      discountAmount: 0,
      manualTotal: false,
      applyGST: false,
      gstRate: 0,
      gstAmount: 0,
      totalAmount: 0,
      totalReceived: 0,
      advanceAmount: 0,
      remainingAmount: 0,
    };
  }
  try {
    const topLevelEvent =
      req.body.event !== undefined ? String(req.body.event || "") : undefined;

    req.body.functionDetails = req.body.functionDetails || {};
    if (req.body.functionDetails.event !== undefined) {
      req.body.functionDetails.event = String(
        req.body.functionDetails.event || "",
      );
    } else if (topLevelEvent !== undefined) {
      req.body.functionDetails.event = topLevelEvent;
    }

    if (Array.isArray(req.body.functionDetailsList)) {
      req.body.functionDetailsList = req.body.functionDetailsList.map(
        (fd, idx) => {
          const svc = Array.isArray(req.body.services)
            ? req.body.services[idx]
            : undefined;
          return {
            ...fd,
            event:
              fd.event !== undefined
                ? String(fd.event || "")
                : topLevelEvent !== undefined
                  ? topLevelEvent
                  : "",
            service:
              fd.service !== undefined &&
              fd.service !== null &&
              fd.service !== ""
                ? fd.service
                : svc
                  ? svc.service || svc.serviceName || ""
                  : fd.service,
            serviceType:
              fd.serviceType && fd.serviceType.length
                ? fd.serviceType
                : svc
                  ? svc.serviceType || svc.type || []
                  : fd.serviceType,
            serviceCategory:
              fd.serviceCategory !== undefined && fd.serviceCategory !== null
                ? fd.serviceCategory
                : svc
                  ? svc.serviceCategory || svc.serviceCategoryId || null
                  : fd.serviceCategory,
          };
        },
      );
    }
  } catch (err) {}
  let allocatedBookingNumber = null;
  try {
    const bookingCreationDate = new Date().toISOString();
    const statusForNumber = req.body.status || "enquiry";
    const applyGSTForNumber = !!req.body.pricing?.applyGST;
    const allocated = await allocateBookingNumber({
      status: statusForNumber,
      functionDate: bookingCreationDate,
      applyGST: applyGSTForNumber,
    });
    req.body.bookingNumber = allocated.bookingNumber;
    allocatedBookingNumber = allocated.bookingNumber;
  } catch (err) {
    console.warn(
      "Failed to allocate booking sequence counter, falling back to timestamp id",
      err && err.message,
    );
    const bookingStatus = (req.body.status || "").toLowerCase();
    const isGstBooking = !!req.body.pricing?.applyGST;
    const prefix =
      bookingStatus === "enquiry" ? "QT" : isGstBooking ? "AMP" : "INV";
    req.body.bookingNumber = `${prefix}-${Date.now()}`;
  }

  let booking;
  try {
    booking = await Booking.create(req.body);
  } catch (err) {
    if (
      allocatedBookingNumber &&
      req.body.bookingNumber === allocatedBookingNumber
    ) {
      try {
        await releaseBookingNumber(allocatedBookingNumber);
      } catch (releaseErr) {
        console.warn(
          "Failed to release allocated booking number after create error:",
          releaseErr && releaseErr.message,
        );
      }
    }
    throw err;
  }

  await booking.populate([
    { path: "client", select: "name phone email address gstNumber" },
    {
      path: "branch",
      select:
        "name code companyName companyPhone companyEmail companyWebsite companyDescription gstNumber",
    },
    {
      path: "functionDetailsList.assignedStaff",
      select: "name designation employeeId",
    },
    {
      path: "functionDetailsList.outsourceStaff.personId",
      select: "name phone",
    },
    {
      path: "functionDetailsList.inventorySelection",
      select: "name category quantity",
    },
    {
      path: "functionDetailsList.outsourceEquipment.rentingFromPersonId",
      select: "name phone",
    },
  ]);

  try {
    if (
      Array.isArray(booking.equipmentAssignment) &&
      booking.equipmentAssignment.length
    ) {
      for (const assign of booking.equipmentAssignment) {
        try {
          const inv = await Inventory.findById(assign.equipment);
          if (!inv) continue;
          const assignQty = Number(assign.quantity) || 1;
          inv.quantity = Math.max(0, Number(inv.quantity || 0) - assignQty);
          if (inv.quantity === 0) inv.status = "Out of Stock";
          else inv.status = "Booked";
          await inv.save();
        } catch (err) {
          console.warn(
            "Failed to adjust inventory for assignment during booking create",
            err,
          );
        }
      }
    }
  } catch (err) {
    console.warn(
      "Failed processing equipmentAssignment on booking create",
      err,
    );
  }

  try {
    automatedMessaging
      .sendBookingConfirmed({
        client: booking.client,
        booking: booking,
        company: booking.branch,
        branch: booking.branch,
        staffDetails: "जल्द ही भेजी जाएगी",
      })
      .catch((err) => console.error("automatedMessaging error:", err));

    // WhatsApp to client: enquiry / pending bookings get the quotation, ones
    // created already confirmed (or further along) go straight to the invoice.
    if (booking.status !== "cancelled") {
      const isQuotation = ["enquiry", "pending"].includes(booking.status);
      const sendToClient = isQuotation
        ? _autoSendQuotationWA
        : _autoSendConfirmationWA;
      sendToClient(booking._id, req.user?._id, req.user?.branch).catch((err) =>
        console.error(
          `[WA Auto] ${isQuotation ? "Quotation" : "Invoice"} send failed:`,
          err.message,
        ),
      );
    }

    // Notify any staff already assigned at creation time (e.g. booking
    // created directly as "confirmed" with staff/equipment picked up front).
    // No-ops while status is "enquiry" — see notifyAssignedStaffForBooking.
    // Staff picked in the booking form live in functionDetailsList[].assignedStaff
    // (not only the legacy staffAssignment list), so check both.
    // Outsourced professionals are included too.
    if (_assignedPeopleIds(booking).length) {
      notifyAssignedStaffForBooking(booking._id).catch((err) =>
        console.error(
          "[WA] Staff assignment notify on create failed:",
          err.message,
        ),
      );
    }

    // Notify admin about the new booking
    const _clientName = booking.client?.name || "Client";
    const _totalAmt = `₹${(booking.pricing?.totalAmount || 0).toLocaleString("en-IN")}`;
    whatsappService
      .notifyAdmin({
        eventTitle: "New Booking Created",
        details: `${_clientName} | ${booking.bookingNumber || ""} | ${_totalAmt}`,
        sentBy: req.user?._id,
        branch: booking.branch,
      })
      .catch(() => {});
  } catch (error) {
    console.error("Error scheduling automated processes:", error);
  }

  if (booking.status === "completed" || booking.paymentStatus === "completed") {
    try {
      await updateBranchStats(booking.branch);
      const BranchModel = require("../models/Branch");
      const updatedBranch = await BranchModel.findById(booking.branch);
      booking._updatedBranch = updatedBranch;
    } catch (err) {
      console.error("Error updating branch stats after booking create:", err);
    }
  }

  res.status(201).json({ success: true, data: booking });
});

const updateBooking = asyncHandler(async (req, res) => {
  const oldBooking = await Booking.findById(req.params.id);
  if (!oldBooking) {
    return res
      .status(404)
      .json({ success: false, message: "Booking not found" });
  }
  const { videoOutput, photoOutput, rawOutput, notes } = req.body;
  if (videoOutput !== undefined && typeof videoOutput !== "string") {
    return res
      .status(400)
      .json({ success: false, message: "Video output must be a string" });
  }
  if (photoOutput !== undefined && typeof photoOutput !== "string") {
    return res
      .status(400)
      .json({ success: false, message: "Photo output must be a string" });
  }
  if (rawOutput !== undefined && typeof rawOutput !== "string") {
    return res
      .status(400)
      .json({ success: false, message: "Raw output must be a string" });
  }

  const oldStatus = oldBooking.status;
  const oldPaymentStatus = oldBooking.paymentStatus;
  const oldTotalAmount = oldBooking.pricing?.totalAmount;

  const nextStatus = req.body.status || oldBooking.status;
  const nextApplyGST =
    req.body.pricing?.applyGST !== undefined
      ? !!req.body.pricing.applyGST
      : !!oldBooking.pricing?.applyGST;
  const oldParsedNumber = parseBookingNumber(oldBooking.bookingNumber);
  const oldIsInvoiceNumber = oldParsedNumber
    ? isInvoicePrefix(oldParsedNumber.prefix)
    : false;
  const nextShouldBeInvoiceNumber = isInvoiceEligibleStatus(nextStatus);
  const nextPrefix = getBookingPrefix({
    status: nextStatus,
    applyGST: nextApplyGST,
  });

  let newlyAllocatedBookingNumber = null;
  let numberToReleaseAfterSave = null;

  if (
    (nextShouldBeInvoiceNumber && !oldIsInvoiceNumber) ||
    (oldParsedNumber && oldParsedNumber.prefix !== nextPrefix)
  ) {
    try {
      const functionDate =
        (req.body.functionDetails && req.body.functionDetails.date) ||
        (req.body.functionDetailsList &&
          req.body.functionDetailsList[0] &&
          req.body.functionDetailsList[0].date) ||
        (oldBooking.functionDetails && oldBooking.functionDetails.date) ||
        (oldBooking.functionDetailsList &&
          oldBooking.functionDetailsList[0] &&
          oldBooking.functionDetailsList[0].date) ||
        new Date().toISOString();

      const allocated = await allocateBookingNumber({
        status: nextStatus,
        functionDate,
        applyGST: nextApplyGST,
      });
      req.body.bookingNumber = allocated.bookingNumber;
      newlyAllocatedBookingNumber = allocated.bookingNumber;
      if (oldParsedNumber && oldParsedNumber.prefix !== nextPrefix) {
        numberToReleaseAfterSave = oldBooking.bookingNumber;
      }
    } catch (err) {
      console.warn(
        "Failed to allocate invoice booking number during status transition:",
        err && err.message,
      );
    }
  } else if (!nextShouldBeInvoiceNumber && oldIsInvoiceNumber) {
    try {
      const functionDate =
        (req.body.functionDetails && req.body.functionDetails.date) ||
        (req.body.functionDetailsList &&
          req.body.functionDetailsList[0] &&
          req.body.functionDetailsList[0].date) ||
        (oldBooking.functionDetails && oldBooking.functionDetails.date) ||
        (oldBooking.functionDetailsList &&
          oldBooking.functionDetailsList[0] &&
          oldBooking.functionDetailsList[0].date) ||
        new Date().toISOString();

      const allocated = await allocateBookingNumber({
        status: nextStatus,
        functionDate,
        applyGST: nextApplyGST,
      });
      req.body.bookingNumber = allocated.bookingNumber;
      newlyAllocatedBookingNumber = allocated.bookingNumber;
      numberToReleaseAfterSave = oldBooking.bookingNumber;
    } catch (err) {
      console.warn(
        "Failed to allocate non-invoice booking number during status transition:",
        err && err.message,
      );
    }
  }

  if (req.body.pricing) {
    const p = req.body.pricing;
    p.discountAmount = Number(p.discountAmount) || 0;
    p.manualTotal = !!p.manualTotal;
    p.applyGST = !!p.applyGST;
    p.gstRate = Number(p.gstRate) || 0;
    p.gstAmount = Number(p.gstAmount) || 0;
    p.subtotal = Number(p.subtotal) || 0;
    p.totalAmount =
      typeof p.totalAmount === "number"
        ? Number(p.totalAmount)
        : p.subtotal + p.gstAmount - p.discountAmount;
    p.totalReceived = Number(oldBooking.pricing?.totalReceived) || 0;
    p.advanceAmount = Number(oldBooking.pricing?.advanceAmount) || 0;
    p.remainingAmount =
      Math.max(0, Number(p.totalAmount) - Number(p.totalReceived)) || 0;
    req.body.pricing = p;
  }
  try {
    const topLevelEvent =
      req.body.event !== undefined ? String(req.body.event || "") : undefined;
    if (!req.body.functionDetails) req.body.functionDetails = {};
    if (
      req.body.functionDetails &&
      req.body.functionDetails.event !== undefined
    ) {
      req.body.functionDetails.event = String(
        req.body.functionDetails.event || "",
      );
    } else if (topLevelEvent !== undefined) {
      req.body.functionDetails.event = topLevelEvent;
    }

    if (Array.isArray(req.body.functionDetailsList)) {
      req.body.functionDetailsList = req.body.functionDetailsList.map(
        (fd, idx) => {
          const svc = Array.isArray(req.body.services)
            ? req.body.services[idx]
            : undefined;
          return {
            ...fd,
            event:
              fd.event !== undefined
                ? String(fd.event || "")
                : topLevelEvent !== undefined
                  ? topLevelEvent
                  : "",
            service:
              fd.service !== undefined &&
              fd.service !== null &&
              fd.service !== ""
                ? fd.service
                : svc
                  ? svc.service || svc.serviceName || ""
                  : fd.service,
            serviceType:
              fd.serviceType && fd.serviceType.length
                ? fd.serviceType
                : svc
                  ? svc.serviceType || svc.type || []
                  : fd.serviceType,
            serviceCategory:
              fd.serviceCategory !== undefined && fd.serviceCategory !== null
                ? fd.serviceCategory
                : svc
                  ? svc.serviceCategory || svc.serviceCategoryId || null
                  : fd.serviceCategory,
          };
        },
      );
    }
  } catch (err) {}

  // Capture staff IDs before update to detect newly assigned staff.
  // Staff can be assigned either via the legacy top-level staffAssignment
  // array (auto task assignment) or per-event functionDetailsList.assignedStaff
  // (the booking-edit UI) — check both so the WhatsApp notify below doesn't miss it.
  const oldStaffIds = new Set(_assignedPeopleIds(oldBooking));

  try {
    oldBooking.set(req.body);
    await oldBooking.save();
  } catch (err) {
    if (newlyAllocatedBookingNumber) {
      try {
        await releaseBookingNumber(newlyAllocatedBookingNumber);
      } catch (releaseErr) {
        console.warn(
          "Failed to release allocated booking number after update error:",
          releaseErr && releaseErr.message,
        );
      }
    }
    return res
      .status(500)
      .json({ success: false, message: "Failed to save booking updates" });
  }

  if (numberToReleaseAfterSave) {
    try {
      await releaseBookingNumber(numberToReleaseAfterSave);
    } catch (releaseErr) {
      console.warn(
        "Failed to release previous booking number after successful status transition:",
        releaseErr && releaseErr.message,
      );
    }
  }

  const booking = oldBooking;

  await booking.populate([
    { path: "client", select: "name phone email address gstNumber" },
    {
      path: "branch",
      select:
        "name code companyName companyPhone companyEmail companyWebsite companyDescription gstNumber",
    },
    {
      path: "functionDetailsList.assignedStaff",
      select: "name designation employeeId",
    },
    {
      path: "functionDetailsList.outsourceStaff.personId",
      select: "name phone",
    },
    {
      path: "functionDetailsList.inventorySelection",
      select: "name category quantity",
    },
    {
      path: "functionDetailsList.outsourceEquipment.rentingFromPersonId",
      select: "name phone",
    },
  ]);

  // Notify assigned staff via WhatsApp — but only once the booking has left
  // "enquiry" status. Staff can be pre-assigned while a booking is still an
  // enquiry; the notification is deferred until the client confirms.
  const newStaffIds = _assignedPeopleIds(booking);
  const staffAssignmentChanged = newStaffIds.some((id) => !oldStaffIds.has(id));
  const statusLeftEnquiry = oldStatus === "enquiry" && nextStatus !== "enquiry";

  // staff removed from the booking entirely (cancellation has its own message)
  const newStaffSet = new Set(newStaffIds);
  const removedStaffIds = [...oldStaffIds].filter((id) => !newStaffSet.has(id));
  if (removedStaffIds.length && nextStatus !== "cancelled") {
    notifyRemovedStaff(booking._id, removedStaffIds, req.user?._id).catch(
      (err) => console.error("[WA] Staff unassign notify error:", err.message),
    );
  }

  if (
    nextStatus !== "enquiry" &&
    (staffAssignmentChanged || statusLeftEnquiry)
  ) {
    notifyAssignedStaffForBooking(booking._id).catch((err) =>
      console.error("[WA] Staff assignment notify error:", err.message),
    );
  }

  // Auto-send confirmation WhatsApp when status flips to "confirmed"
  if (req.body.status === "confirmed" && oldStatus !== "confirmed") {
    _autoSendConfirmationWA(booking._id, req.user?._id, req.user?.branch).catch(
      (err) =>
        console.error("[WA Auto] Confirmation send failed:", err.message),
    );
  }

  // Auto-send data_collection_reminder when status flips to "in_progress"
  if (req.body.status === "in_progress" && oldStatus !== "in_progress") {
    _autoSendDataCollectionWA(
      booking._id,
      req.user?._id,
      req.user?.branch,
    ).catch((err) =>
      console.error("[WA Auto] Data collection send failed:", err.message),
    );
  }

  // Auto-send work_deliver (invoice PDF) when status flips to "completed"
  if (req.body.status === "completed" && oldStatus !== "completed") {
    _autoSendWorkDeliverWA(booking._id, req.user?._id, req.user?.branch).catch(
      (err) =>
        console.error("[WA Auto] Work deliver send failed:", err.message),
    );
    _autoSendCompletionFeedbackWA(booking._id, req.user?.branch).catch((err) =>
      console.error("[WA Auto] Completion feedback send failed:", err.message),
    );
  }

  // Auto-send work_deliver when any output link is newly set
  const hadNoOutput =
    !oldBooking.videoOutput && !oldBooking.photoOutput && !oldBooking.rawOutput;
  const hasOutputNow =
    req.body.videoOutput || req.body.photoOutput || req.body.rawOutput;
  if (hadNoOutput && hasOutputNow) {
    _autoSendWorkDeliverWA(booking._id, req.user?._id, req.user?.branch).catch(
      (err) =>
        console.error("[WA Auto] Work deliver send failed:", err.message),
    );
  }

  let shouldUpdateStats = false;
  if (req.body.status === "completed" && oldStatus !== "completed") {
    shouldUpdateStats = true;
  }

  if (
    req.body.paymentStatus === "completed" &&
    oldPaymentStatus !== "completed"
  ) {
    shouldUpdateStats = true;
  }

  if (
    req.body.pricing &&
    typeof req.body.pricing.totalAmount === "number" &&
    req.body.pricing.totalAmount !== oldTotalAmount
  ) {
    shouldUpdateStats = true;
  }

  if (shouldUpdateStats) {
    try {
      await updateBranchStats(booking.branch);
      const BranchModel = require("../models/Branch");
      const updatedBranch = await BranchModel.findById(booking.branch);
      booking._updatedBranch = updatedBranch;
    } catch (err) {
      console.error("Error updating branch stats after booking update:", err);
    }
  }
  if (req.body.status === "cancelled" && oldStatus !== "cancelled") {
    notifyBookingCancelled(booking._id, oldStatus, req.user?._id).catch((err) =>
      console.error("[WA] Booking cancelled notify failed:", err.message),
    );
  }
  try {
    if (req.body.status === "cancelled" && oldStatus !== "cancelled") {
      if (
        Array.isArray(booking.equipmentAssignment) &&
        booking.equipmentAssignment.length
      ) {
        for (const assign of booking.equipmentAssignment) {
          try {
            const inv = await Inventory.findById(assign.equipment);
            if (!inv) continue;
            const qty = Number(assign.quantity) || 1;
            inv.quantity = Number(inv.quantity || 0) + qty;
            if (inv.quantity > 0) inv.status = "Active";
            await inv.save();
          } catch (err) {
            console.warn(
              "Failed to restore inventory for assignment during booking cancellation",
              err,
            );
          }
        }
      }
    }
  } catch (err) {
    console.warn(
      "Failed processing equipmentAssignment on booking update (cancellation)",
      err,
    );
  }
  res.status(200).json({ success: true, data: booking });
});

const deleteBooking = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (!booking || booking.isDeleted) {
    return res
      .status(404)
      .json({ success: false, message: "Booking not found" });
  }
  const hardDelete =
    req.query && (req.query.hard === "true" || req.query.hard === "1");

  try {
    if (
      Array.isArray(booking.equipmentAssignment) &&
      booking.equipmentAssignment.length
    ) {
      for (const assign of booking.equipmentAssignment) {
        try {
          const inv = await Inventory.findById(assign.equipment);
          if (!inv) continue;
          const qty = Number(assign.quantity) || 1;
          inv.quantity = Number(inv.quantity || 0) + qty;
          if (inv.quantity > 0) inv.status = "Active";
          await inv.save();
        } catch (err) {
          console.warn(
            "Failed to restore inventory for assignment during booking delete",
            err,
          );
        }
      }
    }
  } catch (err) {
    console.warn(
      "Failed processing equipmentAssignment on booking delete",
      err,
    );
  }

  try {
    await releaseBookingNumber(booking.bookingNumber);
  } catch (err) {
    console.warn(
      "Failed to track deleted booking number for reuse:",
      err && err.message,
    );
  }

  if (hardDelete) {
    try {
      await Booking.findByIdAndDelete(booking._id);
      return res
        .status(200)
        .json({ success: true, message: "Booking permanently deleted" });
    } catch (err) {
      console.error("Failed to permanently delete booking:", err);
      return res.status(500).json({
        success: false,
        message: "Failed to permanently delete booking",
      });
    }
  }
  booking.isDeleted = true;
  await booking.save();
  res.status(200).json({ success: true, data: {} });
});

const assignStaff = asyncHandler(async (req, res) => {
  const { staffId, role } = req.body;
  const booking = await Booking.findById(req.params.id);
  if (!booking)
    return res
      .status(404)
      .json({ success: false, message: "Booking not found" });
  booking.staffAssignment.push({ staff: staffId, role });
  await booking.save();
  res.status(200).json({ success: true, data: booking });
});

const assignInventory = asyncHandler(async (req, res) => {
  const { equipmentId, quantity } = req.body;
  const booking = await Booking.findById(req.params.id);
  if (!booking)
    return res
      .status(404)
      .json({ success: false, message: "Booking not found" });
  booking.equipmentAssignment.push({ equipment: equipmentId, quantity });
  await booking.save();
  try {
    const inv = await Inventory.findById(equipmentId);
    if (inv) {
      const assignQty = Number(quantity) || 1;
      inv.quantity = Math.max(0, Number(inv.quantity || 0) - assignQty);
      if (inv.quantity === 0) inv.status = "Out of Stock";
      else inv.status = "Booked";
      await inv.save();
    }
  } catch (err) {
    console.warn("Failed to adjust inventory during assignInventory", err);
  }

  res.status(200).json({ success: true, data: booking });
});

const getBookingsForStaff = asyncHandler(async (req, res) => {
  const Staff = require("../models/Staff");
  let staff = null;
  if (req.params.staffId) {
    try {
      staff = await Staff.findById(req.params.staffId);
    } catch (e) {
      staff = null;
    }
    if (!staff) {
      staff = await Staff.findOne({ user: req.params.staffId });
    }
  }

  let bookings = [];

  if (staff) {
    const query = {
      $or: [
        { assignedStaff: staff._id },
        { "staffAssignment.staff": staff._id },
        { "functionDetailsList.assignedStaff": staff._id },
      ],
      isDeleted: false,
    };

    const { startDate, endDate } = req.query;
    if (startDate || endDate) {
      query.$and = query.$and || [];
      if (startDate && endDate) {
        query.$and.push({
          $or: [
            {
              "functionDetailsList.date": {
                $gte: new Date(startDate),
                $lte: new Date(endDate),
              },
            },
            {
              "functionDetails.date": {
                $gte: new Date(startDate),
                $lte: new Date(endDate),
              },
            },
          ],
        });
      } else if (startDate) {
        query.$and.push({
          $or: [
            { "functionDetailsList.date": { $gte: new Date(startDate) } },
            { "functionDetails.date": { $gte: new Date(startDate) } },
          ],
        });
      } else if (endDate) {
        query.$and.push({
          $or: [
            { "functionDetailsList.date": { $lte: new Date(endDate) } },
            { "functionDetails.date": { $lte: new Date(endDate) } },
          ],
        });
      }
    }

    bookings = await Booking.find(query)
      .populate("client", "name phone email address gstNumber")
      .populate(
        "branch",
        "name code companyName companyPhone companyEmail companyWebsite companyDescription gstNumber",
      )
      .populate(
        "functionDetailsList.assignedStaff",
        "name designation employeeId",
      )
      .populate(
        "functionDetailsList.inventorySelection",
        "name category quantity",
      )
      .populate("staffAssignment.staff", "user designation department")
      .populate("equipmentAssignment.equipment", "name sku category")
      .populate("invoice")
      .sort({ "functionDetails.date": -1 });
  } else {
  }
  res
    .status(200)
    .json({ success: true, count: bookings.length, data: bookings });
});

const getMyBookings = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const Staff = require("../models/Staff");
  const staff = await Staff.findOne({ user: userId });
  if (!staff)
    return res.status(404).json({
      success: false,
      message: "Staff record not found for current user",
    });

  const bookings = await Booking.find({
    $or: [
      { assignedStaff: staff._id },
      { "staffAssignment.staff": staff._id },
      { "functionDetailsList.assignedStaff": staff._id },
    ],
    isDeleted: false,
  })
    .populate("client", "name phone email address gstNumber")
    .populate(
      "branch",
      "name code companyName companyPhone companyEmail companyWebsite companyDescription gstNumber",
    )
    .populate(
      "functionDetailsList.assignedStaff",
      "name designation employeeId",
    )
    .populate(
      "functionDetailsList.inventorySelection",
      "name category quantity",
    )
    .populate("staffAssignment.staff", "user designation department")
    .populate("equipmentAssignment.equipment", "name sku category")

    .populate("invoice")
    .sort({ "functionDetails.date": -1 });

  res
    .status(200)
    .json({ success: true, count: bookings.length, data: bookings });
});

const getBookingsForInventory = asyncHandler(async (req, res) => {
  const bookings = await Booking.find({
    "equipmentAssignment.equipment": req.params.equipmentId,
    isDeleted: false,
  })
    .populate("client", "name phone email address gstNumber")
    .populate(
      "branch",
      "name code companyName companyPhone companyEmail companyWebsite companyDescription gstNumber",
    )
    .populate(
      "functionDetailsList.assignedStaff",
      "name designation employeeId",
    );
  res
    .status(200)
    .json({ success: true, count: bookings.length, data: bookings });
});
const getBookingOutputs = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id)
    .select("videoOutput photoOutput rawOutput notes client branch")
    .populate("client", "name phone email address gstNumber")
    .populate("branch", "name code gstNumber");

  if (!booking || booking.isDeleted) {
    return res
      .status(404)
      .json({ success: false, message: "Booking not found" });
  }

  res.status(200).json({
    success: true,
    data: {
      id: booking._id,
      client: booking.client,
      branch: booking.branch,
      videoOutput: booking.videoOutput || "",
      photoOutput: booking.photoOutput || "",
      rawOutput: booking.rawOutput || "",
      notes: booking.notes || "",
    },
  });
});

module.exports = {
  getBookings,
  getBooking,
  createBooking,
  updateBooking,
  deleteBooking,
  assignStaff,
  assignInventory,
  getBookingsForStaff,
  getMyBookings,
  getBookingsForInventory,
  getBookingOutputs,
  getBookingPdfShareLink,
  getPublicBookingPdfData,
  getBookingPdfFile,
  sendBookingWhatsAppQuotation,
  sendBookingWhatsAppConfirmation,
  sendDataCollectionReminder,
  sendWorkComplete,
  sendWorkDeliver,
  sendPaymentReminder,
  notifyAssignedStaffForBooking,
  autoSendBookingConfirmationWA: _autoSendConfirmationWA,
  reallocateBookingNumberForStatus,
  releaseBookingNumber,
};

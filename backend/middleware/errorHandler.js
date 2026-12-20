const ErrorResponse = require("../utils/ErrorResponse");

// Example formats shown next to a validation error, keyed by field name.
const FORMAT_HINTS = [
  [/email/i, "Use a format like name@example.com"],
  [
    /website|url|link/i,
    "Start with http:// or https://, e.g. https://www.example.com",
  ],
  [/gst/i, "GST number must be 15 characters, e.g. 22AAAAA0000A1Z5"],
  [/pan/i, "PAN must be 10 characters, e.g. ABCDE1234F"],
  [/aadhaar|aadhar/i, "Aadhaar must be 12 digits, e.g. 123456789012"],
  [/ifsc/i, "IFSC must be 11 characters, e.g. SBIN0001234"],
  [/phone|mobile|whatsapp/i, "Use a 10-digit mobile number, e.g. 9876543210"],
  [/pincode|zip|postal/i, "Use a 6-digit PIN code, e.g. 800001"],
  [/date|time/i, "Use a valid date, e.g. 2026-01-31"],
  [/password/i, "Use at least 6 characters"],
];

const humanize = (path) =>
  String(path || "field")
    .split(".")
    .pop()
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]/g, " ")
    .replace(/^./, (c) => c.toUpperCase());

const hintFor = (path) => {
  const h = FORMAT_HINTS.find(([re]) => re.test(String(path)));
  return h ? h[1] : "";
};

const describeValidation = (e) => {
  const label = humanize(e.path);
  const hint = hintFor(e.path);
  let msg;
  if (e.name === "CastError") {
    msg = `${label} has an invalid value ("${e.value}"). ${
      e.kind === "Number" ? "Enter a number, e.g. 1500" : hint
    }`;
  } else if (e.kind === "required") {
    msg = `${label} is required`;
  } else if (e.kind === "enum") {
    const allowed = e.properties?.enumValues?.filter(Boolean).join(", ");
    msg = `${label} "${e.value}" is not allowed${allowed ? `. Choose one of: ${allowed}` : ""}`;
  } else if (e.kind === "regexp" || e.kind === "user defined") {
    msg = `${e.message && !/^Path `/.test(e.message) ? e.message : `${label} is invalid`}${hint ? `. ${hint}` : ""}`;
  } else if (/^Path `/.test(e.message || "")) {
    msg = `${label} is invalid${hint ? `. ${hint}` : ""}`;
  } else {
    msg = e.message;
  }
  return msg.trim();
};

const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;
  let fields;

  console.log(err.stack?.red || err.stack);

  if (err.name === "CastError") {
    error = new ErrorResponse(
      err.path === "_id"
        ? `Record not found (invalid id "${err.value}")`
        : describeValidation(err),
      err.path === "_id" ? 404 : 400,
    );
  }

  if (err.code === 11000) {
    const keys = Object.keys(err.keyValue || {});
    const parts = keys.map((k) => `${humanize(k)} "${err.keyValue[k]}"`);
    fields = keys;
    error = new ErrorResponse(
      `Duplicate ${parts.join(", ") || "value"}: a record with this already exists. Use a different value.`,
      400,
    );
  }

  if (err.name === "ValidationError") {
    const list = Object.values(err.errors).map(describeValidation);
    fields = Object.keys(err.errors);
    error = new ErrorResponse(list.join("; "), 400);
  }

  const message = error.message || "Server Error";
  res.status(error.statusCode || 500).json({
    success: false,
    message,
    error: message,
    ...(fields ? { fields } : {}),
  });
};

const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = { errorHandler, asyncHandler };

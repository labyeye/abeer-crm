// WhatsApp template categories (as registered with Meta) and Meta error hints.
// Marketing templates are subject to Meta's per-user marketing message limit
// (error 131049) — transactional staff/client notifications must use UTILITY
// templates so they are never throttled.
const TEMPLATE_CATEGORY = {
  // Transactional → utility
  booking_confirmation: "utility",
  booking_cancelled: "utility",
  staff_assignment: "utility",
  staff_unassigned: "utility",
  staff_booking_cancelled: "utility",
  event_reminder_client: "utility",
  event_reminder_client_v2: "utility",
  event_reminder_staff: "utility",
  event_reminder_staff_v2: "utility",
  event_reminder_professional: "utility",
  payment_confirmation: "utility",
  payment_followup: "utility",
  expense_confirmation: "utility",
  salary_paid: "utility",
  salary_advance: "utility",
  work_complete: "utility",
  work_deliver: "utility",
  send_report: "utility",
  admin_notification: "utility",
  data_collection_reminder: "utility",
  // Promotional / engagement → marketing
  booking_quotation: "marketing",
  quotation_followup: "marketing",
  feedback_request: "marketing",
  photo_selection: "marketing",
  general_notice: "marketing",
};

const getCategory = (templateName) =>
  TEMPLATE_CATEGORY[templateName] || "utility";

// Pull "(#131049)" style code out of an error string.
const parseErrorCode = (msg) => {
  const m = /\(#(\d+)\)/.exec(String(msg || ""));
  return m ? Number(m[1]) : undefined;
};

const ERROR_HINTS = {
  131049:
    "Meta blocked this MARKETING message (per-user marketing limit). Use a UTILITY template for important messages, or retry later / after the user replies.",
  131026:
    "Number is not on WhatsApp, or the user has not accepted the new terms / blocked the business.",
  131047:
    "24-hour window closed — only an approved template can be sent. Re-send via a template.",
  131030:
    "Recipient number is not in the allowed list (test mode) — add it in Meta or go live.",
  131051: "Unsupported message type.",
  131053: "Media upload failed — try again.",
  132000: "Template variable count does not match the approved template.",
  132001: "Template not found / not approved for this language in Meta.",
  132005: "Translated text is too long for the template.",
  132007: "Template content violates WhatsApp policy.",
  132012: "Template parameter format mismatch (e.g. empty or invalid value).",
  132015: "Template is paused by Meta due to low quality.",
  132016: "Template is disabled by Meta.",
  190: "Access token expired/invalid — regenerate WA_ACCESS_TOKEN.",
  100: "Invalid parameter sent to WhatsApp API (check template variables).",
  368: "WhatsApp account temporarily restricted by Meta.",
  130429: "Rate limit hit — too many messages too quickly; retry shortly.",
  131056: "Too many messages to the same number in a short time; retry later.",
};

const getErrorHint = (code, msg) => {
  if (code && ERROR_HINTS[code]) return ERROR_HINTS[code];
  if (/not configured/i.test(msg || ""))
    return "WhatsApp env vars missing on the server.";
  if (/invalid phone/i.test(msg || ""))
    return "Fix the phone number on the client/staff record.";
  return undefined;
};

module.exports = {
  TEMPLATE_CATEGORY,
  getCategory,
  parseErrorCode,
  getErrorHint,
};

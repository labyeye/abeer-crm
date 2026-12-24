const DocumentDesign = require("../models/DocumentDesign");

const DESIGN_TYPES = [
  "id-card",
  "invoice",
  "quotation",
  "report-loan",
  "report-task",
  "report-staff",
  "report-client",
  "report-income",
  "report-expense",
  "report-balanceSheet",
  "report-dues",
  "receipt-payment",
  "receipt-expense",
  "receipt-salary",
];

/**
 * The saved customisation for a document, or null for the original look.
 * A failed lookup must never stop a PDF from being sent.
 */
async function getDocumentDesign(type) {
  try {
    const row = await DocumentDesign.findOne({ type, name: "default" }).lean();
    return row?.design || null;
  } catch (err) {
    console.error(`[designs] could not load "${type}":`, err.message);
    return null;
  }
}

// Same rule as BookingPDFTemplate: enquiries print as quotations.
const bookingDesignType = (booking) =>
  booking.status === "enquiry" ? "quotation" : "invoice";

module.exports = { DESIGN_TYPES, getDocumentDesign, bookingDesignType };

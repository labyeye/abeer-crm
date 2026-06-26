const PDFDocument = require("pdfkit");

const COMPANY = {
  name: "Abeer Motion Picture Pvt. Ltd.",
  address: "DRB MALL, Mothijheel, Muzaffarpur,\nBihar-842001, INDIA",
  mobile: "+91 9835654377  +91 9939392175",
  email: "reportabeermotionpicture@gmail.com",
  cin: "U59111BR2024TTC070910",
  gstin: "10ABBCA2108A1ZX",
  bank: "HDFC Bank",
  accNo: "50200101348320",
  ifsc: "HDFC0003716",
};

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
  "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function toWords(n) {
  n = Math.floor(Math.abs(n));
  if (n === 0) return "Zero";
  let result = "";
  if (n >= 10000000) { result += toWords(Math.floor(n / 10000000)) + " Crore "; n %= 10000000; }
  if (n >= 100000) { result += toWords(Math.floor(n / 100000)) + " Lakh "; n %= 100000; }
  if (n >= 1000) { result += toWords(Math.floor(n / 1000)) + " Thousand "; n %= 1000; }
  if (n >= 100) { result += ONES[Math.floor(n / 100)] + " Hundred "; n %= 100; }
  if (n >= 20) { result += TENS[Math.floor(n / 10)] + (n % 10 ? " " + ONES[n % 10] : ""); }
  else if (n > 0) { result += ONES[n]; }
  return result.trim();
}

function formatDate(d) {
  if (!d || d === "-") return "-";
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return String(d).split("T")[0];
  const dd = String(dt.getDate()).padStart(2, "0");
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const yyyy = dt.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

function formatAmount(n) {
  return `₹ ${Number(n || 0).toLocaleString("en-IN")}`;
}

function formatClientAddress(addr) {
  if (!addr) return "";
  if (typeof addr === "string") return addr;
  return [addr.street, addr.city, addr.state, addr.pincode].filter(Boolean).join(", ");
}

/**
 * Build schedule rows matching frontend's buildBookingPdfData logic.
 */
function buildScheduleRows(booking) {
  const functionEntries =
    booking.functionDetailsList && booking.functionDetailsList.length > 0
      ? booking.functionDetailsList
      : booking.functionDetails
        ? [booking.functionDetails]
        : [];

  const services = booking.services || [];

  return services.map((s, idx) => {
    const func = functionEntries[idx] || {};
    const fallbackFunc = services.length === 1 ? functionEntries[0] || booking.functionDetails || {} : {};
    const serviceVenue = s.venue && typeof s.venue === "object" ? s.venue : {};

    const date = func.date || func.startDate || fallbackFunc.date || fallbackFunc.startDate || "";
    const serviceGiven = s.service || booking.serviceNeeded || "-";
    const serviceType = Array.isArray(s.serviceType)
      ? s.serviceType.join(", ")
      : s.serviceType || func.type || fallbackFunc.type || "-";
    const event = s.event || func.event || fallbackFunc.event || "";
    const startTime = func.time?.start || fallbackFunc.time?.start || booking.functionDetails?.time?.start || "";
    const endTime = func.time?.end || fallbackFunc.time?.end || booking.functionDetails?.time?.end || "";
    const venueName = func.venue?.name || serviceVenue?.name || fallbackFunc.venue?.name || "";
    const venueAddress = func.venue?.address || serviceVenue?.address || fallbackFunc.venue?.address || "";

    const rate = s.rate ?? 0;
    const amount = s.amount ?? rate * (s.quantity ?? 1);

    return { date, serviceGiven, serviceType, event, startTime, endTime, venueName, venueAddress, rate, amount };
  });
}

/**
 * Fill PDF content matching the BookingPDFTemplate.tsx layout:
 * - Wide SERVICE DESCRIPTION column (date embedded inside, no separate DATE column)
 * - RATE and AMOUNT columns
 * - Discount, GST, and output fields in totals section
 */
function _fillBookingPdfContent(doc, booking) {
  const isInvoice = ["completed", "confirmed", "invoice"].includes(booking.status);
  const docTitle = isInvoice ? "INVOICE" : "QUOTATION";
  const documentLabel = isInvoice ? "Invoice No" : "Quotation No";
  const docNumber = booking.bookingNumber || "";
  const docDate = formatDate(booking.createdAt || new Date());

  const client = booking.client || {};
  const clientName = client.name || "N/A";
  const clientAddress = formatClientAddress(client.address);
  const clientPhone = client.phone || "-";
  const clientEmail = client.email || "-";
  const clientGstin = client.gstin || "-";

  const rows = buildScheduleRows(booking);

  const pricing = booking.pricing || {};
  const discountAmount = Number(pricing.discountAmount || pricing.discount || 0);
  const applyGST = pricing.applyGST || false;
  const gstRate = pricing.gstRate || 0;
  const gstAmount = Number(pricing.gstAmount || 0);
  const totalAmount = pricing.totalAmount ?? rows.reduce((sum, r) => sum + r.amount, 0);
  const amountWords = toWords(totalAmount) + " Only";

  const videoOutput = booking.videoOutput || "";
  const photoOutput = booking.photoOutput || "";
  const rawOutput = booking.rawOutput || "";
  const audioOutput = booking.audioOutput || booking.audio || "";
  const videoOutputEnabled = booking.videoOutputEnabled !== false && videoOutput;
  const photoOutputEnabled = booking.photoOutputEnabled !== false && photoOutput;
  const rawOutputEnabled = booking.rawOutputEnabled !== false && rawOutput;
  const audioOutputEnabled = booking.audioOutputEnabled !== false && audioOutput;

  const W = 515;
  const L = 40;

  // ── Title ──
  doc.fontSize(14).font("Helvetica-Bold").text(docTitle, L, 40, { align: "center", width: W });
  doc.moveDown(0.5);

  doc.moveTo(L, doc.y).lineTo(L + W, doc.y).lineWidth(0.8).stroke();
  const topY = doc.y + 6;

  // ── Two-column header: company left | client right ──
  const colW = W / 2 - 10;
  const rightX = L + W / 2 + 10;

  doc.font("Helvetica-Bold").fontSize(9).text(COMPANY.name, L, topY, { width: colW });
  doc.font("Helvetica").fontSize(8);
  doc.text(`Address: ${COMPANY.address}`, L, doc.y, { width: colW });
  doc.text(`Mobile: ${COMPANY.mobile}`, L, doc.y, { width: colW });
  doc.text(`Email: ${COMPANY.email}`, L, doc.y, { width: colW });
  doc.text(`CIN: ${COMPANY.cin}`, L, doc.y, { width: colW });
  doc.text(`GSTIN: ${COMPANY.gstin}`, L, doc.y, { width: colW });
  doc.text(`Bank: ${COMPANY.bank}`, L, doc.y, { width: colW });
  doc.text(`A/c No: ${COMPANY.accNo}`, L, doc.y, { width: colW });
  doc.text(`IFSC: ${COMPANY.ifsc}`, L, doc.y, { width: colW });
  const afterCompanyY = doc.y;

  let cy = topY;
  const labelW = 70;
  function clientRow(label, value) {
    doc.font("Helvetica-Bold").fontSize(8).text(label, rightX, cy, { width: labelW, continued: false });
    doc.font("Helvetica").fontSize(8).text(value || "-", rightX + labelW, cy, { width: colW - labelW });
    cy = doc.y;
  }
  clientRow("Name:", clientName);
  clientRow("Address:", clientAddress);
  clientRow("Contact:", clientPhone);
  clientRow("Email:", clientEmail);
  clientRow("GSTIN:", clientGstin);
  clientRow(`${documentLabel}:`, docNumber);
  clientRow("Date:", docDate);

  const dividerY = Math.max(afterCompanyY, cy) + 8;
  doc.moveTo(L, dividerY).lineTo(L + W, dividerY).lineWidth(0.8).stroke();

  // ── Table columns: SERVICE DESCRIPTION (10/12) | RATE (1/12) | AMOUNT (1/12) ──
  const tableY = dividerY + 8;
  const descW = Math.round(W * 10 / 12);
  const rateW = Math.round(W * 1 / 12);
  const amtW = W - descW - rateW;

  // Header row
  doc.rect(L, tableY - 2, W, 16).fill("#f3f4f6").fillColor("#000000");
  doc.font("Helvetica-Bold").fontSize(8);
  doc.text("SERVICE DESCRIPTION", L + 4, tableY, { width: descW - 8, align: "center" });
  doc.text("RATE", L + descW + 2, tableY, { width: rateW - 4, align: "center" });
  doc.text("AMOUNT", L + descW + rateW + 2, tableY, { width: amtW - 4, align: "center" });
  doc.moveTo(L, tableY + 14).lineTo(L + W, tableY + 14).lineWidth(0.8).stroke();

  // ── Service rows (date embedded in description, matching frontend) ──
  let rowY = tableY + 18;
  doc.font("Helvetica").fontSize(7.5);

  for (const row of rows) {
    const descParts = [];
    if (row.date && row.date !== "-") descParts.push(formatDate(row.date));
    if (row.serviceGiven && row.serviceGiven !== "-") descParts.push(row.serviceGiven);
    if (row.serviceType && row.serviceType !== "-" && row.serviceType !== row.serviceGiven) {
      descParts.push(`- ${row.serviceType}`);
    }
    if (row.event && row.event !== "-") descParts.push(row.event);
    if (row.startTime && row.startTime !== "-") descParts.push(row.startTime);
    if (row.endTime && row.endTime !== "-") descParts.push(row.endTime);
    const venueStr = [row.venueName, row.venueAddress].filter(Boolean).join(", ");
    if (venueStr) descParts.push(venueStr);

    const descText = descParts.join("  ");

    const descHeight = doc.heightOfString(descText, { width: descW - 8 });
    const rowH = Math.max(descHeight, 12) + 6;

    doc.text(descText, L + 4, rowY, { width: descW - 8 });
    doc.text(
      row.rate > 0 ? formatAmount(row.rate) : "-",
      L + descW + 2, rowY,
      { width: rateW - 4, align: "center" }
    );
    doc.text(
      formatAmount(row.amount),
      L + descW + rateW + 2, rowY,
      { width: amtW - 4, align: "right" }
    );

    doc.moveTo(L, rowY + rowH).lineTo(L + W, rowY + rowH).lineWidth(0.3).strokeColor("#cccccc").stroke();
    doc.strokeColor("#000000");
    rowY += rowH;
  }

  doc.moveTo(L, rowY).lineTo(L + W, rowY).lineWidth(0.8).stroke();
  rowY += 4;

  const totalsRightX = L + descW + rateW + 2;
  const totalsRightW = amtW - 4;
  const totalsLabelX = L + descW + 2;
  const totalsLabelW = rateW - 4;

  // ── Discount row ──
  if (discountAmount > 0) {
    const outputStr = [
      videoOutputEnabled ? `Video: ${videoOutput}` : "",
      photoOutputEnabled ? `Photo: ${photoOutput}` : "",
      rawOutputEnabled ? `Raw: ${rawOutput}` : "",
      audioOutputEnabled ? `Audio: ${audioOutput}` : "",
    ].filter(Boolean).join("  |  ");

    doc.rect(L, rowY - 2, W, 16).fill("#fff0f0").fillColor("#000000");
    doc.font("Helvetica").fontSize(7.5);
    if (outputStr) doc.text(outputStr, L + 4, rowY, { width: descW - 8 });
    doc.font("Helvetica-Bold").text("Special Discount:", totalsLabelX, rowY, { width: totalsLabelW, align: "right" });
    doc.fillColor("#cc0000").text(`(-)₹${discountAmount.toLocaleString("en-IN")}/-`, totalsRightX, rowY, { width: totalsRightW, align: "right" });
    doc.fillColor("#000000");
    doc.moveTo(L, rowY + 14).lineTo(L + W, rowY + 14).lineWidth(0.3).strokeColor("#cccccc").stroke();
    doc.strokeColor("#000000");
    rowY += 18;
  }

  // ── GST row ──
  if (applyGST && gstAmount > 0) {
    if (discountAmount <= 0) {
      const outputStr = [
        videoOutputEnabled ? `Video: ${videoOutput}` : "",
        photoOutputEnabled ? `Photo: ${photoOutput}` : "",
        rawOutputEnabled ? `Raw: ${rawOutput}` : "",
        audioOutputEnabled ? `Audio: ${audioOutput}` : "",
      ].filter(Boolean).join("  |  ");
      if (outputStr) {
        doc.font("Helvetica").fontSize(7.5).text(outputStr, L + 4, rowY, { width: descW - 8 });
      }
    }
    doc.font("Helvetica-Bold").fontSize(7.5).text(`GST ${gstRate}%:`, totalsLabelX, rowY, { width: totalsLabelW, align: "right" });
    doc.font("Helvetica").text(`₹${gstAmount.toLocaleString("en-IN")}/-`, totalsRightX, rowY, { width: totalsRightW, align: "right" });
    doc.moveTo(L, rowY + 14).lineTo(L + W, rowY + 14).lineWidth(0.3).strokeColor("#cccccc").stroke();
    doc.strokeColor("#000000");
    rowY += 18;
  }

  // ── Total row ──
  doc.rect(L, rowY - 2, W, 18).fill("#f3f4f6").fillColor("#000000");
  doc.font("Helvetica-Bold").fontSize(8);
  doc.text(amountWords, L + 4, rowY, { width: descW - 8 });
  doc.text("TOTAL:", totalsLabelX, rowY, { width: totalsLabelW, align: "right" });
  doc.text(`₹${totalAmount.toLocaleString("en-IN")}/-`, totalsRightX, rowY, { width: totalsRightW, align: "right" });

  rowY += 24;
  doc.moveTo(L, rowY).lineTo(L + W, rowY).lineWidth(0.8).stroke();

  // ── Footer ──
  rowY += 10;
  doc.font("Helvetica").fontSize(7).fillColor("#555555")
    .text("Terms & Conditions printed on the reverse are legally binding", L + 80, rowY, { width: W - 220 });
  doc.moveTo(L + W - 130, rowY - 2).lineTo(L + W, rowY - 2).lineWidth(0.5).stroke();
  doc.font("Helvetica-Bold").fontSize(8).fillColor("#000000")
    .text("Authorized Signatory", L + W - 130, rowY, { width: 130, align: "center" });
}

/**
 * Stream the booking PDF directly into an Express response.
 */
function generateBookingPdf(booking, res) {
  const doc = new PDFDocument({ margin: 40, size: "A4", bufferPages: true });
  const isInvoice = ["completed", "confirmed", "invoice"].includes(booking.status);
  const docTitle = isInvoice ? "INVOICE" : "QUOTATION";
  const docNumber = booking.bookingNumber || "";
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="${docTitle}-${docNumber}.pdf"`);
  doc.pipe(res);
  _fillBookingPdfContent(doc, booking);
  doc.end();
}

/**
 * Generate the booking PDF into a Buffer (for WhatsApp media upload).
 * @returns {Promise<Buffer>}
 */
function generateBookingPdfBuffer(booking) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: "A4", bufferPages: true });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    _fillBookingPdfContent(doc, booking);
    doc.end();
  });
}

module.exports = { generateBookingPdf, generateBookingPdfBuffer };

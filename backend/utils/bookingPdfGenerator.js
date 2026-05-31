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
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

function toWords(n) {
  n = Math.floor(Math.abs(n));
  if (n === 0) return "Zero";
  let result = "";
  if (n >= 10000000) {
    result += toWords(Math.floor(n / 10000000)) + " Crore ";
    n %= 10000000;
  }
  if (n >= 100000) {
    result += toWords(Math.floor(n / 100000)) + " Lakh ";
    n %= 100000;
  }
  if (n >= 1000) {
    result += toWords(Math.floor(n / 1000)) + " Thousand ";
    n %= 1000;
  }
  if (n >= 100) {
    result += ONES[Math.floor(n / 100)] + " Hundred ";
    n %= 100;
  }
  if (n >= 20) {
    result += TENS[Math.floor(n / 10)] + (n % 10 ? " " + ONES[n % 10] : "");
  } else if (n > 0) {
    result += ONES[n];
  }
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
  return [addr.street, addr.city, addr.state, addr.pincode]
    .filter(Boolean)
    .join(", ");
}

/**
 * Shared: fill PDF content into an already-created PDFDocument.
 * Call doc.end() after this returns.
 */
function _fillBookingPdfContent(doc, booking) {
  const isInvoice = ["completed", "confirmed", "invoice"].includes(
    booking.status,
  );
  const docTitle = isInvoice ? "INVOICE" : "QUOTATION";
  const docNumber = booking.bookingNumber || "";
  const docDate = formatDate(booking.createdAt || new Date());

  const client = booking.client || {};
  const clientName = client.name || "N/A";
  const clientAddress = formatClientAddress(client.address);
  const clientPhone = client.phone || "-";
  const clientEmail = client.email || "-";
  const clientGstin = client.gstin || "-";

  const functionEntries =
    booking.functionDetailsList && booking.functionDetailsList.length > 0
      ? booking.functionDetailsList
      : booking.functionDetails
        ? [booking.functionDetails]
        : [];
  const services = booking.services || [];

  const rows = services.map((s, idx) => {
    const func =
      functionEntries[idx] ||
      (services.length === 1 ? functionEntries[0] : {}) ||
      {};
    const date = formatDate(func.date || func.startDate || "");
    const serviceType = Array.isArray(s.serviceType)
      ? s.serviceType.join(", ")
      : s.serviceType || "";
    const event = s.event || func.event || "";
    const venueName = func.venue?.name || s.venue?.name || "";
    const parts = [
      s.description || s.service || "Service",
      serviceType,
      event,
      venueName,
    ].filter((p) => p && p !== "-");
    const description = parts.join("  |  ");
    const rate = s.rate ?? 0;
    const amount = s.amount ?? rate * (s.quantity ?? 1);
    return { date, description, rate, amount };
  });

  const totalAmount =
    booking.pricing?.totalAmount ?? rows.reduce((sum, r) => sum + r.amount, 0);
  const amountWords = toWords(totalAmount) + " Only";

  const W = 515; // usable width
  const L = 40; // left margin

  // Title
  doc
    .fontSize(16)
    .font("Helvetica-Bold")
    .text(docTitle, L, 40, { align: "center", width: W });
  doc.moveDown(0.5);

  // Divider
  doc
    .moveTo(L, doc.y)
    .lineTo(L + W, doc.y)
    .lineWidth(0.8)
    .stroke();
  const topY = doc.y + 6;

  // Two-column header: company (left) | client (right)
  const colW = W / 2 - 10;
  const rightX = L + W / 2 + 10;

  // Company info
  doc
    .font("Helvetica-Bold")
    .fontSize(9)
    .text(COMPANY.name, L, topY, { width: colW });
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

  // Client info (right column)
  let cy = topY;
  const labelW = 65;
  function clientRow(label, value) {
    doc
      .font("Helvetica-Bold")
      .fontSize(8)
      .text(label, rightX, cy, { width: labelW, continued: false });
    doc
      .font("Helvetica")
      .fontSize(8)
      .text(value || "-", rightX + labelW, cy, { width: colW - labelW });
    cy = doc.y;
  }
  clientRow("Name:", clientName);
  clientRow("Address:", clientAddress);
  clientRow("Contact:", clientPhone);
  clientRow("Email:", clientEmail);
  clientRow("GSTIN:", clientGstin);
  clientRow(
    `${docTitle === "INVOICE" ? "Invoice" : "Quotation"} No:`,
    docNumber,
  );
  clientRow("Date:", docDate);

  const dividerY = Math.max(afterCompanyY, cy) + 8;

  // Divider
  doc
    .moveTo(L, dividerY)
    .lineTo(L + W, dividerY)
    .lineWidth(0.8)
    .stroke();

  // Services table header
  const tableY = dividerY + 8;
  const col = { date: 60, desc: 330, rate: 60, amount: 65 };
  let x = L;

  doc
    .font("Helvetica-Bold")
    .fontSize(8)
    .text("DATE", x, tableY, { width: col.date, align: "center" });
  x += col.date;
  doc.text("SERVICE DESCRIPTION", x, tableY, {
    width: col.desc,
    align: "center",
  });
  x += col.desc;
  doc.text("RATE", x, tableY, { width: col.rate, align: "center" });
  x += col.rate;
  doc.text("AMOUNT", x, tableY, { width: col.amount, align: "center" });

  doc
    .moveTo(L, tableY + 14)
    .lineTo(L + W, tableY + 14)
    .lineWidth(0.5)
    .stroke();

  // Service rows
  let rowY = tableY + 18;
  doc.font("Helvetica").fontSize(7.5);
  for (const row of rows) {
    const descHeight = doc.heightOfString(row.description, {
      width: col.desc - 4,
    });
    const rowH = Math.max(descHeight, 12) + 4;

    doc.text(row.date, L, rowY, { width: col.date, align: "center" });
    doc.text(row.description, L + col.date, rowY, { width: col.desc - 4 });
    doc.text(formatAmount(row.rate), L + col.date + col.desc, rowY, {
      width: col.rate,
      align: "right",
    });
    doc.text(
      formatAmount(row.amount),
      L + col.date + col.desc + col.rate,
      rowY,
      { width: col.amount, align: "right" },
    );

    doc
      .moveTo(L, rowY + rowH)
      .lineTo(L + W, rowY + rowH)
      .lineWidth(0.3)
      .strokeColor("#cccccc")
      .stroke();
    doc.strokeColor("#000000");
    rowY += rowH;
  }

  rowY += 6;
  // Total row
  doc
    .moveTo(L, rowY - 2)
    .lineTo(L + W, rowY - 2)
    .lineWidth(0.8)
    .stroke();
  doc
    .font("Helvetica-Bold")
    .fontSize(8)
    .text(amountWords, L, rowY, { width: col.date + col.desc })
    .text("TOTAL:", L + col.date + col.desc, rowY, {
      width: col.rate,
      align: "right",
    })
    .text(
      formatAmount(totalAmount) + "/-",
      L + col.date + col.desc + col.rate,
      rowY,
      { width: col.amount, align: "right" },
    );

  rowY += 20;
  doc
    .moveTo(L, rowY)
    .lineTo(L + W, rowY)
    .lineWidth(0.8)
    .stroke();

  // Footer
  rowY += 10;
  doc
    .font("Helvetica")
    .fontSize(7)
    .fillColor("#555555")
    .text(
      "Terms & Conditions printed on the reverse are legally binding",
      L,
      rowY,
      { width: col.date + col.desc + col.rate },
    );
  doc
    .font("Helvetica-Bold")
    .fontSize(8)
    .fillColor("#000000")
    .text("Authorized Signatory", L + col.date + col.desc + col.rate, rowY, {
      width: col.amount,
      align: "center",
    });
}

/**
 * Stream the booking PDF directly into an Express response.
 */
function generateBookingPdf(booking, res) {
  const doc = new PDFDocument({ margin: 40, size: "A4", bufferPages: true });
  const isInvoice = ["completed", "confirmed", "invoice"].includes(
    booking.status,
  );
  const docTitle = isInvoice ? "INVOICE" : "QUOTATION";
  const docNumber = booking.bookingNumber || "";
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `inline; filename="${docTitle}-${docNumber}.pdf"`,
  );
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

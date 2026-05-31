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

function _fillPaymentPdfContent(doc, payment) {
  const client = payment.client || {};
  const clientName = client.name || client.displayName || "N/A";
  const clientAddress = formatClientAddress(client.address);
  const clientPhone = client.phone || "-";
  const clientEmail = client.email || "-";
  const receiptNumber = payment.receiptNumber || "-";
  const paidAmount = payment.amount || 0;
  const paymentDate = formatDate(
    payment.date || payment.createdAt || new Date(),
  );
  const method = (payment.method || "cash")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
  const reference =
    payment.transactionId || payment.chequeNumber || payment.reference || "-";
  const notes = payment.notes || "";

  // Gather allocations
  const allocations = payment.allocations || [];
  const bookingRef =
    payment.booking?.bookingNumber || payment.booking?.title || "-";

  const W = 515;
  const L = 40;

  doc
    .fontSize(16)
    .font("Helvetica-Bold")
    .text("PAYMENT RECEIPT", L, 40, { align: "center", width: W });
  doc.moveDown(0.5);

  doc
    .moveTo(L, doc.y)
    .lineTo(L + W, doc.y)
    .lineWidth(0.8)
    .stroke();
  const topY = doc.y + 6;

  const colW = W / 2 - 10;
  const rightX = L + W / 2 + 10;

  // Company info (left)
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

  // Client info (right)
  let cy = topY;
  const labelW = 70;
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
  clientRow("Receipt No:", receiptNumber);
  clientRow("Date:", paymentDate);

  const dividerY = Math.max(afterCompanyY, cy) + 8;
  doc
    .moveTo(L, dividerY)
    .lineTo(L + W, dividerY)
    .lineWidth(0.8)
    .stroke();

  // Payment details table
  const tableY = dividerY + 10;
  const col = { label: 200, value: 315 };

  doc
    .font("Helvetica-Bold")
    .fontSize(9)
    .text("PAYMENT DETAILS", L, tableY, { width: W, align: "center" });

  doc
    .moveTo(L, tableY + 16)
    .lineTo(L + W, tableY + 16)
    .lineWidth(0.5)
    .stroke();

  let rowY = tableY + 22;
  const rowH = 18;

  function detailRow(label, value, bold = false) {
    doc
      .font(bold ? "Helvetica-Bold" : "Helvetica")
      .fontSize(8)
      .text(label, L, rowY, { width: col.label });
    doc
      .font(bold ? "Helvetica-Bold" : "Helvetica")
      .fontSize(8)
      .text(value, L + col.label, rowY, { width: col.value });
    doc
      .moveTo(L, rowY + rowH - 2)
      .lineTo(L + W, rowY + rowH - 2)
      .lineWidth(0.2)
      .strokeColor("#dddddd")
      .stroke();
    doc.strokeColor("#000000");
    rowY += rowH;
  }

  detailRow("Amount Received", formatAmount(paidAmount), true);
  detailRow("Payment Method", method);
  if (reference !== "-") detailRow("Reference / Transaction ID", reference);
  if (bookingRef !== "-") detailRow("Booking Reference", bookingRef);

  // Allocations
  if (allocations.length > 0) {
    rowY += 4;
    doc
      .font("Helvetica-Bold")
      .fontSize(8)
      .text("Allocation Breakdown:", L, rowY, { width: W });
    rowY += 14;
    for (const alloc of allocations) {
      const bn =
        alloc.booking?.bookingNumber ||
        alloc.booking?.title ||
        String(alloc.booking || "");
      const allocated = alloc.appliedAmount || alloc.amount || 0;
      detailRow(`  ${bn}`, formatAmount(allocated));
    }
  }

  if (notes) {
    rowY += 4;
    doc
      .font("Helvetica")
      .fontSize(7.5)
      .fillColor("#555555")
      .text(`Notes: ${notes}`, L, rowY, { width: W });
    doc.fillColor("#000000");
    rowY += 14;
  }

  rowY += 6;
  doc
    .moveTo(L, rowY)
    .lineTo(L + W, rowY)
    .lineWidth(0.8)
    .stroke();
  rowY += 10;
  doc
    .font("Helvetica")
    .fontSize(7)
    .fillColor("#555555")
    .text(
      "This is a computer-generated receipt and does not require a physical signature.",
      L,
      rowY,
      { width: col.label + col.value - 80 },
    );
  doc
    .font("Helvetica-Bold")
    .fontSize(8)
    .fillColor("#000000")
    .text("Authorized Signatory", L + col.label + col.value - 80, rowY, {
      width: 80,
      align: "center",
    });
}

function generatePaymentPdf(payment, res) {
  const doc = new PDFDocument({ margin: 40, size: "A4", bufferPages: true });
  const receiptNumber = payment.receiptNumber || payment._id;
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `inline; filename="Receipt-${receiptNumber}.pdf"`,
  );
  doc.pipe(res);
  _fillPaymentPdfContent(doc, payment);
  doc.end();
}

function generatePaymentPdfBuffer(payment) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: "A4", bufferPages: true });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    _fillPaymentPdfContent(doc, payment);
    doc.end();
  });
}

module.exports = { generatePaymentPdf, generatePaymentPdfBuffer };

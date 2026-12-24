const PDFDocument = require("pdfkit");
const { customReceiptBuffer } = require("./customReceipt");

const COMPANY = {
  name: "Abeer Motion Picture Pvt. Ltd.",
  address: "DRB MALL, Mothijheel, Muzaffarpur,\nBihar-842001, INDIA",
  mobile: "+91 9835654377  +91 9939392175",
  email: "reportabeermotionpicture@gmail.com",
  cin: "U59111BR2024TTC070910",
  gstin: "10ABBCA2108A1ZX",
};

function formatDate(d) {
  if (!d) return "-";
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return "-";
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

function _fillExpensePdfContent(doc, expense) {
  const client = expense.client || {};
  const recipientName =
    client.name || client.displayName || expense.paidBy?.name || "N/A";
  const recipientAddress = formatClientAddress(client.address);
  const recipientPhone = client.phone || client.whatsapp || "-";
  const recipientEmail = client.email || "-";

  const voucherNumber =
    expense.voucherNumber || String(expense._id).slice(-8).toUpperCase();
  const expenseDate = formatDate(expense.date || expense.createdAt);
  const purpose = expense.purpose || "-";
  const amount = expense.amount || 0;
  const method = (expense.paymentMethod || "cash")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
  const reference = expense.transactionId || expense.chequeNumber || "-";
  const notes = expense.notes || "";
  const paidByName = expense.paidBy?.name || "Abeer Motion";

  const W = 515;
  const L = 40;

  // Title
  doc
    .fontSize(16)
    .font("Helvetica-Bold")
    .text("PAYOUT VOUCHER", L, 40, { align: "center", width: W });
  doc.moveDown(0.3);
  doc
    .fontSize(9)
    .font("Helvetica")
    .fillColor("#555555")
    .text("Professional Service Payment", L, doc.y, {
      align: "center",
      width: W,
    });
  doc.fillColor("#000000");
  doc.moveDown(0.4);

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
  const afterCompanyY = doc.y;

  // Recipient info (right)
  let cy = topY;
  const labelW = 70;
  function row(label, value) {
    doc
      .font("Helvetica-Bold")
      .fontSize(8)
      .text(label, rightX, cy, { width: labelW });
    doc
      .font("Helvetica")
      .fontSize(8)
      .text(value || "-", rightX + labelW, cy, { width: colW - labelW });
    cy = doc.y;
  }
  row("Pay To:", recipientName);
  row("Address:", recipientAddress);
  row("Contact:", recipientPhone);
  row("Email:", recipientEmail);
  row("Voucher No:", voucherNumber);
  row("Date:", expenseDate);

  const dividerY = Math.max(afterCompanyY, cy) + 8;
  doc
    .moveTo(L, dividerY)
    .lineTo(L + W, dividerY)
    .lineWidth(0.8)
    .stroke();

  // Payout details
  const tableY = dividerY + 10;
  doc
    .font("Helvetica-Bold")
    .fontSize(9)
    .text("PAYOUT DETAILS", L, tableY, { width: W, align: "center" });
  doc
    .moveTo(L, tableY + 16)
    .lineTo(L + W, tableY + 16)
    .lineWidth(0.5)
    .stroke();

  let rowY = tableY + 22;
  const rowH = 18;
  const valX = L + 200;

  function detailRow(label, value, bold = false) {
    doc
      .font(bold ? "Helvetica-Bold" : "Helvetica")
      .fontSize(8)
      .text(label, L, rowY, { width: 195 });
    doc
      .font(bold ? "Helvetica-Bold" : "Helvetica")
      .fontSize(8)
      .text(value || "-", valX, rowY, { width: W - 200 });
    doc
      .moveTo(L, rowY + rowH - 2)
      .lineTo(L + W, rowY + rowH - 2)
      .lineWidth(0.2)
      .strokeColor("#dddddd")
      .stroke();
    doc.strokeColor("#000000");
    rowY += rowH;
  }

  detailRow("Purpose / Service", purpose);
  detailRow("Amount Paid", formatAmount(amount), true);
  detailRow("Payment Method", method);
  if (reference !== "-") detailRow("Reference / Transaction ID", reference);
  detailRow("Paid By", paidByName);
  if (notes) detailRow("Notes", notes);

  rowY += 6;
  doc
    .moveTo(L, rowY)
    .lineTo(L + W, rowY)
    .lineWidth(0.8)
    .stroke();

  // Amount in words (simple)
  rowY += 8;
  doc
    .font("Helvetica-Bold")
    .fontSize(8)
    .text(`Amount: ${formatAmount(amount)}`, L, rowY, { width: W / 2 });

  rowY += 30;
  doc
    .moveTo(L, rowY)
    .lineTo(L + W, rowY)
    .lineWidth(0.8)
    .stroke();
  rowY += 8;

  // Signatures
  const sigW = W / 3 - 10;
  doc
    .font("Helvetica-Bold")
    .fontSize(8)
    .text("Recipient Signature", L, rowY, { width: sigW, align: "center" })
    .text("Paid By", L + sigW + 10, rowY, { width: sigW, align: "center" })
    .text("Authorized Signatory", L + 2 * (sigW + 10), rowY, {
      width: sigW,
      align: "center",
    });

  rowY += 20;
  doc
    .font("Helvetica")
    .fontSize(7)
    .fillColor("#555555")
    .text("This is a computer-generated payout voucher.", L, rowY, {
      width: W,
      align: "center",
    });
}

function generateExpensePdf(expense, res) {
  const doc = new PDFDocument({ margin: 40, size: "A4", bufferPages: true });
  const voucherNumber =
    expense.voucherNumber || String(expense._id).slice(-8).toUpperCase();
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `inline; filename="Payout-${voucherNumber}.pdf"`,
  );
  doc.pipe(res);
  _fillExpensePdfContent(doc, expense);
  doc.end();
}

async function generateExpensePdfBuffer(expense) {
  const custom = await customReceiptBuffer("receipt-expense", expense);
  if (custom) return custom;

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: "A4", bufferPages: true });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    _fillExpensePdfContent(doc, expense);
    doc.end();
  });
}

module.exports = { generateExpensePdf, generateExpensePdfBuffer };

const PDFDocument = require("pdfkit");

const COMPANY = {
  name: "Abeer Motion Picture Pvt. Ltd.",
  address: "DRB MALL, Mothijheel, Muzaffarpur,\nBihar-842001, INDIA",
  mobile: "+91 9835654377  +91 9939392175",
  email: "reportabeermotionpicture@gmail.com",
};

function formatDate(d) {
  if (!d) return "-";
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return "-";
  return `${String(dt.getDate()).padStart(2, "0")}.${String(dt.getMonth() + 1).padStart(2, "0")}.${dt.getFullYear()}`;
}

function formatAmount(n) {
  return `₹ ${Number(n || 0).toLocaleString("en-IN")}`;
}

function _fillSalarySlip(doc, salary, type = "salary") {
  const staff = salary.staff || {};
  const staffName = staff.name || "N/A";
  const staffPhone = staff.phone || staff.whatsapp || "-";
  const period = salary.period || "-";
  const paymentDate = formatDate(salary.paymentDate || salary.createdAt);
  const method = (salary.paymentMethod || "bank_transfer")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
  const txnId =
    salary.transactionId ||
    salary.chequeNumber ||
    salary.paymentReference ||
    "-";
  const notes = salary.notes || "";

  const isAdvance = type === "advance";
  const docTitle = isAdvance
    ? "SALARY ADVANCE / RETURN VOUCHER"
    : "SALARY SLIP";

  const W = 515;
  const L = 40;

  doc
    .fontSize(15)
    .font("Helvetica-Bold")
    .text(docTitle, L, 40, { align: "center", width: W });
  doc.moveDown(0.3);
  doc
    .fontSize(9)
    .font("Helvetica")
    .fillColor("#555")
    .text(COMPANY.name, L, doc.y, { align: "center", width: W });
  doc.fillColor("#000");
  doc.moveDown(0.4);

  doc
    .moveTo(L, doc.y)
    .lineTo(L + W, doc.y)
    .lineWidth(0.8)
    .stroke();
  const topY = doc.y + 8;

  // Staff info box
  const boxW = W / 2 - 5;
  const rightX = L + W / 2 + 5;
  let ly = topY;
  let ry = topY;

  function lRow(label, value) {
    doc.font("Helvetica-Bold").fontSize(8).text(label, L, ly, { width: 70 });
    doc
      .font("Helvetica")
      .fontSize(8)
      .text(value || "-", L + 72, ly, { width: boxW - 72 });
    ly = doc.y;
  }
  function rRow(label, value) {
    doc
      .font("Helvetica-Bold")
      .fontSize(8)
      .text(label, rightX, ry, { width: 70 });
    doc
      .font("Helvetica")
      .fontSize(8)
      .text(value || "-", rightX + 72, ry, { width: boxW - 72 });
    ry = doc.y;
  }

  lRow("Staff Name:", staffName);
  lRow("Contact:", staffPhone);
  lRow("Period:", period);

  rRow("Payment Date:", paymentDate);
  rRow("Payment Method:", method);
  rRow("Transaction ID:", txnId);

  const divY = Math.max(ly, ry) + 10;
  doc
    .moveTo(L, divY)
    .lineTo(L + W, divY)
    .lineWidth(0.8)
    .stroke();

  // Details table
  const tableY = divY + 10;
  const col1 = 220;
  const col2 = W - col1;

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
      .text(label, L, rowY, { width: col1 });
    doc
      .font(bold ? "Helvetica-Bold" : "Helvetica")
      .fontSize(8)
      .text(value || "-", L + col1, rowY, { width: col2 });
    doc
      .moveTo(L, rowY + rowH - 2)
      .lineTo(L + W, rowY + rowH - 2)
      .lineWidth(0.2)
      .strokeColor("#ddd")
      .stroke();
    doc.strokeColor("#000");
    rowY += rowH;
  }

  if (!isAdvance) {
    const comp = salary.computation || {};
    detailRow("Net Salary", formatAmount(salary.netSalary), true);
    if (comp.baseSalary)
      detailRow("Base Salary", formatAmount(comp.baseSalary));
    if (comp.bonus) detailRow("Bonus", formatAmount(comp.bonus));
    if (comp.penalty)
      detailRow("Penalty / Deduction", formatAmount(comp.penalty));
    if (salary.advanceSchedule?.monthly)
      detailRow(
        "Advance Deduction (Monthly)",
        formatAmount(salary.advanceSchedule.monthly),
      );
  } else {
    const advAmt = salary.advance?.amount || salary.netSalary || 0;
    const advType = salary.advance?.type || "advance";
    detailRow("Amount", formatAmount(advAmt), true);
    detailRow(
      "Type",
      advType === "return"
        ? "Salary Return"
        : advType === "settle"
          ? "Settlement"
          : "Advance Given",
    );
  }

  if (notes) {
    rowY += 4;
    doc
      .font("Helvetica")
      .fontSize(7.5)
      .fillColor("#555")
      .text(`Notes: ${notes}`, L, rowY, { width: W });
    doc.fillColor("#000");
    rowY += 14;
  }

  rowY += 6;
  doc
    .moveTo(L, rowY)
    .lineTo(L + W, rowY)
    .lineWidth(0.8)
    .stroke();
  rowY += 10;

  const sigW = (W - 20) / 2;
  doc
    .font("Helvetica-Bold")
    .fontSize(8)
    .text("Staff Signature", L, rowY, { width: sigW, align: "center" })
    .text("Authorized Signatory", L + sigW + 20, rowY, {
      width: sigW,
      align: "center",
    });

  rowY += 20;
  doc
    .font("Helvetica")
    .fontSize(7)
    .fillColor("#555")
    .text(
      "Computer-generated document — no physical signature required.",
      L,
      rowY,
      { width: W, align: "center" },
    );
}

function generateSalaryPdf(salary, res, type = "salary") {
  const doc = new PDFDocument({ margin: 40, size: "A4", bufferPages: true });
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `inline; filename="Salary-Slip-${salary._id}.pdf"`,
  );
  doc.pipe(res);
  _fillSalarySlip(doc, salary, type);
  doc.end();
}

function generateSalaryPdfBuffer(salary, type = "salary") {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: "A4", bufferPages: true });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    _fillSalarySlip(doc, salary, type);
    doc.end();
  });
}

module.exports = { generateSalaryPdf, generateSalaryPdfBuffer };

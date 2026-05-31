const PDFDocument = require("pdfkit");

const COMPANY = {
  name: "Abeer Motion Picture Pvt. Ltd.",
  address: "DRB MALL, Mothijheel, Muzaffarpur, Bihar-842001",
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

/**
 * @param {object} opts
 * @param {object} opts.client  - { name, phone, email, address }
 * @param {Array}  opts.bookings - [{ bookingNumber, eventDate, totalAmount, remainingAmount, status }]
 * @param {number} opts.totalOutstanding
 */
function _fillDuesStatement(doc, { client, bookings, totalOutstanding }) {
  const clientName = client?.name || "N/A";
  const W = 515;
  const L = 40;
  const generatedDate = formatDate(new Date());

  doc
    .fontSize(15)
    .font("Helvetica-Bold")
    .text("DUES STATEMENT", L, 40, { align: "center", width: W });
  doc.moveDown(0.3);
  doc
    .fontSize(9)
    .font("Helvetica")
    .fillColor("#555")
    .text(COMPANY.name, L, doc.y, { align: "center", width: W });
  doc.fillColor("#000").moveDown(0.4);

  doc
    .moveTo(L, doc.y)
    .lineTo(L + W, doc.y)
    .lineWidth(0.8)
    .stroke();
  const topY = doc.y + 8;

  const colW = W / 2 - 5;
  const rightX = L + W / 2 + 5;
  let ly = topY;
  let ry = topY;

  function lRow(label, value) {
    doc.font("Helvetica-Bold").fontSize(8).text(label, L, ly, { width: 65 });
    doc
      .font("Helvetica")
      .fontSize(8)
      .text(value || "-", L + 67, ly, { width: colW - 67 });
    ly = doc.y;
  }
  function rRow(label, value) {
    doc
      .font("Helvetica-Bold")
      .fontSize(8)
      .text(label, rightX, ry, { width: 80 });
    doc
      .font("Helvetica")
      .fontSize(8)
      .text(value || "-", rightX + 82, ry, { width: colW - 82 });
    ry = doc.y;
  }

  lRow("Client:", clientName);
  lRow("Contact:", client?.phone || "-");
  lRow("Email:", client?.email || "-");
  rRow("Generated:", generatedDate);
  rRow("Total Dues:", formatAmount(totalOutstanding));

  const divY = Math.max(ly, ry) + 10;
  doc
    .moveTo(L, divY)
    .lineTo(L + W, divY)
    .lineWidth(0.8)
    .stroke();

  // Table header
  const tableY = divY + 10;
  const cols = { bn: 120, event: 90, total: 80, paid: 80, due: 80, status: 65 };
  let x = L;

  doc.font("Helvetica-Bold").fontSize(7.5);
  doc.text("Invoice No.", x, tableY, { width: cols.bn });
  x += cols.bn;
  doc.text("Event Date", x, tableY, { width: cols.event });
  x += cols.event;
  doc.text("Total", x, tableY, { width: cols.total, align: "right" });
  x += cols.total;
  doc.text("Paid", x, tableY, { width: cols.paid, align: "right" });
  x += cols.paid;
  doc.text("Outstanding", x, tableY, { width: cols.due, align: "right" });
  x += cols.due;
  doc.text("Status", x, tableY, { width: cols.status, align: "center" });

  doc
    .moveTo(L, tableY + 14)
    .lineTo(L + W, tableY + 14)
    .lineWidth(0.5)
    .stroke();

  let rowY = tableY + 18;
  const rowH = 16;

  for (const b of bookings) {
    const paid = (b.totalAmount || 0) - (b.remainingAmount || 0);
    x = L;
    doc.font("Helvetica").fontSize(7.5);
    doc.text(b.bookingNumber || "-", x, rowY, { width: cols.bn });
    x += cols.bn;
    doc.text(formatDate(b.eventDate), x, rowY, { width: cols.event });
    x += cols.event;
    doc.text(formatAmount(b.totalAmount), x, rowY, {
      width: cols.total,
      align: "right",
    });
    x += cols.total;
    doc.text(formatAmount(paid), x, rowY, { width: cols.paid, align: "right" });
    x += cols.paid;
    doc
      .font("Helvetica-Bold")
      .text(formatAmount(b.remainingAmount), x, rowY, {
        width: cols.due,
        align: "right",
      });
    x += cols.due;
    doc
      .font("Helvetica")
      .fontSize(7)
      .text(b.status || "-", x, rowY, { width: cols.status, align: "center" });
    doc
      .moveTo(L, rowY + rowH - 2)
      .lineTo(L + W, rowY + rowH - 2)
      .lineWidth(0.2)
      .strokeColor("#ddd")
      .stroke();
    doc.strokeColor("#000");
    rowY += rowH;
  }

  rowY += 4;
  doc
    .moveTo(L, rowY)
    .lineTo(L + W, rowY)
    .lineWidth(0.8)
    .stroke();
  rowY += 8;
  doc
    .font("Helvetica-Bold")
    .fontSize(9)
    .text("Total Outstanding Amount:", L, rowY, {
      width: cols.bn + cols.event + cols.total + cols.paid,
    })
    .text(
      formatAmount(totalOutstanding),
      L + cols.bn + cols.event + cols.total + cols.paid,
      rowY,
      { width: cols.due + cols.status, align: "right" },
    );

  rowY += 20;
  doc
    .font("Helvetica")
    .fontSize(7)
    .fillColor("#555")
    .text(
      "Please clear outstanding dues at the earliest. Contact us for any queries.",
      L,
      rowY,
      { width: W, align: "center" },
    );
  doc.text(`${COMPANY.mobile}  |  ${COMPANY.email}`, L, doc.y, {
    width: W,
    align: "center",
  });
}

function generateDuesStatementPdfBuffer({
  client,
  bookings,
  totalOutstanding,
}) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: "A4", bufferPages: true });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    _fillDuesStatement(doc, { client, bookings, totalOutstanding });
    doc.end();
  });
}

module.exports = { generateDuesStatementPdfBuffer };

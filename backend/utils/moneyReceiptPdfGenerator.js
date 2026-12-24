const path = require("path");
const fs = require("fs");
const { PDFDocument, StandardFonts, rgb } = require("pdf-lib");
const fontkit = require("@pdf-lib/fontkit");
const QRCode = require("qrcode");
const { customReceiptBuffer } = require("./customReceipt");

const TEMPLATE_PATH = path.join(
  __dirname,
  "../../frontend/src/images/moneyreciept.pdf",
);
const FONT_PATH = path.join(
  __dirname,
  "../../frontend/src/assets/fonts/ShareTechMono-Regular.ttf",
);

const POSITIONS = {
  receiptNo: { x: 86, y: 88 },
  receiptDate: { x: 160, y: 11.5 },
  clientName: { x: 20, y: 24 },
  clientAddress: { x: 24, y: 31.5 },
  clientPhone: { x: 147, y: 24 },
  amount: { x: 158, y: 40 },
  method: { x: 36, y: 47 },
  reference: { x: 90.5, y: 47 },
  descriptionStart: { x: 165, y: 47 },
  extraRow: { x: 12, y: 55 },
  amountWords: { x: 40, y: 39.5 },
  notes: { x: 21, y: 63 },
  qrCode: { x: 10, y: 67, size: 23 },
};

const mmToPt = (mm) => mm * 2.83464567;
const yTopToBottom = (pageHeight, yMmFromTop) =>
  pageHeight - mmToPt(yMmFromTop);

function formatIndianCurrency(num) {
  return new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

function formatDateChequeStyle(dateStr) {
  if (!dateStr) return "-";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return "-";
  return (
    String(d.getDate()).padStart(2, "0") +
    String(d.getMonth() + 1).padStart(2, "0") +
    String(d.getFullYear())
  );
}

function formatClientAddress(value) {
  if (!value) return "-";
  if (typeof value === "string") return value.trim() || "-";
  const parts = Object.values(value)
    .map((v) => String(v || "").trim())
    .filter(Boolean);
  return parts.length ? parts.join(", ") : "-";
}

function getPaymentMethodDisplay(method) {
  const map = {
    cash: "Cash",
    card: "Card",
    upi: "UPI",
    bank_transfer: "Bank Transfer",
    cheque: "Cheque",
  };
  return map[String(method || "").toLowerCase()] || method || "-";
}

function resolveAllocationBookingLabel(allocation) {
  const b = allocation?.booking;
  if (!b) return "";
  if (typeof b === "string") return b;
  return String(b.bookingNumber || b.title || "").trim();
}

function convertAmountToWords(amount) {
  const ones = [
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
  ];
  const teens = [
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
  const tens = [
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

  if (amount === 0) return "Zero Rupees only";
  if (amount < 0) return "Minus " + convertAmountToWords(-amount);

  function convertHundreds(num) {
    let result = "";
    const h = Math.floor(num / 100);
    const rem = num % 100;
    if (h > 0) {
      result += ones[h] + " Hundred";
      if (rem > 0) result += " ";
    }
    if (rem >= 20) {
      result += tens[Math.floor(rem / 10)];
      if (rem % 10 > 0) result += " " + ones[rem % 10];
    } else if (rem >= 10) {
      result += teens[rem - 10];
    } else if (rem > 0) {
      result += ones[rem];
    }
    return result;
  }

  const crores = Math.floor(amount / 10000000);
  const lakhs = Math.floor((amount % 10000000) / 100000);
  const thousands = Math.floor((amount % 100000) / 1000);
  const hundreds = Math.floor(amount % 1000);
  let result = "";
  if (crores > 0) result += convertHundreds(crores) + " Crore ";
  if (lakhs > 0) result += convertHundreds(lakhs) + " Lakh ";
  if (thousands > 0) result += convertHundreds(thousands) + " Thousand ";
  if (hundreds > 0) result += convertHundreds(hundreds);
  return result.trim() + " Rupees only";
}

function drawText(page, font, pageHeight, text, point, opts = {}) {
  const value = String(text || "-").trim() || "-";
  const size = opts.size ?? 10;
  const x = mmToPt(point.x);
  const y = yTopToBottom(pageHeight, point.y);
  const maxWidthPt = opts.maxWidthMm ? mmToPt(opts.maxWidthMm) : undefined;

  let lines = [value];
  if (maxWidthPt) {
    lines = [];
    const words = value.split(/\s+/);
    let current = "";
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= maxWidthPt) {
        current = next;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }

  const lineHeight = size + 1.5;
  lines.forEach((line, index) => {
    page.drawText(line, {
      x,
      y: y - index * lineHeight,
      size,
      font,
      color: rgb(0, 0, 0),
    });
  });
}

function drawSpacedText(page, font, pageHeight, text, point, opts = {}) {
  const size = opts.size ?? 8;
  const gapPt = mmToPt(opts.gapMm ?? 4.2);
  const startX = mmToPt(point.x);
  const y = yTopToBottom(pageHeight, point.y);
  [...String(text || "")].forEach((ch, i) => {
    page.drawText(ch, {
      x: startX + i * gapPt,
      y,
      size,
      font,
      color: rgb(0, 0, 0),
    });
  });
}

async function generateMoneyReceiptPdfBuffer(payment, options = {}) {
  const custom = await customReceiptBuffer("receipt-payment", payment);
  if (custom) return custom;

  const templateBytes = fs.readFileSync(TEMPLATE_PATH);
  const fontBytes = fs.readFileSync(FONT_PATH);

  const doc = await PDFDocument.load(templateBytes);
  doc.registerFontkit(fontkit);

  const shareTechFont = await doc.embedFont(fontBytes);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.getPage(0);
  const pageHeight = page.getHeight();

  const amount = Number(payment.amount || 0);
  const client = payment.client;
  const clientName =
    typeof client === "object" ? client.name || client.displayName || "-" : "-";
  const clientAddress =
    typeof client === "object" ? formatClientAddress(client.address) : "-";
  const clientPhone = typeof client === "object" ? client.phone || "-" : "-";
  const referenceValue =
    payment.transactionId || payment.reference || payment.chequeNumber || "-";
  const receiptNo =
    payment.receiptNumber ||
    (payment._id ? String(payment._id).slice(-8).toUpperCase() : "-");

  drawText(page, shareTechFont, pageHeight, receiptNo, POSITIONS.receiptNo, {
    size: 10,
  });
  drawSpacedText(
    page,
    fontRegular,
    pageHeight,
    formatDateChequeStyle(payment.date),
    POSITIONS.receiptDate,
    { size: 9, gapMm: 4.2 },
  );
  drawText(
    page,
    fontRegular,
    pageHeight,
    ` ${clientName}`,
    POSITIONS.clientName,
    {
      size: 9,
      maxWidthMm: 120,
    },
  );
  drawText(
    page,
    fontRegular,
    pageHeight,
    ` ${clientAddress}`,
    POSITIONS.clientAddress,
    { size: 8, maxWidthMm: 115 },
  );
  drawText(
    page,
    fontRegular,
    pageHeight,
    ` ${clientPhone}`,
    POSITIONS.clientPhone,
    { size: 9 },
  );

  const amountInWords = convertAmountToWords(amount);
  drawText(
    page,
    fontRegular,
    pageHeight,
    amountInWords,
    POSITIONS.amountWords,
    { size: 8 },
  );

  const formattedAmount = `${formatIndianCurrency(amount)}/-`;
  drawText(page, shareTechFont, pageHeight, formattedAmount, POSITIONS.amount, {
    size: 12,
  });

  drawText(
    page,
    fontRegular,
    pageHeight,
    getPaymentMethodDisplay(payment.method),
    POSITIONS.method,
    { size: 9 },
  );
  drawText(page, fontRegular, pageHeight, referenceValue, POSITIONS.reference, {
    size: 9,
  });

  const allocations = payment.allocations || [];
  if (allocations.length > 0) {
    const firstLabel = resolveAllocationBookingLabel(allocations[0]);
    drawText(
      page,
      fontRegular,
      pageHeight,
      firstLabel,
      POSITIONS.descriptionStart,
      { size: 9, maxWidthMm: 40 },
    );
    if (allocations.length > 1) {
      const others = allocations
        .slice(1)
        .map((a) => resolveAllocationBookingLabel(a))
        .filter(Boolean)
        .join(", ");
      if (others) {
        drawText(
          page,
          fontRegular,
          pageHeight,
          ` ${others}`,
          POSITIONS.extraRow,
          { size: 8, maxWidthMm: 180 },
        );
      }
    }
  } else if (payment.booking) {
    const singleLabel =
      typeof payment.booking === "string"
        ? payment.booking
        : payment.booking.bookingNumber || payment.booking.title;
    drawText(
      page,
      fontRegular,
      pageHeight,
      String(singleLabel || "-"),
      POSITIONS.descriptionStart,
      { size: 9 },
    );
  }

  drawText(
    page,
    fontRegular,
    pageHeight,
    String(payment.notes || ""),
    POSITIONS.notes,
    { size: 9, maxWidthMm: 120 },
  );

  // QR code
  const qrUrl = options.qrPublicUrl;
  if (qrUrl) {
    try {
      const qrDataUrl = await QRCode.toDataURL(qrUrl, {
        width: 800,
        margin: 4,
        errorCorrectionLevel: "L",
        color: { dark: "#000000", light: "#FFFFFF" },
      });
      const base64 = qrDataUrl.split(",")[1];
      const qrBytes = Buffer.from(base64, "base64");
      const qrImage = await doc.embedPng(qrBytes);
      const qrPos = options.qrPositionMm || POSITIONS.qrCode;
      const sizeMm = Number(qrPos.size || POSITIONS.qrCode.size || 20);
      const sizePt = mmToPt(sizeMm);
      page.drawImage(qrImage, {
        x: mmToPt(qrPos.x),
        y: yTopToBottom(pageHeight, qrPos.y) - sizePt,
        width: sizePt,
        height: sizePt,
      });
    } catch (qrErr) {
      console.error("[MoneyReceipt] QR embed failed:", qrErr.message);
    }
  }

  const bytes = await doc.save();
  return Buffer.from(bytes);
}

module.exports = { generateMoneyReceiptPdfBuffer };

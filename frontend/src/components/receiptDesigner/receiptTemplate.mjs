// Fills an uploaded PDF template with receipt values. Shared by the browser and
// by the backend (WhatsApp PDFs), so both always print the same receipt. The PDF
// libraries are passed in because each side has its own copy of them.
//
// Field positions are in points from the top-left corner of the page as seen.

const MM = 72 / 25.4;
const LINE = 1.2; // line height, relative to the text size
const ASCENT = 0.85; // first baseline below the top of the box
const MIN_SIZE = 5;

/** What can be printed on each receipt, with sample values for the editor. */
export const VALUES = {
  "receipt-payment": [
    ["receiptNumber", "Receipt no.", "MR/AMP/2026-2027/0042"],
    ["date", "Date", "24/12/2026"],
    ["dateBoxes", "Date (one digit per box)", "24122026"],
    ["clientName", "Client name", "Rahul Kumar"],
    ["clientPhone", "Client phone", "9876543210"],
    ["clientAddress", "Client address", "Mothijheel, Muzaffarpur, Bihar, 842001"],
    ["amount", "Amount", "25,000.00/-"],
    ["amountWords", "Amount in words", "Twenty Five Thousand Rupees only"],
    ["method", "Payment method", "UPI"],
    ["reference", "Transaction / cheque no.", "TXN123456789"],
    ["booking", "Invoice no.", "INV-0042"],
    ["otherBookings", "Other invoice nos.", "INV-0043, INV-0044"],
    ["branch", "Branch", "Muzaffarpur"],
    ["notes", "Notes", "Advance for wedding shoot"],
    ["qr", "QR code", ""],
  ],
  "receipt-expense": [
    ["voucherNumber", "Voucher no.", "PV/AMP/2026-2027/0042"],
    ["date", "Date", "24/12/2026"],
    ["dateBoxes", "Date (one digit per box)", "24122026"],
    ["purpose", "Purpose", "Equipment rent"],
    ["clientName", "Paid to", "Rahul Kumar"],
    ["clientPhone", "Phone", "9876543210"],
    ["amount", "Amount", "25,000.00/-"],
    ["amountWords", "Amount in words", "Twenty Five Thousand Rupees only"],
    ["method", "Payment method", "UPI"],
    ["reference", "Transaction / cheque no.", "TXN123456789"],
    ["branch", "Branch", "Muzaffarpur"],
    ["paidBy", "Paid by", "Amit Singh"],
    ["notes", "Notes", "Camera and lights for two days"],
  ],
  "receipt-salary": [
    ["date", "Date", "24/12/2026"],
    ["dateBoxes", "Date (one digit per box)", "24122026"],
    ["name", "Crew name", "Rahul Kumar"],
    ["employeeId", "Employee ID", "EMP-0042"],
    ["phone", "Phone", "9876543210"],
    ["department", "Department", "Production"],
    ["designation", "Designation", "Photographer"],
    ["salaryType", "Salary type", "Monthly"],
    ["amount", "Amount", "25,000.00/-"],
    ["amountWords", "Amount in words", "Twenty Five Thousand Rupees only"],
    ["method", "Payment method", "UPI"],
    ["transactionId", "Transaction / cheque no.", "TXN123456789"],
    ["totalEarned", "Total earned", "1,50,000.00"],
    ["totalPaid", "Total paid", "1,25,000.00"],
    ["totalPending", "Total pending", "25,000.00"],
    ["advanceTaken", "Advance taken", "20,000.00"],
    ["advanceRepaid", "Advance repaid", "15,000.00"],
    ["advanceBalance", "Advance balance", "5,000.00"],
    ["netBalance", "Net balance", "20,000.00"],
    ["notes", "Notes", "Salary for December"],
  ],
};

// [value, x mm, baseline mm, width mm, text size, lines, font]
const DEFAULTS = {
  "receipt-payment": [
    ["receiptNumber", 86, 88, 60, 10, 1, "mono"],
    ["dateBoxes", 158.8, 11.5, 33.6, 9],
    ["clientName", 21, 24, 100, 9],
    ["clientPhone", 148, 24, 50, 9],
    ["clientAddress", 25, 31.5, 170, 8],
    ["amountWords", 40, 39.5, 102, 8],
    ["amount", 158, 40, 32, 12, 1, "mono"],
    ["method", 36, 47, 34, 9],
    ["reference", 90.5, 47, 48, 9],
    ["booking", 165, 47, 36, 9],
    ["otherBookings", 12, 55, 180, 8],
    ["notes", 21, 63, 120, 9],
  ],
  "receipt-expense": [
    ["dateBoxes", 158.56, 11.6, 33.9, 9],
    ["purpose", 24, 23.9, 105, 9],
    ["branch", 146, 23.9, 52, 9],
    ["clientName", 21, 31.7, 115, 9],
    ["clientPhone", 152.5, 31.7, 48, 9],
    ["amountWords", 41, 39.5, 102, 8],
    ["amount", 158, 40.4, 29.5, 12, 1, "mono"],
    ["method", 37.5, 47.2, 38, 9],
    ["reference", 95.5, 47.2, 105, 9],
    ["notes", 19.5, 55, 150, 8, 3],
    ["voucherNumber", 86, 88, 60, 10, 1, "mono"],
  ],
  "receipt-salary": [
    ["dateBoxes", 158.56, 11.6, 33.9, 9],
    ["name", 21, 23.9, 85, 9],
    ["employeeId", 128, 23.9, 25, 9],
    ["phone", 171.5, 23.9, 30, 9],
    ["department", 31, 31.7, 33, 9],
    ["designation", 87, 31.7, 35, 9],
    ["salaryType", 144, 31.7, 56, 9],
    ["amountWords", 41, 39.5, 100, 8],
    ["amount", 157, 40.4, 28, 12, 1, "mono"],
    ["method", 37.5, 47.2, 28, 9],
    ["transactionId", 90.3, 47.2, 46, 9],
    ["totalEarned", 167, 47.2, 34, 8],
    ["totalPaid", 38.5, 55, 27, 8],
    ["totalPending", 100.5, 55, 37, 8],
    ["advanceTaken", 172, 55, 30, 8],
    ["advanceRepaid", 45.3, 62.8, 20, 8],
    ["advanceBalance", 103.4, 62.8, 33, 8],
    ["netBalance", 159, 62.8, 42, 8],
    ["notes", 19.5, 70.6, 98, 8],
  ],
};

/** The original template's layout: the starting point of the editor. */
export function defaultFields(type) {
  const fields = DEFAULTS[type].map(([key, x, baseline, w, size, lines = 1, font = "sans"]) => ({
    id: key, key, size, font, color: "#000000", align: "left",
    x: x * MM, y: baseline * MM - size * ASCENT, w: w * MM, h: size * LINE * lines,
  }));
  if (type === "receipt-payment")
    fields.push({ id: "qr", key: "qr", x: 10 * MM, y: 67 * MM, w: 23 * MM, h: 23 * MM, size: 10, font: "sans", color: "#000000", align: "left" });
  return fields;
}

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
function words(n) {
  if (n < 20) return ONES[n];
  if (n < 100) return `${TENS[Math.floor(n / 10)]} ${ONES[n % 10]}`.trim();
  for (const [unit, name] of [[1e7, "Crore"], [1e5, "Lakh"], [1e3, "Thousand"], [100, "Hundred"]])
    if (n >= unit) return `${words(Math.floor(n / unit))} ${name} ${words(n % unit)}`.trim();
  return "";
}
export function amountInWords(amount) {
  const paise = Math.round(Math.abs(amount) * 100);
  const rupees = Math.floor(paise / 100), rest = paise % 100;
  return `${amount < 0 ? "Minus " : ""}${words(rupees) || "Zero"} Rupees${rest ? ` and ${words(rest)} Paise` : ""} only`;
}

const METHODS = { cash: "Cash", card: "Card", upi: "UPI", bank_transfer: "Bank Transfer", cheque: "Cheque" };
const nameOf = (o) => (o && typeof o === "object" ? o.name || o.displayName || o.code || "" : "");
const bookingNo = (b) => (typeof b === "string" ? b : b?.bookingNumber || b?.title || "");

const money = (n) =>
  new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n) || 0);

/** Turns a payment, daily expense or salary voucher into the text for every field. */
export function receiptValues(type, record) {
  const amount = Number(record.amount || 0);
  const client = record.client && typeof record.client === "object" ? record.client : {};
  const day = record.date ? new Date(record.date) : null;
  // Always the Indian date, also on a server running in UTC.
  const date = day && !Number.isNaN(day.getTime())
    ? new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", day: "2-digit", month: "2-digit", year: "numeric" }).format(day)
    : "";
  if (type === "receipt-salary") {
    const values = { date, dateBoxes: date.replace(/\D/g, "") };
    for (const key of ["name", "employeeId", "phone", "department", "designation", "salaryType", "transactionId", "notes"])
      values[key] = record[key] || "";
    for (const key of ["totalEarned", "totalPaid", "totalPending", "advanceTaken", "advanceRepaid", "advanceBalance", "netBalance"])
      values[key] = record[key] == null ? "" : money(record[key]);
    return {
      ...values, amount: `${money(amount)}/-`, amountWords: amountInWords(amount),
      method: METHODS[String(record.method || "").toLowerCase()] || record.method || "",
    };
  }
  const address = client.address;
  const bookings = [record.booking, ...(record.bookings || []), ...(record.allocations || []).map((a) => a?.booking)].filter(Boolean);
  const allocated = (record.allocations || []).map((a) => bookingNo(a?.booking)).filter(Boolean);
  const numbers = [...new Set(allocated.length ? allocated : [bookingNo(record.booking)].filter(Boolean))];
  const shortId = record._id ? String(record._id).slice(-8).toUpperCase() : "";
  const method = record.method || record.paymentMethod || (type === "receipt-expense" ? "cash" : "");
  return {
    receiptNumber: record.receiptNumber || shortId,
    voucherNumber: record.voucherNumber || shortId,
    date,
    dateBoxes: date.replace(/\D/g, ""),
    clientName: nameOf(client),
    clientPhone: client.phone || "",
    clientAddress: typeof address === "string" ? address
      : [address?.street, address?.city, address?.state, address?.pincode].filter(Boolean).join(", "),
    amount: `${money(amount)}/-`,
    amountWords: amountInWords(amount),
    method: METHODS[String(method).toLowerCase()] || method,
    reference: record.transactionId || record.reference || record.chequeNumber || "",
    booking: numbers[0] || "",
    otherBookings: numbers.slice(1).join(", "),
    branch: bookings.map((b) => nameOf(b.bookingBranch) || nameOf(b.branch)).find(Boolean) || nameOf(record.branch) || nameOf(client.branch),
    purpose: record.purpose || "",
    paidBy: nameOf(record.paidBy),
    notes: record.notes || "",
  };
}

/**
 * Places text inside a field: wraps to the lines that fit, then shrinks, then
 * cuts. `measure(text, size)` returns a width in points.
 * Returns the size and the start of every piece, relative to the page.
 */
export function layoutField(field, text, measure) {
  const value = String(text || "").trim();
  if (!value) return { size: field.size, parts: [] };
  if (field.key === "dateBoxes") {
    const cell = field.w / value.length;
    return {
      size: field.size,
      parts: [...value].map((t, i) => ({
        text: t, x: field.x + cell * (i + 0.5) - measure(t, field.size) / 2, y: field.y + field.size * ASCENT,
      })),
    };
  }
  const wrap = (size) => {
    const lines = [];
    for (const paragraph of value.split(/\r?\n/)) {
      let line = "";
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${word}` : word;
        if (line && measure(next, size) > field.w) { lines.push(line); line = word; }
        else line = next;
      }
      if (line) lines.push(line);
    }
    return lines;
  };
  const room = (size) => Math.max(1, Math.floor(field.h / (size * LINE) + 0.05));
  let size = field.size, lines = wrap(size);
  while (size > MIN_SIZE && (lines.length > room(size) || lines.some((l) => measure(l, size) > field.w + 0.5))) {
    size = Math.max(MIN_SIZE, size - 0.5);
    lines = wrap(size);
  }
  const cut = lines.length > room(size);
  lines = lines.slice(0, room(size)).map((line, i, all) => {
    const more = cut && i === all.length - 1;
    if (!more && measure(line, size) <= field.w + 0.5) return line;
    while (line.length > 1 && measure(`${line}...`, size) > field.w) line = line.slice(0, -1);
    return `${line.trimEnd()}...`;
  });
  return {
    size,
    parts: lines.map((line, i) => {
      const spare = field.w - measure(line, size);
      const shift = field.align === "right" ? spare : field.align === "center" ? spare / 2 : 0;
      return { text: line, x: field.x + shift, y: field.y + size * ASCENT + i * size * LINE };
    }),
  };
}

// Maps "as seen" coordinates (origin bottom-left) to the page's own, so rotated
// or cropped templates print where the editor showed them.
function pageView(page) {
  const { x, y, width: w, height: h } = page.getCropBox();
  const angle = ((page.getRotation().angle % 360) + 360) % 360;
  if (angle === 90) return { height: w, matrix: [0, 1, -1, 0, x + w, y] };
  if (angle === 180) return { height: h, matrix: [-1, 0, 0, -1, x + w, y + h] };
  if (angle === 270) return { height: w, matrix: [0, -1, 1, 0, x, y + h] };
  return { height: h, matrix: [1, 0, 0, 1, x, y] };
}

/**
 * @param lib  { PDFDocument, StandardFonts, rgb, pushGraphicsState, popGraphicsState,
 *               concatTransformationMatrix, fontkit, QRCode }
 */
export async function fillTemplate(lib, { template, monoFont, fields, values, qrUrl }) {
  const doc = await lib.PDFDocument.load(template);
  doc.registerFontkit(lib.fontkit);
  const page = doc.getPage(0);
  const { height, matrix } = pageView(page);

  const fonts = {};
  const fontFor = async (f) => {
    const name = f.font === "mono" ? "mono" : f.font === "bold" ? "bold" : "sans";
    if (!fonts[name]) {
      const font = await doc.embedFont(
        name === "mono" ? monoFont : name === "bold" ? lib.StandardFonts.HelveticaBold : lib.StandardFonts.Helvetica,
      );
      fonts[name] = { font, known: new Set(font.getCharacterSet()) };
    }
    return fonts[name];
  };

  page.pushOperators(lib.pushGraphicsState(), lib.concatTransformationMatrix(...matrix));
  for (const field of fields) {
    if (field.key === "qr") {
      if (!qrUrl) continue;
      const png = await lib.QRCode.toDataURL(qrUrl, {
        width: 800, margin: 4, errorCorrectionLevel: "L", color: { dark: "#000000", light: "#FFFFFF" },
      });
      page.drawImage(await doc.embedPng(png), { x: field.x, y: height - field.y - field.h, width: field.w, height: field.h });
      continue;
    }
    const { font, known } = await fontFor(field);
    // A character the font lacks (rupee sign, Hindi) must not stop the receipt.
    const text = [...String((field.key === "text" ? field.text : values[field.key]) || "").replace(/₹\s*/g, "Rs. ")]
      .map((c) => (/\s/.test(c) || known.has(c.codePointAt(0)) ? c : "?")).join("");
    const { size, parts } = layoutField(field, text, (t, s) => font.widthOfTextAtSize(t, s));
    const n = parseInt(String(field.color || "#000000").slice(1), 16) || 0;
    const color = lib.rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
    for (const part of parts) page.drawText(part.text, { x: part.x, y: height - part.y, size, font, color });
  }
  page.pushOperators(lib.popGraphicsState());
  return doc.save();
}

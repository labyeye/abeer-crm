import { assetBytes } from "../../utils/assetBytes";
import { PDFDocument, PDFPage, PDFFont, StandardFonts, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import QRCode from "qrcode";
import paymentVoucherTemplateUrl from "../../images/paymentVoucher.pdf?url";
import { buildCustomReceipt } from "../receiptDesigner/customReceipt";
import customFont from "../../assets/fonts/ShareTechMono-Regular.ttf";

type TextAlign = "left" | "center" | "right";

interface Point {
  x: number;
  y: number;
  align?: TextAlign;
}

interface PaymentData {
  _id?: string;
  receiptNumber?: string;
  voucherNo?: string;
  date?: string;
  amount?: number;
  method?: string;
  notes?: string;
  transactionId?: string;
  reference?: string;
  chequeNumber?: string;
  client?:
    | {
        name?: string;
        displayName?: string;
        phone?: string;
        email?: string;
        address?: string | Record<string, any>;
      }
    | string;
  booking?:
    | {
        bookingNumber?: string;
        title?: string;
      }
    | string;
  bookings?: any[];
  purpose?: string;
  branch?: { name?: string; code?: string } | string;
  allocations?: Array<{
    booking?: any;
    amount?: number;
  }>;
}

interface QrPositionMm {
  x: number;
  y: number;
  size?: number;
}

interface ReceiptPdfOptions {
  qrPublicUrl?: string;
  qrPositionMm?: QrPositionMm;
}

const CLEAN_QR_OPTIONS = {
  width: 800,
  margin: 4,
  errorCorrectionLevel: "L" as const,
  color: {
    dark: "#000000",
    light: "#FFFFFF",
  },
};

export const DEFAULT_RECEIPT_QR_POSITION_MM: QrPositionMm = {
  x: 12,
  y: 70,
  size: 19,
};

// All values in mm from the TOP-LEFT of the 203.2 x 91.4mm "Payment Voucher"
// template. x = where the value starts (just after the printed label),
// y = text baseline (sits on the label's baseline, above the dotted line).
export const POSITIONS = {
  date: { x: 159.8, y: 11.6 }, // 8 boxes: DDMMYYYY, 4.24mm pitch
  purpose: { x: 24, y: 23.9 },
  branch: { x: 146, y: 23.9 },
  clientName: { x: 21, y: 31.7 },
  clientPhone: { x: 152.5, y: 31.7 },
  amountWords: { x: 41, y: 39.5 },
  amount: { x: 158, y: 40.4 }, // inside the orange box, right of the rupee cell
  method: { x: 37.5, y: 47.2 },
  reference: { x: 95.5, y: 47.2 },
  notes: { x: 19.5, y: 55 },
  voucherNo: { x: 86, y: 88 }, // bottom, same spot as receiptNo on the money receipt
  qrCode: DEFAULT_RECEIPT_QR_POSITION_MM,
};

export const mmToPt = (mm: number) => mm * 2.83464567;
export const yTopToBottom = (pageHeight: number, yMmFromTop: number) =>
  pageHeight - mmToPt(yMmFromTop);

export const formatIndianCurrency = (num: number): string => {
  return new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
};

export const drawText = (
  page: PDFPage,
  font: PDFFont,
  pageHeight: number,
  text: string,
  point: Point,
  opts?: {
    size?: number;
    maxWidthMm?: number;
    maxLines?: number;
    /** single line: shrink the font (down to 6pt) so it fits maxWidthMm */
    shrink?: boolean;
  },
) => {
  const value = String(text || "-").trim() || "-";
  let size = opts?.size ?? 10;
  const x = mmToPt(point.x);
  const y = yTopToBottom(pageHeight, point.y);
  const maxWidthPt = opts?.maxWidthMm ? mmToPt(opts.maxWidthMm) : undefined;

  let lines: string[] = [value];
  if (maxWidthPt && opts?.shrink) {
    while (size > 6 && font.widthOfTextAtSize(value, size) > maxWidthPt)
      size -= 0.5;
    let single = value;
    while (
      single.length > 1 &&
      font.widthOfTextAtSize(single, size) > maxWidthPt
    )
      single = single.slice(0, -1);
    lines = [single === value ? value : `${single.trimEnd()}...`];
  } else if (maxWidthPt) {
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
    if (opts?.maxLines && lines.length > opts.maxLines) {
      lines = lines.slice(0, opts.maxLines);
      lines[opts.maxLines - 1] = `${lines[opts.maxLines - 1]}...`;
    }
  }

  const lineHeight = size + 1.5;
  lines.forEach((line, index) => {
    const textWidth = font.widthOfTextAtSize(line, size);
    let drawX = x;
    if (point.align === "center") drawX = x - textWidth / 2;
    if (point.align === "right") drawX = x - textWidth;

    page.drawText(line, {
      x: drawX,
      y: y - index * lineHeight,
      size,
      font,
      color: rgb(0, 0, 0),
    });
  });
};

export const formatDateChequeStyle = (dateStr?: string) => {
  if (!dateStr) return "-";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "-";
  return `${String(d.getDate()).padStart(2, "0")}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getFullYear())}`;
};

export const drawSpacedText = (
  page: PDFPage,
  font: PDFFont,
  pageHeight: number,
  text: string,
  point: Point,
  opts?: { size?: number; gapMm?: number },
) => {
  const size = opts?.size ?? 8;
  const gapPt = mmToPt(opts?.gapMm ?? 9.2);
  const startX = mmToPt(point.x);
  const y = yTopToBottom(pageHeight, point.y);
  [...(text || "")].forEach((ch, i) => {
    page.drawText(ch, {
      x: startX + i * gapPt,
      y,
      size,
      font,
      color: rgb(0, 0, 0),
    });
  });
};

export const getPaymentMethodDisplay = (method?: string) => {
  const map: Record<string, string> = {
    cash: "Cash",
    card: "Card",
    upi: "UPI",
    bank_transfer: "Bank Transfer",
    cheque: "Cheque",
  };
  return map[String(method || "").toLowerCase()] || method || "-";
};

const resolveAllocationBookingLabel = (allocation: any): string => {
  const bookingLike = allocation?.booking;
  if (!bookingLike) return "";
  if (typeof bookingLike === "string") return bookingLike;
  return String(bookingLike.bookingNumber || bookingLike.title || "").trim();
};

export const convertAmountToWords = (amount: number): string => {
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

  if (amount === 0) return "Zero";
  if (amount < 0) return "Minus " + convertAmountToWords(-amount);

  const convertHundreds = (num: number): string => {
    let result = "";
    const hundreds = Math.floor(num / 100);
    const remainder = num % 100;

    if (hundreds > 0) {
      result += ones[hundreds] + " Hundred";
      if (remainder > 0) result += " ";
    }

    if (remainder >= 20) {
      result += tens[Math.floor(remainder / 10)];
      if (remainder % 10 > 0) {
        result += " " + ones[remainder % 10];
      }
    } else if (remainder >= 10) {
      result += teens[remainder - 10];
    } else if (remainder > 0) {
      result += ones[remainder];
    }

    return result;
  };

  let crores = Math.floor(amount / 10000000);
  let lakhs = Math.floor((amount % 10000000) / 100000);
  let thousands = Math.floor((amount % 100000) / 1000);
  let hundreds = Math.floor(amount % 1000);
  let result = "";

  if (crores > 0) {
    result += convertHundreds(crores) + " Crore ";
  }
  if (lakhs > 0) {
    result += convertHundreds(lakhs) + " Lakh ";
  }
  if (thousands > 0) {
    result += convertHundreds(thousands) + " Thousand ";
  }
  if (hundreds > 0) {
    result += convertHundreds(hundreds);
  }

  return result.trim() + " Rupees only";
};

export const toArrayBuffer = (bytes: Uint8Array) => {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
};

const buildReceiptPdfBytes = async (
  payment: PaymentData,
  options?: ReceiptPdfOptions,
): Promise<Uint8Array> => {
  try {
    const [templateBytes, fontBytes] = await Promise.all([
      assetBytes(paymentVoucherTemplateUrl),
      assetBytes(customFont),
    ]);

    const doc = await PDFDocument.load(templateBytes);
    doc.registerFontkit(fontkit);

    const shareTechFont = await doc.embedFont(fontBytes);
    const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
    const page = doc.getPage(0);
    const pageHeight = page.getHeight();

    const amount = Number(payment.amount || 0);
    const client = payment.client;
    const clientName =
      typeof client === "object" ? client.name || client.displayName || "" : "";
    const clientPhone = typeof client === "object" ? client.phone || "" : "";
    const referenceValue =
      payment.transactionId || payment.reference || payment.chequeNumber || "-";
    // Branch: the booking's branch first, then the payment's own, then the client's
    const pickBranch = (b: any) =>
      b && typeof b === "object" ? b.name || b.code || "" : "";
    const bookingBranch =
      (payment.allocations || [])
        .map((a: any) =>
          pickBranch(a?.booking?.bookingBranch || a?.booking?.branch),
        )
        .find(Boolean) ||
      pickBranch(
        (payment.booking as any)?.bookingBranch ||
          (payment.booking as any)?.branch,
      ) ||
      (payment.bookings || [])
        .map((b: any) => pickBranch(b?.bookingBranch || b?.branch))
        .find(Boolean);
    const branchName =
      bookingBranch ||
      pickBranch(payment.branch) ||
      (typeof client === "object" ? pickBranch((client as any).branch) : "");

    const bookingLabels: string[] =
      (payment.allocations || [])
        .map((a) => resolveAllocationBookingLabel(a))
        .filter(Boolean) || [];
    if (!bookingLabels.length && payment.booking) {
      const single =
        typeof payment.booking === "string"
          ? payment.booking
          : payment.booking.bookingNumber || payment.booking.title;
      if (single) bookingLabels.push(String(single));
    }
    const purposeText = payment.purpose || bookingLabels.join(", ") || "-";

    const amountInWords = convertAmountToWords(amount);
    const t = (
      text: string,
      pos: Point,
      opts?: Parameters<typeof drawText>[6],
      f: PDFFont = fontRegular,
    ) => drawText(page, f, pageHeight, text, pos, opts);

    drawSpacedText(
      page,
      fontRegular,
      pageHeight,
      formatDateChequeStyle(payment.date),
      POSITIONS.date,
      { size: 9, gapMm: 4.24 },
    );
    t(purposeText, POSITIONS.purpose, {
      size: 9,
      maxWidthMm: 118,
      shrink: true,
    });
    t(branchName || "-", POSITIONS.branch, {
      size: 9,
      maxWidthMm: 52,
      shrink: true,
    });
    // left blank on the voucher when nobody was selected
    if (clientName) {
      t(clientName, POSITIONS.clientName, {
        size: 9,
        maxWidthMm: 125,
        shrink: true,
      });
    }
    if (clientPhone) {
      t(clientPhone, POSITIONS.clientPhone, {
        size: 9,
        maxWidthMm: 48,
        shrink: true,
      });
    }
    if (payment.voucherNo) {
      t(payment.voucherNo, POSITIONS.voucherNo, { size: 10 }, shareTechFont);
    }
    t(amountInWords, POSITIONS.amountWords, {
      size: 8,
      maxWidthMm: 102,
      shrink: true,
    });
    t(
      `${formatIndianCurrency(amount)}/-`,
      POSITIONS.amount,
      { size: 12, maxWidthMm: 29.5, shrink: true },
      shareTechFont,
    );
    t(getPaymentMethodDisplay(payment.method), POSITIONS.method, {
      size: 9,
      maxWidthMm: 52,
      shrink: true,
    });
    t(referenceValue, POSITIONS.reference, {
      size: 9,
      maxWidthMm: 105,
      shrink: true,
    });
    if (payment.notes) {
      t(payment.notes, POSITIONS.notes, {
        size: 8,
        maxWidthMm: 150,
        maxLines: 3,
      });
    }

    if (options?.qrPublicUrl) {
      try {
        const qrDataUrl = await QRCode.toDataURL(
          options.qrPublicUrl,
          CLEAN_QR_OPTIONS,
        );
        const qrBytes = await fetch(qrDataUrl).then((r) => r.arrayBuffer());
        const qrImage = await doc.embedPng(qrBytes);

        const qrPos = options.qrPositionMm || {
          x: POSITIONS.qrCode.x,
          y: POSITIONS.qrCode.y,
          size: POSITIONS.qrCode.size,
        };
        const sizeMm = Number(qrPos.size || POSITIONS.qrCode.size || 20);
        const sizePt = mmToPt(sizeMm);

        page.drawImage(qrImage, {
          x: mmToPt(qrPos.x),
          y: yTopToBottom(pageHeight, qrPos.y) - sizePt,
          width: sizePt,
          height: sizePt,
        });
      } catch (qrError) {
        console.error("Failed to embed QR in receipt PDF", qrError);
      }
    }

    return await doc.save();
  } catch (error) {
    console.error("PDF Error:", error);
    throw error;
  }
};

export const buildReceivePaymentPdfBytes = async (
  payment: PaymentData,
  options?: ReceiptPdfOptions,
) => {
  return buildReceiptPdfBytes(payment, options);
};

export const downloadReceivePaymentPdf = async (
  payment: PaymentData,
  options?: ReceiptPdfOptions,
) => {
  const bytes = await buildReceiptPdfBytes(payment, options);
  const blob = new Blob([toArrayBuffer(bytes)], { type: "application/pdf" });
  const link = document.body.appendChild(document.createElement("a"));
  link.href = URL.createObjectURL(blob);
  link.download = `Receipt_${payment.receiptNumber || "Payment"}.pdf`;
  link.click();
  document.body.removeChild(link);
};

export const previewReceivePaymentPdf = async (
  payment: PaymentData,
  options?: ReceiptPdfOptions,
) => {
  const bytes = await buildReceiptPdfBytes(payment, options);
  const blob = new Blob([toArrayBuffer(bytes)], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank");
};

// ── Expense (daily expense) payment voucher ────────────────────────────────
// Uses the same "Payment Voucher" template, filled from a DailyExpense.
export const downloadExpenseVoucherPdf = async (expense: any) => {
  // only the staff / client picked on the expense, never whoever recorded it
  const selected =
    expense?.client && typeof expense.client === "object"
      ? expense.client
      : undefined;
  const voucherNo =
    expense?.voucherNumber ||
    (expense?._id ? String(expense._id).slice(-8).toUpperCase() : "");
  const custom = await buildCustomReceipt("receipt-expense", expense || {});
  const bytes = custom || await buildReceiptPdfBytes({
    date: expense?.date,
    amount: Number(expense?.amount || 0),
    method: expense?.paymentMethod || "cash",
    transactionId: expense?.transactionId,
    chequeNumber: expense?.chequeNumber,
    purpose: expense?.purpose,
    notes: expense?.notes,
    voucherNo,
    branch:
      expense?.branch && typeof expense.branch === "object"
        ? expense.branch
        : undefined,
    client: {
      name: selected?.name || selected?.displayName,
      phone: selected?.phone,
    },
  });
  const blob = new Blob([toArrayBuffer(bytes)], { type: "application/pdf" });
  const link = document.body.appendChild(document.createElement("a"));
  link.href = URL.createObjectURL(blob);
  link.download = `Expense_Voucher_${expense?.voucherNumber || expense?._id || "Voucher"}.pdf`;
  link.click();
  document.body.removeChild(link);
};

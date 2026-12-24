import { assetBytes } from "../../utils/assetBytes";
import { PDFDocument, PDFPage, PDFFont, StandardFonts, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import QRCode from "qrcode";
import moneyReceiptTemplateUrl from "../../images/moneyreciept.pdf?url";
import { buildCustomReceipt } from "../receiptDesigner/customReceipt";
import type { ReceiptDesign } from "../receiptDesigner/receiptTemplate.mjs";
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
  /** Saved template, for public pages that cannot load it; null = original. */
  design?: ReceiptDesign | null;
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
  x: 10,
  y: 67,
  size: 23,
};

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
  qrCode: DEFAULT_RECEIPT_QR_POSITION_MM,
};

const mmToPt = (mm: number) => mm * 2.83464567;
const yTopToBottom = (pageHeight: number, yMmFromTop: number) =>
  pageHeight - mmToPt(yMmFromTop);

const formatIndianCurrency = (num: number): string => {
  return new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
};

const drawText = (
  page: PDFPage,
  font: PDFFont,
  pageHeight: number,
  text: string,
  point: Point,
  opts?: { size?: number; maxWidthMm?: number },
) => {
  const value = String(text || "-").trim() || "-";
  const size = opts?.size ?? 10;
  const x = mmToPt(point.x);
  const y = yTopToBottom(pageHeight, point.y);
  const maxWidthPt = opts?.maxWidthMm ? mmToPt(opts.maxWidthMm) : undefined;

  let lines: string[] = [value];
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

const formatDateChequeStyle = (dateStr?: string) => {
  if (!dateStr) return "-";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "-";
  return `${String(d.getDate()).padStart(2, "0")}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getFullYear())}`;
};

const formatClientAddress = (value?: string | Record<string, any>) => {
  if (!value) return "-";
  if (typeof value === "string") return value.trim() || "-";
  const parts = Object.values(value)
    .map((v) => String(v || "").trim())
    .filter(Boolean);
  return parts.length ? parts.join(", ") : "-";
};

const drawSpacedText = (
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

const getPaymentMethodDisplay = (method?: string) => {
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

const convertAmountToWords = (amount: number): string => {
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

const toArrayBuffer = (bytes: Uint8Array) => {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
};

const buildReceiptPdfBytes = async (
  payment: PaymentData,
  options?: ReceiptPdfOptions,
): Promise<Uint8Array> => {
  const custom = await buildCustomReceipt(
    "receipt-payment",
    payment,
    options?.qrPublicUrl,
    options?.design,
  );
  if (custom) return custom;
  try {
    const [templateBytes, fontBytes] = await Promise.all([
      assetBytes(moneyReceiptTemplateUrl),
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
      typeof client === "object"
        ? client.name || client.displayName || "-"
        : "-";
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
      { size: 9, maxWidthMm: 120 },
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
    drawText(
      page,
      shareTechFont,
      pageHeight,
      formattedAmount,
      POSITIONS.amount,
      { size: 12 },
    );
    drawText(
      page,
      fontRegular,
      pageHeight,
      amountInWords,
      POSITIONS.amountWords,
      { size: 8 },
    );

    drawText(
      page,
      fontRegular,
      pageHeight,
      getPaymentMethodDisplay(payment.method),
      POSITIONS.method,
      { size: 9 },
    );
    drawText(
      page,
      fontRegular,
      pageHeight,
      referenceValue,
      POSITIONS.reference,
      { size: 9 },
    );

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
      `${payment.notes || ""}`,
      POSITIONS.notes,
      { size: 9, maxWidthMm: 120 },
    );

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

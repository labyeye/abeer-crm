import { assetBytes } from "../../utils/assetBytes";
import { PDFDocument, PDFFont, StandardFonts } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import crewSalaryTemplateUrl from "../../images/crewMemberSalary.pdf?url";
import { buildCustomReceipt } from "../receiptDesigner/customReceipt";
import customFont from "../../assets/fonts/ShareTechMono-Regular.ttf";
import {
  drawText,
  drawSpacedText,
  formatDateChequeStyle,
  formatIndianCurrency,
  convertAmountToWords,
  getPaymentMethodDisplay,
  toArrayBuffer,
} from "../finance/expenseVoucherPdf";

export interface SalaryVoucherData {
  name?: string;
  employeeId?: string;
  phone?: string;
  department?: string;
  designation?: string;
  salaryType?: string;
  date?: string;
  amount: number;
  method?: string;
  transactionId?: string;
  totalEarned?: number;
  totalPaid?: number;
  totalPending?: number;
  advanceTaken?: number;
  advanceRepaid?: number;
  advanceBalance?: number;
  netBalance?: number;
  notes?: string;
}

// mm from the TOP-LEFT of the 203.2 x 91.4mm "Crew Member Payment Voucher"
// template. x = start of the value (just after the printed label),
// y = text baseline on the label's baseline. Row baselines: 23.9, 31.7, 39.5,
// 47.2, 55.0, 62.8, 70.6. `w` = free width in mm before the next label.
const P = {
  date: { x: 159.8, y: 11.6 }, // 8 boxes: DDMMYYYY, 4.24mm pitch
  // row 1
  name: { x: 21, y: 23.9, w: 85 },
  employeeId: { x: 128, y: 23.9, w: 38 },
  phone: { x: 171.5, y: 23.9, w: 30 },
  // row 2
  department: { x: 31, y: 31.7, w: 33 },
  designation: { x: 87, y: 31.7, w: 35 },
  salaryType: { x: 144, y: 31.7, w: 56 },
  // row 3
  amountWords: { x: 41, y: 39.5, w: 100 },
  amount: { x: 157, y: 40.4, w: 28 }, // inside the orange box, right of the rupee cell
  // row 4
  method: { x: 37.5, y: 47.2, w: 28 },
  transactionId: { x: 90.3, y: 47.2, w: 46 },
  totalEarned: { x: 167, y: 47.2, w: 34 },
  // row 5
  totalPaid: { x: 38.5, y: 55, w: 27 },
  totalPending: { x: 100.5, y: 55, w: 37 },
  advanceTaken: { x: 172, y: 55, w: 30 },
  // row 6
  advanceRepaid: { x: 45.3, y: 62.8, w: 20 },
  advanceBalance: { x: 103.4, y: 62.8, w: 33 },
  netBalance: { x: 159, y: 62.8, w: 42 },
  // row 7
  notes: { x: 19.5, y: 70.6, w: 98 },
};

const money = (n?: number) =>
  n === undefined || n === null ? "-" : formatIndianCurrency(Number(n) || 0);

export const buildSalaryVoucherPdfBytes = async (
  data: SalaryVoucherData,
): Promise<Uint8Array> => {
  const custom = await buildCustomReceipt("receipt-salary", data);
  if (custom) return custom;
  const [templateBytes, fontBytes] = await Promise.all([
    assetBytes(crewSalaryTemplateUrl),
    assetBytes(customFont),
  ]);
  const doc = await PDFDocument.load(templateBytes);
  doc.registerFontkit(fontkit);
  const mono = await doc.embedFont(fontBytes);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.getPage(0);
  const h = page.getHeight();

  const put = (
    text: string | undefined,
    pos: { x: number; y: number; w?: number },
    size = 9,
    font: PDFFont = regular,
    extra: { maxLines?: number } = {},
  ) =>
    drawText(
      page,
      font,
      h,
      text || "-",
      { x: pos.x, y: pos.y },
      { size, maxWidthMm: pos.w, shrink: !extra.maxLines, ...extra },
    );

  drawSpacedText(page, regular, h, formatDateChequeStyle(data.date), P.date, {
    size: 9,
    gapMm: 4.24,
  });

  put(data.name, P.name);
  put(data.employeeId, P.employeeId);
  put(data.phone, P.phone);
  put(data.department, P.department);
  put(data.designation, P.designation);
  put(data.salaryType, P.salaryType);

  const amount = Number(data.amount || 0);
  put(convertAmountToWords(amount), P.amountWords, 8);
  put(`${formatIndianCurrency(amount)}/-`, P.amount, 12, mono);

  put(getPaymentMethodDisplay(data.method), P.method);
  put(data.transactionId, P.transactionId);
  put(money(data.totalEarned), P.totalEarned, 8);
  put(money(data.totalPaid), P.totalPaid, 8);
  put(money(data.totalPending), P.totalPending, 8);
  put(money(data.advanceTaken), P.advanceTaken, 8);
  put(money(data.advanceRepaid), P.advanceRepaid, 8);
  put(money(data.advanceBalance), P.advanceBalance, 8);
  put(money(data.netBalance), P.netBalance, 8);
  if (data.notes) put(data.notes, P.notes, 8);

  return doc.save();
};

export const previewSalaryVoucherPdf = async (data: SalaryVoucherData) => {
  const bytes = await buildSalaryVoucherPdfBytes(data);
  const blob = new Blob([toArrayBuffer(bytes)], { type: "application/pdf" });
  window.open(URL.createObjectURL(blob), "_blank");
};

export const downloadSalaryVoucherPdf = async (data: SalaryVoucherData) => {
  const bytes = await buildSalaryVoucherPdfBytes(data);
  const blob = new Blob([toArrayBuffer(bytes)], { type: "application/pdf" });
  const link = document.body.appendChild(document.createElement("a"));
  link.href = URL.createObjectURL(blob);
  link.download = `Salary_${(data.name || "Crew").replace(/\s+/g, "_")}.pdf`;
  link.click();
  document.body.removeChild(link);
};

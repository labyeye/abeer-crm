import * as pdfLib from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import QRCode from "qrcode";
import { designAPI } from "../../services/api";
import { assetBytes } from "../../utils/assetBytes";
import paymentTemplate from "../../images/moneyreciept.pdf?url";
import expenseTemplate from "../../images/paymentVoucher.pdf?url";
import salaryTemplate from "../../images/crewMemberSalary.pdf?url";
import monoFontUrl from "../../assets/fonts/ShareTechMono-Regular.ttf";
import { fillTemplate, ReceiptDesign, receiptValues, ReceiptType } from "./receiptTemplate.mjs";

export { monoFontUrl };

const ORIGINALS: Record<ReceiptType, string> = {
  "receipt-payment": paymentTemplate,
  "receipt-expense": expenseTemplate,
  "receipt-salary": salaryTemplate,
};

export const toBytes = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

export const templateBytes = (type: ReceiptType, design: Pick<ReceiptDesign, "template">) =>
  design.template
    ? Promise.resolve(toBytes(design.template))
    : assetBytes(ORIGINALS[type]).then((b) => new Uint8Array(b.slice(0)));

export const loadReceiptDesign = async (type: ReceiptType): Promise<ReceiptDesign | null> =>
  (await designAPI.list<ReceiptDesign>(type)).find((d) => d.name === "default")?.design || null;

export const fillReceipt = async (
  type: ReceiptType, design: ReceiptDesign, values: Record<string, string>, qrUrl?: string,
) =>
  fillTemplate({ ...pdfLib, fontkit, QRCode }, {
    template: await templateBytes(type, design), monoFont: await assetBytes(monoFontUrl),
    fields: design.fields, values, qrUrl,
  });

/**
 * The receipt on the saved template, or null when the original look is in use.
 * `design` is given on public pages, which cannot load it themselves. The saved
 * design is read every time, so a replaced template is used straight away.
 */
export async function buildCustomReceipt(
  type: ReceiptType, record: object, qrUrl?: string, design?: ReceiptDesign | null,
): Promise<Uint8Array | null> {
  try {
    const saved = design === undefined ? await loadReceiptDesign(type) : design;
    return saved ? await fillReceipt(type, saved, receiptValues(type, record), qrUrl) : null;
  } catch (e) {
    // A receipt must still open when the design cannot be used.
    console.error("Saved receipt template could not be used", e);
    return null;
  }
}

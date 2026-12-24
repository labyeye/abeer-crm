export type ReceiptType = "receipt-payment" | "receipt-expense" | "receipt-salary";

export type ReceiptField = {
  id: string;
  /** A key from VALUES, or "text" for fixed text. */
  key: string;
  text?: string;
  x: number; y: number; w: number; h: number;
  size: number;
  font: "sans" | "bold" | "mono";
  color: string;
  align: "left" | "center" | "right";
};

export type ReceiptDesign = {
  /** Uploaded PDF as base64; empty while the original template is used. */
  template: string;
  fileName: string;
  fields: ReceiptField[];
};

export const VALUES: Record<ReceiptType, [key: string, label: string, sample: string][]>;
export function defaultFields(type: ReceiptType): ReceiptField[];
export function amountInWords(amount: number): string;
export function receiptValues(type: ReceiptType, record: object): Record<string, string>;
export function layoutField(
  field: ReceiptField, text: string, measure: (text: string, size: number) => number,
): { size: number; parts: { text: string; x: number; y: number }[] };
export function fillTemplate(
  lib: Record<string, unknown>,
  input: {
    template: ArrayBuffer | Uint8Array; monoFont: ArrayBuffer | Uint8Array;
    fields: ReceiptField[]; values: Record<string, string>; qrUrl?: string;
  },
): Promise<Uint8Array>;

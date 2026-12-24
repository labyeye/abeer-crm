const fs = require("fs/promises");
const path = require("path");
const { pathToFileURL } = require("url");
const jwt = require("jsonwebtoken");
const pdfLib = require("pdf-lib");
const fontkit = require("@pdf-lib/fontkit");
const QRCode = require("qrcode");
const { getDocumentDesign } = require("./documentDesigns");

const FRONTEND_SRC = path.join(__dirname, "../../frontend/src");
const ORIGINALS = {
  "receipt-payment": "images/moneyreciept.pdf",
  "receipt-expense": "images/paymentVoucher.pdf",
};
const asset = (file) => fs.readFile(path.join(FRONTEND_SRC, file));

/** Link behind the QR code of a payment receipt. */
function receiptPublicLink(paymentId) {
  const expiresIn = process.env.PAYMENT_PDF_TOKEN_EXPIRES_IN;
  const token = jwt.sign(
    { purpose: "receive_payment_pdf", paymentId: String(paymentId) },
    process.env.JWT_SECRET,
    expiresIn ? { expiresIn } : {},
  );
  const base = process.env.FRONTEND_PUBLIC_URL || "https://abeerobserver.in";
  return {
    token,
    publicUrl: `${base}/public/receive-payment-pdf/${paymentId}?token=${token}`,
  };
}

/**
 * The receipt on the template saved in the CRM, or null when none is saved.
 * Uses the same renderer as the browser. Any problem falls back to the
 * original receipt, so a payment message is never held up.
 * @param {"receipt-payment"|"receipt-expense"} type
 * @returns {Promise<Buffer|null>}
 */
async function customReceiptBuffer(type, record) {
  const design = await getDocumentDesign(type);
  if (!design) return null;
  try {
    const { fillTemplate, receiptValues } = await import(
      pathToFileURL(
        path.join(FRONTEND_SRC, "components/receiptDesigner/receiptTemplate.mjs"),
      ).href
    );
    const plain = record.toObject ? record.toObject() : record;
    const hasQr = design.fields.some((f) => f.key === "qr");
    const bytes = await fillTemplate(
      { ...pdfLib, fontkit, QRCode },
      {
        template: design.template
          ? Buffer.from(design.template, "base64")
          : await asset(ORIGINALS[type]),
        monoFont: await asset("assets/fonts/ShareTechMono-Regular.ttf"),
        fields: design.fields,
        values: receiptValues(type, plain),
        qrUrl:
          hasQr && type === "receipt-payment"
            ? receiptPublicLink(plain._id).publicUrl
            : undefined,
      },
    );
    return Buffer.from(bytes);
  } catch (err) {
    console.error(`[receipts] template "${type}" not used:`, err.message);
    return null;
  }
}

module.exports = { customReceiptBuffer, receiptPublicLink };

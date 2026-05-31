import type { QRCodeToDataURLOptions } from "qrcode";

export const CLEAN_QR_OPTIONS: QRCodeToDataURLOptions = {
  width: 800,
  margin: 4,
  errorCorrectionLevel: "L",
  color: {
    dark: "#000000",
    light: "#FFFFFF",
  },
};

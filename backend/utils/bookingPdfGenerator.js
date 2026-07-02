const jwt = require("jsonwebtoken");
const puppeteer = require("puppeteer");

const FRONTEND_BASE = process.env.FRONTEND_URL || "https://abeerobserver.in";

let browserPromise = null;
async function getBrowser() {
  if (!browserPromise) {
    browserPromise = puppeteer.launch({
      headless: true,
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    });
    browserPromise.then((browser) => {
      browser.on("disconnected", () => {
        browserPromise = null;
      });
    });
  }
  return browserPromise;
}

function buildBookingPdfUrl(booking) {
  const token = jwt.sign(
    { purpose: "booking_pdf", bookingId: String(booking._id) },
    process.env.JWT_SECRET,
    { expiresIn: process.env.BOOKING_PDF_TOKEN_EXPIRES_IN || "30d" },
  );
  return `${FRONTEND_BASE}/public/booking-pdf/${booking._id}?token=${token}&renderOnly=1`;
}

/**
 * Renders the booking PDF by loading the same BookingPDFTemplate React
 * component used for preview/download in booking management, via a
 * headless browser, so WhatsApp always sends an identical document.
 * @returns {Promise<Buffer>}
 */
async function generateBookingPdfBuffer(booking) {
  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    await page.goto(buildBookingPdfUrl(booking), {
      waitUntil: "networkidle0",
      timeout: 30000,
    });
    try {
      await page.waitForSelector('[data-pdf-ready="true"]', {
        timeout: 15000,
      });
    } catch (err) {
      // Frontend hasn't been redeployed with renderOnly support yet — fall
      // back to waiting for the old (toolbar-visible) template to render
      // rather than failing every WhatsApp send outright. Remove this
      // fallback once abeerobserver.in is confirmed redeployed.
      try {
        await page.waitForSelector("button", { timeout: 10000 });
      } catch (fallbackErr) {
        if (process.env.BOOKING_PDF_DEBUG) {
          await page.screenshot({
            path: "_debug_pdf_render.png",
            fullPage: true,
          });
        }
        throw err;
      }
    }
    const pdfBuffer = await page.pdf({
      format: "a4",
      printBackground: true,
      margin: { top: "0", bottom: "0", left: "0", right: "0" },
    });
    return Buffer.from(pdfBuffer);
  } finally {
    await page.close();
  }
}

/**
 * Stream the booking PDF directly into an Express response.
 */
async function generateBookingPdf(booking, res) {
  const buffer = await generateBookingPdfBuffer(booking);
  const isInvoice = ["completed", "confirmed", "invoice"].includes(
    booking.status,
  );
  const docTitle = isInvoice ? "INVOICE" : "QUOTATION";
  const docNumber = booking.bookingNumber || "";
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `inline; filename="${docTitle}-${docNumber}.pdf"`,
  );
  res.send(buffer);
}

module.exports = { generateBookingPdf, generateBookingPdfBuffer };

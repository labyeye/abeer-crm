const jwt = require("jsonwebtoken");
const puppeteer = require("puppeteer");

const FRONTEND_BASE = process.env.FRONTEND_URL || "https://abeerobserver.in";

const fs = require("fs");

// System-installed Chrome, used when puppeteer's own download is missing.
function findChromePath() {
  const candidates = [
    process.env.PUPPETEER_EXECUTABLE_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p));
}

let browserPromise = null;
async function getBrowser() {
  if (!browserPromise) {
    const launchOptions = {
      headless: true,
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    };
    browserPromise = puppeteer.launch(launchOptions).catch((err) => {
      const executablePath = findChromePath();
      if (!executablePath) throw err;
      return puppeteer.launch({ ...launchOptions, executablePath });
    });
    browserPromise.then(
      (browser) => {
        browser.on("disconnected", () => {
          browserPromise = null;
        });
      },
      () => {
        // Launch failed: don't cache the rejection, let the caller's await
        // surface it and let the next call retry.
        browserPromise = null;
      },
    );
  }
  return browserPromise;
}


// Collects why a headless render never became ready (page text, console
// errors, failed requests) so the WhatsApp log shows the real cause.
function attachDiagnostics(page) {
  const diag = { errors: [], failed: [], api: [] };
  page.on("pageerror", (e) => diag.errors.push(String(e.message).slice(0, 150)));
  page.on("requestfailed", (r) =>
    diag.failed.push(`${r.url().slice(0, 70)} ${r.failure()?.errorText || ""}`),
  );
  page.on("response", (r) => {
    if (r.status() >= 400) diag.api.push(`${r.status()} ${r.url().slice(0, 70)}`);
  });
  diag.describe = async () => {
    let text = "";
    try {
      text = (await page.evaluate(() => document.body.innerText || "")).slice(0, 120);
    } catch (e) {}
    return [
      text && `page: "${text.replace(/\s+/g, " ")}"`,
      diag.errors.length && `js: ${diag.errors.slice(0, 2).join(" | ")}`,
      diag.failed.length && `net: ${diag.failed.slice(0, 3).join(" | ")}`,
      diag.api.length && `http: ${diag.api.slice(0, 3).join(" | ")}`,
    ]
      .filter(Boolean)
      .join(" ; ");
  };
  return diag;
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
  const diag = attachDiagnostics(page);
  try {
    await page.goto(buildBookingPdfUrl(booking), {
      // The public page can keep analytics/font requests open indefinitely.
      // DOM readiness is sufficient because the explicit PDF-ready marker is
      // checked immediately after navigation.
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    try {
      await page.waitForSelector('[data-pdf-ready="true"]', {
        timeout: 60000,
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
        throw new Error(`${err.message} — ${await diag.describe()}`);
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

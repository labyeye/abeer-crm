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

function buildDuesStatementUrl(clientId) {
  const token = jwt.sign(
    { purpose: "dues_statement", clientId: String(clientId) },
    process.env.JWT_SECRET,
    { expiresIn: "1d" },
  );
  return `${FRONTEND_BASE}/public/dues-statement?token=${token}&renderOnly=1`;
}

/**
 * Renders a client's dues statement via the real ClientDuesStatementPDF
 * React component (same headless-browser approach as the booking PDF),
 * so the sent PDF always matches what's shown in the app.
 * @param {object} opts
 * @param {string} opts.clientId
 * @returns {Promise<Buffer>}
 */
async function generateDuesStatementPdfBuffer({ clientId }) {
  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    await page.goto(buildDuesStatementUrl(clientId), {
      // networkidle0 never settled for clients with many bookings; the
      // explicit PDF-ready marker below is the real readiness signal.
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    await page.waitForSelector('[data-pdf-ready="true"]', { timeout: 60000 });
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

module.exports = { generateDuesStatementPdfBuffer };

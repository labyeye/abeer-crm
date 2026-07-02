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
      waitUntil: "networkidle0",
      timeout: 30000,
    });
    await page.waitForSelector('[data-pdf-ready="true"]', { timeout: 15000 });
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

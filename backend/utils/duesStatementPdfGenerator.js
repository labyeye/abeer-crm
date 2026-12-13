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
  page.on("pageerror", (e) =>
    diag.errors.push(String(e.message).slice(0, 150)),
  );
  page.on("requestfailed", (r) =>
    diag.failed.push(`${r.url().slice(0, 70)} ${r.failure()?.errorText || ""}`),
  );
  page.on("response", (r) => {
    if (r.status() >= 400)
      diag.api.push(`${r.status()} ${r.url().slice(0, 70)}`);
  });
  diag.describe = async () => {
    let text = "";
    try {
      text = (await page.evaluate(() => document.body.innerText || "")).slice(
        0,
        120,
      );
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
  let lastErr;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const browser = await getBrowser();
    const page = await browser.newPage();
    const diag = attachDiagnostics(page);
    try {
      await page.goto(buildDuesStatementUrl(clientId), {
        // networkidle0 never settled for clients with many bookings; the
        // explicit PDF-ready marker below is the real readiness signal.
        waitUntil: "domcontentloaded",
        timeout: 60000,
      });
      try {
        await page.waitForSelector('[data-pdf-ready="true"]', {
          timeout: 60000,
        });
      } catch (err) {
        throw new Error(`${err.message} — ${await diag.describe()}`);
      }
      const pdfBuffer = await page.pdf({
        format: "a4",
        printBackground: true,
        preferCSSPageSize: true,
        margin: { top: "0", bottom: "0", left: "0", right: "0" },
      });
      return Buffer.from(pdfBuffer);
    } catch (err) {
      lastErr = err;
    } finally {
      await page.close().catch(() => {});
    }
  }
  throw lastErr;
}

module.exports = { generateDuesStatementPdfBuffer };

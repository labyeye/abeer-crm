const fs = require("fs");
const puppeteer = require("puppeteer");

const FRONTEND_BASE = process.env.FRONTEND_URL || "https://abeerobserver.in";

// Two attempts must fit inside a typical 60s proxy timeout.
const ATTEMPTS = 2;
const STEP_TIMEOUT_MS = 12000;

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

function launchBrowser() {
  const launchOptions = {
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  };
  return puppeteer.launch(launchOptions).catch((err) => {
    const executablePath = findChromePath();
    if (!executablePath) throw err;
    return puppeteer.launch({ ...launchOptions, executablePath });
  });
}

// One Chrome shared by every PDF; relaunched if it crashed or failed to start.
async function getBrowser() {
  if (browserPromise) {
    const current = browserPromise;
    const browser = await current.catch(() => null);
    if (browser?.connected) return browser;
    if (browserPromise === current) browserPromise = null;
  }
  if (!browserPromise) browserPromise = launchBrowser();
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

// Runs inside the page before its own scripts: answers the page's data request
// from memory. The server's Chrome intermittently times out connecting to the
// server's own public API domain, so that request must never hit the network.
function injectApiResponse(apiPath, body) {
  const realFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = typeof input === "string" ? input : input.url || String(input);
    if (!url.includes(apiPath)) return realFetch(input, init);
    return Promise.resolve(
      new Response(body, {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
  };
}

async function renderOnce({ path, apiPath, data, pdfOptions }) {
  const browser = await getBrowser();
  const page = await browser.newPage();
  const diag = attachDiagnostics(page);
  try {
    await page.evaluateOnNewDocument(
      injectApiResponse,
      apiPath,
      JSON.stringify({ success: true, data }),
    );
    try {
      // Font requests can stay open, so wait for the page's own ready marker
      // rather than for the network to go idle.
      await page.goto(`${FRONTEND_BASE}${path}`, {
        waitUntil: "domcontentloaded",
        timeout: STEP_TIMEOUT_MS,
      });
      await page.waitForSelector('[data-pdf-ready="true"]', {
        timeout: STEP_TIMEOUT_MS,
      });
      await page.evaluate(() =>
        Promise.all(
          Array.from(document.images, (img) => img.decode().catch(() => {})),
        ),
      );
    } catch (err) {
      if (process.env.BOOKING_PDF_DEBUG) {
        await page
          .screenshot({ path: "_debug_pdf_render.png", fullPage: true })
          .catch(() => {});
      }
      throw new Error(`${err.message} — ${await diag.describe()}`);
    }
    return Buffer.from(
      await page.pdf({
        format: "a4",
        printBackground: true,
        margin: { top: "0", bottom: "0", left: "0", right: "0" },
        ...pdfOptions,
      }),
    );
  } finally {
    await page.close().catch(() => {});
  }
}

/**
 * Renders a public frontend page to PDF, handing it its data directly.
 * @param {object} opts
 * @param {string} opts.path       frontend path + query to open
 * @param {string} opts.apiPath    part of the API URL the page fetches
 * @param {*} opts.data            the `data` that API would have returned
 * @param {object} [opts.pdfOptions]
 * @returns {Promise<Buffer>}
 */
async function renderPagePdf(opts) {
  let lastErr;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    try {
      return await renderOnce(opts);
    } catch (err) {
      lastErr = err;
      console.warn(`[PDF] attempt ${attempt} failed: ${err.message}`);
    }
  }
  throw lastErr;
}

module.exports = { renderPagePdf };

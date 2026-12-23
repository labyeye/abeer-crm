const jwt = require("jsonwebtoken");
const { renderPagePdf } = require("./pdfRenderer");

// Loopback, not the public domain: the server can't reliably reach itself
// through its public address.
async function fetchStatementData(token) {
  const port = process.env.PORT || 5000;
  const res = await fetch(
    `http://127.0.0.1:${port}/api/dues-statement/public-data?token=${token}`,
    { signal: AbortSignal.timeout(20000) },
  );
  const payload = await res.json();
  if (!res.ok || !payload?.success) {
    throw new Error(payload?.message || "Failed to load dues statement");
  }
  return payload.data;
}

/**
 * Renders a client's dues statement via the real React component (same
 * headless-browser approach as the booking PDF), so the sent PDF always
 * matches what's shown in the app.
 * @param {object} opts
 * @param {string} opts.clientId
 * @returns {Promise<Buffer>}
 */
async function generateDuesStatementPdfBuffer({ clientId }) {
  const token = jwt.sign(
    { purpose: "dues_statement", clientId: String(clientId) },
    process.env.JWT_SECRET,
    { expiresIn: "1d" },
  );
  return renderPagePdf({
    path: `/public/dues-statement?token=${token}&renderOnly=1`,
    apiPath: "/dues-statement/public-data",
    data: await fetchStatementData(token),
    pdfOptions: { preferCSSPageSize: true },
  });
}

module.exports = { generateDuesStatementPdfBuffer };

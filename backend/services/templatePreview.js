/**
 * Rebuilds the exact text a recipient saw: the approved template from Meta,
 * filled with the parameters stored on the WhatsApp log.
 */
const CACHE_MS = 10 * 60 * 1000;
let cache = { at: 0, templates: [] };

async function loadTemplates() {
  if (cache.templates.length && Date.now() - cache.at < CACHE_MS)
    return cache.templates;
  const wabaId = process.env.WA_BUSINESS_ACCOUNT_ID || process.env.WA_WABA_ID;
  const token = process.env.WA_ACCESS_TOKEN;
  if (!wabaId || !token) throw new Error("WhatsApp API not configured");
  const v = process.env.WA_API_VERSION || "v18.0";
  const r = await fetch(
    `https://graph.facebook.com/${v}/${wabaId}/message_templates?fields=name,language,components&limit=200`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  const j = await r.json();
  if (j.error) throw new Error(j.error.message);
  cache = { at: Date.now(), templates: j.data || [] };
  return cache.templates;
}

// Replaces {{1}} (positional) and {{client_name}} (named) placeholders.
function fill(text = "", params = []) {
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (placeholder, key) => {
    const p = /^\d+$/.test(key)
      ? params[Number(key) - 1]
      : params.find((x) => x.parameter_name === key);
    return p?.text ?? placeholder;
  });
}

function render(template, sent = []) {
  const paramsOf = (type) =>
    sent.find((c) => String(c.type).toLowerCase() === type)?.parameters || [];
  const part = (type) => template.components.find((c) => c.type === type);

  const header = part("HEADER");
  const media = paramsOf("header")[0];
  return {
    header:
      header?.format === "TEXT" ? fill(header.text, paramsOf("header")) : "",
    attachment:
      header && header.format !== "TEXT"
        ? media?.document?.filename || header.format.toLowerCase()
        : "",
    body: fill(part("BODY")?.text, paramsOf("body")),
    footer: part("FOOTER")?.text || "",
    buttons: (part("BUTTONS")?.buttons || []).map((b) => b.text),
  };
}

async function buildMessagePreview(log) {
  const templates = await loadTemplates();
  const matches = templates.filter((t) => t.name === log.templateName);
  const template =
    matches.find((t) => t.language === log.languageCode) || matches[0];
  return template ? render(template, log.requestComponents || []) : null;
}

module.exports = { buildMessagePreview, render };

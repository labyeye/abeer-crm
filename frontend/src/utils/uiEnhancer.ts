/**
 * App-wide UI behaviour that would otherwise have to be repeated on every
 * page: placeholders, label icons, phone/Aadhaar limits, stat-card entrance,
 * table export buttons, and modal-based replacements for alert()/confirm().
 * Installed once from main.tsx. Everything here only sets attributes or adds
 * sibling nodes, so it never fights React's own rendering.
 */
import { chooseExport } from "./exportPreview";
import { confirmAction, notify } from "../components/ui/Feedback";

export const uiState = {
  lastConfirmMsg: "",
  lastConfirmAt: 0,
  lastCancelAt: 0,
  lastSuccessAt: 0,
  bulk: false, // true while a bulk delete is running: no per-request modals
  deleteDone: 0, // count of finished DELETE requests
};

const OVERLAY = 'div.fixed.inset-0[class*="bg-black"]';

// ── alert()/confirm() → modals ──────────────────────────────────────────────
// confirm() can't be async, so it just records its message; the axios request
// interceptor (services/api.ts) then shows the real confirm modal with it
// right before the mutation is sent.
function patchNative() {
  window.confirm = (msg?: string) => {
    uiState.lastConfirmMsg = String(msg ?? "Are you sure?");
    uiState.lastConfirmAt = Date.now();
    return true;
  };
  window.alert = (msg?: unknown) => {
    const m = String(msg ?? "");
    if (Date.now() - uiState.lastCancelAt < 1500) return;
    if (Date.now() - uiState.lastSuccessAt < 1500 && /success/i.test(m)) return;
    (/fail|error|invalid|cannot|unable|not |required|please/i.test(m)
      ? notify.error
      : notify.success)(m);
  };
}

// ── label icons (lucide paths, drawn via CSS mask) ──────────────────────────
const ICONS: Record<string, string> = {
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  phone:
    '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
  mail: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  calendar:
    '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  rupee:
    '<path d="M6 3h12M6 8h12M6 13l7.5 8M6 13h3M9 13c6.667 0 6.667-10 0-10"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  building:
    '<rect width="16" height="20" x="4" y="2" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01"/>',
  text: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>',
  tag: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5"/>',
  hash: '<path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18"/>',
};
const ICON_RULES: [RegExp, string][] = [
  [/password|passcode/, "lock"],
  [/e-?mail/, "mail"],
  [/phone|mobile|whatsapp|contact/, "phone"],
  [/address|location|venue|city|state|pin ?code|zip|area/, "pin"],
  [/date|time|deadline|day|month|year|period/, "calendar"],
  [
    /amount|price|salary|fee|cost|rate|balance|due|paid|total|expense|payment|advance|loan|emi|discount|tax|₹/,
    "rupee",
  ],
  [/branch|company|organi[sz]ation|business|firm|gst/, "building"],
  [/aadha?ar|pan\b|number|\bid\b|code|ref|invoice|no\.?$/, "hash"],
  [
    /description|notes?|remarks?|comments?|reason|purpose|title|subject|message|details?/,
    "text",
  ],
  [/name|client|staff|person|user|employee|customer|manager|assigned/, "user"],
];
const iconUrl = (name: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'>${ICONS[name]}</svg>`,
  )}")`;

const SKIP_TYPES =
  /^(checkbox|radio|file|hidden|range|color|submit|button|image|reset)$/;
const FIELD = "input, select, textarea";

function labelFor(el: HTMLElement): HTMLLabelElement | null {
  if (el.id) {
    const l = document.querySelector<HTMLLabelElement>(
      `label[for="${CSS.escape(el.id)}"]`,
    );
    if (l) return l;
  }
  const wrap = el.closest("label");
  if (wrap) return wrap as HTMLLabelElement;
  let p: Element | null = el.parentElement;
  for (let i = 0; i < 2 && p; i++, p = p.parentElement) {
    const l = Array.from(p.children).find((c) => c.tagName === "LABEL");
    if (l) return l as HTMLLabelElement;
  }
  return null;
}
const cleanLabel = (l: HTMLElement | null) =>
  (l?.textContent || "").replace(/[*:]/g, "").replace(/\s+/g, " ").trim();

function enhanceFields() {
  document.querySelectorAll<HTMLInputElement>(FIELD).forEach((el) => {
    const type = el.type || "";
    if (SKIP_TYPES.test(type) || el.tagName === "SELECT") return;
    const label = cleanLabel(labelFor(el));
    const hint =
      `${label} ${el.getAttribute("name") || ""} ${el.id}`.toLowerCase();

    if (!el.getAttribute("placeholder") && !/date|time|month|week/.test(type)) {
      const ph =
        type === "email"
          ? "name@example.com"
          : type === "password"
            ? "Enter password"
            : type === "tel" || /phone|mobile|whatsapp/.test(hint)
              ? "10-digit mobile number"
              : label
                ? `Enter ${label.toLowerCase()}`
                : "";
      if (ph) el.setAttribute("placeholder", ph);
    }

    if (el.dataset.limited || el.tagName === "TEXTAREA" || type === "search")
      return;
    if (/search/.test((el.getAttribute("placeholder") || "").toLowerCase()))
      return;
    let digits = false;
    let max = 0;
    if (/aadha?ar|uidai/.test(hint)) [digits, max] = [true, 12];
    else if (/pin ?code|zip|postal/.test(hint)) [digits, max] = [true, 6];
    else if (
      (type === "tel" || /phone|mobile|whatsapp/.test(hint)) &&
      !/country|code|extension/.test(hint)
    )
      [digits, max] = [true, 10];
    else if (/\bpan\b/.test(hint)) max = 10;
    else if (/\bgst(in)?\b/.test(hint)) max = 15;
    else if (/ifsc/.test(hint)) max = 11;
    if (max) {
      el.maxLength = max;
      if (digits) {
        el.inputMode = "numeric";
        el.dataset.digits = String(max);
      }
      el.dataset.limited = "1";
    }
  });

  // red * on the label of every required field
  document.querySelectorAll<HTMLElement>(FIELD).forEach((el) => {
    if (!(el as HTMLInputElement).required) return;
    const l = labelFor(el);
    if (!l || l.querySelector("[data-req]")) return;
    const star = document.createElement("span");
    star.dataset.req = "1";
    star.textContent = " *";
    star.style.color = "#dc2626";
    star.style.fontWeight = "700";
    l.appendChild(star);
  });

  document
    .querySelectorAll<HTMLLabelElement>("label:not([data-fi])")
    .forEach((l) => {
      if (
        !l.querySelector(FIELD) &&
        !l.htmlFor &&
        !l.nextElementSibling?.matches(`${FIELD}, div`)
      )
        return;
      const text = cleanLabel(l).toLowerCase();
      if (!text || text.length > 40) return;
      const name = ICON_RULES.find(([re]) => re.test(text))?.[1] || "tag";
      l.dataset.fi = name;
      l.style.setProperty("--fi", iconUrl(name));
    });
}

// Digits-only + length cap for phone / Aadhaar / pincode. Uses the prototype
// setter so React still sees a changed value and fires its own onChange.
function limitDigits(e: Event) {
  const t = e.target as HTMLInputElement;
  const max = Number(t?.dataset?.digits);
  if (!max) return;
  const clean = t.value.replace(/\D/g, "").slice(0, max);
  if (clean !== t.value)
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(t, clean);
}

function staggerPageReveals() {
  const roots = document.querySelectorAll<HTMLElement>(
    ".page-animate:not(.crm-loading), .crm-dashboard:not(.crm-loading)",
  );
  roots.forEach((root) => {
    const selector = [
      ".crm-activity-card",
      ".stat-card-in",
      ".crm-chart-grid > div",
      ".crm-table-section",
      ".grid > .bg-white:not(.fixed)",
      ".overflow-x-auto",
      ":scope > *:not(.fixed):not([role='dialog']):not(.crm-loading):not(.grid):not(.crm-table-section)",
    ].join(", ");
    const candidates = Array.from(root.querySelectorAll<HTMLElement>(selector));
    const filtered = candidates.filter((el) => {
      if (el.closest(".fixed, [role='dialog'], .crm-loading")) return false;
      // Avoid animating both a parent container and a child reveal item inside it
      return !candidates.some(
        (other) => other !== el && other.contains(el),
      );
    });
    let nextIdx = 0;
    filtered.forEach((el) => {
      if (!el.dataset.revealTagged) {
        el.dataset.revealTagged = "1";
        el.style.setProperty("--reveal-i", String(nextIdx++));
        el.classList.add("crm-reveal-item");
      }
    });
  });
}

function tagStatCards() {
  document
    .querySelectorAll<HTMLElement>(".grid:not([data-sc])")
    .forEach((g) => {
      g.dataset.sc = "1";
      if (g.closest(OVERLAY)) return;
      const kids = Array.from(g.children) as HTMLElement[];
      if (kids.length < 2 || kids.length > 6) return;
      const isStat = kids.every(
        (k) =>
          /rounded/.test(k.className) &&
          k.querySelector("svg") &&
          (k.textContent || "").length < 80,
      );
      if (isStat) kids.forEach((k) => k.classList.add("stat-card-in"));
    });
}

// ── table toolbar: filters, bulk delete, export (PDF / Excel) ───────────────
interface TState {
  q: string;
  from: string;
  to: string;
  col: number;
  min: string;
  max: string;
  bulk: boolean;
  column: number;
  match: string;
  operator: string;
  dateColumn: number;
}
const states = new WeakMap<HTMLTableElement, TState>();
const exportWraps = new WeakMap<HTMLTableElement, HTMLElement>();
const filterMenus = new WeakMap<HTMLTableElement, HTMLDetailsElement>();
const TRASH = 'button svg[class*="lucide-trash"]';

// Data cells only — ignores the checkbox column we inject for bulk select.
const cellsOf = (tr: Element) =>
  Array.from(tr.children).filter(
    (c) => !c.classList.contains("bulk-cell"),
  ) as HTMLElement[];
const bodyRows = (t: HTMLTableElement) =>
  Array.from(t.querySelectorAll<HTMLTableRowElement>("tbody tr")).filter(
    (r) => cellsOf(r).some((c) => c.tagName === "TD") && cellsOf(r).length > 1,
  );
const headCells = (t: HTMLTableElement) =>
  Array.from(t.querySelectorAll("thead tr:last-child th")).filter(
    (c) => !c.classList.contains("bulk-cell"),
  ) as HTMLElement[];
const visible = (r: HTMLElement) => r.style.display !== "none";

function parseDate(s: string): number {
  const t = s.trim();
  let m = t.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]).getTime();
  m = t.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]).getTime();
  m = t.match(/(\d{1,2}) ([A-Za-z]{3,9}),? (\d{4})/);
  return m ? Date.parse(`${m[1]} ${m[2]} ${m[3]}`) : NaN;
}
const parseNum = (s: string) => {
  const c = s.replace(/[₹,\s]/g, "");
  return /^-?\d+(\.\d+)?$/.test(c) ? Number(c) : NaN;
};

function detectCols(t: HTMLTableElement) {
  const sample = bodyRows(t)
    .slice(0, 5)
    .map((r) => cellsOf(r).map((c) => c.innerText));
  const heads = headCells(t).map((h) => h.innerText.trim());
  const dateCol = heads.findIndex((_, i) =>
    sample.some((r) => r[i] && r[i].length < 40 && !isNaN(parseDate(r[i]))),
  );
  const numCols = heads
    .map((h, i) => ({ h, i }))
    .filter(({ h, i }) => {
      const vals = sample.map((r) => r[i] || "").filter(Boolean);
      return (
        h &&
        vals.length &&
        vals.every((v) => !isNaN(parseNum(v))) &&
        (vals.some((v) => v.includes("₹")) ||
          /amount|price|total|paid|due|balance|salary|fee|cost|rate|qty|quantity|stock|days|tasks/i.test(
            h,
          ))
      );
    });
  return { dateCol, numCols };
}

// Paged lists (components/ui/Pager) draw ten rows; ask for the rest when all are needed.
const showAllRows = (table: HTMLTableElement, all: boolean) =>
  window.dispatchEvent(new CustomEvent("crm:show-all-rows", { detail: { table, all } }));
const isFiltering = (st?: TState) =>
  Boolean(st && (st.q.trim() || (st.column >= 0 && st.match.trim()) || st.from || st.to ||
    (st.col >= 0 && (st.min !== "" || st.max !== ""))));

function applyFilters(t: HTMLTableElement) {
  const st = states.get(t);
  if (!st) return;
  showAllRows(t, isFiltering(st));
  const q = st.q.trim().toLowerCase();
  const from = st.from ? new Date(st.from).getTime() : -Infinity;
  const to = st.to ? new Date(st.to).setHours(23, 59, 59, 999) : Infinity;
  const min = st.min !== "" ? Number(st.min) : -Infinity;
  const max = st.max !== "" ? Number(st.max) : Infinity;
  const { dateCol } = detectCols(t);
  bodyRows(t).forEach((r) => {
    const cells = cellsOf(r);
    let ok = !q || cells.map((c) => c.innerText).join(" ").toLowerCase().includes(q);
    if (ok && st.column >= 0 && st.match.trim()) {
      const value = (cells[st.column]?.innerText || "").trim().toLowerCase();
      const match = st.match.trim().toLowerCase();
      ok = st.operator === "equals" ? value === match
        : st.operator === "excludes" ? !value.includes(match) : value.includes(match);
    }
    if (ok && (st.from || st.to)) {
      const selectedDate = st.dateColumn >= 0 ? st.dateColumn : dateCol;
      const d = selectedDate >= 0 ? parseDate(cells[selectedDate]?.innerText || "") : NaN;
      ok = !isNaN(d) && d >= from && d <= to;
    }
    if (ok && st.col >= 0 && (st.min !== "" || st.max !== "")) {
      const n = parseNum(cells[st.col]?.innerText || "");
      ok = !isNaN(n) && n >= min && n <= max;
    }
    r.style.display = ok ? "" : "none";
  });
}

function syncBulk(t: HTMLTableElement, bar: HTMLElement) {
  const st = states.get(t)!;
  const delBtn = bar.querySelector<HTMLButtonElement>("[data-del]");
  if (!st.bulk) {
    t.querySelectorAll(".bulk-cell").forEach((c) => c.remove());
    if (delBtn) delBtn.hidden = true;
    return;
  }
  const headRow = t.querySelector("thead tr:last-child");
  if (headRow && !headRow.querySelector(".bulk-cell")) {
    const th = document.createElement("th");
    th.className = "bulk-cell px-3";
    const all = document.createElement("input");
    all.type = "checkbox";
    all.onchange = () =>
      bodyRows(t).forEach((r) => {
        const cb = r.querySelector<HTMLInputElement>(
          ".bulk-cell input:not(:disabled)",
        );
        if (cb && visible(r)) cb.checked = all.checked;
        syncBulk(t, bar);
      });
    th.appendChild(all);
    headRow.insertBefore(th, headRow.firstChild);
  }
  bodyRows(t).forEach((r) => {
    if (r.querySelector(".bulk-cell")) return;
    const td = document.createElement("td");
    td.className = "bulk-cell px-3";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.disabled = !r.querySelector(TRASH);
    cb.onchange = () => syncBulk(t, bar);
    td.appendChild(cb);
    r.insertBefore(td, r.firstChild);
  });
  const n = t.querySelectorAll("tbody .bulk-cell input:checked").length;
  if (delBtn) {
    delBtn.hidden = false;
    delBtn.textContent = `Delete selected (${n})`;
    delBtn.disabled = !n;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Deletes each ticked row by pressing that row's own trash button, so every
// page's normal delete handler (and its API call) is reused. The per-request
// confirm/success modals are suppressed (uiState.bulk) in favour of one summary.
async function bulkDelete(t: HTMLTableElement, bar: HTMLElement) {
  const rows = bodyRows(t).filter((r) =>
    r.querySelector<HTMLInputElement>(".bulk-cell input:checked"),
  );
  if (
    !rows.length ||
    !(await confirmAction(
      `Delete ${rows.length} selected record(s)? This cannot be undone.`,
    ))
  )
    return;
  uiState.bulk = true;
  let done = 0;
  try {
    for (const r of rows) {
      const btn = r.querySelector(TRASH)?.closest("button");
      if (!btn) continue;
      const before = uiState.deleteDone;
      const overlays = document.querySelectorAll(OVERLAY).length;
      btn.click();
      await sleep(400);
      // pages with their own "are you sure" modal: press its confirm button
      const ov = document.querySelectorAll(OVERLAY);
      if (ov.length > overlays) {
        Array.from(ov[ov.length - 1].querySelectorAll("button"))
          .reverse()
          .find((b) =>
            /^(yes|confirm|delete|ok|remove)/i.test(
              b.textContent?.trim() || "",
            ),
          )
          ?.click();
      }
      for (let i = 0; i < 40 && uiState.deleteDone === before; i++)
        await sleep(250);
      if (uiState.deleteDone > before) done++;
    }
  } finally {
    uiState.bulk = false;
    syncBulk(t, bar);
  }
  (done === rows.length ? notify.success : notify.error)(
    `${done} of ${rows.length} record(s) deleted`,
  );
}

function tableData(table: HTMLTableElement) {
  const heads = headCells(table).map((h) => h.innerText.trim());
  const rows = bodyRows(table)
    .filter(visible)
    .map((r) => cellsOf(r).map((c) => c.innerText.replace(/\s+/g, " ").trim()));
  // drop a trailing empty-header column (row action buttons)
  if (heads.length && !heads[heads.length - 1]) {
    heads.pop();
    rows.forEach((r) => r.pop());
  }
  return { heads, rows };
}
const download = (blob: Blob, name: string) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
};
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

async function exportTable(table: HTMLTableElement, kind: "pdf" | "xls") {
  showAllRows(table, true);
  const data = tableData(table);
  showAllRows(table, isFiltering(states.get(table)));
  const title = document.querySelector(".crm-page-header h1, h1, h2")?.textContent?.trim() || "Export";
  await exportTabularData(title, data.heads, data.rows, kind);
}

export async function exportTabularData(title: string, headsIn: string[], rowsIn: string[][], kind: "pdf" | "xls") {
  const data = { heads: headsIn, rows: rowsIn };
  const usable = data.heads.map((h, i) => ({ h, i })).filter(({ h }) => h && !/^(actions?|select)$/i.test(h));
  const selection = await chooseExport({
    title, heads: usable.map(c => c.h), rows: data.rows.map(row => usable.map(c => row[c.i] || "")),
    format: kind, formats: ["pdf", "xls"],
  });
  if (!selection) return;
  const heads = selection.indices.map(i => usable[i].h);
  const rows = data.rows.map(row => selection.indices.map(i => row[usable[i].i] || ""));
  kind = selection.format === "pdf" ? "pdf" : "xls";
  const base = `${title.replace(/\s+/g, "_")}_${new Date().toISOString().slice(0, 10)}`;
  if (kind === "xls") {
    const html = `<html><head><meta charset="utf-8"></head><body><table border="1"><tr>${heads.map((h) => `<th>${esc(h)}</th>`).join("")}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</table></body></html>`;
    return download(
      new Blob([html], { type: "application/vnd.ms-excel" }),
      `${base}.xls`,
    );
  }
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  // jsPDF's built-in font has no ₹ or other non-Latin glyphs (they render as garbage)
  const clean = (v: string) =>
    v
      .replace(/₹/g, "Rs. ")
      .replace(/[^\x20-\x7E\xA0-\xFF]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  const doc = new jsPDF({ orientation: "landscape" });
  doc.text(clean(title), 14, 12);
  autoTable(doc, {
    head: [heads.map(clean)],
    body: rows.map((r) => r.map(clean)),
    startY: 18,
    styles: { fontSize: 8 },
  });
  doc.save(`${base}.pdf`);
}

const BTN =
  "text-xs font-medium px-3 py-1.5 rounded-md border border-gray-300 text-gray-700 bg-white hover:bg-gray-50";
const INP = "text-xs px-2 py-1.5 rounded-md border border-gray-300 bg-white";

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls: string,
  props: Partial<HTMLElementTagNameMap[K]> = {},
) {
  return Object.assign(
    document.createElement(tag),
    { className: cls },
    props,
  ) as HTMLElementTagNameMap[K];
}

export async function exportPageTable(kind: "pdf" | "xls", origin: HTMLElement) {
  const page = origin.closest(".crm-workspace-content") || document;
  const tables = Array.from(page.querySelectorAll<HTMLTableElement>("table"))
    .filter((table) => !table.closest(OVERLAY) && table.querySelector("thead th"));
  const table = tables.find((item) => item.getClientRects().length > 0) || tables[0];
  if (!table) throw new Error("No table data available to export");
  await exportTable(table, kind);
}

// The page's own search box for a table (one rendered above it by the page itself).
const PAGE_SEARCH = "input[placeholder*='search' i]:not([data-crm-bar-search]), input[type='search']:not([data-crm-bar-search])";
const SEARCH_SKIP = ".fixed, table, details, [role='dialog'], [data-export-bar], .crm-client-filter-panel, .crm-filter-panel, .crm-dropdown-panel, .absolute";
function pageSearchInput(table: HTMLTableElement) {
  const page = table.closest(".crm-workspace-content") || document;
  return Array.from(page.querySelectorAll<HTMLInputElement>(PAGE_SEARCH)).find(
    (input) => !input.closest(SEARCH_SKIP) &&
      Boolean(input.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING),
  ) || null;
}
// The flex row that holds that search box (search + filters + actions).
function searchRowOf(input: HTMLInputElement) {
  let row = input.parentElement;
  for (let depth = 0; row && depth < 5; depth++, row = row.parentElement) {
    if (row.classList.contains("crm-workspace-content") || row.querySelector("table, h1, h2")) return null;
    const group = Array.from(row.children).find((child) => child.contains(input));
    if (group && group !== input && /flex|grid|toolbar|filter-row/.test(row.className)) return row;
  }
  return null;
}
const isAddButton = (b: HTMLButtonElement) =>
  Boolean(b.querySelector('svg[class*="lucide-plus"]')) && /add|new|create|record/i.test(b.textContent || "");

function buildToolbar(table: HTMLTableElement) {
  const st: TState = { q: "", from: "", to: "", col: -1, min: "", max: "", bulk: false,
    column: -1, match: "", operator: "contains", dateColumn: -1 };
  states.set(table, st);
  const { dateCol, numCols } = detectCols(table);
  const bar = el("div", "flex flex-wrap items-center gap-2 px-3 py-2");
  bar.dataset.exportBar = "1";
  const refilter = () => applyFilters(table);

  const heads = headCells(table).map((h) => h.innerText.trim());
  const filters = el("details", "crm-table-filters");
  const summary = el("summary", "crm-filter-trigger", { textContent: "Filters" });
  const panel = el("div", "crm-filter-panel");
  const field = (label: string, control: HTMLElement) => {
    const wrapper = el("label", "crm-filter-field");
    wrapper.append(el("span", "", { textContent: label }), control);
    panel.appendChild(wrapper);
  };
  const selectColumn = (all: boolean, indices: number[]) => {
    const select = el("select", "");
    if (all) select.appendChild(el("option", "", { value: "-1", textContent: "Choose column" }));
    indices.forEach((i) => select.appendChild(el("option", "", {
      value: String(i), textContent: heads[i] || `Column ${i + 1}`,
    })));
    return select;
  };
  // Pages without their own search box get a visible one in the toolbar,
  // laid out like Branch Management: search, Filters, Export on one row.
  const ownSearch = pageSearchInput(table);
  const search = el("input", "", { type: "search", placeholder: "Search this table" });
  let barSearch: HTMLInputElement | null = null;
  let barSearchWrap: HTMLElement | null = null;
  if (!ownSearch) {
    barSearchWrap = el("div", "relative crm-bar-search");
    barSearchWrap.style.flex = "1 1 220px";
    barSearchWrap.style.minWidth = "0";
    barSearchWrap.innerHTML =
      '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>';
    barSearch = el("input", "w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-xl outline-none text-sm shadow-sm", {
      type: "text", placeholder: "Search...",
    });
    barSearch.dataset.crmBarSearch = "1";
    barSearch.oninput = () => { st.q = barSearch!.value; search.value = barSearch!.value; refilter(); };
    barSearchWrap.appendChild(barSearch);
    bar.appendChild(barSearchWrap);
  }
  search.oninput = () => { st.q = search.value; if (barSearch) barSearch.value = search.value; refilter(); };
  if (!barSearch) field("Search", search);
  const column = selectColumn(true, heads.map((_, i) => i));
  column.onchange = () => { st.column = Number(column.value); refilter(); };
  field("Column", column);
  const operator = el("select", "");
  [["contains", "Contains"], ["equals", "Equals"], ["excludes", "Excludes"]].forEach(([value, textContent]) =>
    operator.appendChild(el("option", "", { value, textContent })));
  operator.onchange = () => { st.operator = operator.value; refilter(); };
  field("Match", operator);
  const value = el("input", "", { placeholder: "Value" });
  value.oninput = () => { st.match = value.value; refilter(); };
  field("Value", value);
  const dateColumn = selectColumn(true, heads.map((_, i) => i));
  dateColumn.value = String(dateCol);
  st.dateColumn = dateCol;
  dateColumn.onchange = () => { st.dateColumn = Number(dateColumn.value); refilter(); };
  field("Date column", dateColumn);
  const from = el("input", "", { type: "date" });
  const to = el("input", "", { type: "date" });
  from.onchange = () => { st.from = from.value; refilter(); };
  to.onchange = () => { st.to = to.value; refilter(); };
  field("From", from);
  field("To", to);
  const numeric = selectColumn(true, numCols.map(({ i }) => i));
  field("Number column", numeric);
  numeric.onchange = () => { st.col = Number(numeric.value); refilter(); };
  const min = el("input", "", { type: "number", placeholder: "Minimum" });
  const max = el("input", "", { type: "number", placeholder: "Maximum" });
  min.oninput = () => { st.min = min.value; refilter(); };
  max.oninput = () => { st.max = max.value; refilter(); };
  field("Minimum", min);
  field("Maximum", max);
  const reset = el("button", "crm-filter-reset", { type: "button", textContent: "Reset filters" });
  reset.onclick = () => {
    search.value = value.value = from.value = to.value = min.value = max.value = "";
    if (barSearch) barSearch.value = "";
    column.value = numeric.value = "-1";
    dateColumn.value = String(dateCol);
    operator.value = "contains";
    Object.assign(st, { q: "", column: -1, match: "", operator: "contains",
      from: "", to: "", col: -1, min: "", max: "", dateColumn: dateCol });
    refilter();
  };
  panel.appendChild(reset);
  filters.append(summary, panel);
  bar.classList.add("crm-table-toolbar");
  // Only register menus that are actually used. Otherwise the compact layout
  // can reinsert the unused menu beside a page's own Filters control.
  const page = table.closest(".crm-workspace-content");
  const hasNativeFilters = table.hasAttribute("data-native-filters") ||
    Array.from(page?.querySelectorAll<HTMLElement>("button, summary") || []).some(
      (control) => !control.closest("[data-export-bar], table, .fixed") &&
        Boolean(control.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING) &&
        /^filters\s*[⌄▾]?$/i.test(control.textContent?.trim() || "")
    );
  if (!hasNativeFilters) {
    filterMenus.set(table, filters);
    bar.appendChild(filters);
  }

  if (!barSearchWrap) bar.appendChild(el("div", "flex-1"));

  if (table.closest("[data-no-toolbar]") || table.closest(".crm-workspace-content")?.querySelector("[data-crm-export-menu]")) return bar;
  // Export: one icon button; clicking it opens a small PDF / Excel menu.
  const wrap = el("div", "relative flex flex-wrap items-center gap-2");
  const exp = el(
    "button",
    "inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-sm bg-white border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 transition-all shadow-sm active:scale-95 font-medium",
    { type: "button", title: "Export" },
  );
  exp.innerHTML =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg><span>Export</span>';
  const menu = el("div", "crm-export-options");
  menu.hidden = true;
  (["pdf", "xls"] as const).forEach((kind) => {
    const item = el(
      "button",
      "w-full text-left text-xs px-3 py-2 hover:bg-gray-50",
      {
        type: "button",
        textContent: kind === "pdf" ? "PDF" : "Excel",
      },
    );
    item.onclick = () => {
      menu.hidden = true;
      exportTable(table, kind).catch((e) =>
        notify.error(String(e?.message || e)),
      );
    };
    menu.appendChild(item);
  });
  exp.onclick = (e) => {
    e.stopPropagation();
    menu.hidden = !menu.hidden;
  };
  document.addEventListener("click", () => (menu.hidden = true));

  wrap.append(exp, menu);
  bar.appendChild(wrap);
  exportWraps.set(table, wrap);
  return bar;
}

// A page whose search row is this toolbar can put its "Add ..." button at the end
// of it: the page's own <button data-crm-toolbar-add> stays the one that acts,
// and CSS hides it while the copy is shown (no table, no copy).
function syncToolbarAdd(table: HTMLTableElement, bar: HTMLElement) {
  const page = table.closest(".crm-workspace-content");
  const findSource = () => page?.querySelector<HTMLButtonElement>("button[data-crm-toolbar-add]");
  const source = findSource();
  if (!source || bar.querySelector("[data-toolbar-add-copy]")) return;
  const label = source.textContent?.trim() || "Add";
  const button = el("button", "crm-service-add", { type: "button", title: label });
  button.setAttribute("aria-label", label);
  button.dataset.toolbarAddCopy = "1";
  button.dataset.crmMobileIcon = "1";
  button.innerHTML =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>';
  button.appendChild(el("span", "", { textContent: label }));
  button.onclick = () => findSource()?.click();
  bar.appendChild(button);
}

// A page can add its own entries to the Export menu by rendering a hidden
// <button data-crm-export-extra="Label">; the menu item clicks it.
function syncExtraExportItems(table: HTMLTableElement) {
  const menu = exportWraps.get(table)?.querySelector<HTMLElement>(".crm-export-options");
  if (!menu) return;
  const page = table.closest(".crm-workspace-content") || document;
  const extras = Array.from(page.querySelectorAll<HTMLButtonElement>("button[data-crm-export-extra]"));
  const labels = new Set(extras.map((b) => b.dataset.crmExportExtra || ""));
  menu.querySelectorAll<HTMLElement>("[data-extra-item]").forEach((item) => {
    if (!labels.has(item.dataset.extraItem || "")) item.remove();
  });
  extras.forEach((source) => {
    const label = source.dataset.crmExportExtra || "";
    if (!label || menu.querySelector(`[data-extra-item="${CSS.escape(label)}"]`)) return;
    const item = el("button", "w-full text-left text-xs px-3 py-2 hover:bg-gray-50", { type: "button", textContent: label });
    item.dataset.extraItem = label;
    item.onclick = () => {
      menu.hidden = true;
      const live = Array.from(page.querySelectorAll<HTMLButtonElement>("button[data-crm-export-extra]"))
        .find((b) => b.dataset.crmExportExtra === label);
      live?.click();
    };
    menu.appendChild(item);
  });
}

// Put Export in the same row as the page's "Add ..." button (when there is one).
function placeExport(table: HTMLTableElement) {
  const wrap = exportWraps.get(table);
  if (!wrap || wrap.dataset.placed) return;
  // Like Branch Management: Export sits in the search row, just before the
  // row's "Add ..." button (or at its end when the row has none).
  const ownSearch = pageSearchInput(table);
  const searchRow = ownSearch && searchRowOf(ownSearch);
  if (!ownSearch) return; // the table's own toolbar already has search + Export
  if (searchRow && !Array.from(searchRow.querySelectorAll<HTMLButtonElement>("button")).some(isAddButton)) {
    if (searchRow.querySelector(":scope > [data-placed]")) return;
    searchRow.appendChild(wrap);
    wrap.dataset.placed = "1";
    wrap.dataset.table = "1";
    return;
  }
  const addBtn = Array.from((searchRow || document).querySelectorAll<HTMLButtonElement>("button")).find(
    (b) =>
      !b.closest(OVERLAY) &&
      !b.closest("[data-export-bar]") &&
      !b.closest("table") &&
      b.querySelector('svg[class*="lucide-plus"]') &&
      /add|new|create|record/i.test(b.textContent || ""),
  );
  if (addBtn?.parentElement) {
    if (addBtn.parentElement.querySelector(":scope > [data-placed]")) return;
    addBtn.parentElement.insertBefore(wrap, addBtn);
    if (addBtn.closest(".crm-bookings-toolbar, .payment-filter-row")) {
      wrap.dataset.placed = "1";
      wrap.dataset.table = "1";
      return;
    }
    // title on the left; Export + Add pushed together to the right on desktop,
    // stacked left-aligned (full row start) on mobile. Mirror the Add button's
    // vertical offset so the two stay on one line.
    wrap.classList.add(
      "self-start",
      "md:self-auto",
      "md:ml-auto",
      "md:mr-3",
      "shrink-0",
    );
    wrap.style.marginTop = getComputedStyle(addBtn).marginTop;
    wrap.style.marginBottom = getComputedStyle(addBtn).marginBottom;
    // Mobile: keep Export + Add on ONE row. Row-wrap the header, give the other
    // children (title etc.) a full-width line of their own, and space the pair.
    const row = addBtn.parentElement as HTMLElement;
    row.style.flexDirection = "row";
    row.style.flexWrap = "wrap";
    row.style.alignItems = "center";
    row.style.columnGap = "0.75rem";
    row.style.rowGap = "0.75rem";
    Array.from(row.children).forEach((c) => {
      if (c !== wrap && c.tagName !== "BUTTON")
        c.classList.add("basis-full", "md:basis-auto");
    });
    wrap.classList.remove("self-start");
    wrap.classList.add("mr-0");
    wrap.style.marginRight = "0";
    addBtn.style.marginTop = "0";
    wrap.style.marginTop = "0";
    wrap.style.marginBottom = "0";
    wrap.dataset.placed = "1";
    wrap.dataset.table = "1";
    return;
  }
  // No "Add" button on this page: leave Export where it was built — at the
  // right end of the table's own toolbar row — instead of floating it over a
  // heading (which overlapped other controls, e.g. on Loans and Reports).
}

// pages that should not get the filter / export toolbar
const NO_TOOLBAR_PATHS: string[] = [];
// pages that keep only the Export button (moved beside the page's main button)
const EXPORT_ONLY_PATHS = [
  "/receive-payments",
  "/branch",
  "/company",
  "/staff",
  "/clients",
  "/loans",
  "/reimbursements",
  "/inventory",
  "/daily-expenses",
];

function addExportBars() {
  if (NO_TOOLBAR_PATHS.includes(window.location.pathname.replace(/\/+$/, ""))) {
    document
      .querySelectorAll<HTMLElement>("[data-export-bar], [data-placed]")
      .forEach((n) => n.remove());
    return;
  }
  // an export control that was moved to a header goes away with its table
  document.querySelectorAll<HTMLElement>("[data-placed]").forEach((w) => {
    const alive = Array.from(
      document.querySelectorAll<HTMLTableElement>("table[data-exp]"),
    ).some((t) => exportWraps.get(t) === w);
    if (!alive) w.remove();
  });
  document.querySelectorAll<HTMLElement>("[data-export-bar]").forEach((bar) => {
    if (!bar.nextElementSibling?.querySelector("table")) bar.remove();
  });
  document.querySelectorAll<HTMLTableElement>("table").forEach((table) => {
    if (table.closest(OVERLAY) || table.closest("[data-no-toolbar]")) return;
    if (!table.dataset.exp) {
      if (bodyRows(table).length < 1 || table.querySelectorAll("thead th").length < 2) return;
      table.dataset.exp = "1";
      const wrap =
        (table.closest(".overflow-x-auto") as HTMLElement) ||
        table.parentElement!;
      const bar = buildToolbar(table);
      wrap.parentElement?.insertBefore(bar, wrap);
    }
    // rows re-render when data changes: keep filters and bulk cells in step
    const bar = (table.closest(".overflow-x-auto") || table.parentElement)
      ?.previousElementSibling as HTMLElement | null;
    if (bar?.dataset.exportBar && states.has(table)) {
      applyFilters(table);
      syncBulk(table, bar);
      placeExport(table);
      syncExtraExportItems(table);
      syncToolbarAdd(table, bar);
      // nothing left in the toolbar once Export moved to the header: drop the empty row
      const exportOnly = EXPORT_ONLY_PATHS.includes(window.location.pathname.replace(/\/+$/, ""));
      bar.style.display = Array.from(bar.children).some((c) => !(c as HTMLElement).classList.contains("flex-1")) ? "" : "none";
    }
  });
}

// Red "*" on every required field: labels that already end in "*" and labels
// whose input / select / textarea has the `required` attribute.
const REQ_FIELD =
  'input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]),select,textarea';
function markRequired() {
  document.querySelectorAll<HTMLLabelElement>("label").forEach((label) => {
    if (label.closest("[data-no-req]")) return;
    const own = label.querySelector("[data-req]");
    const redStar = Array.from(label.querySelectorAll("span")).some(
      (sp) => sp.textContent?.trim() === "*" && !sp.hasAttribute("data-req"),
    );
    let control: Element | null = null;
    if (label.htmlFor) control = document.getElementById(label.htmlFor);
    if (!control) control = label.querySelector(REQ_FIELD);
    if (!control) {
      const parent = label.parentElement;
      const cand = parent ? Array.from(parent.querySelectorAll(REQ_FIELD)) : [];
      control =
        cand.find(
          (c) =>
            label.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING,
        ) || null;
    }
    const isRequired = !!control && (control as HTMLInputElement).required;
    // plain-text "*" at the end of the label text
    let textStar = false;
    const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
    let n: Node | null;
    while ((n = walker.nextNode())) {
      if (
        /\*\s*$/.test(n.nodeValue || "") &&
        !(n.parentElement && n.parentElement.hasAttribute("data-req"))
      ) {
        textStar = true;
        n.nodeValue = (n.nodeValue || "").replace(/\s*\*\s*$/, " ");
      }
    }
    if (redStar) return;
    if (!(textStar || isRequired)) {
      own?.remove();
      return;
    }
    if (!own) {
      const star = document.createElement("span");
      star.dataset.req = "1";
      star.className = "text-red-500";
      star.textContent = "*";
      label.appendChild(star);
    }
  });
}

function markPrimaryActions() {
  document.querySelectorAll<HTMLButtonElement>(".crm-layout button").forEach((button) => {
    if (button.closest("table, nav, .crm-sidebar, .crm-export-options, .crm-client-filter-panel, .crm-filter-panel")) return;
    const label = (button.textContent || "").trim();
    if (/^(add|create|new|save|update|submit)\b/i.test(label) &&
        !/delete|remove/i.test(label)) {
      button.dataset.crmPrimary = "1";
      if (!button.getAttribute("aria-label")) button.setAttribute("aria-label", label);
      if (!button.title) button.title = label;
    }
  });
}

// Compact existing search/action groups without moving React-owned controls.
function compactControlRows() {
  document.querySelectorAll<HTMLElement>(".crm-bookings-toolbar [data-crm-control-row], .crm-bookings-toolbar[data-crm-control-row]").forEach((row) => delete row.dataset.crmControlRow);
  const liveMenus = new Set(Array.from(document.querySelectorAll<HTMLTableElement>("table[data-exp]"))
    .map((table) => filterMenus.get(table)).filter(Boolean));
  document.querySelectorAll<HTMLElement>("[data-crm-floating-filter]").forEach((menu) => {
    if (!liveMenus.has(menu as HTMLDetailsElement)) menu.remove();
  });
  document.querySelectorAll<HTMLInputElement>(
    ".crm-workspace-content input[placeholder*='Search'], .crm-workspace-content input[placeholder*='search']"
  ).forEach((input) => {
    if (input.closest("details, table, .fixed, .crm-bookings-toolbar")) return;
    let parent = input.parentElement;
    for (let depth = 0; parent && depth < 5; depth++, parent = parent.parentElement) {
      if (parent.classList.contains("crm-workspace-content")) break;
      if (parent.querySelector("table")) break;
      if (parent.querySelector("button") && /flex|grid/.test(parent.className)) {
        parent.dataset.crmControlRow = "1";
        const page = parent.closest(".crm-workspace-content");
        const table = Array.from(page?.querySelectorAll<HTMLTableElement>("table[data-exp]") || [])
          .find((t) => Boolean(parent!.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING));
        const menu = table && filterMenus.get(table);
        const searchGroup = Array.from(parent.children).find((child) => child.contains(input));
        if (menu && searchGroup && menu.parentElement !== parent) {
          menu.dataset.crmFloatingFilter = "1";
          searchGroup.after(menu);
        }
        break;
      }
    }
  });
}

// Keep the original search input as the source of truth for each page.
// Identify each page's search and action groups without moving React elements.
function markPageToolbars() {
  document.querySelectorAll<HTMLInputElement>(
    ".crm-workspace-content input[placeholder*='search' i], .crm-workspace-content input[type='search']"
  ).forEach(input => {
    if (input.closest(".fixed, table, details, [role='dialog'], .crm-client-filter-panel, .crm-filter-panel, .crm-dropdown-panel")) return;
    const page = input.closest(".crm-workspace-content");
    let row = input.parentElement;
    for (let depth = 0; row && row !== page && depth < 6; depth++, row = row.parentElement) {
      if (row.querySelector("table, h1, h2")) break;
      const group = Array.from(row.children).find(child => child.contains(input));
      if (!group || group === input) continue;
      const siblings = Array.from(row.children).filter(child => child !== group);
      if (!siblings.some(child => child.matches("button, details") || child.querySelector("button, summary"))) continue;
      if (!/flex|grid|toolbar|filter-row|actions-row/.test(row.className)) continue;
      row.classList.add("crm-page-toolbar");
      group.classList.add("crm-toolbar-search");
      siblings.forEach(child => child.classList.add("crm-toolbar-actions"));
      break;
    }
  });
}

function markMobileControls() {
  document.querySelectorAll<HTMLElement>(".crm-workspace-content .crm-mobile-card-heading").forEach(heading => {
    heading.parentElement?.classList.add("crm-separated-card");
    heading.parentElement?.parentElement?.classList.add("crm-separated-cards");
  });
  document.querySelectorAll<HTMLElement>(".crm-workspace-content button, .crm-workspace-content summary").forEach(control => {
    if (control.closest(".fixed, table, .crm-client-filter-panel, .crm-filter-panel")) return;
    const label = (control.textContent || "").trim();
    if (!/^filters\s*[⌄▾]?$/i.test(label) && !control.querySelector("svg.lucide-filter")) return;
    control.classList.add("crm-icon-filter");
    if (!control.hasAttribute("aria-label")) control.setAttribute("aria-label", "Filters");
    if (!control.title) control.title = "Filters";
  });
}

// Phones: tables become Branch-style cards (heading strip, label/value grid,
// actions at the bottom). Tables that already have their own mobile card view
// (they sit in a "hidden md:block" wrapper) and editable grids are left alone.
const TITLE_COLS = [/name/i, /client/i, /staff|crew|employee/i, /user/i, /item|title|service|category/i, /booking|invoice/i];
function hiddenOnPhone(el: Element) {
  for (let node: Element | null = el; node && !node.classList.contains("crm-workspace-content"); node = node.parentElement) {
    if (node.classList.contains("hidden") && /(^|\s)(sm|md|lg|xl):(block|table|flex|grid|inline-block)/.test(node.className)) return true;
  }
  return false;
}
function markCardTables() {
  document.querySelectorAll<HTMLTableElement>(".crm-workspace-content table").forEach((table) => {
    if (table.closest(`${OVERLAY}, .fixed, [role='dialog'], [data-no-cards]`) || hiddenOnPhone(table) ||
        table.querySelector("tbody :is(input:not([type='checkbox']), select, textarea)")) {
      table.classList.remove("crm-card-table");
      return;
    }
    const heads = headCells(table).map((h) => (h.innerText || h.textContent || "").trim());
    if (heads.length < 2) return;
    table.classList.add("crm-card-table");
    const wrap = (table.closest(".overflow-x-auto") as HTMLElement) || table.parentElement;
    wrap?.classList.add("crm-card-table-wrap");
    const actionCol = heads.findIndex((h) => /^actions?$/i.test(h));
    const flagged = Array.from(table.querySelectorAll<HTMLElement>("thead th")).findIndex((h) => h.hasAttribute("data-card-title"));
    let titleCol = flagged;
    for (const re of TITLE_COLS) {
      if (titleCol >= 0) break;
      titleCol = heads.findIndex((h, i) => i !== actionCol && re.test(h));
    }
    if (titleCol < 0) titleCol = heads.findIndex((h, i) => h && i !== actionCol);
    bodyRows(table).forEach((row) => {
      const cells = cellsOf(row);
      const single = cells.length === 1 || cells.some((c) => c.colSpan >= heads.length);
      row.toggleAttribute("data-card-message", single);
      cells.forEach((cell, i) => {
        const label = heads[i] || "";
        if (cell.dataset.label !== label) cell.dataset.label = label;
        const onlyControls = cell.querySelector("button, a") &&
          !(cell.innerText || "").replace(/\s+/g, "").replace(/(edit|delete|view|print|download|share|pdf)/gi, "").length;
        cell.toggleAttribute("data-card-title", i === titleCol && !single);
        cell.toggleAttribute("data-card-actions", !single && (i === actionCol || (i !== titleCol && Boolean(onlyControls))));
        cell.toggleAttribute("data-card-empty", !(cell.innerText || "").trim() &&
          !cell.querySelector("img, svg, button, input, a, select"));
      });
      // Two columns: a value left alone on the last line gets the whole width.
      const plain = cells.filter((c) => !c.matches("[data-card-title], [data-card-actions], [data-card-empty], .bulk-cell"));
      plain.forEach((c, i) => c.toggleAttribute("data-card-wide", plain.length % 2 === 1 && i === plain.length - 1));
    });
  });
}

// Phones: menus opened from small icon buttons are anchored to that button, so
// they can hang off either edge of the screen. Slide them back inside.
const POPUPS = ".crm-client-filter-panel, .crm-filter-panel, .crm-export-options, .absolute[class*='top-full'][class*='shadow']";
function keepPopupsOnScreen() {
  if (!window.matchMedia("(max-width: 767px)").matches) return;
  const margin = 12;
  document.querySelectorAll<HTMLElement>(POPUPS).forEach((popup) => {
    const anchor = popup.offsetParent;
    if (!anchor) return; // closed
    const anchorBox = anchor.getBoundingClientRect();
    popup.style.maxWidth = `${window.innerWidth - margin * 2}px`;
    if (anchorBox.width < 100) {
      popup.style.right = "auto";
      popup.style.minWidth = "200px";
    }
    // offsetLeft/offsetWidth ignore the opening animation's transform.
    const left = anchorBox.left + popup.offsetLeft;
    const maxLeft = window.innerWidth - margin - popup.offsetWidth;
    const target = Math.max(margin, Math.min(left, maxLeft));
    if (Math.abs(target - left) < 1) return;
    popup.style.right = "auto";
    popup.style.left = `${target - anchorBox.left}px`;
  });
}

export function installUiEnhancer() {
  if (window.location.pathname.startsWith("/public/")) return; // headless PDF pages
  patchNative();
  document.addEventListener("input", limitDigits, true);
  document.addEventListener("click", (event) => {
    document.querySelectorAll<HTMLDetailsElement>(".crm-table-filters[open]").forEach((filter) => {
      if (!filter.contains(event.target as Node)) filter.open = false;
    });
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      document.querySelectorAll<HTMLDetailsElement>(".crm-table-filters[open]").forEach((filter) => { filter.open = false; });
    }
  });
  let t: number | undefined;
  const run = () => {
    clearTimeout(t);
    t = window.setTimeout(() => {
      enhanceFields();
      markRequired();
      tagStatCards();
      addExportBars();
      compactControlRows();
      markMobileControls();
      markPageToolbars();
      markPrimaryActions();
      markCardTables();
      keepPopupsOnScreen(); // icon buttons have their final size only now
    }, 120);
  };
  document.addEventListener("toggle", keepPopupsOnScreen, true); // <details> menus
  // Filter buttons animate to icon size, which moves the menu they anchor.
  document.addEventListener("transitionend", (event) => {
    if ((event.target as Element).matches?.(".crm-icon-filter")) keepPopupsOnScreen();
  });
  const onMutate = () => {
    keepPopupsOnScreen();
    staggerPageReveals();
    run();
  };
  new MutationObserver(onMutate).observe(document.body, {
    childList: true,
    subtree: true,
  });
  staggerPageReveals();
  run();
}

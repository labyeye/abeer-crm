/** Changes to a block that is already part of the document. */
export type BlockEdit = {
  dx?: number; dy?: number; scale?: number; hidden?: boolean; text?: string;
  color?: string; fill?: string; font?: string; bold?: boolean; italic?: boolean;
  /** Text size as a factor of the original; unlike `scale` the page reflows. */
  size?: number;
  align?: "left" | "center" | "right";
  borderColor?: string; borderWidth?: number; radius?: number;
  pad?: number; stripe?: string; src?: string;
  /** With `hidden`: also give up the space. */
  collapse?: boolean;
  /** Table columns only. */
  width?: number; order?: number;
};

export type TableInfo = {
  id: string; el: HTMLTableElement; keys: string[];
  rows: { el: HTMLElement; cells: { el: HTMLElement; from: number; span: number }[] }[];
  /** False when merged cells (totals) would end up under the wrong column. */
  sortable: boolean;
};
export type FoundBlock = {
  key: string; label: string; el: HTMLElement; text?: boolean; styleOnly?: boolean;
  kind?: "page" | "box" | "text" | "image" | "table" | "section" | "head" | "col";
  /** Column cells, when the block is more than one element. */
  els?: HTMLElement[];
  /** Element holding the words, when it is not `el` itself. */
  textEl?: HTMLElement;
  /** Editable wording; live values stay as {{value}} / {{1}} and are filled in from `vars`. */
  template?: string; vars?: Record<string, string>;
  table?: TableInfo; column?: number;
};

// Things in the page that are not part of the document.
export const OVERLAY = "[data-design-layer], .layer-stage, [data-export-bar]";
const INLINE = /^(SPAN|STRONG|B|EM|I|U|SMALL|BR|SUP|SUB)$/;
const clean = (s: string | null | undefined) => (s || "").replace(/\s+/g, " ").trim();
const slug = (s: string) =>
  s.toLowerCase().replace(/[^\p{L}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 40);
const short = (s: string) => (s.length > 32 ? s.slice(0, 31) + "…" : s);
const letters = (s: string) => s.replace(/[^\p{L}]/gu, "").length;
const isDate = (s: string) => /^\d{1,2}[ ./-]\w+[ ./-]\d{2,4}$/.test(s);
const isValue = (s: string) => letters(s) < 3 || isDate(s);

function isLeaf(el: HTMLElement) {
  if (!clean(el.textContent)) return false;
  if (!el.children.length) return true;
  return Array.from(el.childNodes).some((n) => n.nodeType === 3 && clean(n.textContent)) &&
    Array.from(el.querySelectorAll("*")).every((n) => INLINE.test(n.tagName));
}

/** Splits wording from live data, so changing a label never freezes a date or an amount. */
function wording(text: string): Pick<FoundBlock, "template" | "vars"> & { name: string } {
  const pair = text.match(/^([^:]{2,40}):\s*(.+)$/);
  if (pair) return { name: pair[1], template: `${pair[1]}: {{value}}`, vars: { value: pair[2] } };
  const vars: Record<string, string> = {};
  let n = 0;
  const template = text.replace(/₹?\s?\d[\d,.]*/g, (match) => {
    const lead = match.match(/^\s*/)![0];
    vars[++n] = match.slice(lead.length);
    return `${lead}{{${n}}}`;
  });
  return { name: text.replace(/[:\s]+$/, ""), template, vars };
}

function readTable(el: HTMLTableElement): TableInfo | null {
  const headRow = el.tHead?.rows[el.tHead.rows.length - 1];
  if (!headRow || el.tHead!.rows.length !== 1 || Array.from(headRow.cells).some((c) => c.colSpan > 1)) return null;
  const names = Array.from(headRow.cells).map((c) => slug(clean(c.textContent)) || "column");
  const id = `${names[0]}-${names.length}`;
  const keys = names.map((name, i) => `${id}:${names.indexOf(name) === i ? name : `${name}-${i}`}`);
  const rows = Array.from(el.rows).map((row) => {
    let from = 0;
    return {
      el: row as HTMLElement,
      cells: Array.from(row.cells).map((c) => {
        const cell = { el: c as HTMLElement, from, span: c.colSpan };
        from += c.colSpan;
        return cell;
      }),
    };
  });
  const sortable = rows.every(({ cells }) => cells.length === names.length || (cells.length === 1 && cells[0].span >= names.length));
  return { id, el, keys, rows, sortable };
}

/**
 * Editable blocks of a page, parents before children. The invoice names its own
 * with data-edit; reports are recognised by structure, so their templates stay
 * untouched. Keys come from the wording, so they hold across pages and data.
 * Call this on the original page, before a design is applied.
 */
export function findBlocks(page: HTMLElement): FoundBlock[] {
  const found: FoundBlock[] = [{ key: "page", label: "Whole page", el: page, styleOnly: true, kind: "page" }];
  const named = Array.from(page.querySelectorAll<HTMLElement>("[data-edit]"));
  if (named.length)
    return found.concat(named.map((el) => ({
      key: el.dataset.edit!, label: el.dataset.editLabel || el.dataset.edit!, el,
      text: el.dataset.editText !== undefined, styleOnly: el.dataset.editStyle !== undefined,
    })));

  const all = Array.from(page.querySelectorAll<HTMLElement>("*")).filter((el) => !el.closest(OVERLAY));
  const logo = all.find((el) => el.tagName === "IMG");
  const title = all.find((el) => /^H[12]$/.test(el.tagName));
  const signature = all.find((el) => /^(P|DIV|SPAN)$/.test(el.tagName) && !el.children.length && /signat/i.test(el.textContent || ""));
  let images = 0, loose = 0;

  const addText = (el: HTMLElement) => {
    const text = clean(el.textContent);
    if (el === title || el === signature) {
      found.push({ key: el === title ? "title" : "signature", label: el === title ? "Title" : "Signature", el, text: true, template: text, kind: "text" });
      return;
    }
    const previous = clean(el.previousElementSibling?.textContent);
    const paired = Boolean(previous) && (previous.endsWith(":") ||
      (el.tagName === "SPAN" && el.previousElementSibling?.tagName === "SPAN" && !isValue(previous)));
    if (paired || isValue(text)) {
      // A bare number or name: named after its caption, wording not editable.
      const siblings = Array.from(el.parentElement!.children);
      const caption = paired ? previous : clean(siblings[0]?.textContent);
      const name = caption && siblings[0] !== el && !isValue(caption) ? caption.replace(/:$/, "") : "";
      const at = paired ? 1 : siblings.indexOf(el);
      found.push({
        key: name ? `value:${slug(name)}-${at}` : `value:${++loose}`,
        label: name ? `${short(name)} (value)` : `Value ${short(text)}`, el, kind: "text",
      });
      return;
    }
    const { name, ...rest } = wording(text);
    found.push({ key: `text:${slug(name)}`, label: short(clean(name.replace(/₹?\d[\d,.]*/g, ""))), el, text: true, kind: "text", ...rest });
  };

  const addTable = (table: TableInfo) => {
    const { el } = table, heads = table.rows[0].cells.map((c) => c.el);
    found.push({ key: `table:${table.id}`, label: "Whole table", el, kind: "table", table });
    found.push({ key: "table-head", label: "Table heading", el: el.tHead!, styleOnly: true, kind: "section", table });
    Array.from(el.tBodies).forEach((body) =>
      found.push({ key: "table-body", label: "Table rows", el: body, styleOnly: true, kind: "section", table }));
    heads.forEach((head, column) => {
      const name = short(clean(head.textContent) || `Column ${column + 1}`);
      const inner = [head, ...Array.from(head.querySelectorAll<HTMLElement>("*"))].find(isLeaf);
      found.push({ key: `head:${table.keys[column]}`, label: `Heading: ${name}`, el: head, styleOnly: true, kind: "head", table, column,
        text: Boolean(inner), textEl: inner, template: clean(inner?.textContent) });
      const els = table.rows.slice(1).flatMap((r) => r.cells.filter((c) => c.span === 1 && c.from === column).map((c) => c.el));
      found.push({ key: `col:${table.keys[column]}`, label: `Column: ${name}`, el: els[0] || head, els, styleOnly: true, kind: "col", table, column });
    });
    // Total and message rows have wording of their own.
    table.rows.slice(1).filter((r) => r.el.parentElement!.tagName === "TFOOT" || r.cells.some((c) => c.span > 1)).forEach((r) => walk(r.el));
  };

  const walk = (parent: HTMLElement) => {
    for (const el of Array.from(parent.children) as HTMLElement[]) {
      if (/^(STYLE|SCRIPT|COLGROUP)$/.test(el.tagName) || el.matches(OVERLAY)) continue;
      if (el.tagName === "IMG") {
        found.push({ key: el === logo ? "logo" : `image:${++images}`, label: el === logo ? "Logo" : `Image ${images}`, el, kind: "image" });
        continue;
      }
      if (el.tagName === "TABLE") {
        const table = readTable(el as HTMLTableElement);
        if (table) { addTable(table); continue; }
      }
      if (isLeaf(el)) { addText(el); continue; }
      const first = all.find((n) => el.contains(n) && n !== el && isLeaf(n));
      if (first && !/^(TBODY|THEAD|TFOOT|TR)$/.test(el.tagName)) {
        const css = getComputedStyle(el);
        const framed = ["Top", "Right", "Bottom", "Left"].some((s) => parseFloat(css[`border${s}Width` as "borderTopWidth"]) > 0) ||
          !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(css.backgroundColor);
        const lines = Array.from(el.children).filter((c) => isLeaf(c as HTMLElement) && c.tagName !== "SPAN").length > 1;
        if (framed || lines || css.display === "grid") {
          const name = wording(clean(first.textContent)).name;
          const type = framed ? "box" : "group";
          const header = logo && el.contains(logo) && !el.querySelector("table");
          found.push({ key: `${type}:${slug(name) || "plain"}`, label: header ? "Header" : `${framed ? "Box" : "Group"}: ${short(name)}`, el, kind: "box" });
        }
      }
      walk(el);
    }
  };
  walk(page);

  // Same wording at two levels (a box in a box) must not share one edit.
  const owner = new Map<string, FoundBlock[]>();
  for (const b of found) {
    if (b.kind !== "box") continue;
    const same = owner.get(b.key) || [];
    const depth = same.filter((o) => o.el.contains(b.el)).length;
    owner.set(b.key, [...same, b]);
    if (depth) { b.key += `-in${depth}`; b.label += ` (inner${depth > 1 ? ` ${depth}` : ""})`; }
  }
  return found;
}

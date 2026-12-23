import { BlockEdit, findBlocks, FoundBlock, OVERLAY, TableInfo } from "./blocks";

type Original = {
  css: string | null; attrs: Map<string, string | null>;
  nodes?: Node[]; /** What we put in, to notice when React has changed it since. */ shown?: string; row?: boolean;
};
export type Originals = Map<HTMLElement, Original>;

/** Blocks as found before the design was applied; the editor needs these. */
const foundOn = new WeakMap<HTMLElement, FoundBlock[]>();
export const blocksOf = (page: HTMLElement) => foundOn.get(page) || findBlocks(page);

const SIDES = ["top", "right", "bottom", "left"];
const isCell = (n: HTMLElement) => /^(TH|TD)$/.test(n.tagName);
const important = (el: HTMLElement, property: string, value: string) => el.style.setProperty(property, value, "important");

export function restore(originals: Originals) {
  originals.forEach(({ css, attrs, nodes, shown, row }, el) => {
    if (css === null) el.removeAttribute("style");
    else el.style.cssText = css;
    attrs.forEach((value, name) => (value === null ? el.removeAttribute(name) : el.setAttribute(name, value)));
    if (!nodes) return;
    // The document may have re-rendered: never bring back what it replaced.
    if (row ? nodes.length === el.childNodes.length && nodes.every((n) => n.parentNode === el) : el.textContent === shown)
      el.replaceChildren(...nodes);
  });
  originals.clear();
}

export function applyDesign(pages: HTMLElement[], blocks: Record<string, BlockEdit>, originals: Originals) {
  const save = (el: HTMLElement) => {
    let o = originals.get(el);
    if (!o) originals.set(el, (o = { css: el.getAttribute("style"), attrs: new Map() }));
    return o;
  };
  const setAttr = (el: HTMLElement, name: string, value: string) => {
    const o = save(el);
    if (!o.attrs.has(name)) o.attrs.set(name, el.getAttribute(name));
    el.setAttribute(name, value);
  };
  const perPage = pages.map((page) => {
    const found = findBlocks(page);
    foundOn.set(page, found);
    return found;
  });
  // One page with merged cells fixes the column order on every page.
  const tables = new Set(perPage.flat().flatMap((b) => (b.table ? [b.table] : [])));
  const fixed = new Set([...tables].filter((t) => !t.sortable).map((t) => t.id));
  tables.forEach((t) => { t.sortable = !fixed.has(t.id); });

  perPage.forEach((found) => found.forEach((b) => { if (blocks[b.key]) applyBlock(b, blocks[b.key], save, setAttr); }));
  tables.forEach((t) => applyColumns(t, blocks, save, setAttr));
}

type Save = (el: HTMLElement) => Original;
type SetAttr = (el: HTMLElement, name: string, value: string) => void;

function applyBlock(block: FoundBlock, edit: BlockEdit, save: Save, setAttr: SetAttr) {
  const { el, kind } = block;
  const roots = block.els || [el];
  const inside = roots.flatMap((r) => Array.from(r.querySelectorAll<HTMLElement>("*")))
    .filter((n) => n.tagName !== "STYLE" && (kind !== "page" || !n.closest(OVERLAY)));
  const nodes = [...roots, ...inside];
  const each = (list: HTMLElement[], change: (n: HTMLElement) => void) => list.forEach((n) => { save(n); change(n); });
  const deep = (property: string, value: string) => each(nodes, (n) => important(n, property, value));
  save(el);

  if (edit.text !== undefined && block.text) {
    const target = block.textEl || el, o = save(target);
    const text = edit.text.replace(/\{\{(\w+)\}\}/g, (all, name: string) => block.vars?.[name] ?? (block.template ? "" : all));
    o.nodes = Array.from(target.childNodes);
    target.replaceChildren(...text.split("\n").flatMap((line, i) => (i ? [document.createElement("br"), line] : [line])));
    o.shown = target.textContent || "";
  }
  if (edit.src && el.tagName === "IMG") {
    setAttr(el, "src", edit.src);
    important(el, "object-fit", "contain");
  }
  if (!block.styleOnly) {
    if (edit.dx || edit.dy) {
      // Blocks the template already places absolutely keep that and are shifted.
      if (getComputedStyle(el).position === "absolute") {
        el.style.marginLeft = `${edit.dx || 0}px`; el.style.marginRight = `${-(edit.dx || 0)}px`;
        el.style.marginTop = `${edit.dy || 0}px`; el.style.marginBottom = `${-(edit.dy || 0)}px`;
      } else {
        el.style.position = "relative";
        el.style.left = `${edit.dx || 0}px`;
        el.style.top = `${edit.dy || 0}px`;
      }
    }
    if (edit.scale && edit.scale !== 1) {
      el.style.transform = `scale(${edit.scale})`;
      el.style.transformOrigin = "0 0";
    }
    if (edit.hidden) important(el, edit.collapse ? "display" : "visibility", edit.collapse ? "none" : "hidden");
  }
  if (edit.size && edit.size !== 1) {
    const sizes = nodes.map((n) => { const c = getComputedStyle(n); return [parseFloat(c.fontSize), parseFloat(c.lineHeight)]; });
    nodes.forEach((n, i) => {
      save(n);
      important(n, "font-size", `${sizes[i][0] * edit.size!}px`);
      if (sizes[i][1]) important(n, "line-height", `${sizes[i][1] * edit.size!}px`);
    });
  }
  if (edit.color) deep("color", edit.color);
  if (edit.font) deep("font-family", edit.font);
  if (edit.bold !== undefined) deep("font-weight", edit.bold ? "700" : "400");
  if (edit.italic) deep("font-style", "italic");
  if (edit.align) {
    deep("text-align", edit.align);
    each(nodes.filter((n) => {
      const c = getComputedStyle(n);
      return c.display === "flex" && c.flexDirection === "row" && n.children.length < 2;
    }), (n) => important(n, "justify-content", edit.align === "left" ? "flex-start" : edit.align === "right" ? "flex-end" : "center"));
  }

  const paint = (n: HTMLElement, value: string) => {
    important(n, "background", value);
    n.style.setProperty("print-color-adjust", "exact");
    n.style.setProperty("-webkit-print-color-adjust", "exact");
  };
  if (edit.fill) each(kind === "page" ? [el] : [...roots, ...inside.filter((n) => n.tagName === "TR" || isCell(n))], (n) => paint(n, edit.fill!));
  if (edit.stripe)
    Array.from(el.children).forEach((row, i) => {
      if (i % 2) each([row, ...Array.from(row.children)] as HTMLElement[], (n) => paint(n, edit.stripe!));
    });

  if (edit.borderColor || edit.borderWidth !== undefined) {
    const many = kind === "page" || kind === "table" || kind === "section";
    (many ? nodes : roots).forEach((n) => {
      const c = getComputedStyle(n);
      let sides = SIDES.filter((s) => parseFloat(c.getPropertyValue(`border-${s}-width`)) > 0);
      if (!sides.length && !many && edit.borderWidth) sides = SIDES;
      if (!sides.length) return;
      save(n);
      for (const s of sides) {
        if (edit.borderColor) important(n, `border-${s}-color`, edit.borderColor);
        if (edit.borderWidth !== undefined) {
          important(n, `border-${s}-width`, `${edit.borderWidth}px`);
          important(n, `border-${s}-style`, "solid");
        }
      }
    });
  }
  if (edit.radius !== undefined) each(roots, (n) => important(n, "border-radius", `${edit.radius}px`));
  if (edit.pad !== undefined) {
    const cells = kind === "page" || kind === "box" ? [] : nodes.filter(isCell);
    each(cells.length ? cells : [el], (n) => {
      for (const s of cells.length ? ["top", "bottom"] : SIDES) important(n, `padding-${s}`, `${edit.pad}px`);
    });
  }
}

/** Column numbers in the order they are shown. */
export const columnOrder = (table: TableInfo, blocks: Record<string, BlockEdit>) => {
  const at = (i: number) => blocks[`col:${table.keys[i]}`]?.order ?? i;
  return table.keys.map((_, i) => i).sort((a, b) => at(a) - at(b) || a - b);
};

function applyColumns(table: TableInfo, blocks: Record<string, BlockEdit>, save: Save, setAttr: SetAttr) {
  const edits = table.keys.map((key) => blocks[`col:${key}`] || {});
  const group = table.el.querySelector<HTMLElement>(":scope > colgroup");
  const cols = group && group.children.length === edits.length ? Array.from(group.children) as HTMLElement[] : [];
  const hide = (el: HTMLElement) => { save(el); important(el, "display", "none"); };

  if (edits.some((e) => e.hidden)) {
    cols.forEach((col, i) => { if (edits[i].hidden) hide(col); });
    for (const { cells } of table.rows)
      for (const { el, from, span } of cells) {
        const gone = edits.slice(from, from + span).filter((e) => e.hidden).length;
        if (gone && gone === Math.min(span, edits.length)) hide(el);
        else if (gone) setAttr(el, "colspan", String(span - gone));
      }
  }
  edits.forEach((e, i) => {
    if (!e.width) return;
    [table.rows[0].cells[i].el, cols[i]].forEach((el) => { if (el) { save(el); important(el, "width", `${e.width}px`); } });
  });
  const order = columnOrder(table, blocks);
  if (!table.sortable || order.every((column, i) => column === i)) return;
  const sort = (el: HTMLElement, children: HTMLElement[]) => {
    const o = save(el);
    o.nodes = Array.from(el.childNodes); o.row = true;
    el.append(...order.map((i) => children[i]));
  };
  table.rows.forEach((r) => { if (r.cells.length === order.length) sort(r.el, r.cells.map((c) => c.el)); });
  if (group && cols.length) sort(group, cols);
}

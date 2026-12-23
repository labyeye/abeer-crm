import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Circle, EyeOff, ImagePlus, Minus, Palette, Redo2, RotateCcw, Save, Square, Type, Undo2, X } from "lucide-react";
import { designAPI } from "../../services/api";
import DesignedDocument, {
  DesignEditorContext, DocDesign, DocLayer, emptyDesign, isEmptyDesign, loadDocumentDesign, setCachedDesign,
} from "./DesignedDocument";
import { blocksOf, columnOrder } from "./applyDesign";
import { BlockEdit } from "./blocks";
import BlockProperties, { BlockInfo as Properties } from "./BlockProperties";
import { applyTheme, THEMES } from "./themes";
import LayerStage, { InlineText, Patch, StageItem } from "./LayerStage";
import LayerProperties from "./LayerProperties";
import { Kind, readImage, uid } from "./types";
import { useHistory } from "./useHistory";
import { useDesignerKeys } from "./useDesignerKeys";
import "../idCards/id-card-designer.css";
import "./designer.css";

type Props = {
  type: string;
  title: string;
  fields?: Record<string, string | undefined>;
  /** Class the document normally sits in, so it looks the same here. */
  className?: string;
  /** Set when the document does not already wrap itself in DesignedDocument. */
  wrap?: boolean;
  children: ReactNode;
  onClose: () => void;
};
type BlockInfo = Properties & { size: number; gone: boolean; box: StageItem };

const BLOCK = "block:";
const LABELS: Partial<Record<Kind, string>> = { rect: "Rectangle", circle: "Circle", line: "Line", image: "Image" };
const hex = (css: string, empty: string) => {
  const [r, g, b, a] = (css.match(/[\d.]+/g) || []).map(Number);
  return b === undefined || a === 0 ? empty : "#" + [r, g, b].map((n) => Math.round(n).toString(16).padStart(2, "0")).join("");
};
const errorText = (e: unknown) => (e instanceof Error && e.message) || "Please try again.";

function Editor({ type, title, fields, className, wrap, children, onClose, initial }: Props & { initial: DocDesign }) {
  const history = useHistory<DocDesign>(initial);
  const { value: design, commit } = history;
  const [selected, setSelected] = useState<string | null>(null);
  const [pages, setPages] = useState<HTMLElement[]>([]);
  const [pageIndex, setPageIndex] = useState(0);
  const [blocks, setBlocks] = useState<BlockInfo[]>([]);
  const [size, setSize] = useState({ w: 794, h: 1123, docW: 794, docH: 1123 });
  const [room, setRoom] = useState(800);
  const [zoom, setZoom] = useState(1);
  const [notice, setNotice] = useState("");
  const [overflow, setOverflow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(initial);
  const canvas = useRef<HTMLDivElement>(null);
  const doc = useRef<HTMLDivElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const page = pages[Math.min(pageIndex, pages.length - 1)];
  const dirty = design !== saved;

  useEffect(() => {
    const el = canvas.current!;
    const observer = new ResizeObserver(() => setRoom(el.clientWidth - 40));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const scale = Math.min(1, Math.max(0.2, room / size.docW)) * zoom;

  const latest = useRef({ design, pageIndex });
  latest.current = { design, pageIndex };
  const onApplied = useCallback((found: HTMLElement[]) => {
    setPages((old) => (old.length === found.length && old.every((p, i) => p === found[i]) ? old : found));
    const current = found[Math.min(latest.current.pageIndex, found.length - 1)];
    if (!current || !doc.current) return;
    const r = current.getBoundingClientRect(), k = r.width / current.offsetWidth || 1;
    const seen = new Set<string>();
    let bottom = 0;
    const all = blocksOf(current), boxes = all.filter((b) => b.kind === "box").reverse(); // innermost first
    const next = all.filter((b) => !seen.has(b.key) && seen.add(b.key)).map((b): BlockInfo => {
      const css = getComputedStyle(b.el), inner = getComputedStyle(b.textEl || b.el);
      const rects = (b.els || [b.el]).map((el) => el.getBoundingClientRect()).filter((q) => q.width && q.height);
      const left = Math.min(...rects.map((q) => q.left)), top = Math.min(...rects.map((q) => q.top));
      const w = Math.max(...rects.map((q) => q.right)) - left, h = Math.max(...rects.map((q) => q.bottom)) - top;
      const gone = !rects.length || css.visibility === "hidden", column = b.kind === "col";
      if (!gone && b.kind !== "page") bottom = Math.max(bottom, (top + h - r.top) / k);
      const cell = b.kind === "section" || b.kind === "table" ? b.el.querySelector("th, td") : null;
      const parent = boxes.find((o) => o.el !== b.el && o.el.contains(b.el));
      const from = cell ? getComputedStyle(cell) : css;
      return {
        key: b.key, label: b.label, styleOnly: b.styleOnly, kind: b.kind, column: b.column, gone,
        text: b.text ? b.template ?? b.el.innerText.trim() : undefined, live: Boolean(b.vars && Object.keys(b.vars).length),
        size: parseFloat(inner.fontSize) * (latest.current.design.blocks[b.key]?.scale || 1),
        color: hex(inner.color, "#000000"), fill: hex(from.backgroundColor, "#ffffff"), border: hex(from.borderBottomColor, "#000000"),
        borderWidth: parseFloat(from.borderBottomWidth) || 0, pad: parseFloat(b.kind === "page" ? from.paddingLeft : from.paddingBottom) || 0, radius: parseFloat(css.borderRadius) || 0,
        width: gone ? 0 : Math.round(w / k), sortable: b.table?.sortable, tableId: b.table?.id, parent: parent && { key: parent.key, label: parent.label },
        box: {
          id: BLOCK + b.key, rotation: 0, keepRatio: true, noRotate: true, fixedSize: b.styleOnly, widthOnly: column,
          x: gone ? 0 : Math.round((left - r.left) / k), y: gone ? 0 : Math.round((top - r.top) / k),
          w: gone ? 0 : Math.round(w / k), h: gone ? 0 : Math.round(h / k),
        },
      };
    });
    const across = current.offsetWidth, tall = across < 1000 ? across * (297 / 210) : across * (210 / 297);
    setOverflow(bottom > tall + 2);
    setBlocks((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
    const dims = { w: current.offsetWidth, h: current.offsetHeight, docW: Math.max(doc.current.scrollWidth, current.offsetWidth), docH: doc.current.offsetHeight };
    setSize((old) => (JSON.stringify(old) === JSON.stringify(dims) ? old : dims));
  }, []);
  useEffect(() => { onApplied(pages); }, [pageIndex, pages, scale, onApplied]);
  const context = useMemo(() => ({ design, onApplied }), [design, onApplied]);

  const layer = design.layers.find((l) => l.id === selected);
  // With nothing selected the panel edits the page as a whole.
  const block = blocks.find((b) => (selected ? BLOCK + b.key === selected : b.kind === "page"));
  const edit: BlockEdit = (block && design.blocks[block.key]) || {};

  const withLayer = (d: DocDesign, id: string, patch: Partial<DocLayer>): DocDesign =>
    ({ ...d, layers: d.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)) });
  const withBlock = (d: DocDesign, key: string, patch: BlockEdit): DocDesign => {
    const merged = { ...d.blocks[key], ...patch };
    (Object.keys(merged) as (keyof BlockEdit)[]).forEach((k) => merged[k] === undefined && delete merged[k]);
    return { ...d, blocks: { ...d.blocks, [key]: merged } };
  };
  const editBlock = (patch: BlockEdit, key = "") => { if (block) commit(withBlock(design, block.key, patch), key && block.key + key); };

  const onStage = (id: string, patch: Patch, origin: StageItem) => {
    const start = history.base.current || design;
    if (!id.startsWith(BLOCK)) { history.preview(withLayer(start, id, patch)); return; }
    const key = id.slice(BLOCK.length), old = start.blocks[key] || {};
    const next: BlockEdit = {};
    if (origin.widthOnly) {
      if (patch.w !== undefined) history.preview(withBlock(start, key, { width: Math.max(20, patch.w) }));
      return;
    }
    if (patch.x !== undefined) next.dx = (old.dx || 0) + patch.x - origin.x;
    if (patch.y !== undefined) next.dy = (old.dy || 0) + patch.y - origin.y;
    if (patch.w !== undefined) next.scale = Math.min(6, Math.max(0.2, Math.round(((old.scale || 1) * patch.w * 100) / origin.w) / 100));
    history.preview(withBlock(start, key, next));
  };
  const textOf = (id: string): InlineText | null => {
    if (id.startsWith(BLOCK)) {
      const b = blocks.find((v) => BLOCK + v.key === id);
      return b?.text === undefined ? null : { value: design.blocks[b.key]?.text ?? b.text, size: b.size, color: b.color };
    }
    const l = design.layers.find((v) => v.id === id);
    return l?.kind === "text" ? { ...l, value: l.text || "", font: l.font || "Arial" } : null;
  };
  const onText = (id: string, text: string) =>
    commit(id.startsWith(BLOCK) ? withBlock(design, id.slice(BLOCK.length), { text }) : withLayer(design, id, { text }), "text" + id);

  const add = (kind: Kind, extra: Partial<DocLayer> = {}) => {
    const w = extra.w || (kind === "text" ? 240 : kind === "line" ? 300 : 120);
    const h = extra.h || (kind === "text" ? 28 : kind === "line" ? 2 : 120);
    const l: DocLayer = {
      id: uid(), kind, rotation: 0, color: kind === "text" ? "#111111" : "#2c6970",
      ...(kind === "text" ? { text: "Your text", size: 18, font: "Arial" } : {}),
      x: Math.round((size.w - w) / 2), y: Math.round(size.h * 0.3), ...extra, w, h,
    };
    commit({ ...design, layers: [...design.layers, l] });
    setSelected(l.id);
  };
  const addImage = async (file?: File) => {
    if (!file) return;
    try {
      const { src, ratio } = await readImage(file);
      add("image", { src, w: 180, h: Math.round(180 / ratio) });
      setNotice("");
    } catch (e) { setNotice(errorText(e)); }
  };
  const replaceImage = async (file: File) => {
    try { editBlock({ src: (await readImage(file)).src }); setNotice(""); }
    catch (e) { setNotice(errorText(e)); }
  };
  const moveColumn = (direction: 1 | -1) => {
    const table = page && blocksOf(page).find((b) => b.key === block?.key)?.table;
    if (!table || block?.column === undefined) return;
    const order = columnOrder(table, design.blocks);
    const hidden = (i: number) => design.blocks[`col:${table.keys[i]}`]?.hidden;
    const from = order.indexOf(block.column);
    let to = from + direction;
    while (order[to] !== undefined && hidden(order[to])) to += direction;
    if (order[to] === undefined) return;
    order.splice(to, 0, ...order.splice(from, 1));
    commit(order.reduce((d, column, at) => withBlock(d, `col:${table.keys[column]}`, { order: at }), design));
  };
  const remove = () => {
    if (layer) commit({ ...design, layers: design.layers.filter((l) => l.id !== layer.id) });
    else if (block && (!block.styleOnly || block.kind === "col")) editBlock({ hidden: true });
    else return;
    setSelected(null);
  };
  const duplicate = () => {
    if (!layer) return;
    const copy = { ...layer, id: uid(), x: layer.x + 15, y: layer.y + 15 };
    commit({ ...design, layers: [...design.layers, copy] });
    setSelected(copy.id);
  };
  const reorder = (direction: 1 | -1) => {
    const layers = [...design.layers], i = layers.findIndex((l) => l.id === selected), j = i + direction;
    if (i < 0 || j < 0 || j >= layers.length) return;
    [layers[i], layers[j]] = [layers[j], layers[i]];
    commit({ ...design, layers });
  };
  useDesignerKeys({
    undo: history.undo, redo: history.redo, remove, duplicate, clear: () => setSelected(null),
    nudge: (dx, dy) => {
      if (layer && !layer.locked) commit(withLayer(design, layer.id, { x: layer.x + dx, y: layer.y + dy }), "nudge" + layer.id);
      else if (block && !block.styleOnly) editBlock({ dx: (edit.dx || 0) + dx, dy: (edit.dy || 0) + dy }, "nudge");
    },
  });

  const save = async () => {
    setSaving(true);
    try {
      if (isEmptyDesign(design)) await designAPI.remove(type, "default");
      else await designAPI.save(type, "default", design);
      setCachedDesign(type, design);
      setSaved(design);
      setNotice("Design saved. New PDFs will use it.");
    } catch (e) { setNotice("Not saved. " + errorText(e)); }
    finally { setSaving(false); }
  };
  const reset = async () => {
    if (!window.confirm("Remove all changes and go back to the original design?")) return;
    setSaving(true);
    try {
      await designAPI.remove(type, "default");
      const original = emptyDesign();
      setCachedDesign(type, null);
      commit(original); setSaved(original); setSelected(null);
      setNotice("Original design restored.");
    } catch (e) { setNotice("Could not reset. " + errorText(e)); }
    finally { setSaving(false); }
  };
  const close = () => { if (!dirty || window.confirm("Close without saving your changes?")) onClose(); };
  const goTo = (i: number) => { setPageIndex(i); setSelected(null); pages[i]?.scrollIntoView({ block: "start", behavior: "smooth" }); };

  const shown = design.layers.filter((l) => l.pages === "first" ? pageIndex === 0 : l.pages === "last" ? pageIndex === pages.length - 1 : true);
  const items: StageItem[] = [
    // Large blocks first, so the smaller ones inside them stay clickable.
    ...blocks.filter((b) => !b.gone && b.kind !== "page").map((b) => b.box).sort((a, b) => b.w * b.h - a.w * a.h),
    ...shown.map((l) => ({ id: l.id, x: l.x, y: l.y, w: l.w, h: l.h, rotation: l.rotation, locked: l.locked, keepRatio: l.kind === "image" })),
  ];
  const hint = ["date", "page", "pages", ...Object.keys(fields || {})].map((k) => `{{${k}}}`).join(" ");

  return (
    <div className="doc-designer id-designer" role="dialog" aria-modal="true" aria-label={title} data-no-toolbar>
      <div className="doc-designer-bar">
        <h2>{title}</h2>
        {pages.length > 1 && (
          <>
            <button type="button" aria-label="Previous page" disabled={!pageIndex} onClick={() => goTo(pageIndex - 1)}><ChevronLeft size={16} /></button>
            <span>Page {pageIndex + 1} of {pages.length}</span>
            <button type="button" aria-label="Next page" disabled={pageIndex >= pages.length - 1} onClick={() => goTo(pageIndex + 1)}><ChevronRight size={16} /></button>
          </>
        )}
        <button type="button" onClick={() => setZoom(zoom >= 2 ? 1 : zoom + 0.5)}>{Math.round(zoom * 100)}%</button>
        <button type="button" aria-label="Undo" title="Undo" disabled={!history.canUndo} onClick={history.undo}><Undo2 size={16} /></button>
        <button type="button" aria-label="Redo" title="Redo" disabled={!history.canRedo} onClick={history.redo}><Redo2 size={16} /></button>
        <button type="button" onClick={reset} disabled={saving || (isEmptyDesign(design) && isEmptyDesign(saved))}><RotateCcw size={16} /> Reset to original</button>
        <button type="button" className="is-primary" onClick={save} disabled={saving || !dirty}><Save size={16} /> {saving ? "Saving…" : "Save"}</button>
        <button type="button" aria-label="Close editor" onClick={close}><X size={16} /></button>
      </div>
      {notice && <div className="id-notice" role="status">{notice}<button type="button" onClick={() => setNotice("")} aria-label="Dismiss">×</button></div>}
      {overflow && <div className="id-notice doc-overflow" role="status">This page is longer than A4, so the bottom may be cut off. Reduce the row spacing or text size.</div>}
      <div className="doc-designer-body">
        <aside>
          <h3>Add</h3>
          <div className="id-tools">
            <button type="button" onClick={() => add("text")}><Type size={17} /> Text</button>
            <button type="button" onClick={() => upload.current?.click()}><ImagePlus size={17} /> Image</button>
            <button type="button" onClick={() => add("rect")}><Square size={17} /> Rectangle</button>
            <button type="button" onClick={() => add("circle")}><Circle size={17} /> Circle</button>
            <button type="button" onClick={() => add("line")}><Minus size={17} /> Line</button>
          </div>
          <input hidden ref={upload} type="file" accept="image/*" onChange={(e) => { addImage(e.target.files?.[0]); e.target.value = ""; }} />
          {design.layers.length > 0 && <h3>Added items</h3>}
          <div className="id-layers">
            {[...design.layers].reverse().map((l) => (
              <button type="button" key={l.id} className={selected === l.id ? "is-active" : ""} onClick={() => setSelected(l.id)}>
                {l.kind === "text" ? (l.text || "Text").slice(0, 24) : LABELS[l.kind]}
              </button>
            ))}
          </div>
          <h3>Document</h3>
          <div className="id-layers">
            {blocks.map((b) => (
              <button type="button" key={b.key} className={block === b && !layer ? "is-active" : ""} onClick={() => setSelected(b.kind === "page" ? null : BLOCK + b.key)}>
                {design.blocks[b.key]?.hidden && <EyeOff size={14} />} {b.label}
              </button>
            ))}
          </div>
        </aside>
        <div className="doc-designer-canvas" ref={canvas}>
          <div className="doc-designer-sheet" style={{ width: size.docW * scale, height: size.docH * scale }}>
            <div className={`doc-designer-scale ${className || ""}`} data-no-cards ref={doc}
              style={{ width: "max-content", transform: `scale(${scale})` }}
              onPointerDownCapture={(e) => {
                const i = pages.findIndex((p) => p.contains(e.target as Node));
                if (i >= 0 && i !== pageIndex) { setPageIndex(i); setSelected(null); }
              }}>
              <DesignEditorContext.Provider value={context}>
                {wrap ? <DesignedDocument type={type} fields={fields}>{children}</DesignedDocument> : children}
              </DesignEditorContext.Provider>
            </div>
          </div>
          {page && createPortal(
            <LayerStage items={items} width={size.w} height={size.h} selected={selected} onSelect={setSelected}
              onBegin={history.begin} onChange={onStage} onEnd={history.end} textOf={textOf} onText={onText} />, page)}
        </div>
        <aside>
          <h3>Properties</h3>
          {layer ? (
            <>
              <LayerProperties layer={layer} width={size.w} height={size.h} showPages fieldsHint={hint}
                onChange={(patch, key) => commit(withLayer(design, layer.id, patch), key && layer.id + key)}
                onDuplicate={duplicate} onDelete={remove} onReorder={reorder} />
              <label className="id-check"><input type="checkbox" checked={!!layer.behind} onChange={(e) => commit(withLayer(design, layer.id, { behind: e.target.checked }))} /> Place behind the text</label>
            </>
          ) : block ? (
            <>
              {block.kind === "page" && (
                <>
                  <p className="id-hint">Tap anything on the page to edit it. Double-click text to change it. With nothing selected, these settings change the whole page.</p>
                  <h3>Ready designs</h3>
                  <div className="doc-themes">
                    {THEMES.map((t) => (
                      <button type="button" key={t.name} onClick={() => commit(applyTheme(design, t, pages.flatMap(blocksOf)))}>
                        <i style={{ background: t.main }} /> {t.name}
                      </button>
                    ))}
                  </div>
                </>
              )}
              <BlockProperties key={block.key} block={block} edit={edit} onChange={editBlock} onImage={replaceImage} onMoveColumn={moveColumn}
                onSelect={(key) => setSelected(BLOCK + key)}
                onReset={() => {
                  const rest = { ...design.blocks };
                  delete rest[block.key];
                  commit({ ...design, blocks: rest });
                }} />
            </>
          ) : (
            <p className="id-hint">Tap anything on the page to move, resize or restyle it. Double-click text to change it.</p>
          )}
        </aside>
      </div>
    </div>
  );
}

/** Opens the full-screen editor once the saved design is known. */
export default function DocumentDesigner(props: Props) {
  const [initial, setInitial] = useState<DocDesign | null>(null);
  useEffect(() => {
    let live = true;
    loadDocumentDesign(props.type).then((d) => { if (live) setInitial(d || emptyDesign()); });
    return () => { live = false; };
  }, [props.type]);
  if (!initial) return null;
  return createPortal(<Editor {...props} initial={initial} />, document.getElementById("root")!);
}

export const canEditDesigns = (user: { role?: string } | null | undefined) =>
  ["chairman", "admin", "company_admin", "branch_admin"].includes(user?.role || "");

export function EditDesignButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50">
      <Palette className="w-4 h-4" /> Edit design
    </button>
  );
}

import { DragEvent, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlignCenter, AlignLeft, AlignRight, Check, Copy, Eye, FileUp, Plus, Redo2, RotateCcw, Save, Trash2, Type, Undo2, X,
} from "lucide-react";
import { designAPI } from "../../services/api";
import LayerStage, { Patch, StageItem } from "../designer/LayerStage";
import { uid } from "../designer/types";
import { useDesignerKeys } from "../designer/useDesignerKeys";
import { useHistory } from "../designer/useHistory";
import { fillReceipt, loadReceiptDesign, monoFontUrl, templateBytes } from "./customReceipt";
import { defaultFields, layoutField, ReceiptDesign, ReceiptField, ReceiptType, VALUES } from "./receiptTemplate.mjs";
import { PageImage, renderFirstPage } from "./renderPdf";
import "../idCards/id-card-designer.css";
import "../designer/designer.css";
import "./receipt-designer.css";

type Props = { type: ReceiptType; onClose: () => void };

const UNIT = 4; // the stage works in whole numbers: a quarter of a point each
const MAX_FILE = 5 * 1024 * 1024;
const DRAG_TYPE = "application/x-receipt-value";
const TITLES: Record<ReceiptType, string> = {
  "receipt-payment": "Payment receipt template",
  "receipt-expense": "Expense receipt template",
  "receipt-salary": "Salary receipt template",
};
const FONTS: Record<ReceiptField["font"], { family: string; weight: number }> = {
  sans: { family: "Helvetica, Arial, sans-serif", weight: 400 },
  bold: { family: "Helvetica, Arial, sans-serif", weight: 700 },
  mono: { family: "ReceiptMono, monospace", weight: 400 },
};
const errorText = (e: unknown) => (e instanceof Error && e.message) || "Please try again.";

const pen = document.createElement("canvas").getContext("2d")!;
const measureWith = (font: ReceiptField["font"]) => (text: string, size: number) => {
  pen.font = `${FONTS[font].weight} 100px ${FONTS[font].family}`;
  return (pen.measureText(text).width * size) / 100;
};

const toBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
    reader.onerror = () => reject(new Error("This file could not be read."));
    reader.readAsDataURL(file);
  });

function Editor({ type, onClose, initial, initialPage }: Props & { initial: ReceiptDesign | null; initialPage: PageImage }) {
  const original = useMemo<ReceiptDesign>(() => ({ template: "", fileName: "", fields: defaultFields(type) }), [type]);
  const start = initial || original;
  const history = useHistory<ReceiptDesign>(start);
  const { value: design, commit } = history;
  const [saved, setSaved] = useState(start);
  const [custom, setCustom] = useState(!!initial);
  const [page, setPage] = useState(initialPage);
  const pageOf = useRef({ [start.template]: initialPage });
  const [selected, setSelected] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const [zoom, setZoom] = useState(1);
  const [room, setRoom] = useState(800);
  const canvas = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const dirty = design !== saved;
  const field = design.fields.find((f) => f.id === selected);
  const values = useMemo(() => Object.fromEntries(VALUES[type].map(([key, , sample]) => [key, sample])), [type]);
  const labelOf = (f: ReceiptField) =>
    f.key === "text" ? f.text || "Text" : VALUES[type].find(([key]) => key === f.key)?.[1] || f.key;

  useEffect(() => {
    const el = canvas.current!;
    const observer = new ResizeObserver(() => setRoom(el.clientWidth - 40));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  // Undo and redo can bring back another template, whose page is still known.
  useEffect(() => {
    const known = pageOf.current[design.template];
    if (known) setPage(known);
  }, [design.template]);

  const withField = (d: ReceiptDesign, id: string, patch: Partial<ReceiptField>): ReceiptDesign =>
    ({ ...d, fields: d.fields.map((f) => (f.id === id ? { ...f, ...patch } : f)) });
  const edit = (patch: Partial<ReceiptField>, key = "") => {
    if (field) commit(withField(design, field.id, patch), key && field.id + key);
  };

  const add = (key: string, at?: { x: number; y: number }) => {
    const usual = original.fields.find((f) => f.key === key);
    const w = Math.min(usual?.w || 130, page.w * 0.8);
    const h = usual?.h || 12;
    const x = at ? at.x : (page.w - w) / 2;
    const y = at ? at.y - h / 2 : (page.h - h) / 2;
    const f: ReceiptField = {
      size: 10, font: "sans", color: "#000000", align: "left", ...usual, id: uid(), key, w, h,
      x: Math.max(0, Math.min(page.w - w, x)), y: Math.max(0, Math.min(page.h - h, y)),
      ...(key === "text" ? { text: "Your text" } : {}),
    };
    commit({ ...design, fields: [...design.fields, f] });
    setSelected(f.id);
  };
  const drop = (e: DragEvent) => {
    const key = e.dataTransfer.getData(DRAG_TYPE);
    if (!key) return;
    e.preventDefault();
    const r = sheet.current!.getBoundingClientRect();
    add(key, { x: ((e.clientX - r.left) * page.w) / r.width, y: ((e.clientY - r.top) * page.h) / r.height });
  };
  const remove = () => {
    if (!field) return;
    commit({ ...design, fields: design.fields.filter((f) => f.id !== field.id) });
    setSelected(null);
  };
  const duplicate = () => {
    if (!field) return;
    const copy = { ...field, id: uid(), x: field.x + 8, y: field.y + 8 };
    commit({ ...design, fields: [...design.fields, copy] });
    setSelected(copy.id);
  };
  useDesignerKeys({
    undo: history.undo, redo: history.redo, remove, duplicate, clear: () => setSelected(null),
    nudge: (dx, dy) => field && edit({ x: field.x + dx / 2, y: field.y + dy / 2 }, "nudge"),
  });

  const onStage = (id: string, patch: Patch) => {
    const next: Partial<ReceiptField> = {};
    for (const k of ["x", "y", "w", "h"] as const) if (patch[k] !== undefined) next[k] = patch[k]! / UNIT;
    history.preview(withField(history.base.current || design, id, next));
  };

  const pickTemplate = async (file?: File) => {
    if (!file) return;
    setBusy("Opening PDF…");
    try {
      if (file.size > MAX_FILE) throw new Error("Choose a PDF smaller than 5 MB.");
      const template = await toBase64(file);
      const bytes = await templateBytes(type, { template });
      const image = await renderFirstPage(bytes).catch(() => {
        throw new Error("This file could not be opened. Choose a PDF without a password.");
      });
      // Values keep their relative place, ready to be dragged to the new spots.
      const kx = image.w / page.w, ky = image.h / page.h;
      const next: ReceiptDesign = {
        template, fileName: file.name,
        fields: design.fields.map((f) => ({
          ...f, x: f.x * kx, y: f.y * ky, w: f.w * kx, h: f.key === "qr" ? f.h * kx : f.h,
        })),
      };
      // Proves that receipts can be printed on it, before it can be saved.
      await fillReceipt(type, next, values).catch(() => {
        throw new Error("Receipts cannot be printed on this PDF. Export it again without protection and retry.");
      });
      pageOf.current[template] = image;
      commit(next);
      setSelected(null);
      setNotice(
        `New template opened. Drag the values to their places, then save.${image.pages > 1 ? " Values are printed on the first page only." : ""}`,
      );
    } catch (e) { setNotice(errorText(e)); }
    finally { setBusy(""); }
  };

  const preview = async () => {
    const tab = window.open("", "_blank"); // opened now, or the browser blocks it
    try {
      const bytes = await fillReceipt(type, design, values, window.location.origin);
      const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }));
      if (tab) tab.location.href = url;
      else setNotice("Allow pop-ups to see the preview.");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) { tab?.close(); setNotice("Preview failed. " + errorText(e)); }
  };
  const save = async () => {
    setBusy("Saving…");
    try {
      await designAPI.save(type, "default", design);
      setSaved(design); setCustom(true);
      setNotice("Template saved. All receipts will use it from now on.");
    } catch (e) { setNotice("Not saved. " + errorText(e)); }
    finally { setBusy(""); }
  };
  const reset = async () => {
    if (!window.confirm("Remove your template and go back to the original receipt?")) return;
    setBusy("Resetting…");
    try {
      const image = pageOf.current[""] || (await renderFirstPage(await templateBytes(type, original)));
      if (custom) await designAPI.remove(type, "default");
      pageOf.current[""] = image;
      commit(original); setSaved(original); setCustom(false); setSelected(null);
      setNotice("Original receipt restored.");
    } catch (e) { setNotice("Could not reset. " + errorText(e)); }
    finally { setBusy(""); }
  };
  const close = () => { if (!dirty || window.confirm("Close without saving your changes?")) onClose(); };

  const width = Math.max(260, Math.min(room, 1100)) * zoom;
  const items: StageItem[] = design.fields.map((f) => ({
    id: f.id, rotation: 0, noRotate: true, keepRatio: f.key === "qr", thin: (f.h * width) / page.w < 48,
    x: f.x * UNIT, y: f.y * UNIT, w: f.w * UNIT, h: f.h * UNIT,
  }));
  const alignments = [["left", AlignLeft], ["center", AlignCenter], ["right", AlignRight]] as const;

  return (
    <div className="doc-designer id-designer receipt-designer" role="dialog" aria-modal="true" aria-label={TITLES[type]} data-no-toolbar>
      <div className="doc-designer-bar">
        <h2>{TITLES[type]}</h2>
        <button type="button" onClick={() => upload.current?.click()} disabled={!!busy}><FileUp size={16} /> Upload PDF</button>
        <input hidden ref={upload} type="file" accept="application/pdf,.pdf"
          onChange={(e) => { pickTemplate(e.target.files?.[0]); e.target.value = ""; }} />
        <button type="button" aria-label="Zoom" onClick={() => setZoom(zoom >= 2 ? 1 : zoom + 0.5)}>{Math.round(zoom * 100)}%</button>
        <button type="button" aria-label="Undo" title="Undo" disabled={!history.canUndo} onClick={history.undo}><Undo2 size={16} /></button>
        <button type="button" aria-label="Redo" title="Redo" disabled={!history.canRedo} onClick={history.redo}><Redo2 size={16} /></button>
        <button type="button" onClick={preview} disabled={!!busy}><Eye size={16} /> Preview</button>
        <button type="button" onClick={reset} disabled={!!busy || (!custom && design === original)}><RotateCcw size={16} /> Reset to original</button>
        <button type="button" className="is-primary" onClick={save} disabled={!!busy || !dirty}><Save size={16} /> Save</button>
        <button type="button" aria-label="Close editor" onClick={close}><X size={16} /></button>
      </div>
      {(busy || notice) && (
        <div className="id-notice" role="status">
          {busy || notice}
          {!busy && <button type="button" onClick={() => setNotice("")} aria-label="Dismiss">×</button>}
        </div>
      )}
      <div className="doc-designer-body">
        <aside>
          <h3>Values</h3>
          <p className="id-hint">Drag a value onto the receipt, or tap to add it.</p>
          <div className="id-layers">
            {VALUES[type].map(([key, label]) => {
              const placed = design.fields.find((f) => f.key === key);
              return (
                <button type="button" key={key} draggable className={field?.key === key ? "is-active" : ""}
                  title={placed ? "On the receipt" : "Not on the receipt"}
                  onDragStart={(e) => { e.dataTransfer.setData(DRAG_TYPE, key); e.dataTransfer.effectAllowed = "copy"; }}
                  onClick={() => (placed ? setSelected(placed.id) : add(key))}>
                  {placed ? <Check size={14} /> : <Plus size={14} />} {label}
                </button>
              );
            })}
            <button type="button" draggable
              onDragStart={(e) => { e.dataTransfer.setData(DRAG_TYPE, "text"); e.dataTransfer.effectAllowed = "copy"; }}
              onClick={() => add("text")}><Type size={14} /> Fixed text</button>
          </div>
        </aside>
        <div className="doc-designer-canvas" ref={canvas}>
          <div className="doc-designer-sheet receipt-sheet" ref={sheet} style={{ width, height: (width * page.h) / page.w }}
            onDragOver={(e) => { if (e.dataTransfer.types.includes(DRAG_TYPE)) e.preventDefault(); }} onDrop={drop}>
            <img src={page.src} alt="Receipt template" draggable={false} />
            <svg viewBox={`0 0 ${page.w} ${page.h}`} aria-hidden="true">
              {design.fields.map((f) => {
                if (f.key === "qr")
                  return (
                    <g key={f.id}>
                      <rect x={f.x} y={f.y} width={f.w} height={f.h} fill="#fff" stroke="#000" strokeDasharray="3 2" strokeWidth={0.7} />
                      <text x={f.x + f.w / 2} y={f.y + f.h / 2} fontSize={f.w / 4} textAnchor="middle" dominantBaseline="central">QR</text>
                    </g>
                  );
                const { size, parts } = layoutField(f, f.key === "text" ? f.text || "" : values[f.key], measureWith(f.font));
                return (
                  <g key={f.id} fill={f.color} fontSize={size} fontFamily={FONTS[f.font].family} fontWeight={FONTS[f.font].weight}>
                    <rect className="receipt-box" x={f.x} y={f.y} width={f.w} height={f.h} />
                    {parts.map((p, i) => <text key={i} x={p.x} y={p.y}>{p.text}</text>)}
                  </g>
                );
              })}
            </svg>
            <LayerStage items={items} width={page.w * UNIT} height={page.h * UNIT} selected={selected} onSelect={setSelected}
              onBegin={history.begin} onChange={onStage} onEnd={history.end}
              textOf={(id) => {
                const f = design.fields.find((v) => v.id === id);
                return f?.key === "text"
                  ? { value: f.text || "", size: f.size * UNIT, font: FONTS[f.font].family, bold: f.font === "bold", align: f.align, color: f.color }
                  : null;
              }}
              onText={(id, text) => commit(withField(design, id, { text }), "text" + id)} />
          </div>
        </div>
        <aside>
          <h3>{field ? labelOf(field) : "Properties"}</h3>
          {field ? (
            <>
              <div className="id-tools-inline">
                <button type="button" title="Duplicate" aria-label="Duplicate" onClick={duplicate}><Copy size={16} /></button>
                <button type="button" title="Remove from receipt" aria-label="Remove from receipt" onClick={remove}><Trash2 size={16} /></button>
              </div>
              {field.key === "text" && (
                <label>Text<textarea rows={3} value={field.text || ""} onChange={(e) => edit({ text: e.target.value }, "text")} /></label>
              )}
              {field.key === "qr" ? (
                <p className="id-hint">The real QR code of each receipt is printed here.</p>
              ) : (
                <>
                  <label>Text size
                    <input type="number" min={5} max={100} step={0.5} key={field.id} defaultValue={field.size}
                      onChange={(e) => {
                        const size = Number(e.target.value);
                        // A box of one line grows with its text.
                        if (size >= 5 && size <= 100) edit({ size, h: Math.max(field.h, size * 1.2) }, "size");
                      }} />
                  </label>
                  <label>Font
                    <select value={field.font} onChange={(e) => edit({ font: e.target.value as ReceiptField["font"] })}>
                      <option value="sans">Normal</option><option value="bold">Bold</option><option value="mono">Typewriter</option>
                    </select>
                  </label>
                  <label>Colour<input type="color" value={field.color} onChange={(e) => edit({ color: e.target.value }, "color")} /></label>
                  {field.key === "dateBoxes" ? (
                    <p className="id-hint">Stretch this over all the date boxes. The digits spread out evenly.</p>
                  ) : (
                    <>
                      <div className="id-tools-inline">
                        {alignments.map(([align, Icon]) => (
                          <button type="button" key={align} title={`Align ${align}`} aria-label={`Align ${align}`} aria-pressed={field.align === align}
                            className={field.align === align ? "is-active" : ""} onClick={() => edit({ align })}><Icon size={16} /></button>
                        ))}
                      </div>
                      <p className="id-hint">Long text shrinks to fit the box. Make the box taller to allow more lines.</p>
                    </>
                  )}
                </>
              )}
            </>
          ) : (
            <p className="id-hint">Tap a value on the receipt to move or resize it. Arrow keys move it in small steps. The text shown is only a sample.</p>
          )}
          <h3>Template</h3>
          <p className="id-hint">{design.template ? design.fileName : "Original receipt"}. Uploading a new PDF replaces it when you save.</p>
        </aside>
      </div>
    </div>
  );
}

/** Full-screen editor: upload a receipt PDF and drag the values onto it. */
export default function ReceiptDesigner(props: Props) {
  const { type, onClose } = props;
  const [ready, setReady] = useState<{ initial: ReceiptDesign | null; initialPage: PageImage } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    (async () => {
      const mono = new FontFace("ReceiptMono", `url(${monoFontUrl})`);
      const [initial] = await Promise.all([
        loadReceiptDesign(type),
        mono.load().then((f) => document.fonts.add(f)).catch(() => {}),
      ]);
      const initialPage = await renderFirstPage(await templateBytes(type, { template: initial?.template || "" }));
      if (live) setReady({ initial, initialPage });
    })().catch((e) => { if (live) setError(errorText(e)); });
    return () => { live = false; };
  }, [type]);
  return createPortal(
    ready ? <Editor {...props} {...ready} /> : (
      <div className="doc-designer id-designer" role="dialog" aria-modal="true" aria-label={TITLES[type]}>
        <div className="doc-designer-bar">
          <h2>{TITLES[type]}</h2>
          <button type="button" aria-label="Close editor" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="id-notice" role="status">{error ? `Could not open the template. ${error}` : "Opening template…"}</div>
      </div>
    ),
    document.getElementById("root")!,
  );
}

import { createContext, CSSProperties, ReactNode, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { designAPI } from "../../services/api";
import { applyDesign, Originals, restore } from "./applyDesign";
import { BlockEdit } from "./blocks";
import { Layer } from "./types";

export type DocLayer = Layer & { behind?: boolean };
export type DocDesign = { version: 1; layers: DocLayer[]; blocks: Record<string, BlockEdit> };
export const emptyDesign = (): DocDesign => ({ version: 1, layers: [], blocks: {} });
export const isEmptyDesign = (d: DocDesign | null | undefined) =>
  !d || (!d.layers.length && !Object.values(d.blocks).some((b) => Object.keys(b).length));

export const PAGE_SELECTOR =
  ".invoice-pdf-page, .loan-pdf-page, .task-pdf, .staff-pdf-page, .client-pdf-page, .income-pdf-page, .expense-pdf-page, .balance-sheet-pdf-page, .dues-pdf-page";

/* ---------- saved designs ---------- */

const cache = new Map<string, DocDesign | null>();
const pending = new Map<string, Promise<DocDesign | null>>();
const listeners = new Set<() => void>();

export function setCachedDesign(type: string, design: DocDesign | null) {
  cache.set(type, isEmptyDesign(design) ? null : design);
  listeners.forEach((notify) => notify());
}

/** Never rejects: if designs are unavailable the document prints as original. */
export function loadDocumentDesign(type: string): Promise<DocDesign | null> {
  if (cache.has(type)) return Promise.resolve(cache.get(type)!);
  if (!pending.has(type))
    pending.set(type, designAPI.list<DocDesign>(type)
      .then((rows) => {
        const design = rows.find((r) => r.name === "default")?.design || null;
        setCachedDesign(type, design);
        return design;
      })
      .catch(() => null)
      .finally(() => pending.delete(type)));
  return pending.get(type)!;
}

function useDocumentDesign(type: string | null) {
  const [, refresh] = useState(0);
  useEffect(() => {
    if (!type) return;
    const notify = () => refresh((n) => n + 1);
    listeners.add(notify);
    loadDocumentDesign(type);
    return () => { listeners.delete(notify); };
  }, [type]);
  return type ? cache.get(type) || null : null;
}

/* ---------- rendering ---------- */

export const DesignEditorContext = createContext<{
  design: DocDesign;
  onApplied: (pages: HTMLElement[]) => void;
} | null>(null);

const exact = { WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" } as CSSProperties;

function LayerView({ layer: l, text }: { layer: DocLayer; text: (s: string) => string }) {
  const style: CSSProperties = {
    position: "absolute", left: l.x, top: l.y, width: l.w, height: l.h, margin: 0, padding: 0,
    boxSizing: "border-box", zIndex: l.behind ? -1 : 1, opacity: l.opacity ?? 1,
    transform: l.rotation ? `rotate(${l.rotation}deg)` : undefined, ...exact,
  };
  if (l.kind === "text")
    return (
      <div data-design-layer style={{
        ...style, color: l.color, fontSize: l.size || 16, fontFamily: l.font || "Arial", lineHeight: 1.15,
        fontWeight: l.bold ? 700 : 400, fontStyle: l.italic ? "italic" : "normal",
        textDecoration: l.underline ? "underline" : "none", textAlign: l.align || "left",
        whiteSpace: "pre-wrap", overflowWrap: "break-word",
      }}>{text(l.text || "")}</div>
    );
  if (l.kind === "image")
    return <img data-design-layer alt="" src={l.src} style={{ ...style, maxWidth: "none", borderRadius: l.radius || 0 }} />;
  return (
    <div data-design-layer style={{
      ...style, background: l.color, borderRadius: l.kind === "circle" ? "50%" : l.radius || 0,
      border: l.borderWidth ? `${l.borderWidth}px solid ${l.borderColor || "#000"}` : undefined,
    }} />
  );
}

/**
 * Renders a PDF document with the user's saved customisation on top. With no
 * saved design the document is left exactly as its template draws it.
 */
export default function DesignedDocument({ type, design: given, fields = {}, children }: {
  type: string;
  /** Pass a design (or null) to skip loading it, e.g. on public pages. */
  design?: DocDesign | null;
  fields?: Record<string, string | undefined>;
  children: ReactNode;
}) {
  const editor = useContext(DesignEditorContext);
  const saved = useDocumentDesign(editor || given !== undefined ? null : type);
  const design = editor ? editor.design : given !== undefined ? given : saved;
  const active = Boolean(editor) || !isEmptyDesign(design);
  const root = useRef<HTMLDivElement>(null);
  const originals = useRef<Originals>(new Map());
  const [pages, setPages] = useState<HTMLElement[]>([]);

  // Runs after every render: the document may have re-created its elements.
  useLayoutEffect(() => {
    restore(originals.current);
    const found = active ? Array.from(root.current!.querySelectorAll<HTMLElement>(PAGE_SELECTOR)) : [];
    if (design && active) {
      for (const page of found) {
        originals.current.set(page, { css: page.getAttribute("style"), attrs: new Map() });
        page.style.position = "relative";
        page.style.zIndex = "0"; // own stacking context, for "behind" layers
      }
      applyDesign(found, design.blocks, originals.current);
    }
    setPages((old) => (old.length === found.length && old.every((p, i) => p === found[i]) ? old : found));
    editor?.onApplied(found);
  });

  return (
    <div ref={root} style={{ display: "contents" }}>
      {children}
      {active && design && pages.map((page, i) => {
        const values: Record<string, string | undefined> = {
          date: new Date().toLocaleDateString("en-GB").replace(/\//g, "."),
          ...fields, page: String(i + 1), pages: String(pages.length),
        };
        const text = (s: string) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => values[k] ?? "");
        const visible = design.layers.filter((l) => l.pages === "first" ? i === 0 : l.pages === "last" ? i === pages.length - 1 : true);
        return createPortal(visible.map((l) => <LayerView key={l.id} layer={l} text={text} />), page, `page-${i}`);
      })}
    </div>
  );
}

import { useLayoutEffect, useRef, useState } from "react";
import { RotateCw } from "lucide-react";
import "./designer.css";

export type StageItem = {
  id: string; x: number; y: number; w: number; h: number; rotation: number;
  locked?: boolean; fixedSize?: boolean; keepRatio?: boolean; noRotate?: boolean;
  /** Stays in place; only its right edge can be dragged (table columns). */
  widthOnly?: boolean;
  /** Too flat for handles on its top and bottom edge: they would block dragging. */
  thin?: boolean;
};
export type Patch = Partial<Pick<StageItem, "x" | "y" | "w" | "h" | "rotation">>;
export type InlineText = {
  value: string; size?: number; font?: string; bold?: boolean; italic?: boolean;
  align?: "left" | "center" | "right"; color?: string;
};

type Props = {
  /** Bottom-most first, in design units. */
  items: StageItem[];
  width: number;
  height: number;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onBegin: () => void;
  onChange: (id: string, patch: Patch, origin: StageItem) => void;
  onEnd: () => void;
  /** Returns the text to edit on double click, or null if it isn't text. */
  textOf: (id: string) => InlineText | null;
  onText: (id: string, text: string) => void;
};

const HANDLES = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]] as const;
const MIN = 8;
type Drag = {
  mode: "move" | "resize" | "rotate"; item: StageItem; px: number; py: number;
  hx: number; hy: number; moved: boolean;
};

/** Transparent editing surface: select, drag, resize, rotate, snap and retype. */
export default function LayerStage(props: Props) {
  const { items, width, height, selected, onSelect, onBegin, onChange, onEnd, textOf, onText } = props;
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [guides, setGuides] = useState<{ x?: number; y?: number }>({});
  const [editing, setEditing] = useState<string | null>(null);
  // Handles keep their on-screen size when the page itself is scaled.
  const [scale, setScale] = useState({ inverse: 1, unit: 1 });

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const measure = () => {
      const shown = el.getBoundingClientRect().width;
      if (!shown || !el.offsetWidth) return;
      const next = { inverse: el.offsetWidth / shown, unit: el.offsetWidth / width };
      setScale((old) => Math.abs(old.inverse - next.inverse) + Math.abs(old.unit - next.unit) < 0.001 ? old : next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  });

  const point = (e: React.PointerEvent) => {
    const r = root.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * width) / r.width, y: ((e.clientY - r.top) * height) / r.height };
  };
  const start = (e: React.PointerEvent, mode: Drag["mode"], item: StageItem, hx = 0, hy = 0) => {
    if (e.button) return;
    e.stopPropagation();
    e.preventDefault(); // also keeps focus rules simple: blur the panel input ourselves
    (document.activeElement as HTMLElement | null)?.blur?.();
    onSelect(item.id);
    root.current!.setPointerCapture(e.pointerId);
    const p = point(e);
    drag.current = { mode, item, px: p.x, py: p.y, hx, hy, moved: false };
    onBegin();
  };

  const snap = (item: StageItem, x: number, y: number) => {
    const near = (6 * width) / root.current!.getBoundingClientRect().width;
    const others = items.filter((o) => o.id !== item.id && !o.rotation);
    const best = (pos: number, size: number, lines: number[]) => {
      let found: { shift: number; line: number } | null = null;
      for (const line of lines)
        for (const edge of [pos, pos + size / 2, pos + size]) {
          const shift = line - edge;
          if (Math.abs(shift) < near && (!found || Math.abs(shift) < Math.abs(found.shift))) found = { shift, line };
        }
      return found as { shift: number; line: number } | null;
    };
    const sx = best(x, item.w, [0, width / 2, width, ...others.flatMap((o) => [o.x, o.x + o.w / 2, o.x + o.w])]);
    const sy = best(y, item.h, [0, height / 2, height, ...others.flatMap((o) => [o.y, o.y + o.h / 2, o.y + o.h])]);
    setGuides({ x: sx?.line, y: sy?.line });
    return { x: x + (sx?.shift || 0), y: y + (sy?.shift || 0) };
  };

  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = point(e), { item } = d;
    const dx = p.x - d.px, dy = p.y - d.py;
    if (!d.moved && Math.hypot(dx, dy) < (3 * width) / root.current!.getBoundingClientRect().width) return;
    d.moved = true;
    if (d.mode === "move") {
      const at = item.rotation || e.altKey ? { x: item.x + dx, y: item.y + dy } : snap(item, item.x + dx, item.y + dy);
      onChange(item.id, { x: Math.round(at.x), y: Math.round(at.y) }, item);
      return;
    }
    const cx = item.x + item.w / 2, cy = item.y + item.h / 2;
    if (d.mode === "rotate") {
      let angle = Math.round((Math.atan2(p.y - cy, p.x - cx) * 180) / Math.PI + 90);
      const step = Math.round(angle / 45) * 45;
      if (Math.abs(angle - step) < 5) angle = step;
      onChange(item.id, { rotation: ((angle + 540) % 360) - 180 }, item);
      return;
    }
    const a = (item.rotation * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
    let w = Math.max(MIN, item.w + d.hx * (dx * cos + dy * sin));
    let h = Math.max(MIN, item.h + d.hy * (-dx * sin + dy * cos));
    if ((item.keepRatio || e.shiftKey) && d.hx && d.hy) {
      const factor = Math.max(w / item.w, h / item.h);
      w = item.w * factor; h = item.h * factor;
    }
    // Keep the opposite edge where it was, also for rotated items.
    const lx = (d.hx * (w - item.w)) / 2, ly = (d.hy * (h - item.h)) / 2;
    onChange(item.id, {
      w: Math.round(w), h: Math.round(h),
      x: Math.round(cx + lx * cos - ly * sin - w / 2), y: Math.round(cy + lx * sin + ly * cos - h / 2),
    }, item);
  };
  const lastTap = useRef({ id: "", at: 0 });
  // Pointer capture swallows dblclick, so double taps are detected here.
  const tapped = (id: string) => {
    const now = Date.now();
    if (lastTap.current.id === id && now - lastTap.current.at < 450 && textOf(id)) setEditing(id);
    lastTap.current = { id, at: now };
  };
  const stop = () => {
    const d = drag.current;
    if (!d) return;
    if (d.moved) lastTap.current = { id: "", at: 0 };
    else tapped(d.item.id);
    drag.current = null;
    setGuides({});
    onEnd();
  };

  const box = (i: StageItem): React.CSSProperties => ({
    left: `${(i.x / width) * 100}%`, top: `${(i.y / height) * 100}%`,
    width: `${(i.w / width) * 100}%`, height: `${(i.h / height) * 100}%`,
    transform: i.rotation ? `rotate(${i.rotation}deg)` : undefined,
  });
  const active = items.find((i) => i.id === selected);
  const text = editing && active?.id === editing ? textOf(editing) : null;

  return (
    <div
      ref={root}
      className="layer-stage"
      style={{ "--inv": scale.inverse } as React.CSSProperties}
      onPointerDown={(e) => { if (e.target === e.currentTarget) { onSelect(null); setEditing(null); } }}
      onPointerMove={move}
      onPointerUp={stop}
      onPointerCancel={stop}
    >
      {items.map((i) => (
        <div
          key={i.id}
          data-stage-item={i.id}
          className={`layer-hit ${i.locked ? "is-locked" : ""}`}
          style={box(i)}
          onPointerDown={(e) => { setEditing(null); if (i.fixedSize) { e.stopPropagation(); onSelect(i.id); } else start(e, "move", i); }}
          onClick={i.fixedSize ? () => tapped(i.id) : undefined}
        />
      ))}
      {active && !text && (
        <div className={`layer-frame ${active.locked ? "is-locked" : ""}`} style={box(active)}>
          {!active.locked && (!active.fixedSize || active.widthOnly) && HANDLES.filter(([hx, hy]) => active.thin && !hx ? false : active.widthOnly ? hx === 1 && !hy : !active.keepRatio || (hx && hy)).map(([hx, hy]) => (
            <i
              key={`${hx}${hy}`}
              className={`layer-handle ${hx && hy ? "" : "is-side"}`}
              style={{ left: `${(hx + 1) * 50}%`, top: `${(hy + 1) * 50}%`, cursor: !hx ? "ns-resize" : !hy ? "ew-resize" : hx === hy ? "nwse-resize" : "nesw-resize" }}
              onPointerDown={(e) => start(e, "resize", active, hx, hy)}
            />
          ))}
          {!active.locked && !active.fixedSize && !active.noRotate && (
            <i className="layer-handle layer-rotate" title="Rotate" onPointerDown={(e) => start(e, "rotate", active)}>
              <RotateCw />
            </i>
          )}
        </div>
      )}
      {active && text && (
        <textarea
          autoFocus
          className="layer-text-editor"
          aria-label="Edit text"
          value={text.value}
          onFocus={(e) => e.target.select()}
          onChange={(e) => onText(active.id, e.target.value)}
          onBlur={() => setEditing(null)}
          onKeyDown={(e) => { if (e.key === "Escape") setEditing(null); e.stopPropagation(); }}
          style={{
            ...box(active), color: text.color, textAlign: text.align,
            fontSize: (text.size || 16) * scale.unit, fontFamily: text.font,
            fontWeight: text.bold ? 700 : 400, fontStyle: text.italic ? "italic" : undefined,
          }}
        />
      )}
      {guides.x !== undefined && <span className="layer-guide is-x" style={{ left: `${(guides.x / width) * 100}%` }} />}
      {guides.y !== undefined && <span className="layer-guide is-y" style={{ top: `${(guides.y / height) * 100}%` }} />}
    </div>
  );
}

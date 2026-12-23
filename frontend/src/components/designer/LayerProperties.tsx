import {
  AlignCenter, AlignLeft, AlignRight, AlignStartVertical, AlignCenterVertical, AlignEndVertical,
  AlignStartHorizontal, AlignCenterHorizontal, AlignEndHorizontal, ArrowDown, ArrowUp,
  Bold, Copy, Italic, Lock, Trash2, Underline, Unlock,
} from "lucide-react";
import { FONTS, Layer } from "./types";

type Props = {
  layer: Layer;
  width: number;
  height: number;
  onChange: (patch: Partial<Layer>, key?: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onReorder: (direction: 1 | -1) => void;
  fieldsHint?: string;
  showPages?: boolean;
};

const NumberInput = ({ value, min, max, onChange }: { value: number; min?: number; max?: number; onChange: (n: number) => void }) => (
  <input type="number" inputMode="numeric" value={Math.round(value)} min={min} max={max}
    onChange={(e) => {
      const n = Number(e.target.value);
      if (Number.isFinite(n)) onChange(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n)));
    }} />
);

export default function LayerProperties({ layer: l, width, height, onChange, onDuplicate, onDelete, onReorder, fieldsHint, showPages }: Props) {
  const toggle = (on: boolean | undefined, title: string, icon: React.ReactNode, onClick: () => void) => (
    <button type="button" title={title} aria-label={title} aria-pressed={!!on} className={on ? "is-active" : ""} onClick={onClick}>{icon}</button>
  );
  const fillable = ["text", "rect", "circle", "line"].includes(l.kind);
  return (
    <>
      <div className="id-tools-inline">
        {toggle(false, "Duplicate", <Copy size={16} />, onDuplicate)}
        {toggle(false, "Delete", <Trash2 size={16} />, onDelete)}
        {toggle(false, "Bring forward", <ArrowUp size={16} />, () => onReorder(1))}
        {toggle(false, "Send backward", <ArrowDown size={16} />, () => onReorder(-1))}
        {toggle(l.locked, l.locked ? "Unlock" : "Lock position", l.locked ? <Lock size={16} /> : <Unlock size={16} />, () => onChange({ locked: !l.locked }))}
      </div>
      {l.kind === "text" && (
        <>
          <label>Text<textarea rows={3} value={l.text || ""} onChange={(e) => onChange({ text: e.target.value }, "text")} /></label>
          {fieldsHint && <p className="id-hint">Fields: {fieldsHint}</p>}
          <label>Font
            <select value={l.font || "Arial"} onChange={(e) => onChange({ font: e.target.value })}>
              {FONTS.map((f) => <option key={f}>{f}</option>)}
            </select>
          </label>
          <label>Font size<NumberInput min={4} max={300} value={l.size || 26} onChange={(size) => onChange({ size }, "size")} /></label>
          <div className="id-tools-inline">
            {toggle(l.bold, "Bold", <Bold size={16} />, () => onChange({ bold: !l.bold }))}
            {toggle(l.italic, "Italic", <Italic size={16} />, () => onChange({ italic: !l.italic }))}
            {toggle(l.underline, "Underline", <Underline size={16} />, () => onChange({ underline: !l.underline }))}
            {toggle((l.align || "left") === "left", "Align left", <AlignLeft size={16} />, () => onChange({ align: "left" }))}
            {toggle(l.align === "center", "Align centre", <AlignCenter size={16} />, () => onChange({ align: "center" }))}
            {toggle(l.align === "right", "Align right", <AlignRight size={16} />, () => onChange({ align: "right" }))}
          </div>
        </>
      )}
      {fillable && <label>Colour<input type="color" value={l.color} onChange={(e) => onChange({ color: e.target.value }, "color")} /></label>}
      {["rect", "circle"].includes(l.kind) && (
        <div className="id-number-grid">
          <label>Border<NumberInput min={0} max={60} value={l.borderWidth || 0} onChange={(borderWidth) => onChange({ borderWidth }, "border")} /></label>
          <label>Border colour<input type="color" value={l.borderColor || "#24484a"} onChange={(e) => onChange({ borderColor: e.target.value, borderWidth: l.borderWidth || 2 }, "borderColor")} /></label>
        </div>
      )}
      {["rect", "image", "photo"].includes(l.kind) && <label>Corner radius<NumberInput min={0} value={l.radius || 0} onChange={(radius) => onChange({ radius }, "radius")} /></label>}
      <label>Opacity
        <input type="range" min={5} max={100} value={Math.round((l.opacity ?? 1) * 100)} onChange={(e) => onChange({ opacity: Number(e.target.value) / 100 }, "opacity")} />
      </label>
      {showPages && (
        <label>Show on
          <select value={l.pages || "all"} onChange={(e) => onChange({ pages: e.target.value as Layer["pages"] })}>
            <option value="all">Every page</option><option value="first">First page</option><option value="last">Last page</option>
          </select>
        </label>
      )}
      <h3>Position</h3>
      <div className="id-tools-inline">
        {toggle(false, "Left of page", <AlignStartVertical size={16} />, () => onChange({ x: 0 }))}
        {toggle(false, "Centre horizontally", <AlignCenterVertical size={16} />, () => onChange({ x: Math.round((width - l.w) / 2) }))}
        {toggle(false, "Right of page", <AlignEndVertical size={16} />, () => onChange({ x: Math.round(width - l.w) }))}
        {toggle(false, "Top of page", <AlignStartHorizontal size={16} />, () => onChange({ y: 0 }))}
        {toggle(false, "Centre vertically", <AlignCenterHorizontal size={16} />, () => onChange({ y: Math.round((height - l.h) / 2) }))}
        {toggle(false, "Bottom of page", <AlignEndHorizontal size={16} />, () => onChange({ y: Math.round(height - l.h) }))}
      </div>
      <div className="id-number-grid">
        {([["x", "X"], ["y", "Y"], ["w", "Width"], ["h", "Height"], ["rotation", "Rotation"]] as const).map(([key, name]) => (
          <label key={key}>{name}
            <NumberInput min={key === "w" || key === "h" ? 1 : undefined} value={l[key]} onChange={(n) => onChange({ [key]: n }, key)} />
          </label>
        ))}
      </div>
    </>
  );
}

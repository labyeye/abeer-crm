import { useRef } from "react";
import { AlignCenter, AlignLeft, AlignRight, ArrowLeft, ArrowRight, Bold, Eye, EyeOff, ImagePlus, Italic, RotateCcw } from "lucide-react";
import { BlockEdit, FoundBlock } from "./blocks";
import { FONTS } from "./types";

export type BlockInfo = Pick<FoundBlock, "key" | "label" | "styleOnly" | "kind" | "column"> & {
  text?: string; live?: boolean; color: string; fill: string; border: string; borderWidth: number;
  pad: number; radius: number; width: number; sortable?: boolean; tableId?: string;
  /** Box or group this block sits in. */
  parent?: { key: string; label: string };
};

type Props = {
  block: BlockInfo;
  edit: BlockEdit;
  onChange: (patch: BlockEdit, key?: string) => void;
  onReset: () => void;
  onImage: (file: File) => void;
  onMoveColumn: (direction: 1 | -1) => void;
  onSelect: (key: string) => void;
};

function Slider({ label, value, min, max, unit, onChange }: {
  label: string; value: number; min: number; max: number; unit: string; onChange: (n: number) => void;
}) {
  return (
    <label>{label} · {Math.round(value)}{unit}
      <input type="range" min={min} max={max} value={Math.round(value)} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

export default function BlockProperties({ block, edit, onChange, onReset, onImage, onMoveColumn, onSelect }: Props) {
  const upload = useRef<HTMLInputElement>(null);
  const { kind } = block;
  const image = kind === "image", column = kind === "col", page = kind === "page";
  const canHide = !block.styleOnly || column;
  const toggle = (on: boolean, title: string, icon: React.ReactNode, onClick: () => void) => (
    <button type="button" title={title} aria-label={title} aria-pressed={on} className={on ? "is-active" : ""} onClick={onClick}>{icon}</button>
  );
  const align = (value: "left" | "center" | "right", title: string, icon: React.ReactNode) =>
    toggle(edit.align === value, title, icon, () => onChange({ align: edit.align === value ? undefined : value }));

  return (
    <>
      <strong>{block.label}</strong>
      {block.text !== undefined && (
        <label>Text<textarea rows={3} value={edit.text ?? block.text} onChange={(e) => onChange({ text: e.target.value }, "text")} /></label>
      )}
      {block.parent && <button type="button" onClick={() => onSelect(block.parent!.key)}>Select {block.parent.label}</button>}
      {block.live && <p className="id-hint">Keep the {"{{ }}"} part: the report fills in its date, name or amount there.</p>}
      {image && (
        <>
          <button type="button" onClick={() => upload.current?.click()}><ImagePlus size={16} /> Replace image</button>
          <input hidden ref={upload} type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) onImage(f); e.target.value = ""; }} />
        </>
      )}
      {column && (
        <>
          <div className="id-tools-inline">
            {block.sortable && toggle(false, "Move column left", <ArrowLeft size={16} />, () => onMoveColumn(-1))}
            {block.sortable && toggle(false, "Move column right", <ArrowRight size={16} />, () => onMoveColumn(1))}
          </div>
          {!block.sortable && <p className="id-hint">This table has a total row, so its columns keep their order.</p>}
          <Slider label="Column width" unit="px" min={20} max={500} value={edit.width || block.width} onChange={(width) => onChange({ width }, "width")} />
        </>
      )}
      {canHide && (
        <button type="button" onClick={() => onChange(edit.hidden ? { hidden: undefined, collapse: undefined } : { hidden: true })}>
          {edit.hidden ? <Eye size={16} /> : <EyeOff size={16} />} {edit.hidden ? "Show" : "Hide"}{column ? " column" : ""}
        </button>
      )}
      {edit.hidden && !column && (
        <label className="id-check"><input type="checkbox" checked={!!edit.collapse} onChange={(e) => onChange({ collapse: e.target.checked || undefined })} /> Close the empty space</label>
      )}
      {!image && (
        <>
          <label>Font
            <select value={edit.font || ""} onChange={(e) => onChange({ font: e.target.value || undefined })}>
              <option value="">Original</option>
              {FONTS.map((f) => <option key={f}>{f}</option>)}
            </select>
          </label>
          <Slider label="Text size" unit="%" min={50} max={250} value={(edit.size || 1) * 100} onChange={(n) => onChange({ size: n === 100 ? undefined : n / 100 }, "size")} />
          <div className="id-tools-inline">
            {toggle(!!edit.bold, "Bold", <Bold size={16} />, () => onChange({ bold: edit.bold ? undefined : true }))}
            {toggle(!!edit.italic, "Italic", <Italic size={16} />, () => onChange({ italic: edit.italic ? undefined : true }))}
            {!page && align("left", "Align left", <AlignLeft size={16} />)}
            {!page && align("center", "Align centre", <AlignCenter size={16} />)}
            {!page && align("right", "Align right", <AlignRight size={16} />)}
          </div>
          <div className="id-number-grid">
            <label>Text colour<input type="color" value={edit.color || block.color} onChange={(e) => onChange({ color: e.target.value }, "color")} /></label>
            <label>Background<input type="color" value={edit.fill || block.fill} onChange={(e) => onChange({ fill: e.target.value }, "fill")} /></label>
            {block.key === "table-body" && (
              <label>Alternate rows<input type="color" value={edit.stripe || block.fill} onChange={(e) => onChange({ stripe: e.target.value }, "stripe")} /></label>
            )}
            <label>{page ? "All lines" : "Border colour"}<input type="color" value={edit.borderColor || block.border} onChange={(e) => onChange({ borderColor: e.target.value }, "borderColor")} /></label>
          </div>
        </>
      )}
      {!page && <Slider label="Border" unit="px" min={0} max={10} value={edit.borderWidth ?? block.borderWidth} onChange={(borderWidth) => onChange({ borderWidth }, "borderWidth")} />}
      {(!kind || kind === "box" || kind === "text" || image) && (
        <Slider label="Corner radius" unit="px" min={0} max={40} value={edit.radius ?? block.radius} onChange={(radius) => onChange({ radius }, "radius")} />
      )}
      {!image && kind !== "text" && (
        <Slider label={page ? "Page margin" : kind === "box" ? "Inner space" : "Row spacing"} unit="px" min={0} max={page ? 80 : 40}
          value={edit.pad ?? block.pad} onChange={(pad) => onChange({ pad }, "pad")} />
      )}
      {!block.styleOnly && (
        <>
          <Slider label="Overall size" unit="%" min={30} max={300} value={(edit.scale || 1) * 100} onChange={(n) => onChange({ scale: n / 100 }, "scale")} />
          <div className="id-number-grid">
            {([["dx", "Move right"], ["dy", "Move down"]] as const).map(([name, label]) => (
              <label key={name}>{label}
                <input type="number" value={edit[name] || 0} onChange={(e) => onChange({ [name]: Number(e.target.value) || 0 }, name)} />
              </label>
            ))}
          </div>
        </>
      )}
      {block.tableId && kind !== "table" && (
        <>
          <h3>Apply to more</h3>
          <div className="id-tools-inline">
            {kind === "head" && <button type="button" onClick={() => onSelect(`col:${block.key.slice(5)}`)}>This column</button>}
            {block.key !== "table-head" && <button type="button" onClick={() => onSelect("table-head")}>All headings</button>}
            {block.key !== "table-body" && <button type="button" onClick={() => onSelect("table-body")}>All rows</button>}
            <button type="button" onClick={() => onSelect(`table:${block.tableId}`)}>Whole table</button>
          </div>
        </>
      )}
      <button type="button" disabled={!Object.keys(edit).length} onClick={onReset}><RotateCcw size={16} /> Reset this item</button>
    </>
  );
}

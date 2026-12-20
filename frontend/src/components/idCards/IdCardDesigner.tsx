import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Type, Square, Circle, ImagePlus, UserRound, QrCode, Printer, Save, Trash2, Copy, ArrowUp, ArrowDown, Undo2, Redo2, Download, Upload } from "lucide-react";
import { staffAPI } from "../../services/api";
import "./id-card-designer.css";

const W = 856, H = 540, SCALE = 2;
type Kind = "text" | "rect" | "circle" | "image" | "photo" | "qr";
type Layer = {
  id: string; kind: Kind; x: number; y: number; w: number; h: number;
  color: string; rotation: number; text?: string; size?: number; font?: string;
  bold?: boolean; align?: CanvasTextAlign; src?: string; radius?: number;
};
type Side = { background: string; layers: Layer[] };
type Orientation = "landscape" | "portrait";
type Preset = "teal" | "navy" | "minimal" | "amber" | "blank";
type Design = { version: 1; name: string; orientation?: Orientation; front: Side; back: Side };
const dimensions = (orientation?: Orientation) => orientation === "portrait"
  ? { width: H, height: W, mmWidth: 54, mmHeight: 85.6 }
  : { width: W, height: H, mmWidth: 85.6, mmHeight: 54 };
const presets: { id: Preset; name: string }[] = [
  { id: "teal", name: "Teal classic" }, { id: "navy", name: "Navy executive" },
  { id: "minimal", name: "Minimal clean" }, { id: "amber", name: "Amber studio" },
  { id: "blank", name: "Blank canvas" },
];
type Person = { _id: string; name?: string; employeeId?: string; designation?: string; department?: string; phone?: string; avatarUrl?: string; branch?: { name?: string }; user?: { email?: string } };
const uid = () => Math.random().toString(36).slice(2, 12);
const layer = (kind: Kind, x: number, y: number, w: number, h: number, extra: Partial<Layer> = {}): Layer =>
  ({ id: uid(), kind, x, y, w, h, color: "#285e68", rotation: 0, ...extra });
const makeDesign = (style: Preset = "teal", orientation: Orientation = "landscape"): Design => {
  const dark = style === "navy" ? "#223552" : style === "amber" ? "#82551d" : style === "minimal" ? "#355c55" : "#285e68";
  const front: Side = { background: "#f5f9fa", layers: [] };
  const back: Side = { background: "#f5f9fa", layers: [] };
  if (style !== "blank") {
    front.layers = [
      layer("rect", 0, 0, W, 145, { color: dark }),
      layer("text", 30, 20, 720, 48, { text: "ABEER MOTION PICTURE", size: 30, bold: true, color: "#ffffff" }),
      layer("text", 30, 73, 600, 35, { text: "CREW IDENTIFICATION", size: 19, color: "#c5e7e2" }),
      layer("photo", 32, 170, 155, 185, { radius: 14 }),
      layer("text", 212, 178, 600, 55, { text: "{{name}}", size: 37, bold: true, color: dark }),
      layer("text", 212, 240, 600, 40, { text: "{{designation}}", size: 25, color: "#34535a" }),
      layer("text", 212, 287, 600, 36, { text: "ID: {{id}}", size: 22, color: "#34535a" }),
      layer("text", 32, 390, 610, 35, { text: "Branch: {{branch}}", size: 22, color: "#34535a" }),
      layer("text", 32, 442, 610, 35, { text: "{{department}}", size: 21, color: "#34535a" }),
      layer("qr", 680, 367, 140, 140),
    ];
    back.layers = [
      layer("rect", 0, 0, W, 110, { color: dark }),
      layer("text", 32, 24, 760, 55, { text: "CREW ID · INFORMATION", size: 29, bold: true, color: "#ffffff" }),
      layer("text", 32, 155, 760, 45, { text: "{{name}}", size: 30, bold: true, color: dark }),
      layer("text", 32, 220, 760, 40, { text: "Employee ID: {{id}}", size: 24, color: "#34535a" }),
      layer("text", 32, 275, 760, 40, { text: "Contact: {{phone}}", size: 24, color: "#34535a" }),
      layer("text", 32, 390, 760, 80, { text: "This card belongs to Abeer Motion Picture.", size: 22, color: "#34535a" }),
    ];
  }
  if (style !== "blank" && orientation === "portrait") {
    front.layers = [
      layer("rect", 0, 0, H, 170, { color: dark }),
      layer("text", 22, 22, H - 44, 45, { text: "ABEER MOTION PICTURE", size: 25, bold: true, color: "#ffffff", align: "center" }),
      layer("text", 22, 76, H - 44, 36, { text: "CREW IDENTIFICATION", size: 16, color: "#e2efeb", align: "center" }),
      layer("photo", 170, 195, 200, 225, { radius: 18 }),
      layer("text", 24, 445, H - 48, 50, { text: "{{name}}", size: 30, bold: true, color: dark, align: "center" }),
      layer("text", 24, 504, H - 48, 40, { text: "{{designation}}", size: 22, color: "#34535a", align: "center" }),
      layer("text", 24, 556, H - 48, 36, { text: "ID: {{id}}", size: 21, color: dark, align: "center" }),
      layer("text", 24, 601, H - 48, 35, { text: "{{branch}}", size: 19, color: "#34535a", align: "center" }),
      layer("qr", 221, 658, 98, 98),
    ];
    back.layers = [
      layer("rect", 0, 0, H, 130, { color: dark }),
      layer("text", 20, 28, H - 40, 54, { text: "CREW INFORMATION", size: 25, bold: true, color: "#ffffff", align: "center" }),
      layer("text", 28, 182, H - 56, 50, { text: "{{name}}", size: 28, bold: true, color: dark }),
      layer("text", 28, 250, H - 56, 42, { text: "ID: {{id}}", size: 22, color: "#34535a" }),
      layer("text", 28, 308, H - 56, 42, { text: "Department: {{department}}", size: 21, color: "#34535a" }),
      layer("text", 28, 366, H - 56, 42, { text: "Contact: {{phone}}", size: 21, color: "#34535a" }),
      layer("text", 28, 690, H - 56, 90, { text: "This card belongs to Abeer Motion Picture.", size: 18, color: "#34535a" }),
    ];
  }
  if (style === "navy" && orientation === "landscape") {
    front.layers = [
      layer("rect", 0, 0, 245, H, { color: dark }),
      layer("text", 20, 22, 205, 52, { text: "ABEER", size: 33, bold: true, color: "#ffffff", align: "center" }),
      layer("photo", 43, 100, 159, 190, { radius: 12 }),
      layer("text", 22, 320, 200, 50, { text: "CREW ID", size: 23, bold: true, color: "#ffffff", align: "center" }),
      layer("qr", 71, 392, 100, 100),
      layer("text", 275, 50, 550, 55, { text: "{{name}}", size: 36, bold: true, color: dark }),
      layer("text", 275, 120, 550, 42, { text: "{{designation}}", size: 25, color: "#34535a" }),
      layer("rect", 275, 205, 500, 3, { color: "#a6bbc9" }),
      layer("text", 275, 240, 550, 40, { text: "ID: {{id}}", size: 24, color: dark }),
      layer("text", 275, 300, 550, 40, { text: "{{department}}", size: 22, color: "#34535a" }),
      layer("text", 275, 360, 550, 40, { text: "{{branch}}", size: 22, color: "#34535a" }),
    ];
  }
  if (style === "amber" && orientation === "landscape") {
    front.layers = [
      layer("rect", 0, 0, W, 18, { color: dark }),
      layer("text", 28, 32, 780, 45, { text: "ABEER MOTION PICTURE", size: 27, bold: true, color: dark }),
      layer("photo", 28, 105, 185, 220, { radius: 4 }),
      layer("text", 240, 110, 585, 55, { text: "{{name}}", size: 36, bold: true, color: dark }),
      layer("text", 240, 175, 585, 42, { text: "{{designation}}", size: 25, color: "#34535a" }),
      layer("text", 240, 230, 585, 40, { text: "ID: {{id}}", size: 23, color: dark }),
      layer("text", 240, 285, 585, 40, { text: "{{branch}}", size: 22, color: "#34535a" }),
      layer("rect", 0, 383, W, 157, { color: dark }),
      layer("text", 28, 405, 620, 50, { text: "CREW IDENTIFICATION", size: 26, bold: true, color: "#ffffff" }),
      layer("text", 28, 460, 620, 40, { text: "{{department}}", size: 21, color: "#fff1d9" }),
      layer("qr", 704, 397, 120, 120),
    ];
  }
  if (style === "navy" && orientation === "portrait") {
    front.background = "#e5edf5";
    front.layers = front.layers.map(l => l.kind === "rect" ? { ...l, h: 185 } : l);
    front.layers.push(layer("rect", 0, H - 18, H, 18, { color: dark }));
  }
  if (style === "amber" && orientation === "portrait") {
    front.layers.push(layer("rect", 0, H - 20, H, 20, { color: dark }));
  }
  if (style === "minimal") {
    front.layers = front.layers.filter(l => l.kind !== "rect");
    front.layers.unshift(layer("rect", 0, 0, orientation === "portrait" ? H : W, 12, { color: dark }));
    front.layers = front.layers.map(l => l.kind === "text" && ["#ffffff", "#c5e7e2", "#e2efeb"].includes(l.color) ? { ...l, color: dark } : l);
  }
  if (style === "amber") {
    front.background = "#fff7e9"; back.background = "#fff7e9";
  }
  return { version: 1, orientation, name: presets.find(p => p.id === style)?.name || "Untitled design", front, back };
};
const sample: Person = { _id: "sample", name: "Sample Crew Member", employeeId: "CREW0001", designation: "Cinematographer", department: "Production", phone: "0000000000", branch: { name: "Main Branch" } };
const fields = (p: Person): Record<string, string> => ({
  name: p.name || "—", id: p.employeeId || "—", designation: p.designation || "—",
  department: p.department || "—", branch: p.branch?.name || "—", phone: p.phone || "—", email: p.user?.email || "—",
});
const resolve = (s: string, p: Person) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => fields(p)[k] || "—");
const imageCache = new Map<string, Promise<HTMLImageElement | null>>();
function loadImage(src?: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  if (!imageCache.has(src)) imageCache.set(src, new Promise(resolveImage => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolveImage(img);
    img.onerror = () => resolveImage(null);
    img.src = src;
  }));
  return imageCache.get(src)!;
}
function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}
async function drawSide(canvas: HTMLCanvasElement, side: Side, person: Person, orientation?: Orientation) {
  const { width, height } = dimensions(orientation);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const images = await Promise.all(side.layers.map(l => {
    if (l.kind === "qr") return QRCode.toDataURL(person.employeeId || person._id, { margin: 1, width: 300 }).then(loadImage).catch(() => null);
    return loadImage(l.kind === "photo" ? person.avatarUrl : l.kind === "image" ? l.src : undefined);
  }));
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = side.background;
  ctx.fillRect(0, 0, width, height);
  side.layers.forEach((l, i) => {
    ctx.save();
    ctx.translate(l.x + l.w / 2, l.y + l.h / 2);
    ctx.rotate(l.rotation * Math.PI / 180);
    ctx.translate(-l.w / 2, -l.h / 2);
    ctx.fillStyle = l.color;
    if (l.kind === "rect") {
      rounded(ctx, 0, 0, l.w, l.h, l.radius || 0); ctx.fill();
    } else if (l.kind === "circle") {
      ctx.beginPath(); ctx.ellipse(l.w / 2, l.h / 2, l.w / 2, l.h / 2, 0, 0, Math.PI * 2); ctx.fill();
    } else if (l.kind === "text") {
      ctx.beginPath(); ctx.rect(0, 0, l.w, l.h); ctx.clip();
      const size = l.size || 26;
      ctx.font = (l.bold ? "700 " : "400 ") + size + "px " + (l.font || "Arial");
      ctx.textAlign = l.align || "left"; ctx.textBaseline = "middle";
      const x = l.align === "center" ? l.w / 2 : l.align === "right" ? l.w : 0;
      const lines = resolve(l.text || "", person).split("\n");
      lines.forEach((line, n) => ctx.fillText(line, x, size / 2 + n * size * 1.15));
    } else {
      const img = images[i];
      rounded(ctx, 0, 0, l.w, l.h, l.radius || 0); ctx.clip();
      ctx.fillStyle = l.kind === "qr" ? "#ffffff" : "#d7e8e7"; ctx.fillRect(0, 0, l.w, l.h);
      if (img) {
        const factor = l.kind === "photo" ? Math.max(l.w / img.width, l.h / img.height) : Math.min(l.w / img.width, l.h / img.height);
        const iw = img.width * factor, ih = img.height * factor;
        ctx.drawImage(img, (l.w - iw) / 2, (l.h - ih) / 2, iw, ih);
      } else if (l.kind === "photo") {
        ctx.fillStyle = "#527a7c"; ctx.font = "600 " + Math.min(l.w, l.h) * .42 + "px Arial";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText((person.name || "?").charAt(0).toUpperCase(), l.w / 2, l.h / 2);
      }
    }
    ctx.restore();
  });
}
const localPoint = (l: Layer, x: number, y: number) => {
  const a = -l.rotation * Math.PI / 180, dx = x - l.x - l.w / 2, dy = y - l.y - l.h / 2;
  return { x: dx * Math.cos(a) - dy * Math.sin(a) + l.w / 2, y: dx * Math.sin(a) + dy * Math.cos(a) + l.h / 2 };
};
const storageKey = "abeer-id-card-designs-v1";
function readLibrary(): Design[] {
  try { return JSON.parse(localStorage.getItem(storageKey) || "[]"); } catch { return []; }
}
function validDesign(d: any): d is Design {
  return d?.version === 1 && typeof d.name === "string" &&
    (d.orientation === undefined || d.orientation === "landscape" || d.orientation === "portrait") && [d.front, d.back].every(s =>
    typeof s?.background === "string" && Array.isArray(s.layers) && s.layers.every((l: Layer) =>
      ["text", "rect", "circle", "image", "photo", "qr"].includes(l.kind) &&
      [l.x, l.y, l.w, l.h, l.rotation].every(Number.isFinite) && l.w > 0 && l.h > 0 &&
      typeof l.color === "string" && typeof l.id === "string"));
}

function TemplateThumbnail({ preset, orientation }: { preset: Preset; orientation: Orientation }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { width, height } = dimensions(orientation);
  useEffect(() => {
    let cancelled = false;
    const temp = document.createElement("canvas");
    temp.width = width * SCALE; temp.height = height * SCALE;
    drawSide(temp, makeDesign(preset, orientation).front, sample, orientation).then(() => {
      if (!cancelled) ref.current?.getContext("2d")?.drawImage(temp, 0, 0);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [preset, orientation, width, height]);
  return <canvas ref={ref} width={width * SCALE} height={height * SCALE} aria-hidden="true"/>;
}

export default function IdCardDesigner() {
  const [design, setDesign] = useState<Design>(() => makeDesign());
  const [side, setSide] = useState<"front" | "back">("front");
  const [selected, setSelected] = useState<string | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [personId, setPersonId] = useState(() => new URLSearchParams(window.location.search).get("staff") || "sample");
  const [library, setLibrary] = useState<Design[]>(readLibrary);
  const [notice, setNotice] = useState("");
  const [both, setBoth] = useState(true);
  const [printing, setPrinting] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const history = useRef<Design[]>([]), future = useRef<Design[]>([]);
  const drag = useRef<{ start: Design; item: Layer; x: number; y: number; resize: boolean; moved: boolean } | null>(null);
  const person = people.find(p => p._id === personId) || sample;
  const orientation = design.orientation || "landscape";
  const { width, height, mmWidth, mmHeight } = dimensions(orientation);
  const current = design[side], active = current.layers.find(l => l.id === selected);
  useEffect(() => {
    let mounted = true;
    staffAPI.getStaff().then(res => {
      const list = res?.data?.data || res?.data || res;
      if (mounted && Array.isArray(list)) setPeople(list);
    }).catch(() => { if (mounted) setNotice("Crew list could not be loaded. Sample preview is available."); });
    return () => { mounted = false; };
  }, []);
  useEffect(() => {
    // Render offscreen so an older image request cannot overwrite a newer edit.
    let cancelled = false;
    const temp = document.createElement("canvas"); temp.width = width * SCALE; temp.height = height * SCALE;
    drawSide(temp, current, person, orientation).then(() => {
      if (!cancelled) canvas.current?.getContext("2d")?.drawImage(temp, 0, 0);
    });
    return () => { cancelled = true; };
  }, [current, person, orientation, width, height]);
  useEffect(() => {
    const ctx = overlay.current?.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0); ctx.clearRect(0, 0, width, height);
    if (!active) return;
    ctx.save(); ctx.translate(active.x + active.w / 2, active.y + active.h / 2);
    ctx.rotate(active.rotation * Math.PI / 180); ctx.translate(-active.w / 2, -active.h / 2);
    ctx.strokeStyle = "#1689d2"; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
    ctx.strokeRect(0, 0, active.w, active.h); ctx.setLineDash([]);
    ctx.fillStyle = "#1689d2"; ctx.fillRect(active.w - 7, active.h - 7, 14, 14); ctx.restore();
  }, [active, width, height]);
  const commit = (next: Design) => {
    history.current.push(design); if (history.current.length > 60) history.current.shift();
    future.current = []; setDesign(next);
  };
  const updateSide = (next: Side) => commit({ ...design, [side]: next });
  const updateLayer = (patch: Partial<Layer>) => {
    if (active) updateSide({ ...current, layers: current.layers.map(l => l.id === active.id ? { ...l, ...patch } : l) });
  };
  const add = (kind: Kind, extra: Partial<Layer> = {}) => {
    const l = layer(kind, 80, 150, kind === "text" ? 300 : 140, kind === "text" ? 48 : 140,
      { ...(kind === "text" ? { text: "Your text", size: 28 } : {}), ...extra });
    updateSide({ ...current, layers: [...current.layers, l] }); setSelected(l.id);
  };
  const undo = () => {
    const prev = history.current.pop(); if (prev) { future.current.push(design); setDesign(prev); setSelected(null); }
  };
  const redo = () => {
    const next = future.current.pop(); if (next) { history.current.push(design); setDesign(next); setSelected(null); }
  };
  const remove = () => {
    if (active) { updateSide({ ...current, layers: current.layers.filter(l => l.id !== active.id) }); setSelected(null); }
  };
  const duplicate = () => {
    if (!active) return;
    const copy = { ...active, id: uid(), x: active.x + 15, y: active.y + 15 };
    updateSide({ ...current, layers: [...current.layers, copy] }); setSelected(copy.id);
  };
  const reorder = (dir: number) => {
    const layers = [...current.layers], i = layers.findIndex(l => l.id === selected), j = i + dir;
    if (i < 0 || j < 0 || j >= layers.length) return;
    [layers[i], layers[j]] = [layers[j], layers[i]]; updateSide({ ...current, layers });
  };
  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: (e.clientX - r.left) * width / r.width, y: (e.clientY - r.top) * height / r.height };
  };
  const pointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = point(e);
    const handle = active && localPoint(active, p.x, p.y);
    const resize = Boolean(handle && active && Math.abs(handle.x - active.w) < 18 && Math.abs(handle.y - active.h) < 18);
    const hit = resize ? active : [...current.layers].reverse().find(l => {
      const q = localPoint(l, p.x, p.y); return q.x >= 0 && q.y >= 0 && q.x <= l.w && q.y <= l.h;
    });
    setSelected(hit?.id || null);
    if (hit) {
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { start: design, item: hit, x: p.x, y: p.y, resize, moved: false };
    }
  };
  const pointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current; if (!d) return;
    const p = point(e), dx = p.x - d.x, dy = p.y - d.y;
    if (Math.abs(dx) + Math.abs(dy) < 1 && !d.moved) return;
    d.moved = true;
    const l = d.item;
    const patch = d.resize
      ? { w: Math.max(16, l.w + dx), h: Math.max(16, l.h + dy) }
      : { x: Math.round(l.x + dx), y: Math.round(l.y + dy) };
    const s = d.start[side];
    setDesign({ ...d.start, [side]: { ...s, layers: s.layers.map(v => v.id === l.id ? { ...v, ...patch } : v) } });
  };
  const pointerUp = () => {
    const d = drag.current; drag.current = null;
    if (d?.moved) { history.current.push(d.start); future.current = []; }
  };
  const [preview, setPreview] = useState<string[]>([]);
  const fileToData = (file: File): Promise<string> => new Promise((resolveFile, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolveFile(String(reader.result));
    reader.onerror = reject; reader.readAsDataURL(file);
  });
  const addImage = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 2 * 1024 * 1024) {
      setNotice("Choose an image smaller than 2 MB."); return;
    }
    try { add("image", { src: await fileToData(file) }); setNotice(""); }
    catch { setNotice("Image could not be read."); }
  };
  const save = () => {
    const named = { ...design, name: design.name.trim() || "Untitled design" };
    const next = [...library.filter(d => d.name !== named.name), named];
    try {
      localStorage.setItem(storageKey, JSON.stringify(next)); setLibrary(next); setNotice("Design saved in this browser.");
    } catch { setNotice("Browser storage is full. Export your design as JSON instead."); }
  };
  const download = (url: string, filename: string) => {
    const a = document.createElement("a"); a.href = url; a.download = filename; a.click();
  };
  const exportDesign = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(design)], { type: "application/json" }));
    download(url, "id-card-design.json"); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const importDesign = async (file?: File) => {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!validDesign(data)) throw new Error("Invalid");
      commit(data); setSelected(null); setNotice("Design imported.");
    } catch { setNotice("This file is not a valid ID card design."); }
  };
  const renderImage = async (s: Side) => {
    const out = document.createElement("canvas"); out.width = width * SCALE; out.height = height * SCALE;
    await drawSide(out, s, person, orientation); return out.toDataURL("image/png");
  };
  const openPreview = async () => {
    setPrinting(true);
    try { setPreview(await Promise.all((both ? [design.front, design.back] : [design.front]).map(renderImage))); }
    catch { setNotice("Preview could not be rendered. Check uploaded images."); }
    finally { setPrinting(false); }
  };
  const print = () => {
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;width:0;height:0;border:0;bottom:0;right:0";
    frame.title = "ID card print";
    frame.onload = async () => {
      const win = frame.contentWindow;
      if (!win) { frame.remove(); return; }
      await Promise.all(Array.from(win.document.images).map(img => img.decode().catch(() => {})));
      win.focus(); win.print();
      setTimeout(() => frame.remove(), 60000);
    };
    frame.srcdoc = '<!doctype html><html><head><title>Employee ID cards</title><style>@page{size:' + mmWidth + 'mm ' + mmHeight + 'mm;margin:0}html,body{margin:0;padding:0}img{display:block;width:' + mmWidth + 'mm;height:' + mmHeight + 'mm;break-after:page;page-break-after:always}img:last-child{break-after:auto;page-break-after:auto}</style></head><body>' +
      preview.map(src => '<img alt="ID card" src="' + src + '">').join("") + '</body></html>';
    document.body.appendChild(frame);
  };
  const applyTemplate = (value: Preset) => {
    if (!window.confirm("Replace the current canvas with this template?")) return;
    commit(makeDesign(value, orientation)); setSelected(null); setSide("front");
  };
  const changeOrientation = (next: Orientation) => {
    if (next === orientation) return;
    const target = dimensions(next), sx = target.width / width, sy = target.height / height;
    const resizeSide = (s: Side): Side => ({ ...s, layers: s.layers.map(l => ({
      ...l, x: Math.round(l.x * sx), y: Math.round(l.y * sy),
      w: Math.max(16, Math.round(l.w * sx)), h: Math.max(16, Math.round(l.h * sy)),
      size: l.size ? Math.max(8, Math.round(l.size * Math.min(sx, sy))) : undefined,
      radius: l.radius ? Math.round(l.radius * Math.min(sx, sy)) : undefined,
    })) });
    commit({ ...design, orientation: next, front: resizeSide(design.front), back: resizeSide(design.back) });
    setSelected(null);
  };
  return (
    <div className="id-designer">
      <div className="id-intro">Design crew ID cards, personalize them with staff details, and print at card size.</div>
      <div className="id-toolbar">
        <label> Crew member
          <select value={personId} onChange={e => setPersonId(e.target.value)}>
            <option value="sample">Sample preview</option>
            {people.map(p => <option key={p._id} value={p._id}>{p.name} · {p.employeeId}</option>)}
          </select>
        </label>
        <label> Orientation
          <select value={orientation} onChange={e => changeOrientation(e.target.value as Orientation)}>
            <option value="landscape">Landscape · 85.6 × 54 mm</option>
            <option value="portrait">Portrait · 54 × 85.6 mm</option>
          </select>
        </label>
        <label> Saved designs
          <select value="" onChange={e => {
            const d = library[Number(e.target.value)]; if (d) { commit(d); setSelected(null); setNotice("Saved design loaded."); }
          }}>
            <option value="" disabled>Load a design</option>
            {library.map((d, i) => <option key={i} value={i}>{d.name}</option>)}
          </select>
        </label>
        <button onClick={save}><Save size={16}/> Save</button>
        <button onClick={openPreview} disabled={printing}><Printer size={16}/> Print ID</button>
      </div>
      <section className="id-template-library">
        <div><h3>Template library</h3><p className="id-hint">Choose a ready-made layout for the current orientation.</p></div>
        <div className="id-template-grid">
          {presets.map(p => <button key={p.id} className="id-template-card" onClick={() => applyTemplate(p.id)}>
            <TemplateThumbnail preset={p.id} orientation={orientation}/>
            <span>{p.name}</span>
          </button>)}
        </div>
      </section>
      {notice && <div className="id-notice" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss">×</button></div>}
      <div className="id-editor">
        <aside className="id-panel">
          <h3>Add elements</h3>
          <div className="id-tools">
            <button onClick={() => add("text")}><Type size={17}/> Text</button>
            <button onClick={() => add("rect", { radius: 8 })}><Square size={17}/> Rectangle</button>
            <button onClick={() => add("circle")}><Circle size={17}/> Circle</button>
            <button onClick={() => upload.current?.click()}><ImagePlus size={17}/> Image / logo</button>
            <button onClick={() => add("photo")}><UserRound size={17}/> Crew photo</button>
            <button onClick={() => add("qr")}><QrCode size={17}/> ID QR</button>
          </div>
          <input hidden ref={upload} type="file" accept="image/*" onChange={e => { addImage(e.target.files?.[0]); e.target.value = ""; }}/>
          <h3>Layers</h3>
          <div className="id-layers">
            {[...current.layers].reverse().map(l => <button key={l.id} className={selected === l.id ? "is-active" : ""} onClick={() => setSelected(l.id)}>
              {l.kind === "text" ? (l.text || "Text").slice(0, 28) : l.kind}
            </button>)}
          </div>
        </aside>
        <main className="id-stage">
          <div className="id-stage-bar">
            <div className="id-tabs">
              {(["front", "back"] as const).map(s => <button key={s} className={side === s ? "is-active" : ""} onClick={() => { setSide(s); setSelected(null); }}>{s}</button>)}
            </div>
            <div className="id-tools-inline">
              <button onClick={undo} title="Undo" disabled={!history.current.length}><Undo2 size={16}/></button>
              <button onClick={redo} title="Redo" disabled={!future.current.length}><Redo2 size={16}/></button>
            </div>
          </div>
          <div className={"id-canvas-wrap " + (orientation === "portrait" ? "is-portrait" : "")} style={{ aspectRatio: width + " / " + height }}>
            <canvas ref={canvas} width={width * SCALE} height={height * SCALE} aria-label="ID card design canvas"/>
            <canvas ref={overlay} width={width * SCALE} height={height * SCALE} className="id-overlay"
              onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp}/>
          </div>
          <p className="id-hint">Drag elements to move. Drag the blue corner to resize. Select a layer to edit its properties.</p>
          <div className="id-stage-bar">
            <label className="id-color"> Background <input type="color" value={current.background} onChange={e => updateSide({ ...current, background: e.target.value })}/></label>
            <label className="id-check"><input type="checkbox" checked={both} onChange={e => setBoth(e.target.checked)}/> Print both sides</label>
          </div>
          <div className="id-stage-bar">
            <label> Design name <input value={design.name} onChange={e => commit({ ...design, name: e.target.value })}/></label>
            <div className="id-tools-inline">
              <button onClick={exportDesign}><Download size={16}/> JSON</button>
              <button onClick={() => importRef.current?.click()}><Upload size={16}/> Import</button>
              <button onClick={() => renderImage(current).then(url => download(url, "id-card-" + side + ".png")).catch(() => setNotice("Image export failed."))}><Download size={16}/> PNG</button>
            </div>
            <input hidden ref={importRef} type="file" accept=".json,application/json" onChange={e => { importDesign(e.target.files?.[0]); e.target.value = ""; }}/>
          </div>
        </main>
        <aside className="id-panel">
          <h3>Properties</h3>
          {!active ? <p className="id-hint">Select an element on the canvas or in Layers.</p> : <>
            <div className="id-tools-inline">
              <button onClick={duplicate} title="Duplicate"><Copy size={16}/></button>
              <button onClick={remove} title="Delete"><Trash2 size={16}/></button>
              <button onClick={() => reorder(1)} title="Bring forward"><ArrowUp size={16}/></button>
              <button onClick={() => reorder(-1)} title="Send backward"><ArrowDown size={16}/></button>
            </div>
            {active.kind === "text" && <>
              <label> Text <textarea value={active.text || ""} onChange={e => updateLayer({ text: e.target.value })}/></label>
              <p className="id-hint">Fields · {"{{name}} {{id}} {{designation}} {{department}} {{branch}} {{phone}} {{email}}"}</p>
              <label> Font
                <select value={active.font || "Arial"} onChange={e => updateLayer({ font: e.target.value })}>
                  {["Arial", "Verdana", "Georgia", "Tahoma", "monospace", "sans-serif"].map(f => <option key={f}>{f}</option>)}
                </select>
              </label>
              <label> Font size <input type="number" min="8" max="160" value={active.size || 26} onChange={e => updateLayer({ size: Math.max(8, Number(e.target.value)) })}/></label>
              <label className="id-check"><input type="checkbox" checked={!!active.bold} onChange={e => updateLayer({ bold: e.target.checked })}/> Bold</label>
              <label> Alignment
                <select value={active.align || "left"} onChange={e => updateLayer({ align: e.target.value as CanvasTextAlign })}>
                  <option value="left">Left</option><option value="center">Center</option><option value="right">Right</option>
                </select>
              </label>
            </>}
            {["text", "rect", "circle"].includes(active.kind) && <label> Color <input type="color" value={active.color} onChange={e => updateLayer({ color: e.target.value })}/></label>}
            {["rect", "image", "photo"].includes(active.kind) && <label> Corner radius <input type="number" min="0" value={active.radius || 0} onChange={e => updateLayer({ radius: Math.max(0, Number(e.target.value)) })}/></label>}
            <div className="id-number-grid">
              {(["x", "y", "w", "h", "rotation"] as const).map(k => <label key={k}>{({ x: "X", y: "Y", w: "Width", h: "Height", rotation: "Rotation" })[k]}
                <input type="number" value={Math.round(active[k])} onChange={e => updateLayer({ [k]: k === "w" || k === "h" ? Math.max(16, Number(e.target.value)) : Number(e.target.value) })}/>
              </label>)}
            </div>
          </>}
        </aside>
      </div>
      {preview.length > 0 && <div className="id-preview-overlay" onMouseDown={() => setPreview([])}>
        <section role="dialog" aria-modal="true" aria-label="Print ID preview" onMouseDown={e => e.stopPropagation()} className="id-preview">
          <h3>Print preview</h3>
          <p>{person.name} · {mmWidth} × {mmHeight} mm</p>
          <div className="id-preview-images">{preview.map((src, i) => <div key={i}><small>{i ? "Back" : "Front"}</small><img src={src} alt={i ? "Back of ID" : "Front of ID"}/></div>)}</div>
          <div className="id-tools-inline"><button onClick={() => setPreview([])}>Close</button><button onClick={print}><Printer size={16}/> Print</button></div>
        </section>
      </div>}
    </div>
  );
}

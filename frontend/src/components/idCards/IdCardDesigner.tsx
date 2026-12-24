import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Type, Square, Circle, ImagePlus, Minus, UserRound, QrCode, Printer, Save, Trash2, Undo2, Redo2, Download, Upload } from "lucide-react";
import { clientAPI, designAPI, staffAPI } from "../../services/api";
import { useClientPhotos } from "../../hooks/useClientPhotos";
import LayerStage, { InlineText, Patch } from "../designer/LayerStage";
import LayerProperties from "../designer/LayerProperties";
import { Kind, Layer, readImage, uid } from "../designer/types";
import { useHistory } from "../designer/useHistory";
import { useDesignerKeys } from "../designer/useDesignerKeys";
import "./id-card-designer.css";

const W = 856, H = 540, SCALE = 2;
type Audience = "crew" | "client";
type Side = { background: string; layers: Layer[] };
type Orientation = "landscape" | "portrait";
type Preset = "teal" | "navy" | "minimal" | "amber" | "blank";
type Design = { version: 1; name: string; audience?: Audience; orientation?: Orientation; front: Side; back: Side };
const dimensions = (orientation?: Orientation) => orientation === "portrait"
  ? { width: H, height: W, mmWidth: 54, mmHeight: 85.6 }
  : { width: W, height: H, mmWidth: 85.6, mmHeight: 54 };
const presets: { id: Preset; name: string }[] = [
  { id: "teal", name: "Teal classic" }, { id: "navy", name: "Navy executive" },
  { id: "minimal", name: "Minimal clean" }, { id: "amber", name: "Amber studio" },
  { id: "blank", name: "Blank canvas" },
];
type Person = { _id: string; name?: string; employeeId?: string; designation?: string; department?: string; phone?: string; avatarUrl?: string; address?: string; gst?: string; branch?: { name?: string }; user?: { email?: string } };
type ClientRecord = { _id: string; clientCode?: string; name?: string; category?: string; phone?: string; email?: string; gstNumber?: string; branch?: { name?: string } | string; address?: string | Record<string, unknown> };
const clientToPerson = (c: ClientRecord): Person => ({
  _id: c._id, name: c.name, employeeId: c.clientCode || "CL-" + c._id.slice(-6).toUpperCase(),
  designation: c.category === "professional" ? "Professional Client" : "Client", department: "Client",
  phone: c.phone, gst: c.gstNumber, user: { email: c.email },
  branch: typeof c.branch === "object" ? c.branch : undefined,
  address: typeof c.address === "string" ? c.address
    : ["street", "city", "state", "pincode"].map(k => c.address?.[k]).filter(Boolean).join(", "),
});
const layer = (kind: Kind, x: number, y: number, w: number, h: number, extra: Partial<Layer> = {}): Layer =>
  ({ id: uid(), kind, x, y, w, h, color: "#285e68", rotation: 0, ...extra });
const makeDesign = (style: Preset = "teal", orientation: Orientation = "landscape", audience: Audience = "crew"): Design => {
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
  if (audience === "client")
    [front, back].forEach(s => s.layers.forEach(l => {
      if (l.text) l.text = l.text.replace("CREW", "CLIENT").replace("Employee ID", "Client ID").replace("Department: {{department}}", "Email: {{email}}");
    }));
  return { version: 1, orientation, audience, name: presets.find(p => p.id === style)?.name || "Untitled design", front, back };
};
const sample: Person = { _id: "sample", name: "Sample Crew Member", employeeId: "CREW0001", designation: "Cinematographer", department: "Production", phone: "0000000000", branch: { name: "Main Branch" } };
const clientSample: Person = { ...sample, name: "Sample Client", employeeId: "CL-000001", designation: "Client", department: "Client" };
const fields = (p: Person): Record<string, string> => ({
  name: p.name || "—", id: p.employeeId || "—", designation: p.designation || "—",
  department: p.department || "—", branch: p.branch?.name || "—", phone: p.phone || "—", email: p.user?.email || "—",
  address: p.address || "—", gst: p.gst || "—",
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
/** Breaks text at the box width; long values shrink until they fit the box. */
function layoutText(ctx: CanvasRenderingContext2D, l: Layer, value: string) {
  const wrap = (size: number) => {
    ctx.font = (l.italic ? "italic " : "") + (l.bold ? "700 " : "400 ") + size + 'px "' + (l.font || "Arial") + '", Arial';
    return value.split("\n").flatMap(row => {
      const out: string[] = [];
      let line = "";
      row.split(" ").forEach(word => {
        const next = line ? line + " " + word : word;
        if (line && ctx.measureText(next).width > l.w) { out.push(line); line = word; } else line = next;
      });
      return [...out, line];
    });
  };
  const wanted = l.size || 26, typed = value.split("\n").length;
  let size = wanted, lines = wrap(size);
  // Text that already fits on its own lines is drawn exactly as sized.
  while (size > 8 && (lines.some(line => ctx.measureText(line).width > l.w) ||
    (lines.length > typed && lines.length * size * 1.15 > l.h + 2))) lines = wrap(--size);
  return { size, lines };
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
    if (l.kind === "qr") return QRCode.toDataURL((l.text && resolve(l.text, person).trim()) || person.employeeId || person._id, { margin: 1, width: 300 }).then(loadImage).catch(() => null);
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
    ctx.globalAlpha = l.opacity ?? 1;
    if (["rect", "circle", "line"].includes(l.kind)) {
      if (l.kind === "circle") { ctx.beginPath(); ctx.ellipse(l.w / 2, l.h / 2, l.w / 2, l.h / 2, 0, 0, Math.PI * 2); }
      else rounded(ctx, 0, 0, l.w, l.h, l.radius || 0);
      ctx.fill();
      if (l.borderWidth) {
        ctx.clip(); // draw the border inside the shape
        ctx.lineWidth = l.borderWidth * 2; ctx.strokeStyle = l.borderColor || "#24484a"; ctx.stroke();
      }
    } else if (l.kind === "text") {
      ctx.beginPath(); ctx.rect(0, 0, l.w, l.h); ctx.clip();
      const { size, lines } = layoutText(ctx, l, resolve(l.text || "", person));
      ctx.textAlign = l.align || "left"; ctx.textBaseline = "middle";
      const x = l.align === "center" ? l.w / 2 : l.align === "right" ? l.w : 0;
      lines.forEach((line, n) => {
        const y = size / 2 + n * size * 1.15;
        ctx.fillText(line, x, y);
        if (l.underline) {
          const w = ctx.measureText(line).width;
          ctx.fillRect(l.align === "center" ? x - w / 2 : l.align === "right" ? x - w : 0, y + size * .45, w, Math.max(1, size * .06));
        }
      });
    } else {
      const img = images[i];
      rounded(ctx, 0, 0, l.w, l.h, l.radius || 0); ctx.clip();
      // Uploaded logos keep their transparency.
      if (l.kind !== "image") { ctx.fillStyle = l.kind === "qr" ? "#ffffff" : "#d7e8e7"; ctx.fillRect(0, 0, l.w, l.h); }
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
const storageKey = "abeer-id-card-designs-v1";
function readLibrary(): Design[] {
  try { return JSON.parse(localStorage.getItem(storageKey) || "[]"); } catch { return []; }
}
function validDesign(d: any): d is Design {
  return d?.version === 1 && typeof d.name === "string" &&
    (d.orientation === undefined || d.orientation === "landscape" || d.orientation === "portrait") && [d.front, d.back].every(s =>
    typeof s?.background === "string" && Array.isArray(s.layers) && s.layers.every((l: Layer) =>
      ["text", "rect", "circle", "line", "image", "photo", "qr"].includes(l.kind) &&
      [l.x, l.y, l.w, l.h, l.rotation].every(Number.isFinite) && l.w > 0 && l.h > 0 &&
      typeof l.color === "string" && typeof l.id === "string"));
}

function TemplateThumbnail({ preset, orientation, audience }: { preset: Preset; orientation: Orientation; audience: Audience }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { width, height } = dimensions(orientation);
  useEffect(() => {
    let cancelled = false;
    const temp = document.createElement("canvas");
    temp.width = width * SCALE; temp.height = height * SCALE;
    drawSide(temp, makeDesign(preset, orientation, audience).front, audience === "client" ? clientSample : sample, orientation).then(() => {
      if (!cancelled) ref.current?.getContext("2d")?.drawImage(temp, 0, 0);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [preset, orientation, audience, width, height]);
  return <canvas ref={ref} width={width * SCALE} height={height * SCALE} aria-hidden="true"/>;
}

export default function IdCardDesigner() {
  const history = useHistory<Design>(() => makeDesign());
  const { value: design, commit } = history;
  const [side, setSide] = useState<"front" | "back">("front");
  const [selected, setSelected] = useState<string | null>(null);
  const [people, setPeople] = useState<Record<Audience, Person[]>>({ crew: [], client: [] });
  const [personId, setPersonId] = useState(() => new URLSearchParams(window.location.search).get("staff") || "sample");
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [library, setLibrary] = useState<Design[]>(readLibrary);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [both, setBoth] = useState(true);
  const [printing, setPrinting] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const audience = design.audience || "crew";
  const found = people[audience].find(p => p._id === personId) || (audience === "client" ? clientSample : sample);
  const clientPhotos = useClientPhotos();
  // A photo set on this page wins over the saved one.
  const personPhoto = photos[found._id] || (audience === "client" ? clientPhotos[found._id] : "");
  const person: Person = personPhoto ? { ...found, avatarUrl: personPhoto } : found;
  const personKey = JSON.stringify(person);
  const orientation = design.orientation || "landscape";
  const { width, height, mmWidth, mmHeight } = dimensions(orientation);
  const current = design[side], active = current.layers.find(l => l.id === selected);
  useEffect(() => {
    let mounted = true;
    const load = (key: Audience, request: Promise<any>, map: (row: any) => Person) => request.then(res => {
      const list = res?.data?.data || res?.data || res;
      if (mounted && Array.isArray(list)) setPeople(old => ({ ...old, [key]: list.map(map) }));
    }).catch(() => { if (mounted) setNotice((key === "crew" ? "Crew" : "Client") + " list could not be loaded. Sample preview is available."); });
    load("crew", staffAPI.getStaff(), p => p);
    load("client", clientAPI.getClients(), clientToPerson);
    designAPI.list<Design>("id-card").then(rows => {
      if (!mounted) return;
      const shared = rows.map(row => row.design).filter(validDesign);
      setLibrary(local => [...shared, ...local.filter(d => !shared.some(o => o.name === d.name))]);
    }).catch(() => {}); // designs saved in this browser still work
    return () => { mounted = false; };
  }, []);
  useEffect(() => {
    // Render offscreen so an older image request cannot overwrite a newer edit.
    let cancelled = false;
    const temp = document.createElement("canvas"); temp.width = width * SCALE; temp.height = height * SCALE;
    drawSide(temp, current, JSON.parse(personKey), orientation).then(() => {
      if (!cancelled) canvas.current?.getContext("2d")?.drawImage(temp, 0, 0);
    });
    return () => { cancelled = true; };
  }, [current, personKey, orientation, width, height]);
  const updateSide = (next: Side, key = "") => commit({ ...design, [side]: next }, key);
  const patchLayer = (d: Design, id: string, patch: Partial<Layer>): Design =>
    ({ ...d, [side]: { ...d[side], layers: d[side].layers.map(l => l.id === id ? { ...l, ...patch } : l) } });
  const add = (kind: Kind, extra: Partial<Layer> = {}) => {
    const w = extra.w || (kind === "text" || kind === "line" ? 300 : 140), h = extra.h || (kind === "text" ? 48 : kind === "line" ? 4 : 140);
    const l = layer(kind, Math.round((width - w) / 2), Math.round((height - h) / 2), w, h,
      { ...(kind === "text" ? { text: "Your text", size: 28 } : {}), ...extra });
    updateSide({ ...current, layers: [...current.layers, l] }); setSelected(l.id);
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
  useDesignerKeys({
    undo: history.undo, redo: history.redo, remove, duplicate, clear: () => setSelected(null),
    nudge: (dx, dy) => { if (active && !active.locked) commit(patchLayer(design, active.id, { x: active.x + dx, y: active.y + dy }), "nudge" + active.id); },
  });
  const textOf = (id: string): InlineText | null => {
    const l = current.layers.find(v => v.id === id);
    return l?.kind === "text" ? { ...l, value: l.text || "", size: l.size || 26, font: l.font || "Arial" } : null;
  };
  const changeAudience = (next: Audience) => {
    if (next === audience) return;
    const [from, to] = next === "client" ? ["CREW", "CLIENT"] : ["CLIENT", "CREW"];
    const [idFrom, idTo] = next === "client" ? ["Employee ID", "Client ID"] : ["Client ID", "Employee ID"];
    const swap = (s: Side): Side => ({ ...s, layers: s.layers.map(l => l.text ? { ...l, text: l.text.replace(from, to).replace(idFrom, idTo) } : l) });
    commit({ ...design, audience: next, front: swap(design.front), back: swap(design.back) });
    setPersonId("sample"); setSelected(null);
  };
  const [preview, setPreview] = useState<string[]>([]);
  const addImage = async (file?: File) => {
    if (!file) return;
    try {
      const { src, ratio } = await readImage(file);
      add("image", { src, w: 200, h: Math.round(200 / ratio) }); setNotice("");
    } catch (e) { setNotice((e as Error).message); }
  };
  const setPhoto = async (file?: File) => {
    if (!file) return;
    try { const { src } = await readImage(file, 800); setPhotos(old => ({ ...old, [found._id]: src })); setNotice(""); }
    catch (e) { setNotice((e as Error).message); }
  };
  const save = async () => {
    const named = { ...design, name: design.name.trim() || "Untitled design" };
    const next = [...library.filter(d => d.name !== named.name), named];
    setSaving(true);
    let local = true;
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { local = false; }
    try {
      await designAPI.save("id-card", named.name, named);
      setLibrary(next); setNotice("Design saved. It is available on all your devices.");
    } catch {
      if (local) setLibrary(next);
      setNotice(local ? "Server could not be reached. Design saved in this browser only." : "Design could not be saved. Export it as JSON instead.");
    } finally { setSaving(false); }
  };
  const removeSaved = async () => {
    if (!window.confirm('Delete the saved design "' + design.name + '"?')) return;
    try {
      await designAPI.remove("id-card", design.name.trim());
      const next = library.filter(d => d.name !== design.name.trim());
      localStorage.setItem(storageKey, JSON.stringify(next)); setLibrary(next); setNotice("Saved design deleted.");
    } catch { setNotice("Design could not be deleted. Please try again."); }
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
    frame.srcdoc = '<!doctype html><html><head><title>ID cards</title><style>@page{size:' + mmWidth + 'mm ' + mmHeight + 'mm;margin:0}html,body{margin:0;padding:0}img{display:block;width:' + mmWidth + 'mm;height:' + mmHeight + 'mm;break-after:page;page-break-after:always}img:last-child{break-after:auto;page-break-after:auto}</style></head><body>' +
      preview.map(src => '<img alt="ID card" src="' + src + '">').join("") + '</body></html>';
    document.body.appendChild(frame);
  };
  const applyTemplate = (value: Preset) => {
    if (!window.confirm("Replace the current canvas with this template?")) return;
    commit(makeDesign(value, orientation, audience)); setSelected(null); setSide("front");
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
      <div className="id-intro">Design ID cards for crew and clients, fill in their details automatically, and print at card size.</div>
      <div className="id-toolbar">
        <label> Card for
          <select value={audience} onChange={e => changeAudience(e.target.value as Audience)}>
            <option value="crew">Crew</option>
            <option value="client">Client</option>
          </select>
        </label>
        <label> {audience === "client" ? "Client" : "Crew member"}
          <select value={personId} onChange={e => setPersonId(e.target.value)}>
            <option value="sample">Sample preview</option>
            {people[audience].map(p => <option key={p._id} value={p._id}>{p.name} · {audience === "client" ? p.phone || p.employeeId : p.employeeId}</option>)}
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
        <button onClick={save} disabled={saving}><Save size={16}/> {saving ? "Saving…" : "Save"}</button>
        {library.some(d => d.name === design.name.trim()) && <button onClick={removeSaved} title="Delete saved design" aria-label="Delete saved design"><Trash2 size={16}/></button>}
        <button onClick={openPreview} disabled={printing}><Printer size={16}/> Print ID</button>
      </div>
      <section className="id-template-library">
        <div><h3>Template library</h3><p className="id-hint">Choose a ready-made layout for the current orientation.</p></div>
        <div className="id-template-grid">
          {presets.map(p => <button key={p.id} className="id-template-card" onClick={() => applyTemplate(p.id)}>
            <TemplateThumbnail preset={p.id} orientation={orientation} audience={audience}/>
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
            <button onClick={() => add("line")}><Minus size={17}/> Line</button>
            <button onClick={() => upload.current?.click()}><ImagePlus size={17}/> Image / logo</button>
            <button onClick={() => add("photo")}><UserRound size={17}/> Photo</button>
            <button onClick={() => add("qr")}><QrCode size={17}/> ID QR</button>
          </div>
          <input hidden ref={upload} type="file" accept="image/*" onChange={e => { addImage(e.target.files?.[0]); e.target.value = ""; }}/>
          <button onClick={() => photoRef.current?.click()} title="Used for this person until you leave the page"><UserRound size={17}/> Set person's photo</button>
          <input hidden ref={photoRef} type="file" accept="image/*" onChange={e => { setPhoto(e.target.files?.[0]); e.target.value = ""; }}/>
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
              <button onClick={history.undo} title="Undo" aria-label="Undo" disabled={!history.canUndo}><Undo2 size={16}/></button>
              <button onClick={history.redo} title="Redo" aria-label="Redo" disabled={!history.canRedo}><Redo2 size={16}/></button>
            </div>
          </div>
          <div className={"id-canvas-wrap " + (orientation === "portrait" ? "is-portrait" : "")} style={{ aspectRatio: width + " / " + height }}>
            <canvas ref={canvas} width={width * SCALE} height={height * SCALE} aria-label="ID card design canvas"/>
            <LayerStage key={side} items={current.layers.map(l => ({ id: l.id, x: l.x, y: l.y, w: l.w, h: l.h, rotation: l.rotation, locked: l.locked, keepRatio: l.kind === "image" || l.kind === "qr" }))}
              width={width} height={height} selected={selected} onSelect={setSelected}
              onBegin={history.begin} onEnd={history.end}
              onChange={(id: string, patch: Patch) => history.preview(patchLayer(history.base.current || design, id, patch))}
              textOf={textOf} onText={(id, text) => commit(patchLayer(design, id, { text }), "text" + id)}/>
          </div>
          <p className="id-hint">Drag to move, pull a dot to resize, use the round arrow to rotate. Double-click text to type.</p>
          <div className="id-stage-bar">
            <label className="id-color"> Background <input type="color" value={current.background} onChange={e => updateSide({ ...current, background: e.target.value }, "background")}/></label>
            <label className="id-check"><input type="checkbox" checked={both} onChange={e => setBoth(e.target.checked)}/> Print both sides</label>
          </div>
          <div className="id-stage-bar">
            <label> Design name <input value={design.name} onChange={e => commit({ ...design, name: e.target.value }, "name")}/></label>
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
            <LayerProperties layer={active} width={width} height={height}
              fieldsHint={Object.keys(fields(person)).map(k => "{{" + k + "}}").join(" ")}
              onChange={(patch, key) => commit(patchLayer(design, active.id, patch), key && active.id + key)}
              onDuplicate={duplicate} onDelete={remove} onReorder={reorder}/>
            {active.kind === "qr" && <label>QR content<input value={active.text || ""} placeholder="ID number" onChange={e => commit(patchLayer(design, active.id, { text: e.target.value }), "qr" + active.id)}/></label>}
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

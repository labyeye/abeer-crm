export type Kind = "text" | "rect" | "circle" | "line" | "image" | "photo" | "qr";

export type Layer = {
  id: string; kind: Kind; x: number; y: number; w: number; h: number;
  color: string; rotation: number; text?: string; size?: number; font?: string;
  bold?: boolean; italic?: boolean; underline?: boolean; align?: "left" | "center" | "right";
  src?: string; radius?: number; opacity?: number; locked?: boolean;
  borderColor?: string; borderWidth?: number;
  /** Documents only: which pages show this layer. */
  pages?: "all" | "first" | "last";
};

export const FONTS = [
  "Arial", "DM Sans", "Inter", "Verdana", "Tahoma", "Trebuchet MS", "Georgia",
  "Times New Roman", "Courier New", "Impact", "monospace", "sans-serif",
];

export const uid = () => Math.random().toString(36).slice(2, 12);

/** Reads an image and shrinks it, so saved designs stay small. */
export async function readImage(file: File, max = 1000): Promise<{ src: string; ratio: number }> {
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    // Everything but JPEG may be transparent, so it is kept as WebP/PNG.
    let src = canvas.toDataURL(file.type === "image/jpeg" ? "image/jpeg" : "image/webp", 0.88);
    if (src.length > 700_000 && src.startsWith("data:image/png")) {
      // Safari cannot write WebP; a smaller PNG keeps the design light.
      const small = document.createElement("canvas");
      small.width = Math.round(canvas.width / 2); small.height = Math.round(canvas.height / 2);
      small.getContext("2d")!.drawImage(canvas, 0, 0, small.width, small.height);
      src = small.toDataURL("image/png");
    }
    return { src, ratio: canvas.width / canvas.height };
  } catch {
    throw new Error("This image could not be read. Try a JPG or PNG.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

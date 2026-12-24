import { getDocument, GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.mjs";
// ?worker gives the file a .js name; many hosts serve .mjs with a wrong type.
import PdfWorker from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker";

export type PageImage = { src: string; w: number; h: number; pages: number };

/** Draws the first page of a PDF. Sizes are in points, as seen on screen. */
export async function renderFirstPage(bytes: Uint8Array): Promise<PageImage> {
  GlobalWorkerOptions.workerPort ??= new PdfWorker();
  // pdf.js takes ownership of the data, so it gets its own copy.
  const task = getDocument({ data: bytes.slice() });
  try {
    const pdf = await task.promise;
    const page = await pdf.getPage(1);
    const { width: w, height: h } = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(4, 2000 / Math.max(w, h)) });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({ canvasContext: canvas.getContext("2d")!, viewport }).promise;
    return { src: canvas.toDataURL("image/png"), w, h, pages: pdf.numPages };
  } finally {
    await task.destroy();
  }
}

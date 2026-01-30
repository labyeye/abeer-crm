import jsPDF from "jspdf";
import "jspdf-autotable";
import type React from "react";

const MM_TO_PX = 3.7795275591;

const inlineAllImages = async (root: HTMLElement) => {
  const originals: { el: HTMLElement; attr: string; value: string }[] = [];
  const imgs = Array.from(root.querySelectorAll("img")) as HTMLImageElement[];

  for (const img of imgs) {
    originals.push({ el: img, attr: "src", value: img.src });
    if (!img.src) continue;
    if (img.src.startsWith("data:") || img.src.startsWith("blob:")) continue;

    try {
      const resp = await fetch(img.src, { mode: "cors" });
      if (!resp.ok) continue;
      const blob = await resp.blob();
      const dataUrl = await new Promise<string>((res, rej) => {
        const reader = new FileReader();
        reader.onloadend = () => res(reader.result as string);
        reader.onerror = rej;
        reader.readAsDataURL(blob);
      });
      img.src = dataUrl;
    } catch (e) {
      continue;
    }
  }

  const all = Array.from(root.querySelectorAll("*")) as HTMLElement[];
  for (const el of all) {
    const cs = window.getComputedStyle(el);
    const bg = cs.backgroundImage;
    if (!bg || bg === "none" || !bg.includes("url(")) continue;
    const urlMatch = /url\((?:"|')?(.*?)(?:"|')?\)/.exec(bg);
    if (!urlMatch) continue;
    const url = urlMatch[1];
    originals.push({
      el,
      attr: "backgroundImage",
      value: el.style.backgroundImage,
    });
    try {
      const resp = await fetch(url, { mode: "cors" });
      if (!resp.ok) continue;
      const blob = await resp.blob();
      const dataUrl = await new Promise<string>((res, rej) => {
        const reader = new FileReader();
        reader.onloadend = () => res(reader.result as string);
        reader.onerror = rej;
        reader.readAsDataURL(blob);
      });
      el.style.backgroundImage = `url(${dataUrl})`;
    } catch (e) {
      continue;
    }
  }

  return () => {
    for (const o of originals) {
      if (o.attr === "src") {
        (o.el as HTMLImageElement).src = o.value;
      } else if (o.attr === "backgroundImage") {
        (o.el as HTMLElement).style.backgroundImage = o.value;
      }
    }
  };
};
// pdfGenerator.ts mein ye badlav karein:

export const generateDocumentPDF = async (
  elementRef: React.RefObject<HTMLDivElement>,
  filename = "document.pdf",
  orientation: "portrait" | "landscape" = "portrait",
) => {
  if (!elementRef.current) throw new Error("Element reference is null");

  const pdf = new jsPDF({
    orientation: orientation,
    unit: "mm",
    format: "a4",
    compress: true,
  });

  try {
    await pdf.html(elementRef.current, {
      callback: function (doc) {
        doc.save(filename);
      },
      x: 0, 
      y: 0,
      // Landscape ke liye width ko full (297mm approx) karein
      width: orientation === "landscape" ? 287 : 200, 
      // windowWidth ko content ke hisaab se set karein taaki right side space fill ho jaye
      windowWidth: orientation === "landscape" ? 1120 : 800, 
      html2canvas: {
        // Scale ko thoda badhayein taaki content bada dikhe
        scale: orientation === "landscape" ? 0.256 : 0.25, 
        useCORS: true,
        letterRendering: true,
        backgroundColor: "#ffffff",
      },
    });
    return true;
  } catch (error) {
    console.error("PDF Generation Error:", error);
    throw error;
  }
};
const cloneWithInlineStyles = (node: HTMLElement): HTMLElement => {
  const clone = node.cloneNode(true) as HTMLElement;
  const walk = (orig: HTMLElement, cl: HTMLElement) => {
    const computed = window.getComputedStyle(orig);
    cl.style.cssText = computed.cssText;
    if (orig === node) {
      cl.style.boxSizing = "border-box";
    }
    const origChildren = Array.from(orig.children) as HTMLElement[];
    const clChildren = Array.from(cl.children) as HTMLElement[];
    for (let i = 0; i < origChildren.length; i++) {
      if (origChildren[i] && clChildren[i]) {
        walk(origChildren[i], clChildren[i] as HTMLElement);
      }
    }
  };
  walk(node, clone);
  return clone;
};

export const printDocument = async (
  elementRef: React.RefObject<HTMLDivElement>,
  orientation: "portrait" | "landscape" = "portrait",
) => {
  if (!elementRef.current) throw new Error("Element reference is null");

  const printWindow = window.open("", "_blank");
  if (!printWindow) throw new Error("Could not open print window");

  const doc = printWindow.document;
  doc.open();
  doc.write(
    '<!doctype html><html><head><meta charset="utf-8"><title>Print</title></head><body></body></html>',
  );
  doc.close();

  const cloned = cloneWithInlineStyles(elementRef.current);
  const restoreImages = await inlineAllImages(cloned);

  const imgs = Array.from(elementRef.current.querySelectorAll("img"));
  const clonedImgs = Array.from(cloned.querySelectorAll("img"));
  for (let i = 0; i < imgs.length; i++) {
    if (imgs[i].src) clonedImgs[i].src = imgs[i].src;
  }

  let usedOrientation = orientation;
  try {
    const inlineWidth = cloned.style.width || "";
    const computedWidth = window.getComputedStyle(cloned).width || "";
    if (
      inlineWidth.includes("297mm") ||
      (!inlineWidth && computedWidth && parseFloat(computedWidth) > 1000)
    ) {
      usedOrientation = "landscape";
    }
  } catch (e) {}

  const pageSizeStyle =
    usedOrientation === "landscape"
      ? "@media print{@page{size:A4 landscape;margin:10mm}}"
      : "@media print{@page{size:A4;margin:10mm}}";
  const styleEl = doc.createElement("style");
  styleEl.textContent = `${pageSizeStyle}body{margin:0;padding:10mm;font-family:Segoe UI, Tahoma, Geneva, Verdana, sans-serif;}img{max-width:100%;}table{border-collapse:collapse;width:100%;}*{-webkit-print-color-adjust:exact!important;color-adjust:exact!important;}td,th{page-break-inside:avoid;}`;
  doc.head.appendChild(styleEl);

  const pdf = new jsPDF({
    orientation: usedOrientation,
    unit: "mm",
    format: "a4",
  });
  const pdfWidth = pdf.internal.pageSize.getWidth();
  const margin = 0;
  const renderWidthMm = pdfWidth - margin * 2;
  const renderWidthPx = Math.floor(renderWidthMm * MM_TO_PX);
  cloned.style.width = `${renderWidthPx}px`;

  const imported = doc.importNode(cloned, true);
  doc.body.appendChild(imported);

  printWindow.focus();
  setTimeout(() => {
    printWindow.print();
    printWindow.close();
    restoreImages();
  }, 700);
};

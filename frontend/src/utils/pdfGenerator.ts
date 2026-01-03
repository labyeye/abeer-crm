import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import React from "react";

const MM_TO_PX = 3.7795275591;

export const generateDocumentPDF = async (
  elementRef: React.RefObject<HTMLDivElement>,
  filename: string = "document.pdf",
  orientation: 'portrait' | 'landscape' = 'portrait'
) => {
  if (!elementRef.current) throw new Error("Element reference is null");

  try {
    const pdf = new jsPDF({
      orientation,
      unit: "mm",
      format: "a4",
    });
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();

    const margin = 10; // mm
    const renderWidthMm = pdfWidth - margin * 2;
    const renderWidthPx = Math.floor(renderWidthMm * MM_TO_PX);

    const originalWidth = elementRef.current.style.width;
    const originalBoxSizing = elementRef.current.style.boxSizing;

    elementRef.current.style.boxSizing = "border-box";
    elementRef.current.style.width = `${renderWidthPx}px`;

    const scale = Math.max(1, window.devicePixelRatio || 1);

    const canvas = await html2canvas(elementRef.current, {
      useCORS: true,
      allowTaint: true,
      backgroundColor: "#ffffff",
      scale,
      logging: false,
    } as any);

    elementRef.current.style.width = originalWidth;
    elementRef.current.style.boxSizing = originalBoxSizing;
    const pxToMm = 0.2645833333;
    const x = margin;
    let y = margin;

    // Slice the rendered canvas into page-sized images to avoid arbitrary mid-row cuts
    const scaleFactor = scale; // html2canvas scale

    const pageHeightMm = pdfHeight - margin * 2;
    const pageHeightPx = Math.floor(pageHeightMm * MM_TO_PX * scaleFactor);

    const totalCanvasHeight = canvas.height;
    let yOffset = 0;
    let pageIndex = 0;

    while (yOffset < totalCanvasHeight) {
      const sliceHeight = Math.min(pageHeightPx, totalCanvasHeight - yOffset);

      const tmpCanvas = document.createElement('canvas');
      tmpCanvas.width = canvas.width;
      tmpCanvas.height = sliceHeight;
      const ctx = tmpCanvas.getContext('2d');
      if (!ctx) throw new Error('Could not get canvas context');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, tmpCanvas.width, tmpCanvas.height);
      ctx.drawImage(canvas, 0, yOffset, canvas.width, sliceHeight, 0, 0, tmpCanvas.width, tmpCanvas.height);

      const sliceData = tmpCanvas.toDataURL('image/png');

      const sliceHeightMm = (sliceHeight * pxToMm) / scaleFactor;
      const imgWidthMmFinal = renderWidthMm;

      if (pageIndex > 0) pdf.addPage();
      pdf.addImage(sliceData, 'PNG', x, y, imgWidthMmFinal, sliceHeightMm);

      yOffset += sliceHeight;
      pageIndex += 1;
    }

    pdf.save(filename);
    return true;
  } catch (error) {
    console.error("Error generating PDF:", error);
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
      walk(origChildren[i], clChildren[i] as HTMLElement);
    }
  };

  walk(node, clone);
  return clone;
};

export const printDocument = (
  elementRef: React.RefObject<HTMLDivElement>,
  orientation: 'portrait' | 'landscape' = 'portrait'
) => {
  if (!elementRef.current) throw new Error("Element reference is null");

  const printWindow = window.open("", "_blank");
  if (!printWindow) throw new Error("Could not open print window");

  const doc = printWindow.document;
  doc.open();
  doc.write(
    '<!doctype html><html><head><meta charset="utf-8"><title>Print</title>'
  );
  const pageSizeStyle = orientation === 'landscape'
    ? '@media print{@page{size:A4 landscape;margin:10mm}}'
    : '@media print{@page{size:A4;margin:10mm}}';

  doc.write(
    `<style>${pageSizeStyle}body{margin:0;padding:10mm;font-family:Segoe UI, Tahoma, Geneva, Verdana, sans-serif;}img{max-width:100%;}table{border-collapse:collapse;}*{-webkit-print-color-adjust:exact!important;color-adjust:exact!important;}</style>`
  );
  doc.write("</head><body></body></html>");
  doc.close();

  const cloned = cloneWithInlineStyles(elementRef.current);
  const pdf = new jsPDF({ orientation, unit: "mm", format: "a4" });
  const pdfWidth = pdf.internal.pageSize.getWidth();
  const margin = 10;
  const renderWidthMm = pdfWidth - margin * 2;
  const renderWidthPx = Math.floor(renderWidthMm * MM_TO_PX);
  cloned.style.width = `${renderWidthPx}px`;

  const imported = doc.importNode(cloned, true);
  doc.body.appendChild(imported);

  printWindow.focus();
  setTimeout(() => {
    printWindow.print();
    printWindow.close();
  }, 700);
};

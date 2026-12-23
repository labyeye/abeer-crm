import html2canvas from "html2canvas";
import jsPDF from "jspdf";

/** Captures a rendered element as an A4 PDF, split over as many pages as needed. */
export async function elementToPdfBlob(el: HTMLElement): Promise<Blob> {
  const canvas = await (html2canvas as any)(el, {
    scale: Math.min(window.devicePixelRatio || 1, 2),
    useCORS: true,
    logging: false,
  });
  // JPEG encodes far faster and much smaller than PNG.
  const imgData = canvas.toDataURL("image/jpeg", 0.92);
  const pdf = new jsPDF("p", "mm", "a4");
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  // CSS pixel size, not canvas size, so proportions hold at any scale.
  const imgH = (el.scrollHeight * pageW) / el.offsetWidth;
  for (let y = 0; y < imgH; y += pageH) {
    if (y > 0) pdf.addPage();
    // The shared alias stores the image once, however many pages show it.
    pdf.addImage(imgData, "JPEG", 0, -y, pageW, imgH, "page", "FAST");
  }
  return pdf.output("blob");
}

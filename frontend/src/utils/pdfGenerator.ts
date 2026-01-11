import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import type React from "react";

const MM_TO_PX = 3.7795275591;

// Helper to inline images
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

export const generateDocumentPDF = async (
  elementRef: React.RefObject<HTMLDivElement>,
  filename = "document.pdf",
  orientation: "portrait" | "landscape" = "portrait"
) => {
  if (!elementRef.current) throw new Error("Element reference is null");

  // Auto-detect orientation from element's inline width (e.g. '297mm')
  let usedOrientation = orientation;
  try {
    const inlineWidth = elementRef.current.style.width || "";
    const computedWidth = window.getComputedStyle(elementRef.current).width || "";
    if (inlineWidth.includes("297mm") || (!inlineWidth && computedWidth && parseFloat(computedWidth) > 1000)) {
      usedOrientation = "landscape";
    }
  } catch (e) {
    // ignore
  }

  const pdf = new jsPDF({ orientation: usedOrientation, unit: "mm", format: "a4" });
  const pdfWidth = pdf.internal.pageSize.getWidth();
  const pdfHeight = pdf.internal.pageSize.getHeight();
  const margin = 10;
  const renderWidthMm = pdfWidth - margin * 2;
  const renderWidthPx = Math.floor(renderWidthMm * MM_TO_PX);

  // 1. GLOBAL BOTTOM BUFFER: Keeps content away from the absolute bottom edge
  const BOTTOM_BUFFER_MM = 15;
  const FULL_PAGE_HEIGHT_PX =
    (pdfHeight - margin * 2 - BOTTOM_BUFFER_MM) * MM_TO_PX;

  // 2. EXTRA SAFETY FOR PAGE 1: Reduces Page 1 capacity to force data shift
  // Increasing this value will push more rows to Page 2.
  const EXTRA_FIRST_PAGE_BUFFER_MM = 25;
  const EXTRA_FIRST_PAGE_BUFFER_PX = EXTRA_FIRST_PAGE_BUFFER_MM * MM_TO_PX;

  const originalWidth = elementRef.current.style.width;
  const originalBoxSizing = elementRef.current.style.boxSizing;
  const originalOverflow = elementRef.current.style.overflow;

  elementRef.current.style.boxSizing = "border-box";
  elementRef.current.style.width = `${renderWidthPx}px`;
  elementRef.current.style.overflow = "visible";

  const scale = Math.max(1, window.devicePixelRatio || 1);
  const restoreImages = await inlineAllImages(elementRef.current);

  try {
    const rootEl = elementRef.current;
    try {
      console.debug("PDF Debug: root element rect", rootEl.getBoundingClientRect());
      console.debug("PDF Debug: root scrollHeight/Width", {
        scrollHeight: rootEl.scrollHeight,
        scrollWidth: rootEl.scrollWidth,
        clientHeight: rootEl.clientHeight,
        clientWidth: rootEl.clientWidth,
      });
    } catch (e) {}
    const table = rootEl.querySelector("table");

    let tableWrapper: HTMLElement | null = table;
    if (table) {
      while (tableWrapper && tableWrapper.parentElement !== rootEl) {
        tableWrapper = tableWrapper.parentElement;
      }
    }

    if (!table || !tableWrapper) {
      console.debug("PDF Debug: no table detected, using full-root canvas path");
      const canvas = await html2canvas(rootEl, {
        useCORS: true,
        allowTaint: false,
        backgroundColor: "#ffffff",
        scale,
        logging: false,
        windowWidth: renderWidthPx,
      } as any);
      const imgWidth = renderWidthMm;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      pdf.addImage(
        canvas.toDataURL("image/png"),
        "PNG",
        margin,
        margin,
        imgWidth,
        imgHeight
      );
    } else {
      const children = Array.from(rootEl.children) as HTMLElement[];
      const wrapperIndex = children.indexOf(tableWrapper);

      const headerNodes = children.slice(0, wrapperIndex);
      const footerNodes = children.slice(wrapperIndex + 1);

      // Measure Header Height
      const tempHeaderContainer = document.createElement("div");
      tempHeaderContainer.style.width = `${renderWidthPx}px`;
      tempHeaderContainer.style.position = "absolute";
      tempHeaderContainer.style.left = "-9999px";
      tempHeaderContainer.style.top = "0";

      const computedRoot = window.getComputedStyle(rootEl);
      tempHeaderContainer.style.fontFamily = computedRoot.fontFamily;
      tempHeaderContainer.style.fontSize = computedRoot.fontSize;

      document.body.appendChild(tempHeaderContainer);

      headerNodes.forEach((node) => {
        const clone = node.cloneNode(true) as HTMLElement;
        const computed = window.getComputedStyle(node);
        clone.style.display = computed.display;
        clone.style.flexDirection = computed.flexDirection;
        clone.style.alignItems = computed.alignItems;
        clone.style.justifyContent = computed.justifyContent;
        clone.style.padding = computed.padding;
        clone.style.margin = computed.margin;
        clone.style.boxSizing = "border-box";
        clone.style.width = "100%";
        tempHeaderContainer.appendChild(clone);
      });

      const headerHeightPx = tempHeaderContainer.offsetHeight;
      console.debug("PDF Debug: headerHeightPx", headerHeightPx);
      document.body.removeChild(tempHeaderContainer);

      const thead = table.querySelector("thead");
      const tbody = table.querySelector("tbody");
      const allRows = tbody
        ? Array.from(tbody.querySelectorAll("tr"))
        : Array.from(table.querySelectorAll("tr")).filter(
            (row) => row.parentElement?.tagName !== "THEAD"
          );
      console.debug("PDF Debug: total table rows", allRows.length);

      const tableHeaderHeight = thead ? (thead as HTMLElement).offsetHeight : 0;

      // Temp container for measuring
      const tempContainer = document.createElement("div");
      tempContainer.style.position = "absolute";
      tempContainer.style.left = "-9999px";
      tempContainer.style.top = "-9999px";
      tempContainer.style.width = `${renderWidthPx}px`;
      tempContainer.style.fontFamily =
        window.getComputedStyle(table).fontFamily;
      tempContainer.style.fontSize = window.getComputedStyle(table).fontSize;

      const tempTable = document.createElement("table");
      tempTable.style.width = "100%";
      tempTable.style.borderCollapse = "collapse";
      if (thead) tempTable.appendChild(thead.cloneNode(true));
      const tempTbody = document.createElement("tbody");
      tempTable.appendChild(tempTbody);
      tempContainer.appendChild(tempTable);
      document.body.appendChild(tempContainer);

      // --- PAGINATION LOGIC (UPDATED) ---

      // PAGE 1 LIMIT:
      // Full Height - Header(Logo) - Table Header - GLOBAL BUFFER - EXTRA PAGE 1 BUFFER
      const firstPageMaxContentHeight =
        FULL_PAGE_HEIGHT_PX -
        headerHeightPx -
        tableHeaderHeight -
        EXTRA_FIRST_PAGE_BUFFER_PX;

      // PAGE 2+ LIMIT:
      const standardPageMaxContentHeight =
        FULL_PAGE_HEIGHT_PX - tableHeaderHeight;

      console.debug("PDF Debug: page limits", {
        FULL_PAGE_HEIGHT_PX,
        tableHeaderHeight,
        firstPageMaxContentHeight,
        standardPageMaxContentHeight,
      });

      let currentContentHeight = 0;
      let currentPageRows: HTMLElement[] = [];
      const allPagesRows: HTMLElement[][] = [];
      let isFirstPage = true;

      for (const row of allRows) {
        tempTbody.innerHTML = "";
        const rowClone = row.cloneNode(true) as HTMLElement;
        tempTbody.appendChild(rowClone);

        const computedStyle = window.getComputedStyle(row);
        rowClone.style.cssText = computedStyle.cssText;
        rowClone.style.boxSizing = "border-box";

        const rowHeight = rowClone.offsetHeight;
        if (!rowHeight || rowHeight <= 0) {
          console.debug("PDF Debug: row with zero height detected; sample:", {
            html: (rowClone.outerHTML || "").slice(0, 200),
          });
        }

        const currentLimit = isFirstPage
          ? firstPageMaxContentHeight
          : standardPageMaxContentHeight;

        if (currentContentHeight + rowHeight <= currentLimit) {
          currentPageRows.push(row);
          currentContentHeight += rowHeight;
        } else {
          if (currentPageRows.length > 0) {
            allPagesRows.push([...currentPageRows]);
          }
          currentPageRows = [row];
          currentContentHeight = rowHeight;
          isFirstPage = false;
        }
      }

      if (currentPageRows.length > 0) {
        allPagesRows.push(currentPageRows);
      }

      console.debug("PDF Debug: total pages to render", allPagesRows.length);

      document.body.removeChild(tempContainer);

      // Render Loop
      for (let pageIndex = 0; pageIndex < allPagesRows.length; pageIndex++) {
        const pageRows = allPagesRows[pageIndex];

        const pageContainer = document.createElement("div");
        pageContainer.style.width = `${renderWidthPx}px`;
        pageContainer.style.boxSizing = "border-box";
        pageContainer.style.background = "#ffffff";
        pageContainer.style.position = "relative";
        pageContainer.style.paddingBottom = `${Math.ceil(10 * MM_TO_PX)}px`;

        const computedTableStyle = window.getComputedStyle(table);
        pageContainer.style.fontFamily =
          computedTableStyle.fontFamily || "sans-serif";
        pageContainer.style.fontSize = computedTableStyle.fontSize || "12px";

        if (pageIndex === 0) {
          headerNodes.forEach((node) => {
            const clone = node.cloneNode(true) as HTMLElement;
            const computed = window.getComputedStyle(node);
            clone.style.cssText = computed.cssText;
            clone.style.boxSizing = "border-box";
            clone.style.width = "100%";
            if (computed.display === "flex") {
              clone.style.display = "flex";
              clone.style.justifyContent = computed.justifyContent;
              clone.style.alignItems = computed.alignItems;
            }
            pageContainer.appendChild(clone);
          });
        }

        const pageTable = document.createElement("table");
        pageTable.style.width = "100%";
        pageTable.style.borderCollapse = "collapse";
        pageTable.style.tableLayout = "fixed";
        pageTable.style.fontFamily = computedTableStyle.fontFamily;
        pageTable.style.fontSize = computedTableStyle.fontSize;

        if (thead) {
          const headerContainsTable = headerNodes.some((n) =>
            Boolean((n as HTMLElement).querySelector && (n as HTMLElement).querySelector("table"))
          );
          const shouldIncludeThead = !(pageIndex === 0 && headerContainsTable);
          if (shouldIncludeThead) pageTable.appendChild(thead.cloneNode(true));
        }

        const pageTbody = document.createElement("tbody");
        for (const row of pageRows) {
          const rowClone = row.cloneNode(true) as HTMLElement;
          const computed = window.getComputedStyle(row);
          rowClone.style.cssText = computed.cssText;
          rowClone.style.boxSizing = "border-box";

          const cells = rowClone.querySelectorAll("td, th");
          cells.forEach((cell) => {
            const c = cell as HTMLElement;
            c.style.boxSizing = "border-box";
            c.style.pageBreakInside = "avoid";
          });

          pageTbody.appendChild(rowClone);
        }
        pageTable.appendChild(pageTbody);
        pageContainer.appendChild(pageTable);

        if (pageIndex === allPagesRows.length - 1) {
          footerNodes.forEach((node) => {
            const clone = node.cloneNode(true) as HTMLElement;
            const computed = window.getComputedStyle(node);
            clone.style.cssText = computed.cssText;
            clone.style.boxSizing = "border-box";
            clone.style.width = "100%";
            pageContainer.appendChild(clone);
          });
        }

        document.body.appendChild(pageContainer);

        try {
          const pageCanvas = await html2canvas(pageContainer, {
            useCORS: true,
            allowTaint: false,
            backgroundColor: "#ffffff",
            logging: false,
            scale: scale,
            windowWidth: renderWidthPx,
          });

          const pageImgData = pageCanvas.toDataURL("image/png");
          const pageImgHeightMm = pageCanvas.height / scale / MM_TO_PX;
          const pageImgWidthMm = renderWidthMm;
          console.debug("PDF Debug: page render", {
            pageIndex,
            canvasWidth: pageCanvas.width,
            canvasHeight: pageCanvas.height,
            pageImgWidthMm,
            pageImgHeightMm,
            rowsOnPage: pageRows.length,
          });

          if (pageIndex > 0) {
            pdf.addPage();
          }

          pdf.addImage(
            pageImgData,
            "PNG",
            margin,
            margin,
            pageImgWidthMm,
            pageImgHeightMm
          );
        } catch (err) {
          console.error("Page render error:", err);
        } finally {
          document.body.removeChild(pageContainer);
        }
      }
    }

    elementRef.current.style.width = originalWidth;
    elementRef.current.style.boxSizing = originalBoxSizing;
    elementRef.current.style.overflow = originalOverflow;

    try {
      // debug: log page count if available
      const pageCount = (pdf as any).internal?.getNumberOfPages
        ? (pdf as any).internal.getNumberOfPages()
        : undefined;
      console.debug("Saving PDF", { filename, usedOrientation, pageCount });
    } catch (e) {}
    pdf.save(filename);
    return true;
  } catch (error) {
    console.error("PDF Generation Error:", error);
    throw error;
  } finally {
    restoreImages();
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

export const printDocument = async (
  elementRef: React.RefObject<HTMLDivElement>,
  orientation: "portrait" | "landscape" = "portrait"
) => {
  if (!elementRef.current) throw new Error("Element reference is null");

  const printWindow = window.open("", "_blank");
  if (!printWindow) throw new Error("Could not open print window");


  const doc = printWindow.document;
  doc.open();
  doc.write('<!doctype html><html><head><meta charset="utf-8"><title>Print</title></head><body></body></html>');
  doc.close();

  const cloned = cloneWithInlineStyles(elementRef.current);
  const restoreImages = await inlineAllImages(cloned);


  const imgs = Array.from(elementRef.current.querySelectorAll("img"));
  const clonedImgs = Array.from(cloned.querySelectorAll("img"));
  for (let i = 0; i < imgs.length; i++) {
    if (imgs[i].src) clonedImgs[i].src = imgs[i].src;
  }

  // detect orientation from cloned element width (if component set '297mm' inline)
  let usedOrientation = orientation;
  try {
    const inlineWidth = cloned.style.width || "";
    const computedWidth = window.getComputedStyle(cloned).width || "";
    if (inlineWidth.includes("297mm") || (!inlineWidth && computedWidth && parseFloat(computedWidth) > 1000)) {
      usedOrientation = "landscape";
    }
  } catch (e) {}

  // Inject print styles into the new document using detected orientation
  const pageSizeStyle =
    usedOrientation === "landscape"
      ? "@media print{@page{size:A4 landscape;margin:10mm}}"
      : "@media print{@page{size:A4;margin:10mm}}";
  const styleEl = doc.createElement("style");
  styleEl.textContent = `${pageSizeStyle}body{margin:0;padding:10mm;font-family:Segoe UI, Tahoma, Geneva, Verdana, sans-serif;}img{max-width:100%;}table{border-collapse:collapse;width:100%;}*{-webkit-print-color-adjust:exact!important;color-adjust:exact!important;}td,th{page-break-inside:avoid;}`;
  doc.head.appendChild(styleEl);

  const pdf = new jsPDF({ orientation: usedOrientation, unit: "mm", format: "a4" });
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
    restoreImages();
  }, 700);
};

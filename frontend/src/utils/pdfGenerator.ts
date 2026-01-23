import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import type React from "react";

const MM_TO_PX = 3.7795275591;

const applySafeTableStyles = (
  target: HTMLElement,
  source: HTMLElement,
  type: "row" | "cell" | "container" = "row",
) => {
  const computed = window.getComputedStyle(source);

  target.style.fontFamily = computed.fontFamily;
  target.style.fontSize = computed.fontSize;
  target.style.fontWeight = computed.fontWeight;
  target.style.fontStyle = computed.fontStyle;
  target.style.color = computed.color;
  target.style.backgroundColor = computed.backgroundColor;
  target.style.background = computed.background;

  target.style.border = computed.border;
  target.style.borderTop = computed.borderTop;
  target.style.borderRight = computed.borderRight;
  target.style.borderBottom = computed.borderBottom;
  target.style.borderLeft = computed.borderLeft;

  target.style.margin = "0";

  if (type === "cell") {
    target.style.padding = computed.padding;
    target.style.paddingTop = computed.paddingTop;
    target.style.paddingRight = computed.paddingRight;
    target.style.paddingBottom = computed.paddingBottom;
    target.style.paddingLeft = computed.paddingLeft;
    target.style.textAlign = computed.textAlign;
    target.style.verticalAlign = computed.verticalAlign;
    target.style.width = computed.width;
    target.style.whiteSpace = computed.whiteSpace;
  } else {
    target.style.padding = "0";
  }

  if (type === "row") {
    target.style.display = "table-row";
    target.style.lineHeight = "1.3";
    target.style.height = "auto";
  }

  target.style.boxSizing = "border-box";
  target.style.transform = "none";
  target.style.position = "static";
  target.style.margin = "0";
};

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
  orientation: "portrait" | "landscape" = "portrait",
) => {
  if (!elementRef.current) throw new Error("Element reference is null");

  let usedOrientation = orientation;
  try {
    const inlineWidth = elementRef.current.style.width || "";
    const computedWidth =
      window.getComputedStyle(elementRef.current).width || "";
    if (
      inlineWidth.includes("297mm") ||
      (!inlineWidth && computedWidth && parseFloat(computedWidth) > 1000)
    ) {
      usedOrientation = "landscape";
    }
  } catch (e) {}

  const pdf = new jsPDF({
    orientation: usedOrientation,
    unit: "mm",
    format: "a4",
  });

  const pdfWidth = pdf.internal.pageSize.getWidth();
  const pdfHeight = pdf.internal.pageSize.getHeight();
  const margin = 0;
  const renderWidthMm = pdfWidth - margin * 2;
  const renderWidthPx = Math.floor(renderWidthMm * MM_TO_PX);
  const BOTTOM_BUFFER_MM = 30;
  const FULL_PAGE_HEIGHT_PX =
    (pdfHeight - margin * 2 - BOTTOM_BUFFER_MM) * MM_TO_PX;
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
    const tables = rootEl.querySelectorAll("table");
    const table = tables.length === 1 ? tables[0] as HTMLElement : null;

    let tableWrapper: HTMLElement | null = table;
    if (table) {
      while (tableWrapper && tableWrapper.parentElement !== rootEl) {
        tableWrapper = tableWrapper.parentElement;
      }
    }

    // Use simple canvas approach for documents with multiple tables or no tables
    if (!table || !tableWrapper || tables.length > 1) {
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
      
      // Handle multi-page content if needed
      let remainingHeight = imgHeight;
      let sourceY = 0;
      let pageNum = 0;
      
      while (remainingHeight > 0) {
        if (pageNum > 0) {
          pdf.addPage();
        }
        
        const pageHeight = pdfHeight - margin * 2;
        const sliceHeight = Math.min(remainingHeight, pageHeight);
        
        // Create a temporary canvas for this page slice
        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = canvas.width;
        pageCanvas.height = (sliceHeight / imgHeight) * canvas.height;
        
        const ctx = pageCanvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(
            canvas,
            0, (sourceY / imgHeight) * canvas.height,
            canvas.width, pageCanvas.height,
            0, 0,
            pageCanvas.width, pageCanvas.height
          );
          
          pdf.addImage(
            pageCanvas.toDataURL("image/png"),
            "PNG",
            margin,
            margin,
            imgWidth,
            sliceHeight
          );
        }
        
        sourceY += sliceHeight;
        remainingHeight -= sliceHeight;
        pageNum++;
      }
    } else {
      const children = Array.from(rootEl.children) as HTMLElement[];
      const wrapperIndex = children.indexOf(tableWrapper);
      const headerNodes = children.slice(0, wrapperIndex);
      const footerNodes = children.slice(wrapperIndex + 1);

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
      document.body.removeChild(tempHeaderContainer);

      const tableChildren = Array.from(table.children);
      const thead = tableChildren.find(
        (c) => c.tagName === "THEAD",
      ) as HTMLElement | null;
      const tbody = tableChildren.find(
        (c) => c.tagName === "TBODY",
      ) as HTMLElement | null;
      const tfoot = tableChildren.find(
        (c) => c.tagName === "TFOOT",
      ) as HTMLElement | null;
      const allRows = tbody
        ? (Array.from(tbody.children).filter(
            (child) => child.tagName === "TR",
          ) as HTMLElement[])
        : (Array.from(table.children).filter(
            (child) => child.tagName === "TR",
          ) as HTMLElement[]);

      const tableHeaderHeight = thead ? (thead as HTMLElement).offsetHeight : 0;

      const tempContainer = document.createElement("div");
      tempContainer.style.position = "absolute";
      tempContainer.style.left = "-9999px";
      tempContainer.style.top = "-9999px";
      tempContainer.style.width = `${renderWidthPx}px`;

      const computedTableStyle = window.getComputedStyle(table);
      tempContainer.style.fontFamily = computedTableStyle.fontFamily;
      tempContainer.style.fontSize = computedTableStyle.fontSize;

      document.body.appendChild(tempContainer);

      const firstPageMaxContentHeight =
        FULL_PAGE_HEIGHT_PX -
        headerHeightPx -
        tableHeaderHeight -
        EXTRA_FIRST_PAGE_BUFFER_PX;
      const standardPageMaxContentHeight =
        FULL_PAGE_HEIGHT_PX - tableHeaderHeight;

      let currentContentHeight = 0;
      let currentPageRows: HTMLElement[] = [];
      const allPagesRows: HTMLElement[][] = [];
      let isFirstPage = true;

      for (const row of allRows) {
        const wrapper = document.createElement("div");
        wrapper.style.display = "block";
        wrapper.style.margin = "0";
        wrapper.style.padding = "0";
        wrapper.style.lineHeight = "1.3";
        wrapper.style.width = "100%";
        wrapper.style.boxSizing = "border-box";

        const rowClone = row.cloneNode(true) as HTMLElement;
        wrapper.appendChild(rowClone);

        applySafeTableStyles(rowClone, row, "row");
        rowClone.style.display = "table";
        rowClone.style.width = "100%";

        const children = Array.from(rowClone.children) as HTMLElement[];
        const originalChildren = Array.from(row.children) as HTMLElement[];
        children.forEach((child, idx) => {
          if (originalChildren[idx]) {
            applySafeTableStyles(child, originalChildren[idx], "cell");
          }
        });

        tempContainer.appendChild(wrapper);
        const rowHeight = wrapper.offsetHeight;
        tempContainer.removeChild(wrapper);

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

      document.body.removeChild(tempContainer);

      for (let pageIndex = 0; pageIndex < allPagesRows.length; pageIndex++) {
        const pageRows = allPagesRows[pageIndex];
        const pageContainer = document.createElement("div");
        pageContainer.style.width = `${renderWidthPx}px`;
        pageContainer.style.boxSizing = "border-box";
        pageContainer.style.background = "#ffffff";
        pageContainer.style.position = "relative";
        pageContainer.style.paddingBottom = `${Math.ceil(10 * MM_TO_PX)}px`;

        const computedPageTableStyle = window.getComputedStyle(table);
        pageContainer.style.fontFamily =
          computedPageTableStyle.fontFamily || "sans-serif";
        pageContainer.style.fontSize =
          computedPageTableStyle.fontSize || "12px";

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

        if (thead) {
          const headerContainsTable = headerNodes.some((n) =>
            Boolean(
              (n as HTMLElement).querySelector &&
              (n as HTMLElement).querySelector("table"),
            ),
          );
          const shouldIncludeThead = !(pageIndex === 0 && headerContainsTable);
          if (shouldIncludeThead) {
            const theadTable = document.createElement("table");
            theadTable.style.width = "100%";
            theadTable.style.borderCollapse = "collapse";
            theadTable.style.borderSpacing = "0";
            theadTable.style.margin = "0";
            theadTable.style.tableLayout = "fixed";

            const theadClone = thead.cloneNode(true) as HTMLElement;
            theadClone.style.margin = "0";
            theadClone.style.padding = "0";
            theadTable.appendChild(theadClone);
            pageContainer.appendChild(theadTable);
          }
        }

        const rowsContainer = document.createElement("div");
        rowsContainer.style.width = "100%";
        rowsContainer.style.margin = "0";
        rowsContainer.style.padding = "0";

        for (const row of pageRows) {
          const wrapper = document.createElement("div");
          wrapper.style.display = "block";
          wrapper.style.margin = "0";
          wrapper.style.padding = "0";
          wrapper.style.lineHeight = "1.3";
          wrapper.style.width = "100%";

          const rowClone = row.cloneNode(true) as HTMLElement;
          applySafeTableStyles(rowClone, row, "row");
          rowClone.style.display = "table";
          rowClone.style.width = "100%";

          const cells = rowClone.querySelectorAll("td, th");
          const originalCells = row.querySelectorAll("td, th");

          cells.forEach((cell, index) => {
            const c = cell as HTMLElement;
            const originalC = originalCells[index] as HTMLElement;
            if (originalC) {
              applySafeTableStyles(c, originalC, "cell");
            }
            c.style.pageBreakInside = "avoid";
          });

          wrapper.appendChild(rowClone);
          rowsContainer.appendChild(wrapper);
        }
        pageContainer.appendChild(rowsContainer);

        // Add tfoot to the last page
        if (pageIndex === allPagesRows.length - 1 && tfoot) {
          const tfootTable = document.createElement("table");
          tfootTable.style.width = "100%";
          tfootTable.style.borderCollapse = computedTableStyle.borderCollapse || "collapse";
          tfootTable.style.borderSpacing = computedTableStyle.borderSpacing || "0";
          tfootTable.style.margin = "0";
          tfootTable.style.tableLayout = computedTableStyle.tableLayout || "fixed";
          tfootTable.style.fontFamily = computedTableStyle.fontFamily;
          tfootTable.style.fontSize = computedTableStyle.fontSize;

          const tfootClone = tfoot.cloneNode(true) as HTMLElement;
          tfootClone.style.margin = "0";
          tfootClone.style.padding = "0";
          
          // Apply styles to tfoot rows and cells
          const tfootRows = tfootClone.querySelectorAll("tr");
          const originalTfootRows = tfoot.querySelectorAll("tr");
          tfootRows.forEach((row, rowIndex) => {
            const r = row as HTMLElement;
            const originalR = originalTfootRows[rowIndex] as HTMLElement;
            if (originalR) {
              applySafeTableStyles(r, originalR, "row");
              r.style.display = "table-row";
              const cells = r.querySelectorAll("td, th");
              const originalCells = originalR.querySelectorAll("td, th");
              cells.forEach((cell, cellIndex) => {
                const c = cell as HTMLElement;
                const originalC = originalCells[cellIndex] as HTMLElement;
                if (originalC) {
                  applySafeTableStyles(c, originalC, "cell");
                  c.style.display = "table-cell";
                }
              });
            }
          });

          tfootTable.appendChild(tfootClone);
          pageContainer.appendChild(tfootTable);
        }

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
            scale,
            windowWidth: renderWidthPx,
          } as any);

          const pageImgData = pageCanvas.toDataURL("image/png");
          const pageImgHeightMm = pageCanvas.height / scale / MM_TO_PX;
          const pageImgWidthMm = renderWidthMm;

          if (pageIndex > 0) {
            pdf.addPage();
          }

          pdf.addImage(
            pageImgData,
            "PNG",
            margin,
            margin,
            pageImgWidthMm,
            pageImgHeightMm,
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

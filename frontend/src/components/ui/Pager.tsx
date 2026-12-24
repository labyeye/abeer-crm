import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

export const PAGE_SIZE = 10;

export interface Pager {
  page: number;
  setPage: (page: number) => void;
  showAll: boolean;
  setShowAll: (all: boolean) => void;
  /** The rows of `list` to draw on the current page. */
  rows: <T>(list: T[]) => T[];
}

const pageCount = (total: number) => Math.max(1, Math.ceil(total / PAGE_SIZE));

/** Shows a long list ten records at a time. Goes back to page 1 when a value in `filters` changes. */
export function usePager(filters: unknown[] = []): Pager {
  const [page, setPage] = useState(1);
  const [showAll, setShowAll] = useState(false);
  const key = JSON.stringify(filters);
  const [lastKey, setLastKey] = useState(key);
  if (key !== lastKey) {
    setLastKey(key);
    setPage(1);
  }
  return {
    page,
    setPage,
    showAll,
    setShowAll,
    rows: (list) => {
      if (showAll) return list;
      // deleting the last record of the last page must not leave an empty page
      const current = Math.min(page, pageCount(list.length));
      return list.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
    },
  };
}

/** Previous / Next row, placed right after the list it pages. Hidden when one page is enough. */
export function PagerBar({ pager, total }: { pager: Pager; total: number }) {
  return total > PAGE_SIZE ? <Bar pager={pager} total={total} /> : null;
}

function Bar({ pager, total }: { pager: Pager; total: number }) {
  const { page, setPage, showAll, setShowAll } = pager;
  const bar = useRef<HTMLDivElement>(null);
  const pages = pageCount(total);
  const current = Math.min(page, pages);

  // Export and the table toolbar's search read the rows on screen, so uiEnhancer
  // asks for every row through this event while it needs them.
  useEffect(() => {
    const onShowAll = (event: Event) => {
      const { table, all } = (event as CustomEvent).detail;
      const popup = bar.current?.closest(".fixed");
      const own = Array.from(document.querySelectorAll("table"))
        .filter((t) => t.closest(".fixed") === popup && bar.current &&
          t.compareDocumentPosition(bar.current) & Node.DOCUMENT_POSITION_FOLLOWING)
        .pop();
      if (own === table) flushSync(() => setShowAll(all));
    };
    window.addEventListener("crm:show-all-rows", onShowAll);
    return () => {
      window.removeEventListener("crm:show-all-rows", onShowAll);
      setShowAll(false);
    };
  }, [setShowAll]);

  const go = (next: number) => {
    flushSync(() => setPage(next));
    // start the new page from its first record, not from the bottom of the list
    let list = bar.current?.previousElementSibling as HTMLElement | null;
    while (list && !list.offsetHeight) list = list.previousElementSibling as HTMLElement | null;
    if (list && list.getBoundingClientRect().top < 0) {
      list.style.scrollMarginTop = "96px";
      list.scrollIntoView({ block: "start" });
    }
  };

  return (
    <div ref={bar} className="crm-pager flex items-center justify-between gap-3 px-4 py-3">
      <div className="text-sm text-gray-600">
        {showAll ? "Showing all matching records" : `Page ${current} of ${pages}`}
      </div>
      {!showAll && (
        <div className="flex space-x-2">
          <button
            type="button"
            onClick={() => go(current - 1)}
            disabled={current <= 1}
            className="px-3 py-1 bg-gray-100 rounded disabled:opacity-50"
          >
            Previous
          </button>
          <button
            type="button"
            onClick={() => go(current + 1)}
            disabled={current >= pages}
            className="px-3 py-1 bg-gray-100 rounded disabled:opacity-50"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}

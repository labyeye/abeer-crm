import { useEffect, useState, type RefObject } from "react";

const hasData = (cell: HTMLTableCellElement) => {
  const text = (cell.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
  return !["", "—", "-", "–", "not assigned", "unknown", "n/a"].includes(text);
};

export const useEmptyTableColumns = (root: RefObject<HTMLDivElement>, ready: boolean) => {
  const [rules, setRules] = useState("");
  useEffect(() => {
    if (!ready || !root.current) return;
    const element = root.current;
    const scan = () => {
      const selectors: string[] = [];
      element.querySelectorAll<HTMLTableElement>("table[data-crm-table]").forEach((table) => {
        const count = table.tHead?.rows[0]?.cells.length || 0;
        const rows = Array.from(table.tBodies).flatMap((body) => Array.from(body.rows))
          .filter((row) => row.cells.length === count && Array.from(row.cells).every((cell) => cell.colSpan === 1));
        if (!count || !rows.length) return;
        for (let index = 0; index < count; index++) {
          if (rows.every((row) => !hasData(row.cells[index]))) {
            const base = `table[data-crm-table="${table.dataset.crmTable}"]`;
            selectors.push(`${base} th:nth-child(${index + 1}), ${base} td:nth-child(${index + 1}):not([colspan]) { display: none; }`);
          }
        }
      });
      const next = selectors.join("\n");
      setRules((previous) => previous === next ? previous : next);
    };
    scan();
    const observer = new MutationObserver(scan);
    observer.observe(element, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [root, ready]);
  return rules;
};

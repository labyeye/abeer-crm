import { useRef, useState } from "react";
import { FileDown, Upload } from "lucide-react";
import { confirmAction, notify } from "./Feedback";
import { uiState } from "../../utils/uiEnhancer";

type Row = Record<string, string>;

interface Props {
  /** CSV column names; also used for the downloadable template. */
  columns: string[];
  templateName: string;
  /** Create one record from a CSV row. Throw to mark the row as failed. */
  onRow: (row: Row) => Promise<unknown>;
  /** Called once after the import finishes (refresh the list here). */
  onDone?: () => void;
  label?: string;
}

// Minimal CSV parser: quoted fields, escaped quotes, CRLF.
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') ((cur += '"'), i++);
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") (row.push(cur), (cur = ""));
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cur);
      cur = "";
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
    } else cur += c;
  }
  row.push(cur);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

export default function ImportButton({
  columns,
  templateName,
  onRow,
  onDone,
  label = "Import",
}: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const template = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([columns.join(",") + "\n"], { type: "text/csv" }),
    );
    a.download = `${templateName}_template.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const run = async (file: File) => {
    const [head, ...body] = parseCsv(await file.text());
    if (!head || !body.length) return notify.error("The file has no data rows");
    const keys = head.map((h) => h.trim().toLowerCase());
    const rows = body.map((r) =>
      Object.fromEntries(keys.map((k, i) => [k, (r[i] || "").trim()])),
    );
    if (
      !(await confirmAction(
        `Import ${rows.length} record(s) from ${file.name}?`,
      ))
    )
      return;

    setBusy(true);
    uiState.bulk = true; // one summary at the end instead of a modal per row
    const failed: string[] = [];
    try {
      for (let i = 0; i < rows.length; i++) {
        try {
          await onRow(rows[i]);
        } catch (e) {
          const err = e as {
            response?: { data?: { message?: string } };
            message?: string;
          };
          failed.push(
            `Row ${i + 2}: ${err.response?.data?.message || err.message || "failed"}`,
          );
        }
      }
    } finally {
      uiState.bulk = false;
      setBusy(false);
      onDone?.();
    }
    const ok = rows.length - failed.length;
    (failed.length ? notify.error : notify.success)(
      failed.length
        ? `${ok} imported, ${failed.length} failed. ${failed.slice(0, 3).join("; ")}`
        : `${ok} record(s) imported successfully`,
    );
  };

  return (
    <div className="flex items-center gap-2">
      <input
        ref={input}
        type="file"
        accept=".csv,text/csv"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) run(f);
        }}
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        title={busy ? "Importing..." : label}
        className="inline-flex items-center justify-center px-3.5 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 transition-all shadow-sm active:scale-95 disabled:opacity-50"
      >
        <Upload className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={template}
        title="Download CSV template"
        className="inline-flex items-center justify-center px-3.5 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 transition-all shadow-sm active:scale-95"
      >
        <FileDown className="w-4 h-4" />
      </button>
    </div>
  );
}

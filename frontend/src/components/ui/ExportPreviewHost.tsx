import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import type { ExportFormat, PreviewRequest } from "../../utils/exportPreview";

export default function ExportPreviewHost() {
  const [request, setRequest] = useState<PreviewRequest | null>(null);
  const [indices, setIndices] = useState<number[]>([]);
  const [format, setFormat] = useState<ExportFormat>("xls");
  useEffect(() => {
    const receive = (event: Event) => {
      const r = (event as CustomEvent<PreviewRequest>).detail;
      setRequest(previous => { previous?.resolve(null); return r; });
      setIndices(r.heads.map((_, i) => i)); setFormat(r.format);
    };
    window.addEventListener("crm-export-preview", receive);
    return () => window.removeEventListener("crm-export-preview", receive);
  }, []);
  const close = (accept: boolean) => {
    request?.resolve(accept ? { indices, format } : null); setRequest(null);
  };
  useEffect(() => {
    if (!request) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { request.resolve(null); setRequest(null); } };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [request]);
  if (!request) return null;
  const toggle = (i: number) => setIndices(prev => prev.includes(i) ? prev.filter(n => n !== i) : [...prev, i].sort((a,b) => a-b));
  return <div className="crm-export-overlay" onMouseDown={() => close(false)}>
    <section className="crm-export-preview" role="dialog" aria-modal="true" aria-label="Export preview" onMouseDown={e => e.stopPropagation()}>
      <header><div><small>Export preview</small><h2>{request.title}</h2></div>
        <button onClick={() => close(false)} aria-label="Close"><X size={18}/></button>
      </header>
      <div className="crm-export-preview-body">
        <div className="crm-export-settings">
          <label>Format
            <select value={format} onChange={e => setFormat(e.target.value as ExportFormat)}>
              {(request.formats || [request.format]).map(f => <option key={f} value={f}>{f === "xls" ? "Excel" : f.toUpperCase()}</option>)}
            </select>
          </label>
          <div className="crm-export-columns">
            <div><strong>Columns to include</strong>
              {!request.locked && <button type="button" onClick={() => setIndices(indices.length === request.heads.length ? [] : request.heads.map((_, i) => i))}>
                {indices.length === request.heads.length ? "Clear all" : "Select all"}
              </button>}
            </div>
            <div className="crm-export-checks">
              {request.heads.map((h, i) => <label key={i}><input type="checkbox" checked={indices.includes(i)} disabled={request.locked} onChange={() => toggle(i)}/>{h}</label>)}
            </div>
          </div>
          {request.note && <p>{request.note}</p>}
        </div>
        <div className="crm-export-sample">
          <strong>Preview</strong>
          <div className="crm-export-sample-scroll"><table><thead><tr>{indices.map(i => <th key={i}>{request.heads[i]}</th>)}</tr></thead>
            <tbody>{request.rows.slice(0, 5).map((row, n) => <tr key={n}>{indices.map(i => <td key={i}>{row[i] || "—"}</td>)}</tr>)}</tbody>
          </table></div>
          <small>Showing up to 5 of {request.rows.length} rows · {indices.length} columns</small>
        </div>
      </div>
      <footer><button onClick={() => close(false)}>Cancel</button>
        <button className="crm-export-confirm" disabled={!indices.length || !request.rows.length} onClick={() => close(true)}><Download size={16}/> Export</button>
      </footer>
    </section>
  </div>;
}

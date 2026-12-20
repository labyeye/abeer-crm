import React, { useCallback, useEffect, useState } from "react";
import { Activity, ChevronDown, ChevronLeft, ChevronRight, Filter, RefreshCw, Search } from "lucide-react";
import { activityAPI } from "../../services/api";

interface Log {
  _id: string;
  userName?: string;
  userEmail?: string;
  role?: string;
  action: string;
  entity?: string;
  summary: string;
  method?: string;
  path?: string;
  statusCode?: number;
  success: boolean;
  fields?: string[];
  ip?: string;
  createdAt: string;
}

const ACTION_STYLE: Record<string, string> = {
  login: "bg-green-100 text-green-700",
  logout: "bg-gray-100 text-gray-600",
  login_failed: "bg-red-100 text-red-700",
  create: "bg-blue-100 text-blue-700",
  update: "bg-amber-100 text-amber-700",
  delete: "bg-red-100 text-red-700",
  action: "bg-purple-100 text-purple-700",
};

const fmt = (d: string) =>
  new Date(d).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

const ActivityLogs: React.FC = () => {
  const [logs, setLogs] = useState<Log[]>([]);
  const [entities, setEntities] = useState<string[]>([]);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    pages: 1,
    limit: 50,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [action, setAction] = useState("all");
  const [entity, setEntity] = useState("all");
  const [success, setSuccess] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Log | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await activityAPI.getLogs({
        page,
        limit: 50,
        search: search || undefined,
        action,
        entity,
        success: success === "all" ? undefined : success,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      setLogs(res.data || []);
      setEntities(res.entities || []);
      setPagination(res.pagination);
    } finally {
      setLoading(false);
    }
  }, [page, search, action, entity, success, startDate, endDate]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    setPage(1);
  }, [search, action, entity, success, startDate, endDate]);


  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center">
            <Activity className="w-5 h-5 text-blue-600" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-gray-900">Activity Logs</h1>
            <p className="text-sm text-gray-500">
              Who logged in, created, edited or deleted what, and when
            </p>
          </div>
        </div>
        <button
          onClick={load}
          className="flex items-center gap-2 px-3 py-2 text-sm text-gray-600 border rounded-lg hover:bg-gray-50"
        >
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      <div className="crm-mobile-toolbar flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-5 h-5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search user, record or summary..."
            className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-xl outline-none text-sm md:text-base shadow-sm"
          />
        </div>
        <div className="crm-client-filters"
          onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setFiltersOpen(false); }}
          onKeyDown={(e) => { if (e.key === "Escape") setFiltersOpen(false); }}>
          <button type="button" className="crm-client-filter-trigger" aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((o) => !o)}>
            <Filter size={16} /> Filters <ChevronDown size={14} />
          </button>
          {filtersOpen && (
            <div className="crm-client-filter-panel">
              <label>
                Action
                <select value={action} onChange={(e) => setAction(e.target.value)}>
                  <option value="all">All actions</option>
                  {Object.keys(ACTION_STYLE).map((a) => (
                    <option key={a} value={a}>{a.replace("_", " ")}</option>
                  ))}
                </select>
              </label>
              <label>
                Module
                <select value={entity} onChange={(e) => setEntity(e.target.value)}>
                  <option value="all">All modules</option>
                  {entities.map((e) => (
                    <option key={e} value={e}>{e}</option>
                  ))}
                </select>
              </label>
              <label>
                Result
                <select value={success} onChange={(e) => setSuccess(e.target.value)}>
                  <option value="all">Any result</option>
                  <option value="true">Succeeded</option>
                  <option value="false">Failed</option>
                </select>
              </label>
              <label>
                From
                <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </label>
              <label>
                To
                <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </label>
              <button type="button" onClick={() => { setAction("all"); setEntity("all"); setSuccess("all"); setStartDate(""); setEndDate(""); }}>
                Reset filters
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr className="text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                <th className="px-4 py-3">Date &amp; Time</th>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Activity</th>
                <th className="px-4 py-3">Module</th>
                <th className="px-4 py-3">IP</th>
                <th className="px-4 py-3">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {logs.map((l) => (
                <tr
                  key={l._id}
                  className="hover:bg-gray-50 cursor-pointer"
                  onClick={() => setOpen(l)}
                >
                  <td className="px-4 py-3 whitespace-nowrap text-xs text-gray-600">
                    {fmt(l.createdAt)}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-gray-900">
                      {l.userName || l.userEmail || "—"}
                    </p>
                    <p className="text-xs text-gray-400">{l.role}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-medium ${ACTION_STYLE[l.action] || "bg-gray-100"}`}
                    >
                      {l.action.replace("_", " ")}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-700">{l.summary}</td>
                  <td className="px-4 py-3 text-gray-500 capitalize">
                    {l.entity}
                  </td>
                  <td className="px-4 py-3 text-xs font-mono text-gray-400">
                    {l.ip}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={l.success ? "text-green-600" : "text-red-600"}
                    >
                      {l.success
                        ? "OK"
                        : `Failed${l.statusCode ? ` (${l.statusCode})` : ""}`}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!loading && logs.length === 0 && (
          <p className="text-center text-gray-400 py-12 text-sm">
            No activity found
          </p>
        )}
        {loading && (
          <p className="text-center text-gray-400 py-12 text-sm">Loading...</p>
        )}
        <div className="flex items-center justify-between px-4 py-3 border-t bg-gray-50 text-xs text-gray-500">
          <span>{pagination.total} entries</span>
          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="p-1 disabled:opacity-30"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span>
              Page {pagination.page} of {pagination.pages}
            </span>
            <button
              disabled={page >= pagination.pages}
              onClick={() => setPage((p) => p + 1)}
              className="p-1 disabled:opacity-30"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          onClick={() => setOpen(null)}
        >
          <div
            className="bg-white rounded-xl shadow-2xl w-full max-w-md p-5 space-y-2 text-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="font-semibold text-gray-900">{open.summary}</p>
            {[
              ["When", fmt(open.createdAt)],
              ["User", `${open.userName || "—"} (${open.userEmail || "—"})`],
              ["Role", open.role],
              ["Request", `${open.method} ${open.path}`],
              ["Status", String(open.statusCode)],
              ["Fields sent", open.fields?.join(", ") || "—"],
              ["IP", open.ip],
            ].map(([k, v]) => (
              <p key={k} className="flex justify-between gap-4">
                <span className="text-gray-500">{k}</span>
                <span className="text-gray-800 text-right break-all">
                  {v || "—"}
                </span>
              </p>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default ActivityLogs;

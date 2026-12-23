import PageSkeleton from "../ui/PageSkeleton";
import React, { useState, useEffect, useCallback } from "react";
import { WhatsAppIcon } from "./WhatsAppButton";
import {
  Search,
  Filter,
  RefreshCw,
  CheckCircle,
  Clock,
  Eye,
  AlertCircle,
  Send,
  ChevronLeft,
  ChevronRight,
  X,
  Trash2,
  ListChecks,
  ChevronDown,
  LayoutTemplate,
  MessageSquare,
} from "lucide-react";
import { whatsappAPI } from "../../services/api";
import { ACTION_BTN } from "../ui/ActionButton";
import StatCard from "../ui/StatCard";

// ─── Types ────────────────────────────────────────────────────────────────────

interface MessagePreview {
  header: string;
  attachment: string;
  body: string;
  footer: string;
  buttons: string[];
}

interface WaLog {
  _id: string;
  entityType: string;
  entityId?: string;
  recipientType: string;
  recipientName: string;
  recipientPhone: string;
  templateName: string;
  messageType: string;
  waMessageId?: string;
  status: "pending" | "sent" | "delivered" | "read" | "failed";
  sentAt?: string;
  deliveredAt?: string;
  readAt?: string;
  failedAt?: string;
  errorMessage?: string;
  automationType?: string;
  sentBy?: { name: string; email: string };
  branch?: { name: string; code: string };
  createdAt: string;
  metadata?: Record<string, string>;
  category?: "utility" | "marketing";
  errorCode?: number;
  errorHint?: string;
  canRetry?: boolean;
  retriedAt?: string;
}

interface TemplateHealth {
  name: string;
  category: "utility" | "marketing";
  source: string;
  metaStatus?: string;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
  pending: number;
  lastError?: string;
}

function CategoryBadge({ category }: { category?: string }) {
  const marketing = category === "marketing";
  return (
    <span
      className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${marketing ? "bg-purple-100 text-purple-700" : "bg-sky-100 text-sky-700"}`}
    >
      {marketing ? "Marketing" : "Utility"}
    </span>
  );
}

interface Pagination {
  total: number;
  page: number;
  limit: number;
  pages: number;
}

interface Stats {
  pending: number;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
  total: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmt(date?: string) {
  if (!date) return "—";
  return new Date(date).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Date above time, so three date columns fit without scrolling. */
function DateTime({ value }: { value?: string }) {
  const [date, time] = fmt(value).split(/,\s*/);
  return (
    <>
      {date}
      {time && <span className="block text-gray-400"> {time}</span>}
    </>
  );
}

const STATUS_CONFIG: Record<
  string,
  { label: string; color: string; icon: React.ReactNode }
> = {
  pending: {
    label: "Pending",
    color: "bg-yellow-100 text-yellow-700",
    icon: <Clock className="w-3 h-3" />,
  },
  sent: {
    label: "Sent",
    color: "bg-blue-100 text-blue-700",
    icon: <Send className="w-3 h-3" />,
  },
  delivered: {
    label: "Delivered",
    color: "bg-teal-100 text-teal-700",
    icon: <CheckCircle className="w-3 h-3" />,
  },
  read: {
    label: "Read",
    color: "bg-green-100 text-green-700",
    icon: <Eye className="w-3 h-3" />,
  },
  failed: {
    label: "Failed",
    color: "bg-red-100 text-red-700",
    icon: <AlertCircle className="w-3 h-3" />,
  },
};

const ENTITY_LABELS: Record<string, string> = {
  booking: "Booking",
  payment: "Payment",
  expense: "Expense",
  salary: "Salary",
  report: "Report",
  photo_selection: "Photo Selection",
  general: "General",
};

function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.pending;
  return (
    <span
      className={`wa-status inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${cfg.color}`}
    >
      {cfg.icon}
      {cfg.label}
    </span>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

const WhatsAppLogs: React.FC = () => {
  const [logs, setLogs] = useState<WaLog[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    total: 0,
    page: 1,
    limit: 50,
    pages: 1,
  });
  const [stats, setStats] = useState<Stats>({
    pending: 0,
    sent: 0,
    delivered: 0,
    read: 0,
    failed: 0,
    total: 0,
  });
  const [loading, setLoading] = useState(true);
  const [selectedLog, setSelectedLog] = useState<WaLog | null>(null);

  // General notice modal
  const [showNoticeModal, setShowNoticeModal] = useState(false);
  const [noticeTo, setNoticeTo] = useState("");
  const [noticeName, setNoticeName] = useState("");
  const [noticeText, setNoticeText] = useState("");
  const [noticeSending, setNoticeSending] = useState(false);
  const [noticeResult, setNoticeResult] = useState<{
    success: boolean;
    msg: string;
  } | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [entityFilter, setEntityFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [retrying, setRetrying] = useState<string | null>(null);
  const [retryMsg, setRetryMsg] = useState<string | null>(null);
  const [showTemplates, setShowTemplates] = useState(false);
  const [templates, setTemplates] = useState<TemplateHealth[]>([]);
  const [metaConnected, setMetaConnected] = useState(false);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, unknown> = { page, limit: 50 };
      if (search) params.search = search;
      if (statusFilter !== "all") params.status = statusFilter;
      if (entityFilter !== "all") params.entityType = entityFilter;
      if (categoryFilter !== "all") params.category = categoryFilter;
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const res = await whatsappAPI.getLogs(params);
      setLogs(res.data || []);
      setPagination(
        res.pagination || { total: 0, page: 1, limit: 50, pages: 1 },
      );
    } catch (err) {
      console.error("Failed to fetch WhatsApp logs", err);
    } finally {
      setLoading(false);
    }
  }, [
    search,
    statusFilter,
    entityFilter,
    categoryFilter,
    startDate,
    endDate,
    page,
  ]);

  const fetchStats = useCallback(async () => {
    try {
      const res = await whatsappAPI.getStats();
      setStats(res.data || stats);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  // Reset to page 1 on filter change
  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, entityFilter, categoryFilter, startDate, endDate]);

  const [bulkMode, setBulkMode] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);

  const toggleBulk = () => {
    setBulkMode((b) => !b);
    setSelected([]);
  };

  const removeLogs = async (
    body: { ids?: string[]; all?: boolean },
    msg: string,
  ) => {
    // confirm() records the message; the API layer shows the confirm modal
    window.confirm(msg);
    try {
      await whatsappAPI.deleteLogs(body);
      setSelected([]);
      fetchLogs();
      fetchStats();
    } catch {
      // cancelled or failed — the API layer already told the user
    }
  };

  // exact text of the opened message; undefined = still loading
  const [preview, setPreview] = useState<MessagePreview | null | undefined>();

  useEffect(() => {
    setPreview(undefined);
    if (!selectedLog) return;
    let cancelled = false;
    whatsappAPI
      .getLog(selectedLog._id)
      .then((res) => !cancelled && setPreview(res.data?.message ?? null))
      .catch(() => !cancelled && setPreview(null));
    return () => {
      cancelled = true;
    };
  }, [selectedLog?._id]);

  const fetchTemplates = async () => {
    try {
      const res = await whatsappAPI.getTemplates();
      setTemplates(res.data || []);
      setMetaConnected(!!res.metaConnected);
    } catch {
      // ignore
    }
  };

  const doRetry = async (
    body: { ids?: string[]; all?: boolean; category?: string },
    key: string,
  ) => {
    setRetrying(key);
    setRetryMsg(null);
    try {
      const res = await whatsappAPI.retryLogs(body);
      const d = res.data || {};
      setRetryMsg(
        `Retried ${d.total ?? 0}: ${d.sent ?? 0} sent, ${d.failed ?? 0} failed again` +
          (d.skipped ? `, ${d.skipped} could not be retried (old logs)` : ""),
      );
      fetchLogs();
      fetchStats();
    } catch (err: any) {
      setRetryMsg(err?.response?.data?.message || "Retry failed");
    } finally {
      setRetrying(null);
    }
  };

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(e.target.value);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 shrink-0 rounded-xl bg-green-100 flex items-center justify-center">
            <WhatsAppIcon className="w-5 h-5 text-[#25D366]" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-gray-900">WhatsApp Logs</h1>
            <p className="text-sm text-gray-500">
              Track all sent, delivered, read, and failed messages
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              setShowNoticeModal(true);
              setNoticeResult(null);
            }}
            className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-white bg-[#25D366] rounded-lg hover:bg-[#20b858]"
          >
            <WhatsAppIcon className="w-4 h-4" />
            Send Notice
          </button>
          <button
            disabled={retrying !== null || stats.failed === 0}
            onClick={() =>
              doRetry({ all: true, category: categoryFilter }, "all")
            }
            className="flex items-center gap-2 px-3 py-2 text-sm text-white bg-amber-600 rounded-lg hover:bg-amber-700 disabled:opacity-40"
          >
            <RefreshCw
              className={`w-4 h-4 ${retrying === "all" ? "animate-spin" : ""}`}
            />
            Retry failed
            {categoryFilter !== "all" ? ` (${categoryFilter})` : ""}
          </button>
          <button
            onClick={() => {
              const next = !showTemplates;
              setShowTemplates(next);
              if (next) fetchTemplates();
            }}
            className="flex items-center gap-2 px-3 py-2 text-sm text-white bg-primary rounded-lg"
          >
            <LayoutTemplate className="w-4 h-4" />
            Templates
          </button>
          <button
            onClick={toggleBulk}
            className={`flex items-center gap-2 px-3 py-2 text-sm border rounded-lg ${bulkMode ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-50"}`}
          >
            <ListChecks className="w-4 h-4" />
            {bulkMode ? "Done" : "Select"}
          </button>
          {bulkMode && (
            <>
              <button
                disabled={!selected.length}
                onClick={() =>
                  removeLogs(
                    { ids: selected },
                    `Delete ${selected.length} selected log(s)? Reminders sent recently may be sent again.`,
                  )
                }
                className="flex items-center gap-2 px-3 py-2 text-sm text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-40"
              >
                <Trash2 className="w-4 h-4" />
                Delete selected ({selected.length})
              </button>
              <button
                onClick={() =>
                  removeLogs(
                    { all: true },
                    "Delete ALL WhatsApp logs? This cannot be undone and reminders may be sent again.",
                  )
                }
                className="px-3 py-2 text-sm text-red-600 border border-red-300 rounded-lg hover:bg-red-50"
              >
                Delete all
              </button>
            </>
          )}
          <button
            onClick={() => {
              fetchLogs();
              fetchStats();
            }}
            className="flex items-center gap-2 px-3 py-2 text-sm text-gray-600 border rounded-lg hover:bg-gray-50"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
        </div>
      </div>

      {/* General Notice Modal */}
      {showNoticeModal && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/40">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
            <div className="flex items-center justify-between px-5 py-4 border-b">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-[#25D366] flex items-center justify-center">
                  <WhatsAppIcon className="w-5 h-5 text-white" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-gray-900">
                    Send General Notice
                  </p>
                  <p className="text-xs text-gray-500">
                    Template: general_notice
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowNoticeModal(false)}
                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"
              >
                ✕
              </button>
            </div>
            <div className="px-5 py-4 space-y-3">
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                  Phone Number (with country code)
                </label>
                <input
                  type="text"
                  placeholder="e.g. 919876543210"
                  value={noticeTo}
                  onChange={(e) => setNoticeTo(e.target.value)}
                  className="mt-1 w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#25D366]"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                  Recipient Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Rahul Sharma"
                  value={noticeName}
                  onChange={(e) => setNoticeName(e.target.value)}
                  className="mt-1 w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#25D366]"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                  Notice / Message
                </label>
                <textarea
                  rows={4}
                  placeholder="Type your notice or reminder here..."
                  value={noticeText}
                  onChange={(e) => setNoticeText(e.target.value)}
                  className="mt-1 w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#25D366] resize-none"
                />
              </div>
              {noticeResult && (
                <div
                  className={`flex items-center gap-2 p-3 rounded-xl text-sm font-medium ${noticeResult.success ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}
                >
                  {noticeResult.msg}
                </div>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 px-5 py-4 border-t bg-gray-50 rounded-b-2xl">
              <button
                onClick={() => setShowNoticeModal(false)}
                disabled={noticeSending}
                className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800 rounded-lg hover:bg-gray-100"
              >
                Cancel
              </button>
              <button
                disabled={noticeSending || !noticeTo || !noticeText}
                onClick={async () => {
                  setNoticeSending(true);
                  try {
                    const res = await whatsappAPI.sendGeneralNotice({
                      to: noticeTo,
                      recipientName: noticeName,
                      noticeText,
                    });
                    setNoticeResult({
                      success: res.success,
                      msg: res.success
                        ? "Notice sent successfully!"
                        : res.data?.error || "Failed to send",
                    });
                    if (res.success) {
                      setTimeout(() => {
                        setShowNoticeModal(false);
                        fetchLogs();
                      }, 1800);
                    }
                  } catch (err: any) {
                    setNoticeResult({
                      success: false,
                      msg: err?.response?.data?.message || "Network error",
                    });
                  } finally {
                    setNoticeSending(false);
                  }
                }}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#25D366] text-white text-sm font-semibold rounded-xl hover:bg-[#20b858] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {noticeSending ? "Sending…" : "Send Notice"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Stats cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { key: "total", label: "Total", icon: MessageSquare },
          { key: "sent", label: "Sent", icon: Send },
          { key: "delivered", label: "Delivered", icon: CheckCircle },
          { key: "read", label: "Read", icon: Eye },
          { key: "pending", label: "Pending", icon: Clock },
          { key: "failed", label: "Failed", icon: AlertCircle },
        ].map((s) => {
          const active = s.key !== "total" && statusFilter === s.key;
          // Clicking a card filters the list; Total (or the same card) clears it.
          const toggle = () =>
            setStatusFilter(s.key === "total" || active ? "all" : s.key);
          return (
            <div
              key={s.key}
              role="button"
              tabIndex={0}
              aria-pressed={active}
              title={s.key === "total" ? "Show all" : `Show ${s.label.toLowerCase()} only`}
              onClick={toggle}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                toggle();
              }}
              className={`wa-stat ${active ? "is-active" : ""}`}
            >
              <StatCard
                title={s.label}
                value={stats[s.key as keyof Stats] ?? 0}
                icon={s.icon}
              />
            </div>
          );
        })}
      </div>

      {retryMsg && (
        <div className="p-3 text-sm rounded-xl bg-amber-50 text-amber-800 flex justify-between">
          <span>{retryMsg}</span>
          <button onClick={() => setRetryMsg(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {showTemplates && (
        <div className="bg-white rounded-xl border overflow-x-auto">
          <p className="px-4 py-2 text-xs text-gray-500 border-b">
            {metaConnected
              ? "Categories are live from Meta."
              : "Categories are CRM defaults. Set WA_BUSINESS_ACCOUNT_ID in the server env to read the real category/status from Meta."}
          </p>
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b text-xs text-gray-500 uppercase">
              <tr>
                <th className="px-4 py-2 text-left">Template</th>
                <th className="px-4 py-2 text-left">Category</th>
                <th className="px-4 py-2 text-left">Meta status</th>
                <th className="px-4 py-2 text-right">Delivered</th>
                <th className="px-4 py-2 text-right">Failed</th>
                <th className="px-4 py-2 text-left">Last error</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {templates.map((t) => (
                <tr key={t.name}>
                  <td className="px-4 py-2">
                    <code className="text-xs">{t.name}</code>
                  </td>
                  <td className="px-4 py-2">
                    <CategoryBadge category={t.category} />
                  </td>
                  <td className="px-4 py-2 text-xs">{t.metaStatus || "—"}</td>
                  <td className="px-4 py-2 text-right">
                    {t.delivered + t.read}
                  </td>
                  <td
                    className={`px-4 py-2 text-right ${t.failed ? "text-red-600 font-semibold" : ""}`}
                  >
                    {t.failed}
                  </td>
                  <td
                    className="px-4 py-2 text-xs text-red-500 max-w-[260px] truncate"
                    title={t.lastError}
                  >
                    {t.lastError || ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex gap-2">
        {[
          { k: "all", l: "All" },
          { k: "utility", l: "Utility" },
          { k: "marketing", l: "Marketing" },
        ].map((c) => (
          <button
            key={c.k}
            onClick={() => setCategoryFilter(c.k)}
            aria-pressed={categoryFilter === c.k}
            className={`wa-chip ${categoryFilter === c.k ? "is-active" : ""}`}
          >
            {c.l}
          </button>
        ))}
      </div>

      {/* Search + filters, laid out like Branch Management */}
      <div className="crm-mobile-toolbar flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            placeholder="Search by name, phone, or template…"
            value={search}
            onChange={handleSearch}
            className="w-full pl-10 pr-4 py-2.5 text-sm md:text-base border border-gray-300 rounded-xl outline-none shadow-sm"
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
                Status
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="all">All Statuses</option>
                  <option value="sent">Sent</option>
                  <option value="delivered">Delivered</option>
                  <option value="read">Read</option>
                  <option value="pending">Pending</option>
                  <option value="failed">Failed</option>
                </select>
              </label>
              <label>
                Type
                <select value={entityFilter} onChange={(e) => setEntityFilter(e.target.value)}>
                  <option value="all">All Types</option>
                  <option value="booking">Booking</option>
                  <option value="payment">Payment</option>
                  <option value="expense">Expense</option>
                  <option value="salary">Salary</option>
                  <option value="report">Report</option>
                  <option value="photo_selection">Photo Selection</option>
                  <option value="general">General</option>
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
              <button type="button" onClick={() => { setStatusFilter("all"); setEntityFilter("all"); setStartDate(""); setEndDate(""); }}>
                Reset filters
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border overflow-hidden">
        {loading ? (
          <PageSkeleton variant="table" />
        ) : logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-gray-400 gap-2">
            <WhatsAppIcon className="w-8 h-8 text-gray-300" />
            <p className="text-sm">No messages found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table data-native-bulk="1" className="wa-table w-full text-sm">
              <thead className="bg-gray-50 border-b">
                <tr>
                  {bulkMode && (
                    <th className="px-4 py-3 w-8">
                      <input
                        type="checkbox"
                        checked={
                          logs.length > 0 && selected.length === logs.length
                        }
                        onChange={(e) =>
                          setSelected(
                            e.target.checked ? logs.map((l) => l._id) : [],
                          )
                        }
                      />
                    </th>
                  )}
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    Recipient
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    Template
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    Type
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    Status
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    Sent
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    Delivered
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    Read
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {logs.map((log) => (
                  <tr
                    key={log._id}
                    className="hover:bg-gray-50 transition-colors"
                  >
                    {bulkMode && (
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selected.includes(log._id)}
                          onChange={() =>
                            setSelected((s) =>
                              s.includes(log._id)
                                ? s.filter((x) => x !== log._id)
                                : [...s, log._id],
                            )
                          }
                        />
                      </td>
                    )}
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-900 text-sm">
                        {log.recipientName || "—"}
                      </p>
                      <p className="text-xs text-gray-400 font-mono">
                        {log.recipientPhone}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <code className="text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded">
                        {log.templateName}
                      </code>
                      <div className="mt-0.5 flex items-center gap-1">
                        <CategoryBadge category={log.category} />
                        {log.automationType && (
                          <span className="text-xs text-gray-400">auto</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-xs text-gray-600 capitalize">
                        {ENTITY_LABELS[log.entityType] || log.entityType}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={log.status} />
                      {log.status === "failed" && log.errorMessage && (
                        <p
                          className="text-xs text-red-500 mt-0.5 max-w-[150px] truncate"
                          title={log.errorHint || log.errorMessage}
                        >
                          {log.errorCode ? `#${log.errorCode} ` : ""}
                          {log.errorHint || log.errorMessage}
                        </p>
                      )}
                      {log.retriedAt && (
                        <p className="text-[10px] text-gray-400">retried</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">
                      <DateTime value={log.sentAt || log.createdAt} />
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">
                      <DateTime value={log.deliveredAt} />
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">
                      <DateTime value={log.readAt} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1 whitespace-nowrap">
                      {log.canRetry && (
                        <button
                          disabled={retrying !== null}
                          onClick={() => doRetry({ ids: [log._id] }, log._id)}
                          className="text-xs text-amber-700 hover:bg-amber-50 px-2 py-1 rounded"
                        >
                          {retrying === log._id ? "…" : "Retry"}
                        </button>
                      )}
                      <button
                        onClick={() => setSelectedLog(log)}
                        className="text-xs text-gray-500 hover:text-gray-900 px-2 py-1 rounded hover:bg-gray-100"
                      >
                        Details
                      </button>
                      <button
                        onClick={() =>
                          removeLogs({ ids: [log._id] }, "Delete this log?")
                        }
                        className={ACTION_BTN.delete}
                        title="Delete log"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {pagination.pages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t bg-gray-50">
            <p className="text-xs text-gray-500">
              Showing {(pagination.page - 1) * pagination.limit + 1}–
              {Math.min(pagination.page * pagination.limit, pagination.total)}{" "}
              of {pagination.total}
            </p>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="p-1.5 rounded hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs text-gray-600 px-2">
                {page} / {pagination.pages}
              </span>
              <button
                onClick={() =>
                  setPage((p) => Math.min(pagination.pages, p + 1))
                }
                disabled={page === pagination.pages}
                className="p-1.5 rounded hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Detail drawer / modal */}
      {selectedLog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/30"
          onClick={() => setSelectedLog(null)}
        >
          <div
            className="bg-white rounded-xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b">
              <p className="font-semibold text-gray-900 text-sm">
                Message Details
              </p>
              <button
                onClick={() => setSelectedLog(null)}
                className="p-1 rounded hover:bg-gray-100"
              >
                <X className="w-4 h-4 text-gray-500" />
              </button>
            </div>
            <div className="px-5 py-4 space-y-4 text-sm">
              <div className="bg-[#efeae2] rounded-lg p-3">
                {preview ? (
                  <div className="bg-white rounded-lg rounded-tl-none shadow-sm p-3 space-y-2">
                    {preview.attachment && (
                      <p className="bg-gray-100 rounded-md px-3 py-2 text-xs text-gray-700 break-all">
                        📄 {preview.attachment}
                      </p>
                    )}
                    {preview.header && (
                      <p className="font-semibold text-gray-900">
                        {preview.header}
                      </p>
                    )}
                    <p className="text-gray-900 whitespace-pre-wrap break-words">
                      {preview.body}
                    </p>
                    {preview.footer && (
                      <p className="text-xs text-gray-400">{preview.footer}</p>
                    )}
                    {preview.buttons.map((b) => (
                      <p
                        key={b}
                        className="border-t pt-2 text-center text-sm text-sky-600"
                      >
                        {b}
                      </p>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-gray-500 text-center py-2">
                    {preview === undefined
                      ? "Loading message..."
                      : "Message text not available for this template."}
                  </p>
                )}
              </div>
              <Row
                label="Recipient"
                value={`${selectedLog.recipientName} (${selectedLog.recipientPhone})`}
              />
              <Row label="Template" value={selectedLog.templateName} mono />
              <Row
                label="Entity"
                value={
                  ENTITY_LABELS[selectedLog.entityType] ||
                  selectedLog.entityType
                }
              />
              <Row label="Status">
                <StatusBadge status={selectedLog.status} />
              </Row>
              {selectedLog.waMessageId && (
                <Row
                  label="WA Message ID"
                  value={selectedLog.waMessageId}
                  mono
                />
              )}
              {selectedLog.automationType && (
                <Row label="Automation" value={selectedLog.automationType} />
              )}
              <Row
                label="Sent By"
                value={selectedLog.sentBy?.name || "Automated"}
              />
              <Row label="Branch" value={selectedLog.branch?.name || "—"} />
              <div className="border-t pt-3 space-y-1.5">
                <Row label="Created" value={fmt(selectedLog.createdAt)} />
                <Row label="Sent At" value={fmt(selectedLog.sentAt)} />
                <Row label="Delivered" value={fmt(selectedLog.deliveredAt)} />
                <Row label="Read" value={fmt(selectedLog.readAt)} />
                {selectedLog.failedAt && (
                  <Row label="Failed At" value={fmt(selectedLog.failedAt)} />
                )}
              </div>
              {selectedLog.errorMessage && (
                <div className="bg-red-50 text-red-700 text-xs rounded-lg p-3">
                  <strong>Error:</strong> {selectedLog.errorMessage}
                </div>
              )}
              {selectedLog.metadata &&
                Object.keys(selectedLog.metadata).length > 0 && (
                  <div className="border-t pt-3">
                    <p className="text-xs font-medium text-gray-500 mb-2">
                      METADATA
                    </p>
                    {Object.entries(selectedLog.metadata).map(([k, v]) => (
                      <Row key={k} label={k} value={String(v)} />
                    ))}
                  </div>
                )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

function Row({
  label,
  value,
  mono = false,
  children,
}: {
  label: string;
  value?: string;
  mono?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-2">
      <span className="text-xs text-gray-400 min-w-[90px] mt-0.5">{label}</span>
      {children ?? (
        <span
          className={`text-xs text-gray-800 ${mono ? "font-mono bg-gray-100 px-1.5 py-0.5 rounded" : "font-medium"}`}
        >
          {value || "—"}
        </span>
      )}
    </div>
  );
}

export default WhatsAppLogs;

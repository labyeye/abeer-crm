import PageSkeleton from "../ui/PageSkeleton";
import { PagerBar, usePager } from "../ui/Pager";
/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useEffect, useState } from "react";
import { whatsappAPI } from "../../services/api";
import { Star, RefreshCw, Phone } from "lucide-react";

import { SearchableSelect } from "../common/SearchableSelect";
const RATING_COLOR: Record<string, string> = {
  Excellent: "bg-green-100 text-green-700",
  Good: "bg-blue-100 text-blue-700",
  Average: "bg-yellow-100 text-yellow-700",
};

const RATING_STARS: Record<string, number> = {
  Excellent: 5,
  Good: 4,
  Average: 3,
};

const WhatsAppFeedbackPage: React.FC = () => {
  const [feedbacks, setFeedbacks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [ratingFilter, setRatingFilter] = useState("");
  const pager = usePager([feedbacks.length]);

  const fetchFeedback = async () => {
    setLoading(true);
    try {
      const params: any = { limit: 100 };
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;
      if (ratingFilter) params.rating = ratingFilter;
      const res = await whatsappAPI.getFeedback(params);
      setFeedbacks(Array.isArray(res.data) ? res.data : []);
      setTotal(res.total || 0);
    } catch {
      setFeedbacks([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFeedback();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const summary = feedbacks.reduce(
    (acc, f) => {
      acc[f.rating] = (acc[f.rating] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  const avgScore =
    feedbacks.length > 0
      ? (
          feedbacks.reduce((s, f) => s + (f.ratingScore || 0), 0) /
          feedbacks.length
        ).toFixed(1)
      : "—";

  return (
    <div className="p-4 max-w-5xl mx-auto space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">WhatsApp Feedback</h1>
          <p className="text-sm text-gray-500">
            {total} responses received via WhatsApp
          </p>
        </div>
        <button
          onClick={fetchFeedback}
          className="flex items-center gap-2 px-3 py-2 text-sm text-gray-600 border rounded-lg hover:bg-gray-50"
        >
          <RefreshCw className="w-4 h-4" />
          Refresh
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border p-4 text-center">
          <p className="text-2xl font-bold text-gray-900">{avgScore}</p>
          <p className="text-xs text-gray-500 mt-1">Avg Rating</p>
        </div>
        {["Excellent", "Good", "Average"].map((r) => (
          <div key={r} className="bg-white rounded-xl border p-4 text-center">
            <p className="text-2xl font-bold text-gray-900">
              {summary[r] || 0}
            </p>
            <p
              className={`text-xs font-medium mt-1 px-2 py-0.5 rounded-full inline-block ${RATING_COLOR[r]}`}
            >
              {r}
            </p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border p-4 flex flex-wrap gap-3 items-end">
        <div>
          <label className="text-xs font-medium text-gray-500 uppercase">
            From
          </label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="mt-1 block border rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-400"
          />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-500 uppercase">
            To
          </label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="mt-1 block border rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-400"
          />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-500 uppercase">
            Rating
          </label>
          <SearchableSelect
            value={ratingFilter}
            onChange={(e) => setRatingFilter(e.target.value)}
            className="mt-1 block border rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-400"
          >
            <option value="">All</option>
            <option value="Excellent">Excellent</option>
            <option value="Good">Good</option>
            <option value="Average">Average</option>
          </SearchableSelect>
        </div>
        <button
          onClick={fetchFeedback}
          className="px-4 py-2 bg-[#25D366] text-white text-sm font-semibold rounded-xl hover:bg-[#20b858]"
        >
          Apply
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border overflow-hidden">
        {loading ? (
          <PageSkeleton variant="table" />
        ) : feedbacks.length === 0 ? (
          <div className="p-8 text-center text-gray-400">
            <Star className="w-10 h-10 mx-auto mb-2 opacity-30" />
            <p>No feedback received yet.</p>
            <p className="text-xs mt-1">
              Feedback is collected automatically after work delivery via
              WhatsApp.
            </p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">
                  Client
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">
                  Rating
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">
                  Stars
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">
                  Booking
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">
                  Date
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {pager.rows(feedbacks).map((f) => (
                <tr key={f._id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-gray-400" />
                      <span className="font-mono text-xs text-gray-600">
                        {f.phone}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-medium ${RATING_COLOR[f.rating] || "bg-gray-100 text-gray-600"}`}
                    >
                      {f.rating || "—"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-0.5">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`w-3.5 h-3.5 ${i < (RATING_STARS[f.rating] || 0) ? "text-yellow-400 fill-yellow-400" : "text-gray-200 fill-gray-200"}`}
                        />
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {f.bookingId?.bookingNumber || "—"}
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs">
                    {f.receivedAt
                      ? new Date(f.receivedAt).toLocaleString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <PagerBar pager={pager} total={feedbacks.length} />
      </div>
    </div>
  );
};

export default WhatsAppFeedbackPage;

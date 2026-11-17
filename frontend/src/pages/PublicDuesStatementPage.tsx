import { useEffect, useMemo, useRef, useState } from "react";
import {
  DuesStatementPDF,
  ClientLifetimeLedgerPDF,
} from "../components/reports/SpecialReportsPDF";

const API_BASE =
  (import.meta as unknown as { env?: { VITE_API_URL?: string } })?.env
    ?.VITE_API_URL || "https://backend.abeerobserver.in/api";

const PublicDuesStatementPage = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>("");
  const [data, setData] = useState<any>(null);
  const pdfRef = useRef<HTMLDivElement>(null);

  const token = useMemo(() => {
    return new URLSearchParams(window.location.search).get("token") || "";
  }, []);

  const renderOnly = useMemo(() => {
    return (
      new URLSearchParams(window.location.search).get("renderOnly") === "1"
    );
  }, []);

  useEffect(() => {
    const loadData = async () => {
      try {
        if (!token) throw new Error("Missing token");

        const res = await fetch(
          `${API_BASE}/dues-statement/public-data?token=${encodeURIComponent(token)}`,
        );
        const payload = await res.json();
        if (!res.ok || !payload?.success) {
          throw new Error(payload?.message || "Failed to load dues statement");
        }
        setData(payload.data);
      } catch (e: any) {
        setError(e?.message || "Unable to open dues statement");
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [token]);

  if (loading) {
    return <div className="p-8 text-sm">Loading dues statement...</div>;
  }

  if (error || !data) {
    return (
      <div className="p-8 text-sm text-red-600">{error || "Invalid link"}</div>
    );
  }

  if (renderOnly) {
    return (
      <div data-pdf-ready="true" className="bg-white">
        <DuesStatementPDF ref={pdfRef} data={data} />
        <ClientLifetimeLedgerPDF
          clientName={data[0]?.clientName || ""}
          ledger={data[0]?.ledger || []}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 p-4">
      <div className="max-w-4xl mx-auto bg-white shadow">
        <DuesStatementPDF ref={pdfRef} data={data} />
        <ClientLifetimeLedgerPDF
          clientName={data[0]?.clientName || ""}
          ledger={data[0]?.ledger || []}
        />
      </div>
    </div>
  );
};

export default PublicDuesStatementPage;

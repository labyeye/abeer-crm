import { useEffect, useMemo, useRef, useState } from "react";
import { ClientReportPDF } from "../components/reports/SpecialReportsPDF";
import DesignedDocument from "../components/designer/DesignedDocument";
import { buildLifetimeClientReport } from "../utils/lifetimeClientReport";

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

  const statement = (
    <>
      <style>{`.client-pdf-page { min-height: 0 !important; margin: 0 !important; }`}</style>
      <DesignedDocument
        type="report-client"
        design={data[0].pdfDesign ?? null}
        fields={{ clientName: data[0].clientName }}
      >
        <ClientReportPDF
          ref={pdfRef}
          {...buildLifetimeClientReport(data[0].report, data[0])}
        />
      </DesignedDocument>
    </>
  );

  if (renderOnly) {
    return (
      <div data-pdf-ready="true" data-no-cards className="crm-report-classic bg-white">
        {statement}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 p-4 overflow-auto">
      <div data-no-cards className="crm-report-classic w-fit mx-auto bg-white shadow">{statement}</div>
    </div>
  );
};

export default PublicDuesStatementPage;

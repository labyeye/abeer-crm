import { useEffect, useMemo, useState } from "react";
import {
  buildReceivePaymentPdfBytes,
  DEFAULT_RECEIPT_QR_POSITION_MM,
} from "../components/finance/receivePaymentPdf";

const API_BASE = (
  import.meta as unknown as { env?: { VITE_API_URL?: string } }
)?.env?.VITE_API_URL || "https://abeerobserver.in/api";

const PublicReceivePaymentPdfPage = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>("");
  const [pdfUrl, setPdfUrl] = useState<string>("");
  const [fileName, setFileName] = useState<string>("Receipt.pdf");

  const paymentId = useMemo(() => {
    const parts = window.location.pathname.split("/").filter(Boolean);
    return parts[parts.length - 1] || "";
  }, []);

  const token = useMemo(() => {
    return new URLSearchParams(window.location.search).get("token") || "";
  }, []);

  useEffect(() => {
    let currentPdfUrl = "";

    const loadPdf = async () => {
      try {
        if (!paymentId || !token) {
          throw new Error("Missing payment id or token");
        }

        const res = await fetch(
          `${API_BASE}/payments/public/${paymentId}/pdf-data?token=${encodeURIComponent(token)}`,
          {
            method: 'GET',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
            },
          }
        );

        // Check if response is ok first
        if (!res.ok) {
          const contentType = res.headers.get('content-type');
          if (contentType?.includes('application/json')) {
            const errorPayload = await res.json();
            throw new Error(errorPayload?.message || `Server error: ${res.status}`);
          } else {
            const text = await res.text();
            console.error('Non-JSON error response:', text);
            throw new Error(`Server error: ${res.status} - ${res.statusText}. Check console for details.`);
          }
        }

        // Safely parse JSON response
        let payload;
        try {
          const text = await res.text();
          console.log('Response text:', text.substring(0, 200));
          payload = JSON.parse(text);
        } catch (jsonError) {
          console.error('JSON parse error:', jsonError);
          throw new Error("Invalid server response - expected JSON. Check console for details.");
        }

        if (!payload?.success || !payload?.data) {
          throw new Error(payload?.message || "Failed to load receipt PDF");
        }

        const payment = payload.data;
        const bytes = await buildReceivePaymentPdfBytes(payment, {
          qrPublicUrl: window.location.href,
          qrPositionMm: DEFAULT_RECEIPT_QR_POSITION_MM,
        });

        const safeBytes = new Uint8Array(bytes.byteLength);
        safeBytes.set(bytes);
        const blob = new Blob([safeBytes.buffer], { type: "application/pdf" });
        currentPdfUrl = URL.createObjectURL(blob);
        setPdfUrl(currentPdfUrl);
        setFileName(`Receipt_${payment?.receiptNumber || paymentId}.pdf`);
      } catch (e: any) {
        setError(e?.message || "Unable to open receipt PDF");
      } finally {
        setLoading(false);
      }
    };

    loadPdf();

    return () => {
      if (currentPdfUrl) {
        URL.revokeObjectURL(currentPdfUrl);
      }
    };
  }, [paymentId, token]);

  if (loading) {
    return <div className="p-8 text-sm">Loading receipt PDF...</div>;
  }

  if (error || !pdfUrl) {
    return (
      <div className="p-8 text-sm text-red-600">{error || "Invalid link"}</div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 p-4">
      <div className="max-w-5xl mx-auto mb-3 flex justify-end gap-2">
        <a
          href={pdfUrl}
          download={fileName}
          className="px-4 py-2 rounded-md bg-black text-white text-sm"
        >
          Download PDF
        </a>
      </div>
      <div className="max-w-5xl mx-auto bg-white shadow h-[85vh]">
        <iframe
          title="Receive Payment PDF"
          src={pdfUrl}
          className="w-full h-full"
        />
      </div>
    </div>
  );
};

export default PublicReceivePaymentPdfPage;

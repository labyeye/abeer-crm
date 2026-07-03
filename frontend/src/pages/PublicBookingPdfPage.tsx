import { useEffect, useMemo, useRef, useState } from "react";
import { useReactToPrint } from "react-to-print";
import BookingPDFTemplate from "../components/bookings/BookingPDFTemplate";
import { buildBookingPdfData } from "../components/bookings/bookingPdfUtils";
import QRCode from "qrcode";
import { CLEAN_QR_OPTIONS } from "../utils/cleanQr";

const API_BASE =
  (import.meta as unknown as { env?: { VITE_API_URL?: string } })?.env
    ?.VITE_API_URL || "https://backend.abeerobserver.in/api";

const PublicBookingPdfPage = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>("");
  const [pdfData, setPdfData] = useState<any>(null);
  const pdfRef = useRef<HTMLDivElement>(null);

  const bookingId = useMemo(() => {
    const parts = window.location.pathname.split("/").filter(Boolean);
    return parts[parts.length - 1] || "";
  }, []);

  const token = useMemo(() => {
    return new URLSearchParams(window.location.search).get("token") || "";
  }, []);

  // Bare render mode: used by the backend's headless-browser PDF capture
  // (server-side WhatsApp send) — no toolbar/background, just the document.
  const renderOnly = useMemo(() => {
    return (
      new URLSearchParams(window.location.search).get("renderOnly") === "1"
    );
  }, []);

  useEffect(() => {
    const loadData = async () => {
      try {
        if (!bookingId || !token) {
          throw new Error("Missing booking id or token");
        }

        const res = await fetch(
          `${API_BASE}/bookings/public/${bookingId}/pdf-data?token=${encodeURIComponent(token)}`,
          {
            method: "GET",
            credentials: "include",
            headers: {
              "Content-Type": "application/json",
            },
          },
        );

        const responseText = await res.text();
        console.log("Response status:", res.status);
        console.log("Response text:", responseText.substring(0, 300));

        if (!res.ok) {
          const contentType = res.headers.get("content-type");
          if (contentType?.includes("application/json")) {
            try {
              const errorPayload = JSON.parse(responseText);
              throw new Error(
                errorPayload?.message || `Server error: ${res.status}`,
              );
            } catch (e) {
              throw new Error(
                `Server error: ${res.status} - ${res.statusText}`,
              );
            }
          } else {
            console.error("Non-JSON error response:", responseText);
            throw new Error(`Server error: ${res.status} - ${res.statusText}`);
          }
        }

        let payload;
        try {
          payload = JSON.parse(responseText);
        } catch (jsonError) {
          console.error("JSON parse error:", jsonError);
          console.error("Response was:", responseText);
          throw new Error("Invalid server response - expected JSON");
        }

        if (!payload?.success || !payload?.data) {
          throw new Error(payload?.message || "Failed to load booking PDF");
        }

        const qrCodeDataUrl = await QRCode.toDataURL(
          window.location.href,
          CLEAN_QR_OPTIONS,
        );

        setPdfData({
          ...buildBookingPdfData(payload.data),
          pdfPublicUrl: window.location.href,
          qrCodeDataUrl,
        });
      } catch (e: any) {
        setError(e?.message || "Unable to open booking PDF");
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [bookingId, token]);

  const handlePrint = useReactToPrint({
    contentRef: pdfRef,
    documentTitle: `Booking-${pdfData?.bookingNumber || bookingId}`,
  });

  if (loading) {
    return <div className="p-8 text-sm">Loading booking PDF...</div>;
  }

  if (error || !pdfData) {
    return (
      <div className="p-8 text-sm text-red-600">{error || "Invalid link"}</div>
    );
  }

  if (renderOnly) {
    return (
      <div data-pdf-ready="true" className="bg-white">
        <BookingPDFTemplate ref={pdfRef} data={pdfData} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 p-4">
      <div className="max-w-5xl mx-auto mb-3 flex justify-end">
        <button
          onClick={() => handlePrint()}
          className="px-4 py-2 rounded-md bg-black text-white text-sm"
        >
          Download / Print PDF
        </button>
      </div>
      <div className="max-w-5xl mx-auto bg-white shadow">
        <BookingPDFTemplate ref={pdfRef} data={pdfData} />
      </div>
    </div>
  );
};

export default PublicBookingPdfPage;

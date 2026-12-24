import ClientName from "../dashboard/ClientName";
import PageSkeleton from "../ui/PageSkeleton";
import { PagerBar, usePager } from "../ui/Pager";
import React, { useEffect, useState, useRef } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { bookingAPI } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { Download, Eye, FileText, X, Printer } from "lucide-react";
import { useReactToPrint } from "react-to-print";
import BookingPDFTemplate from "./BookingPDFTemplate";
import { loadDocumentDesign } from "../designer/DesignedDocument";
import { ACTION_BTN } from "../ui/ActionButton";

const statusLabel = (s: string) => {
  switch (s) {
    case "enquiry":
      return "Enquiry";
    case "pending":
      return "Pending";
    case "confirmed":
      return "Confirmed";
    case "in_progress":
      return "In Progress";
    case "completed":
      return "Completed";
    case "cancelled":
      return "Cancelled";
    default:
      return s;
  }
};

const AssignedBookings: React.FC = () => {
  const { user } = useAuth();
  const { addNotification } = useNotification();
  const [bookings, setBookings] = useState<any[]>([]);
  const pager = usePager([]);
  const [loading, setLoading] = useState(false);
  const [showPDFModal, setShowPDFModal] = useState(false);
  const [pdfBookingData, setPdfBookingData] = useState<any>(null);
  const pdfRef = useRef<HTMLDivElement>(null);

  const handlePrint = useReactToPrint({
    contentRef: pdfRef,
    documentTitle: `${
      pdfBookingData?.status === "enquiry" ? "Quotation" : "Invoice"
    }_${pdfBookingData?.bookingNumber}`,
  });

  const generatePDF = async (booking: any) => {
    await loadDocumentDesign(
      booking.status === "enquiry" ? "quotation" : "invoice",
    );
    const b: any = booking as any;
    const functionEntries =
      b.functionDetailsList && b.functionDetailsList.length > 0
        ? b.functionDetailsList
        : b.functionDetails
          ? [b.functionDetails]
          : [];

    const services = b.services || [];
    const items = services.map((s: any) => ({
      description: s.description || s.service || b.serviceNeeded || "Service",
      rate: s.rate ?? 0,
      amount: s.amount ?? (s.rate ?? 0) * (s.quantity ?? 1),
      quantity: s.quantity ?? 1,
    }));

    const schedule = services.map((s: any, idx: number) => {
      const func: any = functionEntries[idx] || {};
      const fallbackFunc: any =
        services.length === 1
          ? functionEntries[0] || b.functionDetails || {}
          : {};
      const serviceVenue: any =
        s.venue && typeof s.venue === "object" ? s.venue : {};
      return {
        serviceGiven: s.service || b.serviceNeeded || "-",
        serviceType: Array.isArray(s.serviceType)
          ? s.serviceType.join(", ")
          : s.serviceType || func.type || fallbackFunc.type || "-",
        event: s.event || func.event || fallbackFunc.event || "-",
        date:
          func.date ||
          func.startDate ||
          fallbackFunc.date ||
          fallbackFunc.startDate ||
          "-",
        startTime:
          func.time?.start ||
          fallbackFunc.time?.start ||
          b.functionDetails?.time?.start ||
          "-",
        endTime:
          func.time?.end ||
          fallbackFunc.time?.end ||
          b.functionDetails?.time?.end ||
          "-",
        quantity: s.quantity ?? 1,
        price: s.rate ?? 0,
        amount: s.amount ?? (s.rate ?? 0) * (s.quantity ?? 1),
        venue: {
          name:
            func.venue?.name || serviceVenue?.name || fallbackFunc.venue?.name,
          address:
            func.venue?.address ||
            serviceVenue?.address ||
            fallbackFunc.venue?.address,
        },
      };
    });

    const totalAmount =
      b.pricing?.totalAmount ??
      items.reduce((sum: number, it: any) => sum + (it.amount || 0), 0);

    const formatClientAddress = (addr: any) => {
      if (!addr) return "N/A";
      if (typeof addr === "string") return addr;
      const parts = [addr.street, addr.city, addr.state, addr.pincode].filter(
        Boolean,
      );
      return parts.length > 0 ? parts.join(", ") : "N/A";
    };

    const pdfData = {
      bookingNumber: booking.bookingNumber,
      date: booking.createdAt || new Date().toISOString(),
      status: booking.status,
      client: {
        name: b.client?.name || "N/A",
        address: formatClientAddress(b.client?.address),
        phone: b.client?.phone || undefined,
        email: b.client?.email || undefined,
        contact: b.client?.phone || b.client?.email || "N/A",
        gstin: b.client?.gstNumber || "",
      },
      branch: {
        name: (b.bookingBranch as any)?.name || (b.branch as any)?.name,
        code: (b.bookingBranch as any)?.code || (b.branch as any)?.code,
      },
      company: {
        name: "Abeer Motion Picture Pvt. Ltd.",
        address: "Muzaffarpur, Bihar",
      },
      items,
      total: totalAmount,
      totalFormatted: `₹${Number(totalAmount || 0).toLocaleString("en-IN")}`,
      advanceAmount: Number(b.pricing?.advanceAmount || 0),
      advanceAmountFormatted: `₹${Number(b.pricing?.advanceAmount || 0).toLocaleString("en-IN")}`,
      balanceAmount: totalAmount - (b.pricing?.advanceAmount || 0),
      balanceAmountFormatted: `₹${Number(totalAmount - (b.pricing?.advanceAmount || 0)).toLocaleString("en-IN")}`,

      applyGST: b.pricing?.applyGST || false,
      gstRate: b.pricing?.gstRate || 0,
      gstAmount: b.pricing?.gstAmount || 0,
      discountAmount: b.pricing?.discountAmount || 0,
      event: b.event,
      notes: b.notes,
      videoOutput: b.videoOutput,
      photoOutput: b.photoOutput,
      rawOutput: b.rawOutput,
      audioOutput: b.audioOutput || b.audio || undefined,
      videoOutputEnabled: b.videoOutputEnabled,
      photoOutputEnabled: b.photoOutputEnabled,
      rawOutputEnabled: b.rawOutputEnabled,
      audioOutputEnabled: b.audioOutputEnabled,
      schedule,
      termsAndConditions: [
        "Payment terms as agreed upon booking confirmation.",
        "Cancellation charges apply as per company policy.",
        "All services subject to availability and weather conditions.",
        "Client is responsible for proper permissions and clearances.",
      ],
    };

    setPdfBookingData(pdfData);
    setShowPDFModal(true);
  };

  useEffect(() => {
    fetchAssigned();
  }, []);

  const fetchAssigned = async () => {
    if (!user) return;
    setLoading(true);
    try {
      let res: any;
      if (user.role === "client") {
        res = await bookingAPI.getBookings({ limit: 1000 });
      } else {
        res = await bookingAPI.getBookingsForStaff(user.id);
      }
      const data = res.data || res;
      setBookings(Array.isArray(data) ? data : data.data || []);
    } catch (err: any) {
      addNotification({
        type: "error",
        title: "Error",
        message: (err && err.message) || "Failed to fetch bookings",
      });
      setBookings([]);
    } finally {
      setLoading(false);
    }
  };

  const filteredBookings =
    user?.role === "client"
      ? bookings.filter((b: any) => {
          const cid = b.client?._id || b.client;
          return cid === user.id;
        })
      : bookings;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-gray-900 tracking-tight">
          {user?.role === "client" ? "My Bookings" : "Assigned Bookings"}
        </h1>
        <p className="text-sm md:text-base text-gray-500 mt-1">
          {user?.role === "client"
            ? "Your bookings history and upcoming events."
            : "Bookings assigned to you. Update status when you reach / start / finish work."}
        </p>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
        {loading ? (
          <PageSkeleton variant="table" />
        ) : filteredBookings.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-gray-500">No bookings found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto hidden sm:block">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Booking #
                  </th>
                  {user?.role === "client" ? (
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Booking Date
                    </th>
                  ) : (
                    <>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Event / Category
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Date & Time
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Venue
                      </th>
                    </>
                  )}
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  {user?.role !== "staff" && (
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Actions
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {pager.rows(filteredBookings).map((b) => (
                  <tr
                    key={b._id}
                    className="hover:bg-gray-50 transition-colors"
                  >
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-gray-100 text-gray-800 font-semibold text-sm">
                        {b.bookingNumber}
                      </span>
                    </td>
                    {user?.role === "client" ? (
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">
                          {new Date(b.createdAt).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </div>
                        <div className="text-xs text-gray-500">
                          {new Date(b.createdAt).toLocaleTimeString("en-IN", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </div>
                      </td>
                    ) : (
                      <>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm font-medium text-gray-900">
                            {b.event || b.serviceNeeded || "Booking"}
                          </div>
                          <div className="text-xs text-gray-500">
                            {b.functionDetails?.event || ""}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm text-gray-900">
                            {new Date(
                              b.functionDetails?.date ||
                                b.functionDetailsList?.[0]?.date ||
                                b.createdAt,
                            ).toLocaleDateString("en-IN", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </div>
                          <div className="text-xs text-gray-500">
                            {b.functionDetails?.time?.start ||
                              b.functionDetailsList?.[0]?.time?.start ||
                              ""}
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-sm text-gray-900 max-w-xs truncate">
                            {b.functionDetails?.venue?.name ||
                              b.functionDetailsList?.[0]?.venue?.name ||
                              "No venue specified"}
                          </div>
                          <div className="text-xs text-gray-500 truncate">
                            {b.functionDetails?.venue?.address || ""}
                          </div>
                        </td>
                      </>
                    )}
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full
                        ${
                          b.status === "confirmed" || b.status === "completed"
                            ? "bg-green-100 text-green-800"
                            : b.status === "cancelled"
                              ? "bg-red-100 text-red-800"
                              : "bg-yellow-100 text-yellow-800"
                        }`}
                      >
                        {statusLabel(b.status)}
                      </span>
                    </td>
                    {user?.role !== "staff" && (
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <div className="flex space-x-3">
                          <button
                            onClick={() => generatePDF(b)}
                            className={`${ACTION_BTN.view} gap-1 text-sm font-medium`}
                            title="Preview & Download"
                          >
                            <Eye className="w-4 h-4" />
                            <span>Preview</span>
                          </button>
                          <button
                            onClick={() => generatePDF(b)}
                            className={`${ACTION_BTN.download} gap-1 text-sm font-medium`}
                            title="Download"
                          >
                            <Download className="w-4 h-4" />
                            <span>Download</span>
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <div className="block sm:hidden">
        {loading ? (
          <PageSkeleton variant="table" />
        ) : filteredBookings.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-gray-500">No bookings found.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {pager.rows(filteredBookings).map((b: any) => {
              const functionEntries =
                b.functionDetailsList && b.functionDetailsList.length > 0
                  ? b.functionDetailsList
                  : b.functionDetails
                    ? [b.functionDetails]
                    : [];

              const primaryFunc = functionEntries[0] || {};
              const displayDate = primaryFunc.date || b.createdAt || "";
              const startTime = primaryFunc.time?.start || "";
              const endTime = primaryFunc.time?.end || "";

              return (
                <div
                  key={b._id}
                  className="bg-white rounded-2xl p-4 shadow-sm border border-gray-200"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1 pr-4">
                      <div className="flex items-center gap-3">
                        <div className="text-sm text-gray-500">
                          {displayDate
                            ? new Date(displayDate).toLocaleDateString(
                                "en-IN",
                                {
                                  day: "numeric",
                                  month: "short",
                                  year: "numeric",
                                },
                              )
                            : "—"}
                        </div>
                        <div className="text-lg font-semibold text-gray-900">
                          {b.bookingNumber}
                        </div>
                      </div>

                      <div className="text-sm text-gray-600 mt-2">
                        <div className="font-medium text-gray-800">
                          {b.client?.name ? <ClientName name={b.client.name} id={b.client._id} /> : "N/A"}
                        </div>
                        {b.client?.phone && (
                          <div className="text-xs text-gray-500">
                            {b.client.phone}
                          </div>
                        )}
                      </div>

                      <div className="mt-3 text-sm text-gray-700 space-y-1">
                        {user?.role === "client" ? (
                          <>
                            <div>
                              <strong>Created:</strong>{" "}
                              {new Date(b.createdAt).toLocaleDateString(
                                "en-IN",
                              )}
                            </div>
                            <div>
                              <strong>Time:</strong> {startTime || "–"}
                            </div>
                          </>
                        ) : (
                          <>
                            <div>
                              <strong>Event / Category:</strong>{" "}
                              {b.event || b.serviceNeeded || "–"}
                            </div>
                            <div>
                              <strong>Venue:</strong>{" "}
                              {primaryFunc.venue?.name ||
                                primaryFunc.venue?.address ||
                                "–"}
                            </div>
                            <div className="flex gap-4">
                              <div>
                                <strong>Start:</strong> {startTime || "–"}
                              </div>
                              <div>
                                <strong>End:</strong> {endTime || "–"}
                              </div>
                            </div>
                          </>
                        )}
                        <div>
                          <strong>Status:</strong>{" "}
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-semibold ${b.status === "confirmed" || b.status === "completed" ? "bg-green-50 text-green-700" : b.status === "cancelled" ? "bg-red-50 text-red-700" : "bg-yellow-50 text-yellow-700"}`}
                          >
                            {statusLabel(b.status)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {user?.role !== "staff" && (
                      <div className="flex flex-col items-end gap-2">
                        <button
                          onClick={() => generatePDF(b)}
                          className={`${ACTION_BTN.view} gap-2 text-sm font-medium`}
                        >
                          <Eye className="w-4 h-4" /> Preview
                        </button>
                        <button
                          onClick={() => generatePDF(b)}
                          className={`${ACTION_BTN.download} gap-2 text-sm font-medium`}
                        >
                          <Download className="w-4 h-4" /> Download
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <PagerBar pager={pager} total={filteredBookings.length} />
      {showPDFModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl animate-in fade-in zoom-in duration-300">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-white sticky top-0 z-20">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                  <FileText className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-gray-900">
                    Booking Document
                  </h2>
                  <p className="text-sm text-gray-500">
                    {pdfBookingData?.bookingNumber}
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={handlePrint}
                  className="flex items-center gap-2 px-6 py-2.5 bg-primary text-white rounded-xl hover:bg-blue-700 transition-all font-semibold shadow-lg shadow-primary/25"
                >
                  <Printer className="w-4 h-4" />
                  Print / Download
                </button>
                <button
                  onClick={() => setShowPDFModal(false)}
                  className="p-2.5 hover:bg-gray-100 rounded-xl transition-colors text-gray-400 hover:text-gray-600"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 bg-gray-50">
              <div data-no-cards className="crm-report-classic max-w-[210mm] mx-auto shadow-2xl mb-8">
                <BookingPDFTemplate ref={pdfRef} data={pdfBookingData} />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AssignedBookings;

import React, { useEffect, useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { bookingAPI } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";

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
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchAssigned();
  }, []);

  const fetchAssigned = async () => {
    if (!user) return;
    setLoading(true);
    try {
      let res: any;
      if (user.role === "client") {
        res = await bookingAPI.getBookings({ limit: 100 });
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
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200">
        <h1 className="text-2xl font-bold">
          {user?.role === "client" ? "My Bookings" : "Assigned Bookings"}
        </h1>
        <p className="text-sm text-gray-600">
          {user?.role === "client"
            ? "Your bookings history and upcoming events."
            : "Bookings assigned to you. Update status when you reach / start / finish work."}
        </p>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
            <p className="text-gray-500">Loading bookings...</p>
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-gray-500">No bookings found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Booking #
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Event / Category
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Date & Time
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Venue
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  {user?.role === "client" && (
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Payment
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredBookings.map((b) => (
                  <tr
                    key={b._id}
                    className="hover:bg-gray-50 transition-colors"
                  >
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-gray-100 text-gray-800 font-semibold text-sm">
                        {b.bookingNumber}
                      </span>
                    </td>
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
                    {user?.role === "client" && (
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={`text-xs font-medium ${
                            b.paymentStatus === "completed"
                              ? "text-green-600"
                              : "text-amber-600"
                          }`}
                        >
                          {b.paymentStatus === "completed"
                            ? "Paid"
                            : `Due: ₹${(
                                b.pricing?.remainingAmount || 0
                              ).toLocaleString("en-IN")}`}
                        </span>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default AssignedBookings;

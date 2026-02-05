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

      <div>
        {loading ? (
          <div className="text-center py-8">Loading...</div>
        ) : bookings.length === 0 ? (
          <div className="text-center py-8">No bookings assigned to you.</div>
        ) : (
          <div className="grid gap-4">
            {bookings.map((b) => (
              <div
                key={b._id}
                className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 flex flex-col md:flex-row md:items-center md:justify-between"
              >
                <div>
                  <p className="font-semibold">
                    {b.bookingNumber} — {b.client?.name || "Client"}
                  </p>
                  <p className="text-sm text-gray-600">
                    {b.functionDetails?.venue?.name ||
                      b.functionDetailsList?.[0]?.venue?.name ||
                      ""}{" "}
                    •{" "}
                    {new Date(
                      b.functionDetails?.date ||
                        b.functionDetailsList?.[0]?.date ||
                        b.createdAt,
                    ).toLocaleString()}
                  </p>
                  <p className="text-sm mt-2">
                    Status:{" "}
                    <span className="font-medium">{statusLabel(b.status)}</span>
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default AssignedBookings;

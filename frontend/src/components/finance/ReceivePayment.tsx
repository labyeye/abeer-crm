import React, { useEffect, useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { useNotification } from "../../contexts/NotificationContext";
import { clientAPI, paymentAPI, dailyExpensesAPI } from "../../services/api";
import WhatsAppButton from "../whatsapp/WhatsAppButton";
import DateInputDDMMYYYY from "../common/DateInputDDMMYYYY";
import StatCard from "../ui/StatCard";
import {
  ReceiptIndianRupee,
  Calendar,
  Clock,
  AlertCircle,
  Eye,
  Pencil,
  Trash,
  Download,
  Plus,
  X,
  Loader2,
  ChevronDown,
  Search,
  Filter,
} from "lucide-react";
import {
  DEFAULT_RECEIPT_QR_POSITION_MM,
  buildReceivePaymentPdfBytes,
  downloadReceivePaymentPdf,
  previewReceivePaymentPdf,
} from "./receivePaymentPdf";
import { whatsappAPI } from "../../services/api";

const ReceivePayment: React.FC<{ onDone?: () => void }> = ({ onDone }) => {
  const { user } = useAuth();
  const { addNotification } = useNotification();
  const [clients, setClients] = useState<any[]>([]);
  const [clientsLoading, setClientsLoading] = useState<boolean>(false);
  const [selectedClient, setSelectedClient] = useState<string | null>(null);
  const [bookings, setBookings] = useState<any[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState<boolean>(false);
  const [selectedBooking, setSelectedBooking] = useState<string | null>(null);
  const [multiSelectMode, setMultiSelectMode] = useState<boolean>(false);
  const [selectedBookings, setSelectedBookings] = useState<string[]>([]);

  const [bookingRowAmounts, setBookingRowAmounts] = useState<
    Record<string, number>
  >({});
  const [, setBookingPayments] = useState<any[]>([]);
  const [, setBookingPaymentsLoading] = useState<boolean>(false);
  const [allPayments, setAllPayments] = useState<any[]>([]);
  const [allPaymentsLoading, setAllPaymentsLoading] = useState<boolean>(false);
  const [dailyExpenses, setDailyExpenses] = useState<any[]>([]);
  const [dailyExpensesLoading, setDailyExpensesLoading] =
    useState<boolean>(false);
  const [clientAdvanceBalance, setClientAdvanceBalance] = useState<number>(0);
  const [useAdvanceForPayment, setUseAdvanceForPayment] =
    useState<boolean>(false);
  const [advanceAmountToUse, setAdvanceAmountToUse] = useState<number>(0);
  const [date, setDate] = useState<string>(
    new Date().toISOString().slice(0, 10),
  );
  const [amount, setAmount] = useState<number | "">("");
  const [method, setMethod] = useState<string>("cash");

  const [isMethodDropdownOpen, setIsMethodDropdownOpen] = useState(false);
  const [isClientDropdownOpen, setIsClientDropdownOpen] = useState(false);
  const [isBookingDropdownOpen, setIsBookingDropdownOpen] = useState(false);
  const [transactionId, setTransactionId] = useState<string>("");
  const [chequeNumber, setChequeNumber] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [originalBookingAmounts, setOriginalBookingAmounts] = useState<
    Record<string, number>
  >({});
  const [showModal, setShowModal] = useState(false);
  const [deleteConfirmPayment, setDeleteConfirmPayment] = useState<any>(null);
  const [deleting, setDeleting] = useState(false);

  // filter states
  const [filterSearch, setFilterSearch] = useState("");
  const [filterMethod, setFilterMethod] = useState("all");
  const [filterClient, setFilterClient] = useState("all");
  const [filterDateFrom, setFilterDateFrom] = useState("");
  const [filterDateTo, setFilterDateTo] = useState("");
  const [isFilterMethodOpen, setIsFilterMethodOpen] = useState(false);
  const [isFilterClientOpen, setIsFilterClientOpen] = useState(false);

  const getReceiptPublicUrl = async (payment: any) => {
    const shareRes = await paymentAPI.getPaymentPdfShareLink(payment._id);
    return (
      shareRes?.data?.publicUrl ||
      `${window.location.origin}/public/receive-payment-pdf/${payment._id}`
    );
  };

  const handleDownloadReceipt = async (payment: any) => {
    try {
      const publicUrl = await getReceiptPublicUrl(payment);
      await downloadReceivePaymentPdf(payment, {
        qrPublicUrl: publicUrl,
        qrPositionMm: DEFAULT_RECEIPT_QR_POSITION_MM,
      });
    } catch (err) {
      console.error("Failed to download receipt", err);
      addNotification({
        type: "error",
        title: "Error",
        message: "Failed to download receipt",
      });
    }
  };

  const handlePreviewReceipt = async (payment: any) => {
    try {
      const publicUrl = await getReceiptPublicUrl(payment);
      await previewReceivePaymentPdf(payment, {
        qrPublicUrl: publicUrl,
        qrPositionMm: DEFAULT_RECEIPT_QR_POSITION_MM,
      });
    } catch (err) {
      console.error("Failed to preview receipt", err);
      addNotification({
        type: "error",
        title: "Error",
        message: "Failed to preview receipt",
      });
    }
  };

  useEffect(() => {
    (async () => {
      setClientsLoading(true);
      try {
        const res = await clientAPI.getClients();

        const list = Array.isArray(res) ? res : res && res.data ? res.data : [];
        setClients(list);
      } catch (err) {
        console.error("Failed to load clients", err);
      } finally {
        setClientsLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (user?.role === "client") {
      setSelectedClient(user.id);
    }
  }, [user]);

  useEffect(() => {
    (async () => {
      setAllPaymentsLoading(true);
      try {
        const res = await paymentAPI.getPayments({ limit: 1000 });
        const list = Array.isArray(res)
          ? res
          : res && res.data
            ? res.data
            : res || [];
        setAllPayments(list);
      } catch (err) {
        console.error("Failed to load all payments", err);
      } finally {
        setAllPaymentsLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (user?.role === "client" || selectedClient) {
      (async () => {
        setDailyExpensesLoading(true);
        try {
          const res = await dailyExpensesAPI.getExpenses({ limit: 1000 });
          const list = Array.isArray(res)
            ? res
            : res && res.data
              ? res.data
              : res || [];
          setDailyExpenses(list);
        } catch (err) {
          console.error("Failed to load daily expenses", err);
        } finally {
          setDailyExpensesLoading(false);
        }
      })();
    }
  }, [user, selectedClient]);

  const totalReceived = allPayments.reduce(
    (s, p) => s + Number(p?.amount || 0),
    0,
  );
  const now = new Date();
  const thisMonthReceived = allPayments.reduce((s, p) => {
    try {
      const d = p?.date
        ? new Date(p.date)
        : p?.createdAt
          ? new Date(p.createdAt)
          : null;
      if (
        d &&
        d.getMonth() === now.getMonth() &&
        d.getFullYear() === now.getFullYear()
      )
        return s + Number(p.amount || 0);
    } catch (e) {}
    return s;
  }, 0);
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayReceived = allPayments.reduce((s, p) => {
    const dstr = (p?.date || p?.createdAt || "").toString().slice(0, 10);
    if (dstr === todayStr) return s + Number(p.amount || 0);
    return s;
  }, 0);
  const totalAdvance = allPayments.reduce((s, p) => {
    const isAdvance = Boolean(
      p?.isAdvance ||
      p?.isAdvancePayment ||
      p?.type === "advance" ||
      p?.advanceAmount,
    );
    if (isAdvance) return s + Number(p.amount || p.advanceAmount || 0);
    return s;
  }, 0);

  const filteredPayments = allPayments.filter((p: any) => {
    if (filterMethod !== "all" && p.method !== filterMethod) return false;
    if (filterClient !== "all") {
      const clientId = typeof p.client === "object" ? p.client?._id : p.client;
      if (clientId !== filterClient) return false;
    }
    if (filterDateFrom) {
      const d = new Date(p.date || p.createdAt);
      if (d < new Date(filterDateFrom)) return false;
    }
    if (filterDateTo) {
      const d = new Date(p.date || p.createdAt);
      if (d > new Date(filterDateTo + "T23:59:59")) return false;
    }
    if (filterSearch.trim()) {
      const q = filterSearch.trim().toLowerCase();
      const clientName =
        (typeof p.client === "object"
          ? p.client?.name
          : clients.find((c) => c._id === p.client)?.name) || "";
      const bookingNum =
        p.booking?.bookingNumber || p.bookings?.[0]?.bookingNumber || "";
      const notes = p.notes || "";
      const ref = p.transactionId || p.reference || p.chequeNumber || "";
      if (
        !clientName.toLowerCase().includes(q) &&
        !bookingNum.toLowerCase().includes(q) &&
        !notes.toLowerCase().includes(q) &&
        !ref.toLowerCase().includes(q)
      )
        return false;
    }
    return true;
  });

  useEffect(() => {
    if (!selectedClient) {
      setBookings([]);
      setSelectedBooking(null);
      return;
    }
    (async () => {
      setBookingsLoading(true);
      try {
        const res = await paymentAPI.getClientBookings(selectedClient);
        const list = Array.isArray(res) ? res : res && res.data ? res.data : [];
        setBookings(list);
      } catch (err) {
        console.error("Failed to load bookings for client", err);
      } finally {
        setBookingsLoading(false);
      }
    })();
  }, [selectedClient]);

  useEffect(() => {
    if (!selectedClient) {
      setClientAdvanceBalance(0);
      return;
    }
    (async () => {
      try {
        const response = await clientAPI.getClientAdvance(selectedClient);
        setClientAdvanceBalance(response.data?.advanceBalance || 0);
      } catch (err) {
        console.error("Failed to fetch client advance balance", err);
      }
    })();
  }, [selectedClient]);

  useEffect(() => {
    if (multiSelectMode) return;
    if (!selectedBooking) return;
    // Don't auto-overwrite the amount when editing an existing payment —
    // the amount should reflect what was actually recorded, not a fresh
    // suggestion based on the booking's (already-reduced) remaining balance.
    if (editingPaymentId) return;
    const b = bookings.find((x: any) => x._id === selectedBooking);
    if (b) {
      const pref =
        b.pricing?.remainingAmount ??
        b.pricing?.finalAmount ??
        b.pricing?.totalAmount ??
        b.amount ??
        "";
      setAmount(pref);
    }
  }, [selectedBooking, bookings, multiSelectMode, editingPaymentId]);

  useEffect(() => {
    if (!bookings || bookings.length === 0) {
      setBookingRowAmounts({});
      return;
    }

    setBookingRowAmounts((prev) => {
      const next: Record<string, number> = { ...prev };
      bookings.forEach((b) => {
        if (!(b._id in next)) {
          next[b._id] = 0;
        }
      });

      Object.keys(next).forEach((k) => {
        if (!bookings.find((b) => b._id === k)) delete next[k];
      });
      return next;
    });
  }, [bookings]);

  const totalSelectedAmount = Object.values(bookingRowAmounts).reduce(
    (s, v) => s + Number(v || 0),
    0,
  );

  // When editing an existing payment, the booking's stored remainingAmount
  // already has this payment's own contribution subtracted out. Add it back
  // so validation/display reflect what the balance would be without this
  // payment, allowing the same (or adjusted) amount to be re-saved.
  const getEffectiveRemaining = (b: any): number => {
    const remaining = Number(b?.pricing?.remainingAmount ?? 0);
    if (!editingPaymentId || !b?._id) return remaining;
    return remaining + Number(originalBookingAmounts[b._id] || 0);
  };

  useEffect(() => {
    if (multiSelectMode) {
      setAmount(totalSelectedAmount);
    }
  }, [multiSelectMode, totalSelectedAmount]);

  useEffect(() => {
    if (multiSelectMode) return;
    if (!selectedBooking) return;
    // Same as above: leave the amount alone when editing an existing payment.
    if (editingPaymentId) return;

    const b = bookings.find((x: any) => x._id === selectedBooking);
    const remaining =
      b?.pricing?.remainingAmount ?? b?.pricing?.totalAmount ?? b?.amount ?? 0;

    if (useAdvanceForPayment) {
      const net = Math.max(
        0,
        Number(remaining) - Number(advanceAmountToUse || 0),
      );
      setAmount(net);
    } else {
      setAmount(remaining);
    }
  }, [
    useAdvanceForPayment,
    advanceAmountToUse,
    selectedBooking,
    bookings,
    multiSelectMode,
    editingPaymentId,
  ]);

  useEffect(() => {
    if (!selectedBooking) {
      setBookingPayments([]);
      return;
    }
    (async () => {
      setBookingPaymentsLoading(true);
      try {
        const res = await paymentAPI.getPayments({
          booking: selectedBooking,
          limit: 100,
        });
        const list = Array.isArray(res)
          ? res
          : res && res.data
            ? res.data
            : res || [];
        setBookingPayments(list);
      } catch (err) {
        console.error("Failed to load booking payments", err);
      } finally {
        setBookingPaymentsLoading(false);
      }
    })();
  }, [selectedBooking]);

  const submit = async () => {
    setError(null);
    if (!selectedClient) return setError("Please select a client");
    if (!date) return setError("Please select a date");
    if (!amount || Number(amount) <= 0)
      return setError("Please enter a valid amount");

    if (method === "upi" && !transactionId)
      return setError("Transaction ID is required for UPI payments");
    if (method === "bank_transfer" && !transactionId)
      return setError(
        "Transaction ID / Reference Number is required for Bank Transfer",
      );
    if (method === "cheque" && !chequeNumber)
      return setError("Cheque Number is required for Cheque payments");

    if (multiSelectMode && selectedBookings.length === 0) {
      return setError(
        "Please select at least one booking for multi-select mode",
      );
    }

    if (multiSelectMode && selectedBookings.length > 0) {
      for (const id of selectedBookings) {
        const b = bookings.find((x: any) => x._id === id);
        const remaining = getEffectiveRemaining(b);
        const entered = Number(bookingRowAmounts[id] || 0);
        if (entered > remaining + 0.01) {
          return setError(
            `Amount ₹${entered.toLocaleString("en-IN")} for booking ${b?.bookingNumber || id} exceeds its remaining balance of ₹${remaining.toLocaleString("en-IN")}. Please correct the amount.`,
          );
        }
      }
    }

    setSaving(true);
    try {
      const payload: any = {
        client: selectedClient,
        amount: Number(amount),
        date,
        method,
        transactionId,
        chequeNumber,
        notes,
      };

      if (useAdvanceForPayment && advanceAmountToUse > 0) {
        payload.useAdvance = true;
        payload.advanceAmount = Number(advanceAmountToUse);
      }

      if (multiSelectMode && selectedBookings.length > 0) {
        const allocationsPayload = selectedBookings.map((id) => ({
          booking: id,
          amount: Number(bookingRowAmounts[id] || 0),
        }));
        payload.allocations = allocationsPayload;
        payload.bookings = selectedBookings;

        payload.amount = Number(totalSelectedAmount);
      } else if (selectedBooking) {
        payload.booking = selectedBooking;
      }
      let res;
      if (editingPaymentId) {
        res = await paymentAPI.updatePayment(editingPaymentId, payload);
      } else {
        res = await paymentAPI.createPayment(payload);
      }

      const createdPayment = Array.isArray(res)
        ? res[0]
        : res && res.data
          ? res.data
          : res;

      if (selectedClient) {
        try {
          const res = await paymentAPI.getClientBookings(selectedClient);
          const list = Array.isArray(res)
            ? res
            : res && res.data
              ? res.data
              : [];
          setBookings(list);

          const advanceRes = await clientAPI.getClientAdvance(selectedClient);
          setClientAdvanceBalance(advanceRes.data?.advanceBalance || 0);

          setUseAdvanceForPayment(false);
          setAdvanceAmountToUse(0);
        } catch (e) {
          console.error("Failed to refresh bookings after payment", e);
        }
      }

      if (selectedBooking && !multiSelectMode) {
        try {
          const res2 = await paymentAPI.getPayments({
            booking: selectedBooking,
            limit: 100,
          });
          const list2 = Array.isArray(res2)
            ? res2
            : res2 && res2.data
              ? res2.data
              : res2 || [];

          let finalList = list2 || [];
          if (createdPayment && createdPayment._id) {
            const exists = finalList.some(
              (p: any) => p._id === createdPayment._id,
            );
            if (!exists) finalList = [createdPayment, ...finalList];
          }
          setBookingPayments(finalList);
        } catch (e) {
          console.error("Failed to refresh booking payments after payment", e);
        }
      } else if (multiSelectMode) {
        setSelectedBookings([]);
        setBookingRowAmounts({});
        setAmount("");
      }

      await refreshAllPayments();

      window.dispatchEvent(new CustomEvent("payment:updated"));

      setSaving(false);
      if (onDone) onDone();
      addNotification({
        type: "success",
        title: editingPaymentId ? "Payment Updated" : "Payment Saved",
        message: editingPaymentId
          ? "Payment updated and booking balance refreshed."
          : "Payment recorded successfully.",
      });
      setEditingPaymentId(null);
      setOriginalBookingAmounts({});
      setShowModal(false);

      setSelectedClient(null);
      setSelectedBooking(null);
      setMultiSelectMode(false);
      setSelectedBookings([]);
      setAmount("");
      setMethod("cash");
      setTransactionId("");
      setChequeNumber("");
      setNotes("");
      setUseAdvanceForPayment(false);
      setAdvanceAmountToUse(0);
    } catch (err) {
      console.error(err);
      setSaving(false);
      setError("Failed to save payment");
    }
  };

  const handleEdit = (p: any) => {
    setEditingPaymentId(p._id);
    setSelectedClient(p.client?._id || p.client || selectedClient);

    if (
      (p.allocations &&
        Array.isArray(p.allocations) &&
        p.allocations.length > 0) ||
      (p.bookings && Array.isArray(p.bookings) && p.bookings.length > 0)
    ) {
      setMultiSelectMode(true);

      const allocs =
        Array.isArray(p.allocations) && p.allocations.length > 0
          ? p.allocations
          : [];

      // Allocations returned from the API are populated (booking is an object).
      // Extract the string ID regardless of whether it's a plain ID or a populated object.
      const extractId = (ref: any): string => {
        if (!ref) return "";
        if (typeof ref === "string") return ref;
        if (typeof ref === "object" && ref._id) return String(ref._id);
        return String(ref);
      };

      const idsFromBookings = Array.isArray(p.bookings)
        ? p.bookings.map((b: any) =>
            typeof b === "string" ? b : extractId(b.booking || b),
          )
        : [];
      const ids =
        allocs.length > 0
          ? allocs.map((a: any) => extractId(a.booking))
          : idsFromBookings;
      setSelectedBookings(ids.filter(Boolean));

      const map: Record<string, number> = {};
      if (allocs.length > 0) {
        allocs.forEach((a: any) => {
          const bid = extractId(a.booking);
          // Use the originally recorded amount, not just the portion that was
          // applied to the booking's remaining balance — when a booking was
          // already fully paid, the whole allocation goes to advance and
          // appliedAmount is legitimately 0, which must not be mistaken for
          // "nothing was recorded here" (that broke both the displayed row
          // amount and the remaining-balance validation on edit).
          if (bid) map[bid] = Number(a.amount ?? a.appliedAmount ?? 0);
        });
      } else if (Array.isArray(p.bookings)) {
        p.bookings.forEach((b: any) => {
          const bid = extractId(b.booking || b);
          if (bid) map[bid] = Number(b.amount || 0);
        });
      }
      setBookingRowAmounts(map);
      setSelectedBooking(null);
      setOriginalBookingAmounts(map);
    } else {
      setMultiSelectMode(false);
      const bookingId = p.booking?._id || p.booking || null;
      setSelectedBooking(bookingId);
      setSelectedBookings([]);
      setBookingRowAmounts({});
      setOriginalBookingAmounts(
        bookingId ? { [bookingId]: Number(p.amount || 0) } : {},
      );
    }

    setDate(
      p.date
        ? new Date(p.date).toISOString().slice(0, 10)
        : new Date().toISOString().slice(0, 10),
    );
    setAmount(p.amount || "");
    setMethod(p.method || "cash");
    setTransactionId(p.transactionId || p.reference || "");
    setChequeNumber(p.chequeNumber || "");
    setNotes(p.notes || "");

    setShowModal(true);

    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const refreshAllPayments = async () => {
    try {
      const res = await paymentAPI.getPayments({ limit: 1000 });
      const list = Array.isArray(res)
        ? res
        : res && res.data
          ? res.data
          : res || [];
      setAllPayments(list);
    } catch (err) {
      console.error("Failed to refresh all payments", err);
    }
  };

  const handleDelete = (p: any) => {
    if (!p || !p._id) return;
    setDeleteConfirmPayment(p);
  };

  const confirmDelete = async () => {
    const p = deleteConfirmPayment;
    if (!p) return;
    setDeleting(true);
    try {
      await paymentAPI.deletePayment(p._id);

      if (selectedBooking) {
        const res2 = await paymentAPI.getPayments({
          booking: selectedBooking,
          limit: 100,
        });
        const list2 = Array.isArray(res2) ? res2 : (res2?.data ?? []);
        setBookingPayments(list2);
      }

      if (selectedClient) {
        const resb = await paymentAPI.getClientBookings(selectedClient);
        const listb = Array.isArray(resb) ? resb : (resb?.data ?? []);
        setBookings(listb);
      }

      await refreshAllPayments();
      window.dispatchEvent(new CustomEvent("payment:updated"));

      addNotification({
        type: "success",
        title: "Payment Deleted",
        message: "Payment deleted and booking balance updated.",
      });
    } catch (e) {
      console.error("Failed to delete payment", e);
      addNotification({
        type: "error",
        title: "Error",
        message: "Failed to delete payment.",
      });
    } finally {
      setDeleting(false);
      setDeleteConfirmPayment(null);
    }
  };

  return (
    <>
      <div className="page-animate w-full">
        <div className="mx-auto space-y-6">
          <div className="flex flex-col md:flex-row justify-between">
            <h2 className="text-2xl font-bold text-gray-900">Payments</h2>
            {user?.role !== "client" && (
              <button
                onClick={() => setShowModal(true)}
                className="flex items-center gap-2 px-6 py-3 mt-4 bg-primary-500 text-white rounded-lg hover:bg-primary-600 transition-colors duration-200 shadow-lg"
              >
                <Plus className="w-5 h-5" />
                <span className="font-semibold">Record Payment</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <StatCard
              title="Total Received"
              value={`₹${totalReceived.toLocaleString("en-IN")}`}
              icon={ReceiptIndianRupee}
              color={"bg-primary"}
            />

            <StatCard
              title="This Month"
              value={`₹${thisMonthReceived.toLocaleString("en-IN")}`}
              icon={Calendar}
              color={"bg-secondary"}
            />

            <StatCard
              title="Today"
              value={`₹${todayReceived.toLocaleString("en-IN")}`}
              icon={Clock}
              color={"bg-primary"}
            />

            <StatCard
              title="Total Advance"
              value={`₹${totalAdvance.toLocaleString("en-IN")}`}
              icon={AlertCircle}
              color={"bg-secondary"}
            />
          </div>

          {}
          <div className="mx-auto mt-6 space-y-8">
            {}
            <div className="bg-white rounded-xl shadow-lg border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl font-bold text-gray-800">
                  {user?.role === "client"
                    ? "Payments Given (Receipts)"
                    : "All Payment History & Bills"}
                </h3>
                <div className="text-sm text-gray-500 font-medium bg-gray-50 px-3 py-1 rounded-full border border-gray-100">
                  {filteredPayments.length}
                  {allPayments.length !== filteredPayments.length
                    ? ` of ${allPayments.length}`
                    : ""}{" "}
                  records | ₹
                  {filteredPayments
                    .reduce((sum, p) => sum + Number(p.amount || 0), 0)
                    .toLocaleString("en-IN")}
                </div>
              </div>

              {/* Filter bar */}
              <div className="bg-gray-50 rounded-xl p-3 mb-4 border border-gray-100">
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                    <input
                      type="text"
                      placeholder="Search client, booking, ref..."
                      value={filterSearch}
                      onChange={(e) => setFilterSearch(e.target.value)}
                      className="w-full pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                  <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                    <div className="hidden sm:flex items-center p-2 bg-white rounded-lg border border-gray-100">
                      <Filter className="w-4 h-4 text-gray-500" />
                    </div>

                    {/* Method filter */}
                    <div className="relative min-w-[130px]">
                      <button
                        type="button"
                        onClick={() => {
                          setIsFilterMethodOpen(!isFilterMethodOpen);
                          setIsFilterClientOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 bg-white border ${isFilterMethodOpen ? "border-primary ring-2 ring-primary/20" : "border-gray-200"} rounded-xl text-sm font-medium text-gray-700 shadow-sm hover:border-gray-300`}
                      >
                        <span className="truncate">
                          {filterMethod === "all"
                            ? "All Methods"
                            : filterMethod.replace("_", " ").toUpperCase()}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-gray-400 transition-transform ${isFilterMethodOpen ? "rotate-180" : ""}`}
                        />
                      </button>
                      {isFilterMethodOpen && (
                        <>
                          <div
                            className="fixed inset-0 z-[60]"
                            onClick={() => setIsFilterMethodOpen(false)}
                          />
                          <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1">
                            {[
                              "all",
                              "cash",
                              "upi",
                              "bank_transfer",
                              "cheque",
                              "advance",
                            ].map((m) => (
                              <button
                                key={m}
                                onClick={() => {
                                  setFilterMethod(m);
                                  setIsFilterMethodOpen(false);
                                }}
                                className={`w-full text-left px-4 py-2 text-sm transition-colors ${filterMethod === m ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                              >
                                {m === "all"
                                  ? "All Methods"
                                  : m.replace("_", " ").toUpperCase()}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>

                    {/* Client filter */}
                    {user?.role !== "client" && (
                      <div className="relative min-w-[140px]">
                        <button
                          type="button"
                          onClick={() => {
                            setIsFilterClientOpen(!isFilterClientOpen);
                            setIsFilterMethodOpen(false);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 bg-white border ${isFilterClientOpen ? "border-primary ring-2 ring-primary/20" : "border-gray-200"} rounded-xl text-sm font-medium text-gray-700 shadow-sm hover:border-gray-300`}
                        >
                          <span className="truncate">
                            {filterClient === "all"
                              ? "All Clients"
                              : clients.find((c) => c._id === filterClient)
                                  ?.name || "All Clients"}
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 text-gray-400 transition-transform ${isFilterClientOpen ? "rotate-180" : ""}`}
                          />
                        </button>
                        {isFilterClientOpen && (
                          <>
                            <div
                              className="fixed inset-0 z-[60]"
                              onClick={() => setIsFilterClientOpen(false)}
                            />
                            <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 max-h-60 overflow-y-auto">
                              <button
                                onClick={() => {
                                  setFilterClient("all");
                                  setIsFilterClientOpen(false);
                                }}
                                className={`w-full text-left px-4 py-2 text-sm transition-colors ${filterClient === "all" ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                              >
                                All Clients
                              </button>
                              {clients.map((c) => (
                                <button
                                  key={c._id}
                                  onClick={() => {
                                    setFilterClient(c._id);
                                    setIsFilterClientOpen(false);
                                  }}
                                  className={`w-full text-left px-4 py-2 text-sm transition-colors ${filterClient === c._id ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                                >
                                  {c.name}
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                      </div>
                    )}

                    {/* Date range */}
                    <input
                      type="date"
                      value={filterDateFrom}
                      onChange={(e) => setFilterDateFrom(e.target.value)}
                      className="px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white shadow-sm focus:ring-2 focus:ring-primary/20 focus:border-primary"
                    />
                    <span className="text-gray-400 text-sm hidden sm:inline">
                      –
                    </span>
                    <input
                      type="date"
                      value={filterDateTo}
                      onChange={(e) => setFilterDateTo(e.target.value)}
                      className="px-3 py-2 text-sm border border-gray-200 rounded-xl bg-white shadow-sm focus:ring-2 focus:ring-primary/20 focus:border-primary"
                    />

                    {/* Clear */}
                    {(filterSearch ||
                      filterMethod !== "all" ||
                      filterClient !== "all" ||
                      filterDateFrom ||
                      filterDateTo) && (
                      <button
                        onClick={() => {
                          setFilterSearch("");
                          setFilterMethod("all");
                          setFilterClient("all");
                          setFilterDateFrom("");
                          setFilterDateTo("");
                        }}
                        className="flex items-center gap-1 px-3 py-2 text-sm text-red-600 bg-red-50 rounded-xl hover:bg-red-100 transition whitespace-nowrap"
                      >
                        <X className="w-3 h-3" /> Clear
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {allPaymentsLoading ? (
                <div className="text-sm text-gray-500 py-12 text-center">
                  <div className="animate-spin rounded-full h-10 w-10 border-3 border-emerald-500 border-t-transparent mx-auto mb-3" />
                  Loading payment history...
                </div>
              ) : allPayments && allPayments.length ? (
                filteredPayments.length === 0 ? (
                  <div className="text-center py-12 text-gray-400">
                    <Search className="w-10 h-10 mx-auto mb-3 opacity-30" />
                    <p className="font-medium">No payments match the filters</p>
                    <button
                      onClick={() => {
                        setFilterSearch("");
                        setFilterMethod("all");
                        setFilterClient("all");
                        setFilterDateFrom("");
                        setFilterDateTo("");
                      }}
                      className="mt-3 text-sm text-primary underline"
                    >
                      Clear filters
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-gray-100">
                    <table className="w-full text-sm table-auto border-collapse">
                      <thead>
                        <tr className="text-left text-gray-700 bg-gray-50/80 backdrop-blur-sm sticky top-0">
                          <th className="px-4 py-4 font-bold border-b border-gray-200">
                            Date
                          </th>
                          <th className="px-4 py-4 font-bold border-b border-gray-200">
                            Amount (₹)
                          </th>
                          <th className="px-4 py-4 font-bold border-b border-gray-200">
                            Method
                          </th>
                          {user?.role !== "client" && (
                            <th className="px-4 py-4 font-bold border-b border-gray-200">
                              Client
                            </th>
                          )}
                          <th className="px-4 py-4 font-bold border-b border-gray-200">
                            Booking
                          </th>
                          <th className="px-4 py-4 font-bold border-b border-gray-200">
                            Advance Credit
                          </th>
                          <th className="px-4 py-4 font-bold border-b border-gray-200">
                            Notes
                          </th>
                          <th className="px-4 py-4 font-bold border-b border-gray-200">
                            Action
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 bg-white">
                        {filteredPayments.map((p: any) => {
                          const advanceCredit = Number(p.advanceCredit || 0);

                          return (
                            <tr
                              key={p._id}
                              className="hover:bg-gray-50/80 transition-all duration-150"
                            >
                              <td className="px-4 py-4 text-gray-600 font-medium">
                                {new Date(
                                  p.date || p.createdAt,
                                ).toLocaleDateString("en-IN")}
                              </td>
                              <td className="px-4 py-4 font-bold text-gray-900">
                                ₹{Number(p.amount).toLocaleString("en-IN")}
                              </td>
                              <td className="px-4 py-4">
                                <span className="inline-flex items-center px-2.5 py-1 bg-indigo-50 text-indigo-700 rounded-md text-xs font-bold ring-1 ring-inset ring-indigo-700/10">
                                  {String(p.method).toUpperCase()}
                                </span>
                                {(p.method === "upi" ||
                                  p.method === "bank_transfer") &&
                                  (p.transactionId || p.reference) && (
                                    <span className="block text-[10px] text-gray-400 mt-1.5 font-medium truncate max-w-[120px]">
                                      Ref: {p.transactionId || p.reference}
                                    </span>
                                  )}
                                {p.method === "cheque" && p.chequeNumber && (
                                  <span className="block text-[10px] text-gray-400 mt-1.5 font-medium">
                                    Chq: {p.chequeNumber}
                                  </span>
                                )}
                              </td>
                              {user?.role !== "client" && (
                                <td className="px-4 py-4 text-gray-600 font-medium">
                                  {(p.client &&
                                    (p.client.name || p.client.displayName)) ||
                                    clients.find((c) => c._id === p.client)
                                      ?.name ||
                                    "—"}
                                </td>
                              )}
                              <td className="px-4 py-4">
                                {p.bookings &&
                                Array.isArray(p.bookings) &&
                                p.bookings.length > 1 ? (
                                  <span className="text-xs bg-purple-50 text-purple-700 px-3 py-1 rounded-full font-bold ring-1 ring-inset ring-purple-700/10">
                                    Multi ({p.bookings.length})
                                  </span>
                                ) : (
                                  <span className="text-gray-600 font-medium">
                                    {(p.booking &&
                                      (p.booking.bookingNumber ||
                                        p.booking.title)) ||
                                      bookings.find((b) => b._id === p.booking)
                                        ?.bookingNumber ||
                                      (p.bookings &&
                                        p.bookings[0] &&
                                        (p.bookings[0].bookingNumber ||
                                          p.bookings[0].title)) ||
                                      "—"}
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-4">
                                {advanceCredit > 0 ? (
                                  <span className="inline-flex items-center px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-md text-xs font-bold ring-1 ring-inset ring-emerald-700/10">
                                    +₹{advanceCredit.toLocaleString("en-IN")}
                                  </span>
                                ) : (
                                  <span className="text-gray-300">—</span>
                                )}
                              </td>
                              <td className="px-4 py-4">
                                <span className="text-xs text-gray-500 font-medium italic truncate max-w-[150px] block">
                                  {p.notes || "No notes"}
                                </span>
                              </td>
                              <td className="px-4 py-4">
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handlePreviewReceipt(p)}
                                    className="p-2 bg-sky-50 text-sky-700 rounded-lg translate hover:bg-sky-100"
                                    title="Preview Receipt"
                                  >
                                    <Eye className="w-4.5 h-4.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDownloadReceipt(p)}
                                    className="p-2 bg-primary-50 text-primary-600 rounded-lg translate hover:bg-primary-100"
                                    title="Download Receipt"
                                  >
                                    <Download className="w-4.5 h-4.5" />
                                  </button>
                                  {/* WhatsApp payment confirmation */}
                                  {user?.role !== "client" &&
                                    (() => {
                                      const clientObj =
                                        typeof p.client === "object"
                                          ? p.client
                                          : clients.find(
                                              (c: any) =>
                                                c._id ===
                                                (p.client?._id || p.client),
                                            );
                                      const phone =
                                        clientObj?.whatsapp ||
                                        clientObj?.phone ||
                                        "";
                                      const dateStr = p.date
                                        ? new Date(p.date).toLocaleDateString(
                                            "en-IN",
                                            {
                                              day: "2-digit",
                                              month: "short",
                                              year: "numeric",
                                            },
                                          )
                                        : new Date().toLocaleDateString(
                                            "en-IN",
                                          );
                                      return phone ? (
                                        <WhatsAppButton
                                          entityType="payment"
                                          entityId={p._id}
                                          templateName="payment_confirmation"
                                          templateDisplayName="Payment Confirmation"
                                          recipientPhone={phone}
                                          recipientName={clientObj?.name || ""}
                                          recipientType="client"
                                          size="sm"
                                          label=""
                                          variablePreview={[
                                            {
                                              label: "Client",
                                              value: clientObj?.name || "",
                                            },
                                            {
                                              label: "Receipt No.",
                                              value: p.receiptNumber || "",
                                            },
                                            {
                                              label: "Paid Amount",
                                              value: `₹${p.amount || 0}`,
                                            },
                                            {
                                              label: "Remaining",
                                              value: `₹${p.remainingAmount ?? p.booking?.pricing?.remainingAmount ?? 0}`,
                                            },
                                            { label: "Date", value: dateStr },
                                          ]}
                                          sendFn={async () => {
                                            const publicUrl =
                                              await getReceiptPublicUrl(p);
                                            const bytes =
                                              await buildReceivePaymentPdfBytes(
                                                p,
                                                {
                                                  qrPublicUrl: publicUrl,
                                                  qrPositionMm:
                                                    DEFAULT_RECEIPT_QR_POSITION_MM,
                                                },
                                              );
                                            const pdfBlob = new Blob(
                                              [bytes.buffer as ArrayBuffer],
                                              { type: "application/pdf" },
                                            );
                                            return whatsappAPI.sendWithPdf({
                                              pdfBlob,
                                              filename: `Receipt_${p.receiptNumber || p._id}.pdf`,
                                              to:
                                                clientObj?.whatsapp ||
                                                clientObj?.phone ||
                                                "",
                                              recipientName:
                                                clientObj?.name || "",
                                              recipientType: "client",
                                              entityType: "payment",
                                              entityId: p._id,
                                              templateName:
                                                "payment_confirmation",
                                              // payment_confirmation: clientName, receiptNo, invoiceNo, paid, remaining, method, txnId, date
                                              bodyParams: [
                                                clientObj?.name || "",
                                                p.receiptNumber || "",
                                                (p.booking as any)
                                                  ?.bookingNumber ||
                                                  (p.bookings as any)?.[0]
                                                    ?.bookingNumber ||
                                                  "-",
                                                `₹${(p.amount || 0).toLocaleString("en-IN")}`,
                                                `₹${(p.remainingAmount ?? (p.booking as any)?.pricing?.remainingAmount ?? 0).toLocaleString("en-IN")}`,
                                                (p.method || "cash")
                                                  .replace(/_/g, " ")
                                                  .replace(
                                                    /\b\w/g,
                                                    (c: string) =>
                                                      c.toUpperCase(),
                                                  ),
                                                p.transactionId ||
                                                  p.chequeNumber ||
                                                  p.reference ||
                                                  "-",
                                                dateStr,
                                              ],
                                            });
                                          }}
                                        />
                                      ) : null;
                                    })()}
                                  {user?.role !== "client" && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => handleEdit(p)}
                                        className="p-2 bg-amber-50 text-amber-600 rounded-lg hover:bg-amber-100"
                                        title="Edit Payment"
                                      >
                                        <Pencil className="w-4.5 h-4.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDelete(p)}
                                        className="p-2 bg-rose-50 text-rose-600 rounded-lg hover:bg-rose-100"
                                        title="Delete Payment"
                                      >
                                        <Trash className="w-4.5 h-4.5" />
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )
              ) : (
                <div className="text-center py-16 bg-gray-50/50 rounded-lg border-2 border-dashed border-gray-200">
                  <ReceiptIndianRupee className="h-14 w-14 text-gray-300 mx-auto mb-4" />
                  <div className="text-base font-bold text-gray-500">
                    No payments record found
                  </div>
                </div>
              )}
            </div>

            {}
            {(user?.role === "client" || selectedClient) && (
              <div className="bg-white rounded-xl shadow-lg border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-xl font-bold text-gray-800">
                    {user?.role === "client"
                      ? "Payments Received (from Daily Expenses)"
                      : "Payments Made to Client (from Daily Expenses)"}
                  </h3>
                  <div className="text-sm text-gray-500 font-medium bg-gray-50 px-3 py-1 rounded-full border border-gray-100">
                    Total Records: {dailyExpenses.length} | Total Amount: ₹
                    {dailyExpenses
                      .reduce((sum, d) => sum + Number(d.amount || 0), 0)
                      .toLocaleString("en-IN")}
                  </div>
                </div>
                {dailyExpensesLoading ? (
                  <div className="text-sm text-gray-500 py-12 text-center">
                    <div className="animate-spin rounded-full h-10 w-10 border-3 border-secondary-500 border-t-transparent mx-auto mb-3" />
                    Loading expenses...
                  </div>
                ) : dailyExpenses && dailyExpenses.length ? (
                  <div className="overflow-x-auto rounded-lg border border-gray-100">
                    <table className="w-full text-sm table-auto border-collapse">
                      <thead>
                        <tr className="text-left text-gray-700 bg-gray-50/80 backdrop-blur-sm sticky top-0">
                          <th className="px-4 py-4 font-bold border-b border-gray-200">
                            Date
                          </th>
                          <th className="px-4 py-4 font-bold border-b border-gray-200">
                            Amount (₹)
                          </th>
                          <th className="px-4 py-4 font-bold border-b border-gray-200">
                            Payment Method
                          </th>
                          <th className="px-4 py-4 font-bold border-b border-gray-200">
                            Purpose
                          </th>
                          <th className="px-4 py-4 font-bold border-b border-gray-200">
                            Notes
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 bg-white">
                        {dailyExpenses.map((d: any) => (
                          <tr
                            key={d._id}
                            className="hover:bg-gray-50/80 transition-all duration-150"
                          >
                            <td className="px-4 py-4 text-gray-600 font-medium">
                              {new Date(
                                d.date || d.createdAt,
                              ).toLocaleDateString("en-IN")}
                            </td>
                            <td className="px-4 py-4 font-bold text-gray-900 text-lg">
                              ₹{Number(d.amount).toLocaleString("en-IN")}
                            </td>
                            <td className="px-4 py-4">
                              <span className="inline-flex items-center px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-md text-xs font-bold ring-1 ring-inset ring-emerald-700/10">
                                {String(
                                  d.paymentMethod || "cash",
                                ).toUpperCase()}
                              </span>
                              {(d.paymentMethod === "upi" ||
                                d.paymentMethod === "bank_transfer") &&
                                d.transactionId && (
                                  <span className="block text-[10px] text-gray-400 mt-1.5 font-medium">
                                    Ref: {d.transactionId}
                                  </span>
                                )}
                              {d.paymentMethod === "cheque" &&
                                d.chequeNumber && (
                                  <span className="block text-[10px] text-gray-400 mt-1.5 font-medium">
                                    Chq: {d.chequeNumber}
                                  </span>
                                )}
                            </td>
                            <td className="px-4 py-4 text-gray-600 font-semibold">
                              {d.purpose || "—"}
                            </td>
                            <td className="px-4 py-4">
                              <span className="text-xs text-gray-500 font-medium italic truncate max-w-[200px] block">
                                {d.notes || "No notes"}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="text-center py-16 bg-gray-50/50 rounded-lg border-2 border-dashed border-gray-200">
                    <ReceiptIndianRupee className="h-14 w-14 text-gray-300 mx-auto mb-4" />
                    <div className="text-base font-bold text-gray-500">
                      No received payments recorded
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {}
      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
          <div className="bg-white shadow-2xl shadow-black/50 rounded-xl w-full max-w-8xl max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex justify-between items-center">
              <h3 className="text-xl font-bold text-gray-900">
                {editingPaymentId ? "Edit Payment" : "Record New Payment"}
              </h3>
              <button
                onClick={() => {
                  setShowModal(false);
                  setEditingPaymentId(null);
                  setOriginalBookingAmounts({});
                }}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-6">
              <form className="space-y-6">
                {error && (
                  <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-center gap-2">
                    <AlertCircle className="w-5 h-5 flex-shrink-0" />
                    <span>{error}</span>
                  </div>
                )}
                {}
                <div className="pb-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                    Payment Details
                  </h3>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-2">
                        Date
                      </label>
                      <DateInputDDMMYYYY
                        value={date}
                        onChange={(v) => setDate(v)}
                        className="w-full"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-2">
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          className="h-4 w-4 inline mr-2 text-gray-500"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z"
                          />
                        </svg>
                        Payment Method
                      </label>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() =>
                            setIsMethodDropdownOpen(!isMethodDropdownOpen)
                          }
                          className={`w-full flex items-center justify-between px-4 py-3 bg-white border ${
                            isMethodDropdownOpen
                              ? "border-emerald-500 ring-2 ring-emerald-500/20"
                              : "border-gray-300"
                          } rounded-lg transition-all outline-none text-base text-gray-700 shadow-sm hover:border-emerald-400`}
                        >
                          <span className="truncate capitalize">
                            {(() => {
                              switch (method) {
                                case "cash":
                                  return "💵 Cash";
                                case "card":
                                  return "💳 Card";
                                case "upi":
                                  return "📱 UPI";
                                case "bank_transfer":
                                  return "🏦 Bank Transfer";
                                case "cheque":
                                  return "📝 Cheque";
                                case "other":
                                  return "🔄 Other";
                                default:
                                  return method;
                              }
                            })()}
                          </span>
                          <ChevronDown
                            className={`w-5 h-5 text-gray-400 transition-transform duration-200 ${
                              isMethodDropdownOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                        {isMethodDropdownOpen && (
                          <>
                            <div
                              className="fixed inset-0 z-[60]"
                              onClick={() => setIsMethodDropdownOpen(false)}
                            />
                            <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200">
                              {[
                                { id: "cash", label: "💵 Cash" },
                                { id: "card", label: "💳 Card" },
                                { id: "upi", label: "📱 UPI" },
                                {
                                  id: "bank_transfer",
                                  label: "🏦 Bank Transfer",
                                },
                                { id: "cheque", label: "📝 Cheque" },
                                { id: "other", label: "🔄 Other" },
                              ].map((opt) => (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => {
                                    setMethod(opt.id);
                                    setError(null);
                                    setIsMethodDropdownOpen(false);
                                  }}
                                  className={`w-full text-left px-4 py-3 text-base transition-colors ${
                                    method === opt.id
                                      ? "bg-emerald-50 text-emerald-700 font-bold"
                                      : "text-gray-700 hover:bg-emerald-50/50"
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    {}
                    {method === "upi" && (
                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-2">
                          Transaction ID <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={transactionId}
                          onChange={(e) => setTransactionId(e.target.value)}
                          placeholder="Enter UPI Transaction ID"
                          className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all duration-200"
                        />
                      </div>
                    )}

                    {method === "bank_transfer" && (
                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-2">
                          Transaction ID / Ref{" "}
                          <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={transactionId}
                          onChange={(e) => setTransactionId(e.target.value)}
                          placeholder="Enter Transaction ID or Reference"
                          className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all duration-200"
                        />
                      </div>
                    )}

                    {method === "cheque" && (
                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-2">
                          Cheque Number <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={chequeNumber}
                          onChange={(e) => setChequeNumber(e.target.value)}
                          placeholder="Enter Cheque Number"
                          className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all duration-200"
                        />
                      </div>
                    )}
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-2">
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          className="h-4 w-4 inline mr-2 text-gray-500"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                          />
                        </svg>
                        Client
                      </label>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() =>
                            setIsClientDropdownOpen(!isClientDropdownOpen)
                          }
                          className={`w-full flex items-center justify-between px-4 py-3 bg-white border ${
                            isClientDropdownOpen
                              ? "border-emerald-500 ring-2 ring-emerald-500/20"
                              : "border-gray-300"
                          } rounded-lg transition-all outline-none text-base text-gray-700 shadow-sm hover:border-emerald-400 pl-10`}
                        >
                          <span className="truncate">
                            {selectedClient
                              ? clients.find((c) => c._id === selectedClient)
                                  ?.name ||
                                clients.find((c) => c._id === selectedClient)
                                  ?.displayName ||
                                clients.find((c) => c._id === selectedClient)
                                  ?.email ||
                                selectedClient
                              : "Select a client..."}
                          </span>
                          <ChevronDown
                            className={`w-5 h-5 text-gray-400 transition-transform duration-200 ${
                              isClientDropdownOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                        {isClientDropdownOpen && (
                          <>
                            <div
                              className="fixed inset-0 z-[60]"
                              onClick={() => setIsClientDropdownOpen(false)}
                            />
                            <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 max-h-60 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-200">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedClient(null);
                                  setIsClientDropdownOpen(false);
                                }}
                                className="w-full text-left px-4 py-3 text-base text-gray-500 hover:bg-gray-50 border-b border-gray-50 italic"
                              >
                                Select a client...
                              </button>
                              {[...clients]
                                .sort((a, b) => {
                                  const nameA = (
                                    a.name ||
                                    a.displayName ||
                                    a.email ||
                                    ""
                                  ).toLowerCase();
                                  const nameB = (
                                    b.name ||
                                    b.displayName ||
                                    b.email ||
                                    ""
                                  ).toLowerCase();
                                  return nameA.localeCompare(nameB);
                                })
                                .map((c) => (
                                  <button
                                    key={c._id}
                                    type="button"
                                    onClick={() => {
                                      setSelectedClient(c._id);
                                      setIsClientDropdownOpen(false);
                                    }}
                                    className={`w-full text-left px-4 py-3 text-base transition-colors border-b border-gray-50 last:border-0 ${
                                      selectedClient === c._id
                                        ? "bg-emerald-50 text-emerald-700 font-bold"
                                        : "text-gray-700 hover:bg-emerald-50/50"
                                    }`}
                                  >
                                    {c.name ||
                                      c.displayName ||
                                      c.email ||
                                      c._id}
                                  </button>
                                ))}
                            </div>
                          </>
                        )}
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          className="h-5 w-5 text-gray-400 absolute left-3 top-1/2 transform -translate-y-1/2"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                          />
                        </svg>
                        {clientsLoading && (
                          <div className="absolute right-3 top-1/2 transform -translate-y-1/2">
                            <div className="animate-spin rounded-full h-5 w-5 border-2 border-emerald-500 border-t-transparent" />
                          </div>
                        )}
                      </div>
                      {selectedClient && clientAdvanceBalance > 0 && (
                        <div className="mt-3 p-3 bg-green-50 border border-green-200 rounded-lg">
                          <div className="flex items-center gap-2 text-green-700">
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              className="h-5 w-5"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                              />
                            </svg>
                            <div>
                              <div className="text-sm font-semibold">
                                Advance Balance
                              </div>
                              <div className="text-lg font-bold">
                                ₹{clientAdvanceBalance.toLocaleString("en-IN")}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="relative mt-5">
                    <div className="flex items-center justify-between mb-2">
                      <div className="text-sm text-gray-700">
                        Select Booking
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="text-xs text-gray-500">
                          Multi-select
                        </label>
                        <input
                          type="checkbox"
                          checked={multiSelectMode}
                          onChange={(e) => {
                            const on = e.target.checked;

                            if (on) setSelectedBooking(null);
                            setMultiSelectMode(on);
                            if (!on) setSelectedBookings([]);
                          }}
                        />
                      </div>
                    </div>

                    {!multiSelectMode ? (
                      <>
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() =>
                              !!selectedClient &&
                              setIsBookingDropdownOpen(!isBookingDropdownOpen)
                            }
                            disabled={!selectedClient}
                            className={`w-full flex items-center justify-between px-4 py-3 bg-white border ${
                              isBookingDropdownOpen
                                ? "border-emerald-500 ring-2 ring-emerald-500/20"
                                : "border-gray-300"
                            } rounded-lg transition-all outline-none text-base text-gray-700 shadow-sm pl-10 ${
                              !selectedClient
                                ? "bg-gray-100 cursor-not-allowed text-gray-500"
                                : "hover:border-emerald-400"
                            }`}
                          >
                            <span className="truncate block w-full text-left">
                              {selectedBooking
                                ? (() => {
                                    const b = bookings.find(
                                      (b) => b._id === selectedBooking,
                                    );
                                    if (!b) return selectedBooking;
                                    const title =
                                      b.serviceName ||
                                      b.title ||
                                      b.bookingNumber ||
                                      b._id;
                                    const amt =
                                      b.amount ||
                                      b.pricing?.finalAmount ||
                                      b.pricing?.totalAmount;
                                    const remainingAmt =
                                      getEffectiveRemaining(b);
                                    const dateLabel = b.functionDetails?.date
                                      ? new Date(
                                          b.functionDetails.date,
                                        ).toLocaleDateString("en-GB")
                                      : "";
                                    return `${title}${
                                      dateLabel ? ` • ${dateLabel}` : ""
                                    }${
                                      amt
                                        ? ` • ₹${Number(amt).toLocaleString(
                                            "en-IN",
                                          )}`
                                        : ""
                                    }${
                                      remainingAmt > 0
                                        ? ` (Balance: ₹${Number(
                                            remainingAmt,
                                          ).toLocaleString("en-IN")})`
                                        : ""
                                    }`;
                                  })()
                                : "-- No specific booking (Advance Payment) --"}
                            </span>
                            <ChevronDown
                              className={`w-5 h-5 text-gray-400 transition-transform duration-200 absolute right-4 top-1/2 transform -translate-y-1/2 ${
                                isBookingDropdownOpen ? "rotate-180" : ""
                              }`}
                            />
                          </button>
                          {isBookingDropdownOpen && selectedClient && (
                            <>
                              <div
                                className="fixed inset-0 z-[60]"
                                onClick={() => setIsBookingDropdownOpen(false)}
                              />
                              <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 max-h-60 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-200">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedBooking(null);
                                    setIsBookingDropdownOpen(false);
                                  }}
                                  className="w-full text-left px-4 py-3 text-sm text-gray-600 hover:bg-emerald-50 border-b border-gray-50"
                                >
                                  -- No specific booking (Advance Payment) --
                                </button>
                                {bookings
                                  .filter((b) => getEffectiveRemaining(b) > 0)
                                  .map((b) => {
                                    const title =
                                      b.serviceName ||
                                      b.title ||
                                      b.bookingNumber ||
                                      b._id;
                                    const amt =
                                      b.amount ||
                                      b.pricing?.finalAmount ||
                                      b.pricing?.totalAmount;
                                    const remainingAmt =
                                      getEffectiveRemaining(b);
                                    const dateLabel = b.functionDetails?.date
                                      ? new Date(
                                          b.functionDetails.date,
                                        ).toLocaleDateString("en-GB")
                                      : "";
                                    return (
                                      <button
                                        key={b._id}
                                        type="button"
                                        onClick={() => {
                                          setSelectedBooking(b._id);
                                          setIsBookingDropdownOpen(false);
                                        }}
                                        className={`w-full text-left px-4 py-3 text-sm transition-colors border-b border-gray-50 last:border-0 ${
                                          selectedBooking === b._id
                                            ? "bg-emerald-50 text-emerald-700 font-bold"
                                            : "text-gray-700 hover:bg-emerald-50/50"
                                        }`}
                                      >
                                        <div className="font-medium">
                                          {title}
                                          {dateLabel ? ` • ${dateLabel}` : ""}
                                        </div>
                                        <div className="text-xs mt-0.5 opacity-80">
                                          {amt
                                            ? `Total: ₹${Number(
                                                amt,
                                              ).toLocaleString("en-IN")}`
                                            : ""}
                                          {remainingAmt > 0
                                            ? ` • Balance: ₹${Number(
                                                remainingAmt,
                                              ).toLocaleString("en-IN")}`
                                            : ""}
                                        </div>
                                      </button>
                                    );
                                  })}
                              </div>
                            </>
                          )}
                        </div>
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          className="h-5 w-5 text-gray-400 absolute left-3 top-1/2 transform -translate-y-1/2"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
                          />
                        </svg>
                      </>
                    ) : (
                      <div className="bg-white border border-gray-200 rounded p-3 max-h-56 overflow-y-auto">
                        <table className="w-full text-sm table-auto">
                          <thead>
                            <tr className="text-left text-gray-600">
                              <th className="px-3 py-2">Select</th>
                              <th className="px-3 py-2">Booking</th>
                              <th className="px-3 py-2">Total (₹)</th>
                              <th className="px-3 py-2">Remaining (₹)</th>
                              <th className="px-3 py-2">Enter Amount (₹)</th>
                            </tr>
                          </thead>
                          <tbody>
                            {bookings
                              .filter((b) => getEffectiveRemaining(b) > 0)
                              .map((b) => {
                                const title =
                                  b.serviceName ||
                                  b.title ||
                                  b.bookingNumber ||
                                  b._id;
                                const totalAmt =
                                  b.amount ||
                                  b.pricing?.finalAmount ||
                                  b.pricing?.totalAmount ||
                                  0;
                                const remainingAmt =
                                  getEffectiveRemaining(b);
                                const checked = selectedBookings.includes(
                                  b._id,
                                );
                                const rowValue = bookingRowAmounts[b._id] || 0;
                                const overLimit =
                                  checked && rowValue > remainingAmt + 0.01;
                                return (
                                  <tr
                                    key={b._id}
                                    className={`border-gray-100 ${overLimit ? "bg-red-50" : ""}`}
                                  >
                                    <td className="px-3 py-2 align-middle">
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={(e) => {
                                          if (e.target.checked) {
                                            setSelectedBookings((s) => [
                                              ...s,
                                              b._id,
                                            ]);
                                            // Auto-fill with remaining so user doesn't enter wrong amount
                                            setBookingRowAmounts((prev) => ({
                                              ...prev,
                                              [b._id]: remainingAmt,
                                            }));
                                          } else {
                                            setSelectedBookings((s) =>
                                              s.filter((id) => id !== b._id),
                                            );
                                            setBookingRowAmounts((prev) => {
                                              const n = { ...prev };
                                              delete n[b._id];
                                              return n;
                                            });
                                          }
                                        }}
                                      />
                                    </td>
                                    <td className="px-3 py-2 align-middle">
                                      <div className="text-sm font-medium">
                                        {title}
                                      </div>
                                      <div className="text-xs text-gray-500">
                                        {b.functionDetails?.date
                                          ? new Date(
                                              b.functionDetails.date,
                                            ).toLocaleDateString("en-GB")
                                          : ""}
                                      </div>
                                    </td>
                                    <td className="px-3 py-2 align-middle">
                                      ₹
                                      {Number(totalAmt).toLocaleString("en-IN")}
                                    </td>
                                    <td className="px-3 py-2 align-middle">
                                      ₹
                                      {Number(remainingAmt).toLocaleString(
                                        "en-IN",
                                      )}
                                    </td>
                                    <td className="px-3 py-2 align-middle">
                                      <input
                                        type="text"
                                        min={0}
                                        value={
                                          selectedBookings.includes(b._id)
                                            ? rowValue
                                            : ""
                                        }
                                        onChange={(e) => {
                                          const val =
                                            e.target.value === ""
                                              ? 0
                                              : Number(e.target.value);
                                          setBookingRowAmounts((prev) => ({
                                            ...prev,
                                            [b._id]: val,
                                          }));

                                          if (!selectedBookings.includes(b._id))
                                            setSelectedBookings((s) => [
                                              ...s,
                                              b._id,
                                            ]);
                                        }}
                                        className={`w-32 px-2 py-1 border rounded ${overLimit ? "border-red-400 bg-red-50 text-red-700" : "border-gray-300"}`}
                                        placeholder="0"
                                      />
                                      {overLimit ? (
                                        <div className="text-xs text-red-600 mt-1 font-semibold">
                                          Exceeds balance ₹
                                          {Number(remainingAmt).toLocaleString(
                                            "en-IN",
                                          )}
                                          !
                                        </div>
                                      ) : (
                                        <div className="text-xs text-gray-400 mt-1">
                                          Balance: ₹
                                          {Number(
                                            remainingAmt - (rowValue || 0) || 0,
                                          ).toLocaleString("en-IN")}
                                        </div>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                          </tbody>
                        </table>
                        <div className="mt-3 flex items-center justify-between">
                          <div className="text-sm text-gray-600">
                            Selected bookings: {selectedBookings.length}
                          </div>
                          <div className="text-sm font-semibold">
                            Total Entered: ₹
                            {Number(totalSelectedAmount).toLocaleString(
                              "en-IN",
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                    {bookingsLoading && (
                      <div className="absolute right-3 top-1/2 transform -translate-y-1/2">
                        <div className="animate-spin rounded-full h-5 w-5 border-2 border-emerald-500 border-t-transparent" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1">
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                      Amount
                    </label>
                    <div className="relative">
                      <span className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-500 font-semibold text-lg">
                        ₹
                      </span>
                      <input
                        type="text"
                        value={amount as any}
                        onChange={(e) =>
                          setAmount(
                            e.target.value === "" ? "" : Number(e.target.value),
                          )
                        }
                        className="w-full pl-10 pr-4 py-4 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-colors duration-200 text-lg font-semibold"
                        placeholder="0.00"
                        disabled={multiSelectMode}
                      />
                    </div>
                    <p className="text-xs text-gray-500 mt-2">
                      {multiSelectMode
                        ? "Amount is auto-calculated from selected bookings above."
                        : "Enter the amount received in Indian Rupees"}
                    </p>
                  </div>
                  {!multiSelectMode &&
                    selectedBooking &&
                    clientAdvanceBalance > 0 &&
                    (() => {
                      const b = bookings.find(
                        (x: any) => x._id === selectedBooking,
                      );
                      const remainingAmt = b
                        ? getEffectiveRemaining(b)
                        : 0;

                      return (
                        <div className="mt-4 p-4 bg-purple-50 border border-purple-200 rounded-lg">
                          <div className="flex items-start gap-3">
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              className="h-6 w-6 text-purple-600 flex-shrink-0"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                              />
                            </svg>
                            <div className="flex-1">
                              <div className="flex items-center justify-between mb-3">
                                <div>
                                  <div className="font-semibold text-purple-900">
                                    Use Advance Balance
                                  </div>
                                  <div className="text-sm text-purple-700 mt-1">
                                    Available advance:{" "}
                                    <span className="font-bold">
                                      ₹
                                      {clientAdvanceBalance.toLocaleString(
                                        "en-IN",
                                      )}
                                    </span>
                                  </div>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={useAdvanceForPayment}
                                    onChange={(e) => {
                                      const checked = e.target.checked;
                                      setUseAdvanceForPayment(checked);
                                      if (checked) {
                                        const maxUse = Math.min(
                                          clientAdvanceBalance,
                                          remainingAmt,
                                        );
                                        setAdvanceAmountToUse(maxUse);
                                      } else {
                                        setAdvanceAmountToUse(0);
                                      }
                                    }}
                                    className="sr-only peer"
                                  />
                                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-purple-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-purple-600"></div>
                                </label>
                              </div>

                              {useAdvanceForPayment && (
                                <div className="mt-3">
                                  <label className="block text-sm font-medium text-purple-800 mb-2">
                                    Amount to use from advance:
                                  </label>
                                  <div className="relative">
                                    <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-purple-600 font-semibold">
                                      ₹
                                    </span>
                                    <input
                                      type="text"
                                      min={0}
                                      max={Math.min(
                                        clientAdvanceBalance,
                                        remainingAmt,
                                      )}
                                      value={advanceAmountToUse}
                                      onChange={(e) => {
                                        const val = Number(e.target.value);
                                        const maxUse = Math.min(
                                          clientAdvanceBalance,
                                          remainingAmt,
                                        );
                                        setAdvanceAmountToUse(
                                          Math.min(val, maxUse),
                                        );
                                      }}
                                      className="w-full pl-8 pr-4 py-2 border border-purple-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                                      placeholder="0"
                                    />
                                  </div>
                                  <div className="text-xs text-purple-700 mt-2">
                                    Max: ₹
                                    {Math.min(
                                      clientAdvanceBalance,
                                      remainingAmt,
                                    ).toLocaleString("en-IN")}
                                    {advanceAmountToUse > 0 && (
                                      <span className="ml-2">
                                        | New remaining: ₹
                                        {(
                                          remainingAmt - advanceAmountToUse
                                        ).toLocaleString("en-IN")}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                  {}
                  {!multiSelectMode &&
                    selectedBooking &&
                    amount &&
                    (() => {
                      const b = bookings.find((x) => x._id === selectedBooking);
                      const remainingAmt = b ? getEffectiveRemaining(b) : 0;
                      const excessAmount =
                        Number(amount) - Number(remainingAmt);

                      if (excessAmount > 0) {
                        return (
                          <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                            <div className="flex items-start gap-3">
                              <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className="h-6 w-6 text-blue-600 flex-shrink-0"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                                />
                              </svg>
                              <div className="flex-1">
                                <div className="font-semibold text-blue-900 mb-1">
                                  Advance Payment Detected
                                </div>
                                <div className="text-sm text-blue-800">
                                  Payment amount exceeds booking's remaining
                                  amount by{" "}
                                  <span className="font-bold">
                                    ₹{excessAmount.toLocaleString("en-IN")}
                                  </span>
                                </div>
                                <div className="text-xs text-blue-700 mt-2">
                                  ✓ The excess amount will be credited to the
                                  client's advance balance and can be used for
                                  future bookings.
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      }
                      return null;
                    })()}

                  {}
                  <div className="mt-4">
                    {selectedBooking &&
                      (() => {
                        const b = bookings.find(
                          (x: any) => x._id === selectedBooking,
                        );
                        const remaining = b
                          ? getEffectiveRemaining(b)
                          : (b?.pricing?.totalAmount ?? null);
                        return (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                            <div className="flex items-center gap-3">
                              <div className="text-sm text-gray-600">
                                Remaining Amount:
                              </div>
                              <div className="px-3 py-1 bg-yellow-50 text-yellow-800 rounded font-semibold">
                                {remaining != null
                                  ? `₹${Number(remaining).toLocaleString("en-IN")}`
                                  : "—"}
                              </div>
                              <div className="text-xs text-gray-500">
                                (updates when payments are recorded)
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    <textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-colors duration-200"
                      rows={4}
                      placeholder="Add any additional information about this payment..."
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-6 border-t border-gray-200">
                  <button
                    type="button"
                    onClick={() => {
                      setShowModal(false);
                      setEditingPaymentId(null);
                      setOriginalBookingAmounts({});
                    }}
                    className="px-6 py-3 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors duration-200 flex items-center gap-2"
                  >
                    <X className="w-4 h-4" />
                    Cancel
                  </button>

                  <button
                    type="button"
                    onClick={submit}
                    disabled={saving}
                    className="px-8 py-3 bg-primary-500 text-white rounded-lg hover:bg-primary-600 disabled:opacity-60 disabled:cursor-not-allowed transition-all duration-200 flex items-center gap-3 shadow-lg"
                  >
                    {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span className="font-semibold">
                      {saving ? "Processing Payment..." : "Save Payment"}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation modal */}
      {deleteConfirmPayment && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[100] p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
            <div className="flex items-start gap-4 mb-5">
              <div className="p-3 bg-rose-100 rounded-full shrink-0">
                <Trash className="w-5 h-5 text-rose-600" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-gray-900">
                  Delete Payment
                </h3>
                <p className="text-sm text-gray-500 mt-1">
                  This will permanently delete the payment of{" "}
                  <span className="font-semibold text-gray-700">
                    ₹
                    {Number(deleteConfirmPayment.amount).toLocaleString(
                      "en-IN",
                    )}
                  </span>{" "}
                  and revert the booking balance. This cannot be undone.
                </p>
                {deleteConfirmPayment.booking ||
                deleteConfirmPayment.bookings?.length > 0 ? (
                  <p className="text-xs text-amber-600 bg-amber-50 rounded-lg px-3 py-2 mt-3 font-medium">
                    ⚠ Booking balance due will be updated automatically.
                  </p>
                ) : null}
              </div>
            </div>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setDeleteConfirmPayment(null)}
                disabled={deleting}
                className="px-5 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-xl hover:bg-gray-200 transition disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                disabled={deleting}
                className="px-5 py-2 text-sm font-medium text-white bg-rose-600 rounded-xl hover:bg-rose-700 transition flex items-center gap-2 disabled:opacity-60"
              >
                {deleting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash className="w-4 h-4" />
                )}
                {deleting ? "Deleting..." : "Delete Payment"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default ReceivePayment;

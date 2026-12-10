import React, { useState, useEffect, useRef } from "react";
import {
  Plus,
  Trash2,
  Edit,
  Eye,
  X,
  Loader2,
  Wallet,
  DollarSign,
  Calendar,
  CheckCircle,
  Clock,
  Building2,
  CreditCard,
  Printer,
  ChevronDown,
} from "lucide-react";
import {
  reimbursementAPI,
  staffAPI,
  clientAPI,
  bookingAPI,
  branchAPI,
} from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { useAuth } from "../../contexts/AuthContext";
import { useReactToPrint } from "react-to-print";
import ReimbursementPDFTemplate from "./ReimbursementPDFTemplate";
import { BranchDropdown } from "../common/BranchDropdown";
import { useBranchFilter } from "../../hooks";
import StatCard from "../ui/StatCard";
import { ACTION_BTN } from "../ui/ActionButton";

import { SearchableSelect } from "../common/SearchableSelect";
interface BankAccountDetails {
  holderName: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
}

interface ReimbursementItem {
  _id?: string;
  purpose: string;
  qty: number;
  amount: number;
  reimbursementType: "bank transfer" | "upi" | "cash";
  status: "pending" | "approved" | "rejected";
  bankAccountDetails?: BankAccountDetails;
  upiId?: string;
  date: string;
}

interface Reimbursement {
  _id: string;
  staff?: {
    _id: string;
    name: string;
    employeeId?: string;
    designation?: string;
    phone?: string;
    email?: string;
  };
  client?: {
    _id: string;
    name: string;
    phone?: string;
    email?: string;
  };
  booking?: {
    _id: string;
    bookingNumber: string;
  };
  items: ReimbursementItem[];
  totalQty: number;
  totalAmount: number;
  notes?: string;
  branch?: {
    _id: string;
    name: string;
    code: string;
  };
  createdAt: string;
  updatedAt: string;
}

const ReimbursementManagement: React.FC = () => {
  const { addNotification } = useNotification();
  const { user } = useAuth();
  const { appendBranchFilter, canSelectBranch, branchId } = useBranchFilter();

  const [reimbursements, setReimbursements] = useState<Reimbursement[]>([]);
  const [staff, setStaff] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [, setBranches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  const [selectedReimbursement, setSelectedReimbursement] =
    useState<Reimbursement | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterType, setFilterType] = useState<string>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [showPDFModal, setShowPDFModal] = useState(false);
  const [pdfReimbursementData, setPdfReimbursementData] =
    useState<Reimbursement | null>(null);

  const [isFilterStatusOpen, setIsFilterStatusOpen] = useState(false);
  const [isFilterTypeOpen, setIsFilterTypeOpen] = useState(false);
  const [isStaffDropdownOpen, setIsStaffDropdownOpen] = useState(false);
  const [isClientDropdownOpen, setIsClientDropdownOpen] = useState(false);
  const [isBookingDropdownOpen, setIsBookingDropdownOpen] = useState(false);
  const [openReimbursementTypeIndex, setOpenReimbursementTypeIndex] = useState<
    number | null
  >(null);
  const pdfRef = useRef<HTMLDivElement>(null);

  const handlePrint = useReactToPrint({
    contentRef: pdfRef,
    pageStyle:
      "@page { size: A4 portrait; margin: 0; } @media print { html, body { margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; } }",
    documentTitle: `Reimbursement_${
      pdfReimbursementData?._id?.slice(-8) || "Voucher"
    }`,
  });

  const [formData, setFormData] = useState<{
    staff: string;
    client: string;
    booking: string;
    branch: string;
    notes: string;
    items: Array<{
      purpose: string;
      qty: number;
      amount: number;
      reimbursementType: "bank transfer" | "upi" | "cash";
      status: "pending" | "approved" | "rejected";
      bankAccountDetails: {
        holderName: string;
        bankName: string;
        accountNumber: string;
        ifscCode: string;
      };
      upiId: string;
      date: string;
    }>;
  }>({
    staff: "",
    client: "",
    booking: "",
    branch: branchId || "",
    notes: "",
    items: [
      {
        purpose: "",
        qty: 1,
        amount: 0,
        reimbursementType: "cash",
        status: "pending",
        bankAccountDetails: {
          holderName: "",
          bankName: "",
          accountNumber: "",
          ifscCode: "",
        },
        upiId: "",
        date: new Date().toISOString().slice(0, 16),
      },
    ],
  });

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (!showModal || selectedReimbursement) return;

    if (user?.role === "staff" && staff.length > 0) {
      const staffMember = staff.find(
        (s: any) =>
          (s.user?._id || s.user) === ((user as any).id || (user as any)._id),
      );
      if (staffMember && formData.staff !== staffMember._id) {
        setFormData((prev) => ({
          ...prev,
          staff: staffMember._id,
          client: "",
        }));
      }
    } else if (user?.role === "client" && clients.length > 0) {
      const clientData = clients.find((c: any) => c.email === user.email);
      if (clientData && formData.client !== clientData._id) {
        setFormData((prev) => ({
          ...prev,
          client: clientData._id,
          staff: "",
        }));
      }
    }
  }, [user, staff, clients, showModal, selectedReimbursement]);

  const fetchData = async () => {
    try {
      setLoading(true);
      const params = appendBranchFilter();
      const [
        reimbursementsRes,
        staffRes,
        clientsRes,
        bookingsRes,
        branchesRes,
      ] = await Promise.all([
        reimbursementAPI.getReimbursements({ ...params, limit: 1000 }),
        user?.role !== "client"
          ? staffAPI.getStaff(params)
          : Promise.resolve({ success: true, data: [] }),
        clientAPI.getClients({ ...params, limit: 1000 }),
        bookingAPI.getBookings({ ...params, limit: 1000 }),
        branchAPI.getBranches(),
      ]);

      setReimbursements(
        Array.isArray(reimbursementsRes)
          ? reimbursementsRes
          : Array.isArray(reimbursementsRes.data)
            ? reimbursementsRes.data
            : reimbursementsRes.data?.data || [],
      );
      setStaff(
        Array.isArray(staffRes)
          ? staffRes
          : Array.isArray(staffRes.data)
            ? staffRes.data
            : staffRes.data?.data || [],
      );

      const clientList = Array.isArray(clientsRes)
        ? clientsRes
        : Array.isArray(clientsRes.data)
          ? clientsRes.data
          : clientsRes.data?.data || [];
      setClients(clientList);

      setBookings(
        Array.isArray(bookingsRes)
          ? bookingsRes
          : Array.isArray(bookingsRes.data)
            ? bookingsRes.data
            : bookingsRes.data?.data || [],
      );
      setBranches(
        Array.isArray(branchesRes)
          ? branchesRes
          : Array.isArray(branchesRes.data)
            ? branchesRes.data
            : branchesRes.data?.data || [],
      );
    } catch (error: any) {
      addNotification({
        type: "error",
        title: "Error",
        message: error.response?.data?.message || "Failed to fetch data",
      });
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    let defaultStaff = "";
    let defaultClient = "";

    if (user?.role === "staff" && staff.length > 0) {
      const staffMember = staff.find(
        (s: any) => (s.user?._id || s.user) === (user.id || (user as any)._id),
      );
      if (staffMember) defaultStaff = staffMember._id;
    } else if (user?.role === "client" && clients.length > 0) {
      const clientData = clients.find((c: any) => c.email === user.email);
      if (clientData) defaultClient = clientData._id;
    }

    setFormData({
      staff: defaultStaff,
      client: defaultClient,
      booking: "",
      branch: branchId || "",
      notes: "",
      items: [
        {
          purpose: "",
          qty: 1,
          amount: 0,
          reimbursementType: "cash",
          status: "pending",
          bankAccountDetails: {
            holderName: "",
            bankName: "",
            accountNumber: "",
            ifscCode: "",
          },
          upiId: "",
          date: new Date().toISOString().slice(0, 16),
        },
      ],
    });
    setSelectedReimbursement(null);
  };

  const handleAddRow = () => {
    setFormData({
      ...formData,
      items: [
        ...formData.items,
        {
          purpose: "",
          qty: 1,
          amount: 0,
          reimbursementType: "cash",
          status: "pending",
          bankAccountDetails: {
            holderName: "",
            bankName: "",
            accountNumber: "",
            ifscCode: "",
          },
          upiId: "",
          date: new Date().toISOString().slice(0, 16),
        },
      ],
    });
  };

  const handleRemoveRow = (index: number) => {
    if (formData.items.length === 1) {
      addNotification({
        type: "error",
        title: "Error",
        message: "At least one item is required",
      });
      return;
    }
    setFormData({
      ...formData,
      items: formData.items.filter((_, i) => i !== index),
    });
  };

  const handleItemChange = (
    index: number,
    field: string,
    value: any,
    nested?: string,
  ) => {
    const newItems = [...formData.items];
    if (nested) {
      newItems[index] = {
        ...newItems[index],
        [nested]: {
          ...(newItems[index][nested as keyof (typeof newItems)[0]] as any),
          [field]: value,
        },
      };
    } else {
      newItems[index] = { ...newItems[index], [field]: value };
    }
    setFormData({ ...formData, items: newItems });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.staff && !formData.client) {
      addNotification({
        type: "error",
        title: "Error",
        message: "Please select a staff member or client",
      });
      return;
    }

    if (!formData.items || formData.items.length === 0) {
      addNotification({
        type: "error",
        title: "Error",
        message: "At least one reimbursement item is required",
      });
      return;
    }

    for (let i = 0; i < formData.items.length; i++) {
      const item = formData.items[i];
      if (!item.purpose || !item.amount) {
        addNotification({
          type: "error",
          title: "Error",
          message: `Item ${i + 1}: Purpose and amount are required`,
        });
        return;
      }

      if (
        item.reimbursementType === "bank transfer" &&
        (!item.bankAccountDetails?.holderName ||
          !item.bankAccountDetails?.bankName ||
          !item.bankAccountDetails?.accountNumber ||
          !item.bankAccountDetails?.ifscCode)
      ) {
        addNotification({
          type: "error",
          title: "Error",
          message: `Item ${
            i + 1
          }: Complete bank account details are required for bank transfer`,
        });
        return;
      }

      if (item.reimbursementType === "upi" && !item.upiId) {
        addNotification({
          type: "error",
          title: "Error",
          message: `Item ${i + 1}: UPI ID is required for UPI payment`,
        });
        return;
      }
    }

    setSubmitting(true);
    try {
      const payload = {
        staff: formData.staff || undefined,
        client: formData.client || undefined,
        booking: formData.booking || undefined,
        notes: formData.notes,
        items: formData.items.map((item) => ({
          purpose: item.purpose,
          qty: Number(item.qty),
          amount: Number(item.amount),
          reimbursementType: item.reimbursementType,
          status: item.status,
          bankAccountDetails:
            item.reimbursementType === "bank transfer"
              ? item.bankAccountDetails
              : undefined,
          upiId: item.reimbursementType === "upi" ? item.upiId : undefined,
          date: item.date,
        })),
        branch: formData.branch || branchId || undefined,
      };

      if (selectedReimbursement) {
        await reimbursementAPI.updateReimbursement(
          selectedReimbursement._id,
          payload,
        );
        addNotification({
          type: "success",
          title: "Success",
          message: "Reimbursement updated successfully",
        });
      } else {
        await reimbursementAPI.createReimbursement(payload);
        addNotification({
          type: "success",
          title: "Success",
          message: "Reimbursement created successfully",
        });
      }

      setShowModal(false);
      resetForm();
      fetchData();
    } catch (error: any) {
      addNotification({
        type: "error",
        title: "Error",
        message:
          error.response?.data?.message || "Failed to save reimbursement",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = (reimbursement: Reimbursement) => {
    setSelectedReimbursement(reimbursement);
    setFormData({
      staff: reimbursement.staff?._id || "",
      client: reimbursement.client?._id || "",
      booking: reimbursement.booking?._id || "",
      branch: reimbursement.branch?._id || branchId || "",
      notes: reimbursement.notes || "",
      items: reimbursement.items.map((item) => ({
        purpose: item.purpose,
        qty: item.qty,
        amount: item.amount,
        reimbursementType: item.reimbursementType,
        status: item.status,
        bankAccountDetails: item.bankAccountDetails || {
          holderName: "",
          bankName: "",
          accountNumber: "",
          ifscCode: "",
        },
        upiId: item.upiId || "",
        date: item.date
          ? new Date(item.date).toISOString().slice(0, 16)
          : new Date().toISOString().slice(0, 16),
      })),
    });
    setShowModal(true);
  };

  const handleDelete = async (id: string) => {
    if (
      !window.confirm("Are you sure you want to delete this reimbursement?")
    ) {
      return;
    }

    try {
      await reimbursementAPI.deleteReimbursement(id);
      addNotification({
        type: "success",
        title: "Success",
        message: "Reimbursement deleted successfully",
      });
      fetchData();
    } catch (error: any) {
      addNotification({
        type: "error",
        title: "Error",
        message:
          error.response?.data?.message || "Failed to delete reimbursement",
      });
    }
  };

  const handleView = (reimbursement: Reimbursement) => {
    setSelectedReimbursement(reimbursement);
    setShowViewModal(true);
  };

  const handlePrintVoucher = (reimbursement: Reimbursement) => {
    setPdfReimbursementData(reimbursement);
    setShowPDFModal(true);
  };

  const handleStatusChange = async (
    reimbursementId: string,
    itemId: string,
    status: string,
  ) => {
    try {
      await reimbursementAPI.updateItemStatus(reimbursementId, itemId, status);
      addNotification({
        type: "success",
        title: "Success",
        message: "Status updated successfully",
      });
      fetchData();

      if (showViewModal && selectedReimbursement) {
        const updated =
          await reimbursementAPI.getReimbursementById(reimbursementId);
        setSelectedReimbursement(updated.data);
      }
    } catch (error: any) {
      addNotification({
        type: "error",
        title: "Error",
        message: error.response?.data?.message || "Failed to update status",
      });
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "approved":
        return "bg-green-100 text-green-800";
      case "rejected":
        return "bg-red-100 text-red-800";
      case "pending":
      default:
        return "bg-yellow-100 text-yellow-800";
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case "bank transfer":
        return <Building2 className="w-4 h-4" />;
      case "upi":
        return <CreditCard className="w-4 h-4" />;
      case "cash":
      default:
        return <Wallet className="w-4 h-4" />;
    }
  };

  const filteredReimbursements = reimbursements.filter((r) => {
    const matchesSearch =
      (r.staff?.name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (r.client?.name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (r.booking?.bookingNumber || "")
        .toLowerCase()
        .includes(searchTerm.toLowerCase()) ||
      r.items.some((item) =>
        item.purpose.toLowerCase().includes(searchTerm.toLowerCase()),
      );

    const matchesStatus =
      filterStatus === "all" ||
      r.items.some((item) => item.status === filterStatus);

    const matchesType =
      filterType === "all" ||
      r.items.some((item) => item.reimbursementType === filterType);

    return matchesSearch && matchesStatus && matchesType;
  });

  const stats = {
    total: filteredReimbursements.length,
    pending: filteredReimbursements.filter((r) =>
      r.items.some((item) => item.status === "pending"),
    ).length,
    approved: filteredReimbursements.filter((r) =>
      r.items.every((item) => item.status === "approved"),
    ).length,
    totalAmount: filteredReimbursements.reduce(
      (sum, r) => sum + (r.totalAmount || 0),
      0,
    ),
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary-500" />
      </div>
    );
  }

  return (
    <>
      <div className="p-4 page-animate py-10">
        <div className="mx-auto space-y-6">
          {}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <h2 className="text-2xl md:text-3xl font-bold text-gray-900 tracking-tight">
              {user?.role === "staff"
                ? "My Reimbursements"
                : "Reimbursement Management"}
            </h2>
          </div>

          {}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            <StatCard
              title="Total"
              value={stats.total}
              icon={Wallet}
              color="bg-primary"
              iconColor="text-white"
            />
            <StatCard
              title="Pending"
              value={stats.pending}
              icon={Clock}
              color="bg-secondary"
              iconColor="text-white"
            />
            <StatCard
              title="Approved"
              value={stats.approved}
              icon={CheckCircle}
              color="bg-primary"
              iconColor="text-white"
            />
            <StatCard
              title="Total Amount"
              value={`₹${stats.totalAmount.toLocaleString("en-IN")}`}
              icon={DollarSign}
              color="bg-secondary"
              iconColor="text-white"
            />
          </div>

          {}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                placeholder="Search by staff, booking, or purpose..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="flex-1 w-full md:w-auto md:min-w-[200px] px-4 py-2 text-sm border border-gray-300 rounded-xl shadow-sm outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              />
              <div className="relative w-full sm:w-[140px]">
                <button
                  type="button"
                  onClick={() => setIsFilterStatusOpen(!isFilterStatusOpen)}
                  className={`w-full flex items-center justify-between px-4 py-2 bg-white border ${
                    isFilterStatusOpen
                      ? "border-primary-500 ring-2 ring-primary-500/20"
                      : "border-gray-300"
                  } rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-gray-400`}
                >
                  <span className="truncate capitalize">
                    {filterStatus === "all" ? "All Status" : filterStatus}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                      isFilterStatusOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {isFilterStatusOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setIsFilterStatusOpen(false)}
                    />
                    <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-20 py-1 animate-in fade-in slide-in-from-top-2 duration-200">
                      {[
                        { id: "all", label: "All Status" },
                        { id: "pending", label: "Pending" },
                        { id: "approved", label: "Approved" },
                        { id: "rejected", label: "Rejected" },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setFilterStatus(opt.id);
                            setIsFilterStatusOpen(false);
                          }}
                          className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                            filterStatus === opt.id
                              ? "bg-primary-50 text-primary-600 font-bold"
                              : "text-gray-600 hover:bg-gray-50"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>

              <div className="relative w-full sm:w-[140px]">
                <button
                  type="button"
                  onClick={() => setIsFilterTypeOpen(!isFilterTypeOpen)}
                  className={`w-full flex items-center justify-between px-4 py-2 bg-white border ${
                    isFilterTypeOpen
                      ? "border-primary-500 ring-2 ring-primary-500/20"
                      : "border-gray-300"
                  } rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-gray-400`}
                >
                  <span className="truncate capitalize">
                    {filterType === "all" ? "All Types" : filterType}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                      isFilterTypeOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {isFilterTypeOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setIsFilterTypeOpen(false)}
                    />
                    <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-20 py-1 animate-in fade-in slide-in-from-top-2 duration-200">
                      {[
                        { id: "all", label: "All Types" },
                        { id: "cash", label: "Cash" },
                        { id: "upi", label: "UPI" },
                        { id: "bank transfer", label: "Bank Transfer" },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setFilterType(opt.id);
                            setIsFilterTypeOpen(false);
                          }}
                          className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                            filterType === opt.id
                              ? "bg-primary-50 text-primary-600 font-bold"
                              : "text-gray-600 hover:bg-gray-50"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
              <button
                onClick={() => {
                  resetForm();
                  setShowModal(true);
                }}
                className="flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-primary text-white rounded-xl hover:bg-primary/90 transition-all shadow-md shadow-primary/20 active:scale-95 text-sm font-medium whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {user?.role === "staff"
                    ? "Request Reimbursement"
                    : "Add Reimbursement"}
                </span>
              </button>
            </div>
          </div>

          {}
          <div className="md:hidden bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden divide-y divide-gray-100">
            {filteredReimbursements.length === 0 ? (
              <div className="py-12 text-center text-gray-500">
                <Wallet className="w-10 h-10 mx-auto mb-3 text-gray-400" />
                <p className="font-medium">No reimbursements found</p>
                <p className="text-sm">
                  Click "Add Reimbursement" to create one
                </p>
              </div>
            ) : (
              filteredReimbursements.map((reimbursement) => (
                <div key={reimbursement._id} className="overflow-hidden">
                  {}
                  <div className="bg-primary px-4 py-3 flex items-center justify-between">
                    <div>
                      <p className="font-bold text-white text-sm">
                        {reimbursement.staff?.name ||
                          reimbursement.client?.name}
                      </p>
                      <p className="text-xs text-white/70">
                        {reimbursement.staff?.employeeId ||
                          (reimbursement.client ? "(Client)" : "")}{" "}
                        · ₹{reimbursement.totalAmount.toLocaleString("en-IN")}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1 justify-end">
                      {Array.from(
                        new Set(reimbursement.items.map((i) => i.status)),
                      ).map((status) => (
                        <span
                          key={status}
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${getStatusColor(status)}`}
                        >
                          {status}
                        </span>
                      ))}
                    </div>
                  </div>
                  {}
                  <div className="p-4 hover:bg-gray-50 transition">
                    <div className="space-y-1 mb-3 text-xs text-gray-600">
                      <div className="flex justify-between">
                        <span className="text-gray-500">Booking</span>
                        <span>
                          {reimbursement.booking?.bookingNumber || "-"}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Items</span>
                        <span>
                          {reimbursement.items.length} item
                          {reimbursement.items.length !== 1 ? "s" : ""} ·{" "}
                          {reimbursement.items[0]?.purpose}
                          {reimbursement.items.length > 1 ? "..." : ""}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Total Amount</span>
                        <span className="font-medium text-gray-900">
                          ₹{reimbursement.totalAmount.toLocaleString("en-IN")}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Date</span>
                        <span>
                          {new Date(reimbursement.createdAt).toLocaleDateString(
                            "en-GB",
                          )}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleView(reimbursement)}
                        className={ACTION_BTN.view}
                        title="View"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handlePrintVoucher(reimbursement)}
                        className={ACTION_BTN.print}
                        title="Print"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                      {user?.role !== "staff" && (
                        <>
                          <button
                            onClick={() => handleEdit(reimbursement)}
                            className={ACTION_BTN.edit}
                            title="Edit"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(reimbursement._id)}
                            className={ACTION_BTN.delete}
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {}
          <div className="hidden md:block bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                      Staff / Client
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                      Booking
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                      Items
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                      Total Qty
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                      Total Amount
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                      Date
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-100">
                  {filteredReimbursements.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-6 py-12 text-center text-gray-500"
                      >
                        <Wallet className="w-12 h-12 mx-auto mb-4 text-gray-400" />
                        <p className="text-lg font-medium">
                          No reimbursements found
                        </p>
                        <p className="text-sm">
                          Click "Add Reimbursement" to create one
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredReimbursements.map((reimbursement) => (
                      <tr
                        key={reimbursement._id}
                        className="hover:bg-gray-50 transition-colors"
                      >
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex flex-col">
                            <div className="text-sm font-medium text-gray-900">
                              {reimbursement.staff?.name ||
                                reimbursement.client?.name}
                            </div>
                            {reimbursement.staff?.employeeId && (
                              <div className="text-xs text-gray-500">
                                {reimbursement.staff.employeeId}
                              </div>
                            )}
                            {!reimbursement.staff && reimbursement.client && (
                              <div className="text-xs text-blue-500">
                                (Client)
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm text-gray-900">
                            {reimbursement.booking?.bookingNumber || "-"}
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-sm text-gray-900">
                            {reimbursement.items.length} item
                            {reimbursement.items.length !== 1 ? "s" : ""}
                          </div>
                          <div className="text-xs text-gray-500">
                            {reimbursement.items[0]?.purpose}
                            {reimbursement.items.length > 1 && "..."}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm text-gray-900">
                            {reimbursement.totalQty}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm font-medium text-gray-900">
                            ₹{reimbursement.totalAmount.toLocaleString("en-IN")}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex flex-wrap gap-1">
                            {Array.from(
                              new Set(reimbursement.items.map((i) => i.status)),
                            ).map((status) => (
                              <span
                                key={status}
                                className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(
                                  status,
                                )}`}
                              >
                                {status}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm text-gray-900">
                            {new Date(
                              reimbursement.createdAt,
                            ).toLocaleDateString("en-GB")}
                          </div>
                          <div className="text-xs text-gray-500">
                            {new Date(
                              reimbursement.createdAt,
                            ).toLocaleTimeString()}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                          <div className="flex gap-2">
                            <button
                              onClick={() => handleView(reimbursement)}
                              className={ACTION_BTN.view}
                              title="View"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handlePrintVoucher(reimbursement)}
                              className={ACTION_BTN.print}
                              title="Print Voucher"
                            >
                              <Printer className="w-4 h-4" />
                            </button>
                            {user?.role !== "staff" && (
                              <>
                                <button
                                  onClick={() => handleEdit(reimbursement)}
                                  className={ACTION_BTN.edit}
                                  title="Edit"
                                >
                                  <Edit className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() =>
                                    handleDelete(reimbursement._id)
                                  }
                                  className={ACTION_BTN.delete}
                                  title="Delete"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {}

        {}
        {showViewModal && selectedReimbursement && (
          <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
            <div className="bg-white shadow-2xl shadow-black/50 rounded-xl w-full max-w-5xl max-h-[90vh] overflow-y-auto">
              <div className="p-6">
                <div className="flex justify-between items-center mb-6">
                  <h2 className="text-xl font-semibold">
                    Reimbursement Details
                  </h2>
                  <button
                    onClick={() => setShowViewModal(false)}
                    className="text-gray-500 hover:text-gray-700"
                  >
                    <X className="w-6 h-6" />
                  </button>
                </div>

                <div className="space-y-6">
                  {}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 bg-gray-50 rounded-lg">
                      <p className="text-sm text-gray-600 mb-1">
                        {selectedReimbursement.staff ? "Staff" : "Client"}
                      </p>
                      <p className="font-semibold text-gray-900">
                        {selectedReimbursement.staff?.name ||
                          selectedReimbursement.client?.name}
                      </p>
                      {selectedReimbursement.staff?.employeeId && (
                        <p className="text-sm text-gray-600">
                          {selectedReimbursement.staff.employeeId}
                        </p>
                      )}
                      {!selectedReimbursement.staff &&
                        selectedReimbursement.client && (
                          <p className="text-xs text-blue-500 font-medium">
                            Professional Client
                          </p>
                        )}
                    </div>

                    {selectedReimbursement.booking && (
                      <div className="p-4 bg-gray-50 rounded-lg">
                        <p className="text-sm text-gray-600 mb-1">Booking</p>
                        <p className="font-semibold text-gray-900">
                          {selectedReimbursement.booking.bookingNumber}
                        </p>
                      </div>
                    )}

                    <div className="p-4 bg-gray-50 rounded-lg">
                      <p className="text-sm text-gray-600 mb-1">
                        Total Quantity
                      </p>
                      <p className="font-semibold text-gray-900">
                        {selectedReimbursement.totalQty}
                      </p>
                    </div>

                    <div className="p-4 bg-gray-50 rounded-lg">
                      <p className="text-sm text-gray-600 mb-1">Total Amount</p>
                      <p className="font-semibold text-gray-900">
                        ₹
                        {selectedReimbursement.totalAmount.toLocaleString(
                          "en-IN",
                        )}
                      </p>
                    </div>
                  </div>

                  {}
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">
                      Items ({selectedReimbursement.items.length})
                    </h3>
                    <div className="space-y-4">
                      {selectedReimbursement.items.map((item, index) => (
                        <div
                          key={item._id || index}
                          className="p-4 border border-gray-200 rounded-lg bg-white"
                        >
                          <div className="flex justify-between items-start mb-4">
                            <div>
                              <h4 className="font-medium text-gray-900 mb-1">
                                {item.purpose}
                              </h4>
                              <div className="flex items-center gap-2 text-sm text-gray-600">
                                <span>Qty: {item.qty}</span>
                                <span>•</span>
                                <span>
                                  ₹{item.amount.toLocaleString("en-IN")}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="flex items-center gap-1 px-3 py-1 bg-gray-100 text-gray-700 rounded-full text-sm">
                                {getTypeIcon(item.reimbursementType)}
                                {item.reimbursementType}
                              </span>
                              {user?.role === "chairman" ||
                              user?.role === "admin" ? (
                                <SearchableSelect
                                  value={item.status}
                                  onChange={(e) =>
                                    handleStatusChange(
                                      selectedReimbursement._id,
                                      item._id!,
                                      e.target.value,
                                    )
                                  }
                                  className={`px-3 py-1 rounded-full text-sm font-medium border-none ${getStatusColor(
                                    item.status,
                                  )}`}
                                >
                                  <option value="pending">Pending</option>
                                  <option value="approved">Approved</option>
                                  <option value="rejected">Rejected</option>
                                </SearchableSelect>
                              ) : (
                                <span
                                  className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusColor(
                                    item.status,
                                  )}`}
                                >
                                  {item.status}
                                </span>
                              )}
                            </div>
                          </div>

                          {item.reimbursementType === "bank transfer" &&
                            item.bankAccountDetails && (
                              <div className="p-3 bg-blue-50 rounded-lg text-sm">
                                <p className="font-medium text-blue-900 mb-2">
                                  Bank Details
                                </p>
                                <div className="grid grid-cols-2 gap-2 text-gray-700">
                                  <div>
                                    <span className="text-gray-600">
                                      Holder:{" "}
                                    </span>
                                    {item.bankAccountDetails.holderName}
                                  </div>
                                  <div>
                                    <span className="text-gray-600">
                                      Bank:{" "}
                                    </span>
                                    {item.bankAccountDetails.bankName}
                                  </div>
                                  <div>
                                    <span className="text-gray-600">A/C: </span>
                                    {item.bankAccountDetails.accountNumber}
                                  </div>
                                  <div>
                                    <span className="text-gray-600">
                                      IFSC:{" "}
                                    </span>
                                    {item.bankAccountDetails.ifscCode}
                                  </div>
                                </div>
                              </div>
                            )}

                          {item.reimbursementType === "upi" && item.upiId && (
                            <div className="p-3 bg-purple-50 rounded-lg text-sm">
                              <p className="font-medium text-purple-900 mb-1">
                                UPI ID
                              </p>
                              <p className="text-gray-700">{item.upiId}</p>
                            </div>
                          )}

                          <div className="mt-3 pt-3 border-t border-gray-200">
                            <div className="flex items-center gap-2 text-sm text-gray-600">
                              <Calendar className="w-4 h-4" />
                              {new Date(item.date).toLocaleString()}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {}
                  {selectedReimbursement.notes && (
                    <div className="p-4 bg-gray-50 rounded-lg">
                      <p className="text-sm text-gray-600 mb-1">Notes</p>
                      <p className="text-gray-900">
                        {selectedReimbursement.notes}
                      </p>
                    </div>
                  )}

                  <div className="flex justify-end pt-6 border-t">
                    <button
                      onClick={() => setShowViewModal(false)}
                      className="px-6 py-3 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}


        {}
        {showPDFModal && pdfReimbursementData && (
          <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
            <div className="bg-white shadow-2xl shadow-black/50 rounded-xl w-full max-w-7xl max-h-[90vh] overflow-y-auto">
              <div className="p-6">
                <div className="flex justify-between items-center mb-6">
                  <h2 className="text-xl font-semibold">
                    Reimbursement Voucher Preview
                  </h2>
                  <div className="flex gap-2">
                    <button
                      onClick={handlePrint}
                      className="flex items-center gap-2 px-6 py-3 bg-primary-500 text-white rounded-lg hover:bg-primary-600 transition-colors"
                    >
                      <Printer className="w-5 h-5" />
                      <span className="font-semibold">Print</span>
                    </button>
                    <button
                      onClick={() => {
                        setShowPDFModal(false);
                        setPdfReimbursementData(null);
                      }}
                      className="text-gray-500 hover:text-gray-700"
                    >
                      <X className="w-6 h-6" />
                    </button>
                  </div>
                </div>

                <div className="border border-gray-300 rounded-lg overflow-hidden">
                  <ReimbursementPDFTemplate
                    ref={pdfRef}
                    data={pdfReimbursementData}
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
          <div className="bg-white shadow-2xl shadow-black/50 rounded-xl w-full max-w-7xl max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-semibold">
                  {selectedReimbursement
                    ? "Edit Reimbursement"
                    : user?.role === "staff"
                      ? "Request Reimbursement"
                      : "Add New Reimbursement"}
                </h2>
                <button
                  onClick={() => {
                    setShowModal(false);
                    resetForm();
                  }}
                  className="text-gray-500 hover:text-gray-700"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-6">
                {}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {user?.role === "client" ? (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Client
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={user.name || "N/A"}
                        className="w-full px-4 py-2 border border-gray-200 bg-gray-50 rounded-lg text-gray-600 outline-none"
                      />
                    </div>
                  ) : user?.role === "staff" ? (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Staff
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={user.name || "N/A"}
                        className="w-full px-4 py-2 border border-gray-200 bg-gray-50 rounded-lg text-gray-600 outline-none"
                      />
                    </div>
                  ) : (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Staff Member
                        </label>
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() =>
                              !formData.client &&
                              setIsStaffDropdownOpen(!isStaffDropdownOpen)
                            }
                            disabled={!!formData.client}
                            className={`w-full flex items-center justify-between px-4 py-2 bg-white border ${
                              isStaffDropdownOpen
                                ? "border-primary-500 ring-2 ring-primary-500/20"
                                : "border-gray-300"
                            } rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm ${
                              !!formData.client
                                ? "bg-gray-100 cursor-not-allowed text-gray-500"
                                : "hover:border-gray-400"
                            }`}
                          >
                            <span className="truncate">
                              {formData.staff
                                ? staff.find((s) => s._id === formData.staff)
                                    ?.name || "Select crew"
                                : "Select crew"}
                            </span>
                            <ChevronDown
                              className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                                isStaffDropdownOpen ? "rotate-180" : ""
                              }`}
                            />
                          </button>
                          {isStaffDropdownOpen && !formData.client && (
                            <>
                              <div
                                className="fixed inset-0 z-[60]"
                                onClick={() => setIsStaffDropdownOpen(false)}
                              />
                              <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 max-h-60 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-200">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setFormData({
                                      ...formData,
                                      staff: "",
                                      client: "",
                                    });
                                    setIsStaffDropdownOpen(false);
                                  }}
                                  className="w-full text-left px-4 py-2 text-sm text-gray-600 hover:bg-gray-50 border-b border-gray-50"
                                >
                                  -- Select crew --
                                </button>
                                {staff
                                  .filter(
                                    (s: any) =>
                                      !formData.branch ||
                                      s.branch?._id === formData.branch,
                                  )
                                  .map((s: any) => (
                                    <button
                                      key={s._id}
                                      type="button"
                                      onClick={() => {
                                        setFormData({
                                          ...formData,
                                          staff: s._id,
                                          client: "",
                                        });
                                        setIsStaffDropdownOpen(false);
                                      }}
                                      className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                                        formData.staff === s._id
                                          ? "bg-primary-50 text-primary-600 font-bold"
                                          : "text-gray-600 hover:bg-gray-50"
                                      }`}
                                    >
                                      {s.name} - {s.employeeId}
                                    </button>
                                  ))}
                              </div>
                            </>
                          )}
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          OR Client
                        </label>
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() =>
                              !formData.staff &&
                              setIsClientDropdownOpen(!isClientDropdownOpen)
                            }
                            disabled={!!formData.staff}
                            className={`w-full flex items-center justify-between px-4 py-2 bg-white border ${
                              isClientDropdownOpen
                                ? "border-primary-500 ring-2 ring-primary-500/20"
                                : "border-gray-300"
                            } rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm ${
                              !!formData.staff
                                ? "bg-gray-100 cursor-not-allowed text-gray-500"
                                : "hover:border-gray-400"
                            }`}
                          >
                            <span className="truncate">
                              {formData.client
                                ? clients.find((c) => c._id === formData.client)
                                    ?.name || "Select Client"
                                : "Select Client"}
                            </span>
                            <ChevronDown
                              className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                                isClientDropdownOpen ? "rotate-180" : ""
                              }`}
                            />
                          </button>
                          {isClientDropdownOpen && !formData.staff && (
                            <>
                              <div
                                className="fixed inset-0 z-[60]"
                                onClick={() => setIsClientDropdownOpen(false)}
                              />
                              <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 max-h-60 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-200">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setFormData({
                                      ...formData,
                                      staff: "",
                                      client: "",
                                    });
                                    setIsClientDropdownOpen(false);
                                  }}
                                  className="w-full text-left px-4 py-2 text-sm text-gray-600 hover:bg-gray-50 border-b border-gray-50"
                                >
                                  -- Select Client --
                                </button>
                                {clients
                                  .filter(
                                    (c: any) =>
                                      !formData.branch ||
                                      c.branch?._id === formData.branch,
                                  )
                                  .map((c: any) => (
                                    <button
                                      key={c._id}
                                      type="button"
                                      onClick={() => {
                                        setFormData({
                                          ...formData,
                                          client: c._id,
                                          staff: "",
                                        });
                                        setIsClientDropdownOpen(false);
                                      }}
                                      className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                                        formData.client === c._id
                                          ? "bg-primary-50 text-primary-600 font-bold"
                                          : "text-gray-600 hover:bg-gray-50"
                                      }`}
                                    >
                                      {c.name}
                                    </button>
                                  ))}
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    </>
                  )}

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Booking (Optional)
                    </label>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() =>
                          setIsBookingDropdownOpen(!isBookingDropdownOpen)
                        }
                        className={`w-full flex items-center justify-between px-4 py-2 bg-white border ${
                          isBookingDropdownOpen
                            ? "border-primary-500 ring-2 ring-primary-500/20"
                            : "border-gray-300"
                        } rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-gray-400`}
                      >
                        <span className="truncate">
                          {formData.booking
                            ? bookings.find((b) => b._id === formData.booking)
                                ?.bookingNumber || "Select Booking (Optional)"
                            : "Select Booking (Optional)"}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                            isBookingDropdownOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>
                      {isBookingDropdownOpen && (
                        <>
                          <div
                            className="fixed inset-0 z-[60]"
                            onClick={() => setIsBookingDropdownOpen(false)}
                          />
                          <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 max-h-60 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-200">
                            <button
                              type="button"
                              onClick={() => {
                                setFormData({ ...formData, booking: "" });
                                setIsBookingDropdownOpen(false);
                              }}
                              className="w-full text-left px-4 py-2 text-sm text-gray-600 hover:bg-gray-50 border-b border-gray-50"
                            >
                              -- Select Booking (Optional) --
                            </button>
                            {bookings
                              .filter((b) => {
                                if (
                                  formData.branch &&
                                  b.branch?._id !== formData.branch
                                )
                                  return false;

                                if (formData.staff) {
                                  const selectedStaffId = String(
                                    formData.staff,
                                  );
                                  const getId = (value: any) =>
                                    value && typeof value === "object"
                                      ? String(
                                          value._id ||
                                            value.staff?._id ||
                                            value.staff ||
                                            "",
                                        )
                                      : String(value || "");

                                  const isAssignedInTopLevel =
                                    (b.assignedStaff &&
                                      Array.isArray(b.assignedStaff) &&
                                      b.assignedStaff.some(
                                        (s: any) =>
                                          getId(s) === selectedStaffId,
                                      )) ||
                                    (b.staffAssignment &&
                                      Array.isArray(b.staffAssignment) &&
                                      b.staffAssignment.some(
                                        (sa: any) =>
                                          getId(sa.staff) === selectedStaffId,
                                      ));

                                  const isAssignedInFunctionDetailsList =
                                    Array.isArray(b.functionDetailsList) &&
                                    b.functionDetailsList.some(
                                      (fd: any) =>
                                        Array.isArray(fd.assignedStaff) &&
                                        fd.assignedStaff.some(
                                          (s: any) =>
                                            getId(s) === selectedStaffId,
                                        ),
                                    );

                                  const isAssignedInFunctionDetails =
                                    Array.isArray(
                                      b.functionDetails?.assignedStaff,
                                    ) &&
                                    b.functionDetails.assignedStaff.some(
                                      (s: any) => getId(s) === selectedStaffId,
                                    );

                                  if (
                                    !isAssignedInTopLevel &&
                                    !isAssignedInFunctionDetailsList &&
                                    !isAssignedInFunctionDetails
                                  ) {
                                    return false;
                                  }
                                } else if (formData.client) {
                                  const clientData = clients.find(
                                    (c) => c._id === formData.client,
                                  );
                                  const isProfessional =
                                    clientData?.category === "professional";

                                  if (isProfessional) {
                                    const isAssignedToService =
                                      b.functionDetailsList?.some(
                                        (fd: any) =>
                                          (fd.outsourceStaff &&
                                            fd.outsourceStaff.some(
                                              (os: any) =>
                                                (os.personId?._id ||
                                                  os.personId) ===
                                                formData.client,
                                            )) ||
                                          (fd.outsourceEquipment &&
                                            fd.outsourceEquipment.some(
                                              (oe: any) =>
                                                (oe.rentingFromPersonId?._id ||
                                                  oe.rentingFromPersonId) ===
                                                formData.client,
                                            )),
                                      );
                                    if (!isAssignedToService) return false;
                                  } else {
                                    if (
                                      (b.client?._id || b.client) !==
                                      formData.client
                                    )
                                      return false;
                                  }
                                }

                                return true;
                              })
                              .map((b) => (
                                <button
                                  key={b._id}
                                  type="button"
                                  onClick={() => {
                                    setFormData({
                                      ...formData,
                                      booking: b._id,
                                    });
                                    setIsBookingDropdownOpen(false);
                                  }}
                                  className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                                    formData.booking === b._id
                                      ? "bg-primary-50 text-primary-600 font-bold"
                                      : "text-gray-600 hover:bg-gray-50"
                                  }`}
                                >
                                  {b.bookingNumber}
                                </button>
                              ))}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Branch {canSelectBranch() ? "*" : ""}
                  </label>
                  <BranchDropdown
                    value={formData.branch}
                    onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                      setFormData({ ...formData, branch: e.target.value })
                    }
                    required={canSelectBranch()}
                  />
                </div>

                {}
                <div>
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="text-lg font-semibold text-gray-900">
                      Reimbursement Items
                    </h3>
                    <button
                      type="button"
                      onClick={handleAddRow}
                      className="flex items-center gap-2 px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                      Add Row
                    </button>
                  </div>

                  <div className="space-y-4">
                    {formData.items.map((item, index) => (
                      <div
                        key={index}
                        className="p-4 border border-gray-200 rounded-lg bg-gray-50 space-y-4"
                      >
                        <div className="flex justify-between items-center">
                          <h4 className="font-medium text-gray-900">
                            Item {index + 1}
                          </h4>
                          {formData.items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveRow(index)}
                              className={ACTION_BTN.delete}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                              Purpose *
                            </label>
                            <input
                              type="text"
                              required
                              value={item.purpose}
                              onChange={(e) =>
                                handleItemChange(
                                  index,
                                  "purpose",
                                  e.target.value,
                                )
                              }
                              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                              placeholder="e.g., Travel, Food, Equipment"
                            />
                          </div>

                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                              Quantity *
                            </label>
                            <input
                              type="text"
                              required
                              min="1"
                              value={item.qty}
                              onChange={(e) =>
                                handleItemChange(
                                  index,
                                  "qty",
                                  Number(e.target.value),
                                )
                              }
                              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                            />
                          </div>

                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                              Amount *
                            </label>
                            <input
                              type="text"
                              required
                              min="0"
                              step="0.01"
                              value={item.amount}
                              onChange={(e) =>
                                handleItemChange(
                                  index,
                                  "amount",
                                  Number(e.target.value),
                                )
                              }
                              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                              Reimbursement Type *
                            </label>
                            <div className="relative">
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenReimbursementTypeIndex(
                                    openReimbursementTypeIndex === index
                                      ? null
                                      : index,
                                  )
                                }
                                className={`w-full flex items-center justify-between px-4 py-2 bg-white border ${
                                  openReimbursementTypeIndex === index
                                    ? "border-primary-500 ring-2 ring-primary-500/20"
                                    : "border-gray-300"
                                } rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-gray-400`}
                              >
                                <span className="truncate capitalize">
                                  {item.reimbursementType}
                                </span>
                                <ChevronDown
                                  className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                                    openReimbursementTypeIndex === index
                                      ? "rotate-180"
                                      : ""
                                  }`}
                                />
                              </button>
                              {openReimbursementTypeIndex === index && (
                                <>
                                  <div
                                    className="fixed inset-0 z-[60]"
                                    onClick={() =>
                                      setOpenReimbursementTypeIndex(null)
                                    }
                                  />
                                  <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200">
                                    {["cash", "upi", "bank transfer"].map(
                                      (type) => (
                                        <button
                                          key={type}
                                          type="button"
                                          onClick={() => {
                                            handleItemChange(
                                              index,
                                              "reimbursementType",
                                              type,
                                            );
                                            setOpenReimbursementTypeIndex(null);
                                          }}
                                          className={`w-full text-left px-4 py-2 text-sm transition-colors capitalize ${
                                            item.reimbursementType === type
                                              ? "bg-primary-50 text-primary-600 font-bold"
                                              : "text-gray-600 hover:bg-gray-50"
                                          }`}
                                        >
                                          {type}
                                        </button>
                                      ),
                                    )}
                                  </div>
                                </>
                              )}
                            </div>
                          </div>

                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                              Date & Time *
                            </label>
                            <input
                              type="datetime-local"
                              required
                              value={item.date}
                              onChange={(e) =>
                                handleItemChange(index, "date", e.target.value)
                              }
                              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                            />
                          </div>
                        </div>

                        {}
                        {item.reimbursementType === "bank transfer" && (
                          <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                            <h5 className="text-sm font-semibold text-blue-900 mb-3">
                              Bank Account Details
                            </h5>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                  Account Holder Name *
                                </label>
                                <input
                                  type="text"
                                  required
                                  value={item.bankAccountDetails?.holderName}
                                  onChange={(e) =>
                                    handleItemChange(
                                      index,
                                      "holderName",
                                      e.target.value,
                                      "bankAccountDetails",
                                    )
                                  }
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                                />
                              </div>
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                  Bank Name *
                                </label>
                                <input
                                  type="text"
                                  required
                                  value={item.bankAccountDetails?.bankName}
                                  onChange={(e) =>
                                    handleItemChange(
                                      index,
                                      "bankName",
                                      e.target.value,
                                      "bankAccountDetails",
                                    )
                                  }
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                                />
                              </div>
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                  Account Number *
                                </label>
                                <input
                                  type="text"
                                  required
                                  value={item.bankAccountDetails?.accountNumber}
                                  onChange={(e) =>
                                    handleItemChange(
                                      index,
                                      "accountNumber",
                                      e.target.value,
                                      "bankAccountDetails",
                                    )
                                  }
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                                />
                              </div>
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                  IFSC Code *
                                </label>
                                <input
                                  type="text"
                                  required
                                  value={item.bankAccountDetails?.ifscCode}
                                  onChange={(e) =>
                                    handleItemChange(
                                      index,
                                      "ifscCode",
                                      e.target.value.toUpperCase(),
                                      "bankAccountDetails",
                                    )
                                  }
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                                  placeholder="e.g., HDFC0001234"
                                />
                              </div>
                            </div>
                          </div>
                        )}

                        {}
                        {item.reimbursementType === "upi" && (
                          <div className="p-4 bg-purple-50 border border-purple-200 rounded-lg">
                            <h5 className="text-sm font-semibold text-purple-900 mb-3">
                              UPI Details
                            </h5>
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-2">
                                UPI ID *
                              </label>
                              <input
                                type="text"
                                required
                                value={item.upiId}
                                onChange={(e) =>
                                  handleItemChange(
                                    index,
                                    "upiId",
                                    e.target.value,
                                  )
                                }
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                                placeholder="e.g., username@paytm"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Notes
                  </label>
                  <textarea
                    value={formData.notes}
                    onChange={(e) =>
                      setFormData({ ...formData, notes: e.target.value })
                    }
                    rows={3}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    placeholder="Any additional notes..."
                  />
                </div>

                {}
                <div className="flex justify-end gap-3 pt-6 border-t">
                  <button
                    type="button"
                    onClick={() => {
                      setShowModal(false);
                      resetForm();
                    }}
                    className="px-6 py-3 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-8 py-3 bg-primary-500 text-white rounded-lg hover:bg-primary-600 disabled:opacity-60 disabled:cursor-not-allowed transition-all flex items-center gap-2"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span className="font-semibold">
                      {submitting
                        ? "Saving..."
                        : selectedReimbursement
                          ? "Update Reimbursement"
                          : "Create Reimbursement"}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default ReimbursementManagement;

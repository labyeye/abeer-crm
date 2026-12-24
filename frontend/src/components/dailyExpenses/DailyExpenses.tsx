import ClientName from "../dashboard/ClientName";
import { categoryBadgeClass } from "../../utils/badgeTone";
import { PagerBar, usePager } from "../ui/Pager";
import { CalendarDays, CalendarClock, Calendar, Wallet, CheckCircle2, Trophy } from "lucide-react";
import DashboardMetricCard from "../ui/DashboardMetricCard";
import PageSkeleton from "../ui/PageSkeleton";
import { lazy, Suspense, useEffect, useState, useRef } from "react";
import {
  Plus,
  Palette,
  Check,
  Edit,
  Trash,
  IndianRupee,
  Download,
  ChevronDown,
  Search,
  Filter,
  X,
  UserRound,
} from "lucide-react";
import { dailyExpensesAPI, branchAPI, clientAPI, withPhotos } from "../../services/api";
import WhatsAppButton from "../whatsapp/WhatsAppButton";
import { useAuth } from "../../contexts/AuthContext";
import { useClientPhotos } from "../../hooks/useClientPhotos";
import { useNotification } from "../../contexts/NotificationContext";
import FixedExpenses from "../finance/FixedExpenses";
import { useReactToPrint } from "react-to-print";
import ExpensePDFTemplate from "../finance/ExpensePDFTemplate";
import { downloadExpenseVoucherPdf } from "../finance/expenseVoucherPdf";
import { canEditDesigns } from "../designer/DocumentDesigner";
import { ACTION_BTN } from "../ui/ActionButton";

const ReceiptDesigner = lazy(
  () => import("../receiptDesigner/ReceiptDesigner"),
);

const ExpenseClientAvatar = ({ photo }: { photo?: string }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [photo]);
  return <span className="payment-client-avatar" aria-hidden="true">
    {photo && !failed ? <img src={photo} alt="" onError={() => setFailed(true)} /> : <UserRound size={17} />}
  </span>;
};

const ExpenseCardSkeleton = () => (
  <div className="crm-placeholder-card expense-card-skeleton" role="status" aria-label="Loading expense summary" aria-busy="true">
    <i className="crm-placeholder-shape" />
    <div><b className="crm-placeholder-shape" /><b className="crm-placeholder-shape" /><b className="crm-placeholder-shape" /></div>
  </div>
);

const DailyExpenses = () => {
  const { addNotification } = useNotification();
  const [expenses, setExpenses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState(false);
  const [formData, setFormData] = useState<any>({
    date: "",
    purpose: "",
    amount: "",
    notes: "",
    client: "",
  });
  const [branches, setBranches] = useState<any[]>([]);
  const [selectedBranch, setSelectedBranch] = useState<string | null>(null);
  const [showFixedExpenses, setShowFixedExpenses] = useState(false);
  const [purposes, setPurposes] = useState<any[]>([]);
  const [showAddPurpose, setShowAddPurpose] = useState(false);
  const [newPurposeName, setNewPurposeName] = useState("");
  const [editingPurposeId, setEditingPurposeId] = useState<string | null>(null);
  const [editingPurposeName, setEditingPurposeName] = useState("");
  const [clients, setClients] = useState<any[]>([]);
  const clientPhotos = useClientPhotos();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editFormData, setEditFormData] = useState<any>({
    date: "",
    purpose: "",
    amount: "",
    notes: "",
    client: "",
  });
  const [isFormPurposeDropdownOpen, setIsFormPurposeDropdownOpen] =
    useState(false);
  const [isFormPaymentMethodDropdownOpen, setIsFormPaymentMethodDropdownOpen] =
    useState(false);
  const [isFormClientDropdownOpen, setIsFormClientDropdownOpen] =
    useState(false);
  const [isFormBranchDropdownOpen, setIsFormBranchDropdownOpen] =
    useState(false);
  const [isEditFormPurposeDropdownOpen, setIsEditFormPurposeDropdownOpen] =
    useState(false);
  const [
    isEditFormPaymentMethodDropdownOpen,
    setIsEditFormPaymentMethodDropdownOpen,
  ] = useState(false);
  const [isEditFormClientDropdownOpen, setIsEditFormClientDropdownOpen] =
    useState(false);
  const [isEditFormBranchDropdownOpen, setIsEditFormBranchDropdownOpen] =
    useState(false);

  const { user } = useAuth();
  const [fixedSummary, setFixedSummary] = useState<{ total: number; paid: number } | null>(null);
  const [fixedLoading, setFixedLoading] = useState(true);

  useEffect(() => {
    if (!user || user.role === "client") return;
    let active = true;
    setFixedLoading(true);
    dailyExpensesAPI.getFixedSummary()
      .then(res => { if (active) setFixedSummary(res.data); })
      .catch(() => { if (active) setFixedSummary(null); })
      .finally(() => { if (active) setFixedLoading(false); });
    return () => { active = false; };
  }, [user, showFixedExpenses]);

  const now = new Date();
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const monthKey = todayKey.slice(0, 7);
  const monthExpenses = expenses.filter(e => String(e.date || e.createdAt || "").slice(0, 7) === monthKey);
  const sumExpenses = (rows: any[]) => rows.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const todayTotal = sumExpenses(monthExpenses.filter(e => String(e.date || e.createdAt || "").slice(0, 10) === todayKey));
  const monthTotal = sumExpenses(monthExpenses);
  const purposeTotals = new Map<string, number>();
  monthExpenses.forEach(e => {
    const name = String(e.purpose || "Uncategorized").trim() || "Uncategorized";
    purposeTotals.set(name, (purposeTotals.get(name) || 0) + (Number(e.amount) || 0));
  });
  const topPurpose = Array.from(purposeTotals.entries()).sort((a, b) => b[1] - a[1])[0];
  const rupees = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;

  const pdfRef = useRef<HTMLDivElement>(null);
  const [selectedExpenseForPDF, setSelectedExpenseForPDF] = useState<any>(null);

  // filter states
  const [filterSearch, setFilterSearch] = useState("");
  const [filterPurpose, setFilterPurpose] = useState("all");
  const [filterDateFrom, setFilterDateFrom] = useState("");
  const [filterDateTo, setFilterDateTo] = useState("");
  const pager = usePager([filterSearch, filterPurpose, filterDateFrom, filterDateTo]);
  const [isFilterPurposeOpen, setIsFilterPurposeOpen] = useState(false);

  const handlePrint = useReactToPrint({
    contentRef: pdfRef,
    documentTitle: `Expense_Voucher_${selectedExpenseForPDF?._id || "Voucher"}`,
  });

  const getBranchName = (branch: any) => {
    if (!branch) return "-";

    if (typeof branch === "object")
      return branch.name || branch.companyName || branch.code || "-";

    const found = branches.find((b) => b._id === branch || b.id === branch);
    return found
      ? found.name || found.companyName || found.code || branch
      : branch;
  };

  const formatDateDMY = (d: any) => {
    if (!d) return "";
    const dateObj = d instanceof Date ? d : new Date(d);
    if (isNaN(dateObj.getTime())) return "";
    const dd = String(dateObj.getDate()).padStart(2, "0");
    const mm = String(dateObj.getMonth() + 1).padStart(2, "0");
    const yyyy = String(dateObj.getFullYear());
    return `${dd}/${mm}/${yyyy}`;
  };

  useEffect(() => {
    fetchExpenses();
    fetchPurposes();
    fetchClients();

    if (user) {
      if (user.role === "chairman") {
        fetchBranches();
      } else if (user.branchId) {
        setSelectedBranch(user.branchId);
      }
    }
  }, [user]);

  const fetchPurposes = async () => {
    try {
      const res = await dailyExpensesAPI.getPurposes();
      const list = (res && (res.data || res)) || [];
      if (Array.isArray(list)) {
        list.sort((a: any, b: any) =>
          (a.name || "").localeCompare(b.name || ""),
        );
      }
      setPurposes(list);
    } catch (err) {}
  };

  const fetchExpenses = async () => {
    try {
      setLoading(true);
      const res = await dailyExpensesAPI.getExpenses();
      const list = (res && (res.data || res)) || [];
      setExpenses(list);
      // Rows first; photos fill in when they arrive.
      dailyExpensesAPI
        .getPhotos()
        .then((photos) => setExpenses((rows) => withPhotos(rows, "paidBy", photos)))
        .catch(() => {});
    } catch (err) {
      addNotification({
        type: "error",
        title: "Error",
        message: "Failed to load expenses",
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchBranches = async () => {
    try {
      const bRes = await branchAPI.getBranches();
      const list = (bRes && (bRes.data || bRes)) || [];
      if (Array.isArray(list)) {
        list.sort((a: any, b: any) =>
          (a.name || "").localeCompare(b.name || ""),
        );
      }
      setBranches(list);

      if (list.length > 0 && !selectedBranch) setSelectedBranch(list[0]._id);
    } catch (error) {}
  };

  const fetchClients = async () => {
    try {
      const cRes = await clientAPI.getClients();
      const list = (cRes && (cRes.data || cRes)) || [];
      if (Array.isArray(list)) {
        list.sort((a: any, b: any) =>
          (a.name || "").localeCompare(b.name || ""),
        );
      }
      setClients(list);
    } catch (error) {
      console.error("Failed to fetch clients", error);
    }
  };

  // The server rejects these without a reference; say so before sending.
  const missingPaymentRef = (f: any) => {
    if (f.paymentMethod === "upi" && !String(f.transactionId || "").trim()) return "Enter the UPI Transaction ID";
    if (f.paymentMethod === "bank_transfer" && !String(f.transactionId || "").trim()) return "Enter the Bank Transaction ID / Ref";
    if (f.paymentMethod === "cheque" && !String(f.chequeNumber || "").trim()) return "Enter the Cheque Number";
    return "";
  };

  const handleCreate = async () => {
    const refProblem = missingPaymentRef(formData);
    if (refProblem) {
      addNotification({ type: "error", title: "Payment reference required", message: refProblem });
      return;
    }
    try {
      const branchToSend =
        user && user.role === "chairman" ? selectedBranch : user?.branchId;

      const payload: any = {
        date: formData.date || new Date().toISOString(),
        purpose: formData.purpose,
        amount: Number(formData.amount),
        paymentMethod: formData.paymentMethod,
        transactionId: formData.transactionId,
        chequeNumber: formData.chequeNumber,
        notes: formData.notes,
      };

      if (branchToSend) payload.branch = branchToSend;
      if (formData.client) payload.client = formData.client;

      const result = await dailyExpensesAPI.createExpense(payload);

      if (result && (result.data || result)) {
        const newItem = result.data || result;
        setExpenses((prev) => [newItem, ...prev]);
      }
      addNotification({
        type: "success",
        title: "Created",
        message: "Expense added",
      });
      setShowForm(false);
      setShowForm(false);
      setFormData({
        date: "",
        purpose: "",
        amount: "",
        paymentMethod: "cash",
        transactionId: "",
        chequeNumber: "",
        notes: "",
        client: "",
      });
    } catch (error) {
      addNotification({
        type: "error",
        title: "Error",
        message: "Failed to add expense",
      });
    }
  };

  const handleEdit = (expense: any) => {
    setEditingId(expense._id);
    setEditFormData({
      date: expense.date
        ? new Date(expense.date).toISOString().split("T")[0]
        : "",
      purpose: expense.purpose || "",
      amount: expense.amount?.toString() || "",
      paymentMethod: expense.paymentMethod || "cash",
      transactionId: expense.transactionId || "",
      chequeNumber: expense.chequeNumber || "",
      notes: expense.notes || "",
      client: expense.client?._id || expense.client || "",
      branch:
        typeof expense.branch === "object"
          ? expense.branch._id
          : expense.branch,
    });
    setShowEditModal(true);
  };

  const handleUpdate = async () => {
    if (!editingId) return;
    const refProblem = missingPaymentRef(editFormData);
    if (refProblem) {
      addNotification({ type: "error", title: "Payment reference required", message: refProblem });
      return;
    }
    try {
      const payload: any = {
        date: editFormData.date || new Date().toISOString(),
        purpose: editFormData.purpose,
        amount: Number(editFormData.amount),
        paymentMethod: editFormData.paymentMethod,
        transactionId: editFormData.transactionId,
        chequeNumber: editFormData.chequeNumber,
        notes: editFormData.notes,
      };

      if (editFormData.branch) payload.branch = editFormData.branch;
      if (editFormData.client) payload.client = editFormData.client;

      const result = await dailyExpensesAPI.updateExpense(editingId, payload);
      const updated = result.data || result;
      setExpenses((prev) =>
        prev.map((exp) => (exp._id === editingId ? updated : exp)),
      );
      addNotification({
        type: "success",
        title: "Updated",
        message: "Expense updated successfully",
      });
      setShowEditModal(false);
      setEditingId(null);
      setEditFormData({
        date: "",
        purpose: "",
        amount: "",
        notes: "",
        client: "",
        branch: "",
      });
    } catch (error) {
      addNotification({
        type: "error",
        title: "Error",
        message: "Failed to update expense",
      });
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this expense?")) return;
    try {
      await dailyExpensesAPI.deleteExpense(id);
      addNotification({
        type: "success",
        title: "Deleted",
        message: "Expense deleted",
      });
      fetchExpenses();
    } catch (error) {
      addNotification({
        type: "error",
        title: "Error",
        message: "Failed to delete expense",
      });
    }
  };

  const filteredExpenses = expenses.filter((exp: any) => {
    if (filterPurpose !== "all" && exp.purpose !== filterPurpose) return false;
    if (filterDateFrom) {
      const d = new Date(exp.date || exp.createdAt);
      if (d < new Date(filterDateFrom)) return false;
    }
    if (filterDateTo) {
      const d = new Date(exp.date || exp.createdAt);
      if (d > new Date(filterDateTo + "T23:59:59")) return false;
    }
    if (filterSearch.trim()) {
      const q = filterSearch.trim().toLowerCase();
      const purpose = (exp.purpose || "").toLowerCase();
      const clientName = (exp.client?.name || "").toLowerCase();
      const notes = (exp.notes || "").toLowerCase();
      const paidBy = (exp.paidBy?.name || "").toLowerCase();
      if (
        !purpose.includes(q) &&
        !clientName.includes(q) &&
        !notes.includes(q) &&
        !paidBy.includes(q)
      )
        return false;
    }
    return true;
  });

  return (
    <div className="space-y-6 page-animate w-full">
      {}

      {showForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="crm-popup-heading sticky top-0 px-6 py-4 flex justify-between items-center">
              <div>
                <h3 className="text-xl font-bold">Add New Expense</h3>
                <p className="text-sm mt-1">
                  Create a new daily expense record
                </p>
              </div>
              <button
                onClick={() => setShowForm(false)}
                aria-label="Close"
                className="text-gray-500 hover:text-gray-700 transition"
              >
                <Plus className="w-6 h-6 rotate-45" />
              </button>
            </div>

            <div className="p-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {}
                <div className="space-y-6">
                  {}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Date <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={formData.date}
                      onChange={(e) =>
                        setFormData({ ...formData, date: e.target.value })
                      }
                      className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent text-base"
                      style={{ WebkitAppearance: "none", appearance: "none" }}
                    />
                    {formData.date && (
                      <p className="mt-1 text-xs text-gray-500">
                        {formatDateDMY(formData.date)}
                      </p>
                    )}
                  </div>

                  {}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Amount (₹) <span className="text-red-500">*</span>
                    </label>
                    <input
                      placeholder="Enter amount"
                      type="text"
                      value={formData.amount}
                      onChange={(e) =>
                        setFormData({ ...formData, amount: e.target.value })
                      }
                      className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    />
                  </div>

                  {}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Purpose <span className="text-red-500">*</span>
                    </label>
                    <div className="flex items-center space-x-2">
                      <div className="relative flex-1">
                        <button
                          type="button"
                          onClick={() =>
                            setIsFormPurposeDropdownOpen(
                              !isFormPurposeDropdownOpen,
                            )
                          }
                          className={`w-full flex items-center justify-between p-2.5 bg-white border ${
                            isFormPurposeDropdownOpen
                              ? "border-primary-500 ring-2 ring-primary-500/20"
                              : "border-gray-300"
                          } rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-primary-400`}
                        >
                          <span className="truncate">
                            {formData.purpose || "-- Select purpose --"}
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                              isFormPurposeDropdownOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                        {isFormPurposeDropdownOpen && (
                          <>
                            <div
                              className="fixed inset-0 z-[60]"
                              onClick={() =>
                                setIsFormPurposeDropdownOpen(false)
                              }
                            />
                            <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 max-h-60 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-200">
                              <button
                                type="button"
                                onClick={() => {
                                  setFormData({ ...formData, purpose: "" });
                                  setIsFormPurposeDropdownOpen(false);
                                }}
                                className="w-full text-left px-4 py-2 text-sm text-gray-500 hover:bg-gray-50 border-b border-gray-50 italic"
                              >
                                -- Select purpose --
                              </button>
                              {purposes.map((p) => (
                                <button
                                  key={p._id || p.id || p.name}
                                  type="button"
                                  onClick={() => {
                                    setFormData({
                                      ...formData,
                                      purpose: p.name,
                                    });
                                    setIsFormPurposeDropdownOpen(false);
                                  }}
                                  className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                                    formData.purpose === p.name
                                      ? "bg-primary-50 text-primary-700 font-bold"
                                      : "text-gray-700 hover:bg-primary-50/50"
                                  }`}
                                >
                                  {p.name}
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                      </div>
                      <button
                        onClick={() => setShowAddPurpose(true)}
                        className="px-3 py-2.5 border border-gray-300 rounded-lg bg-gray-50 hover:bg-gray-100 transition text-sm"
                        title="Add purpose"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => {
                          const selected = purposes.find(
                            (p) => p.name === formData.purpose,
                          );
                          if (!selected) return setEditingPurposeId(null);
                          setEditingPurposeId(
                            selected._id || selected.id || null,
                          );
                          setEditingPurposeName(selected.name || "");
                        }}
                        className={ACTION_BTN.edit}
                        title="Edit purpose"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {}
                <div className="space-y-6">
                  {}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Payment Method
                    </label>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() =>
                          setIsFormPaymentMethodDropdownOpen(
                            !isFormPaymentMethodDropdownOpen,
                          )
                        }
                        className={`w-full flex items-center justify-between p-2.5 bg-white border ${
                          isFormPaymentMethodDropdownOpen
                            ? "border-primary-500 ring-2 ring-primary-500/20"
                            : "border-gray-300"
                        } rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-primary-400`}
                      >
                        <span className="truncate capitalize">
                          {formData.paymentMethod
                            ? formData.paymentMethod.replace("_", " ")
                            : "Cash"}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                            isFormPaymentMethodDropdownOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>
                      {isFormPaymentMethodDropdownOpen && (
                        <>
                          <div
                            className="fixed inset-0 z-[60]"
                            onClick={() =>
                              setIsFormPaymentMethodDropdownOpen(false)
                            }
                          />
                          <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200">
                            {[
                              { id: "cash", label: "Cash" },
                              { id: "upi", label: "UPI" },
                              { id: "bank_transfer", label: "Bank Transfer" },
                              { id: "cheque", label: "Cheque" },
                            ].map((method) => (
                              <button
                                key={method.id}
                                type="button"
                                onClick={() => {
                                  setFormData({
                                    ...formData,
                                    paymentMethod: method.id,
                                  });
                                  setIsFormPaymentMethodDropdownOpen(false);
                                }}
                                className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                                  formData.paymentMethod === method.id
                                    ? "bg-primary-50 text-primary-700 font-bold"
                                    : "text-gray-700 hover:bg-primary-50/50"
                                }`}
                              >
                                {method.label}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {}
                  {formData.paymentMethod === "upi" && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Transaction ID <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={formData.transactionId}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            transactionId: e.target.value,
                          })
                        }
                        placeholder="Enter UPI details"
                        className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      />
                    </div>
                  )}
                  {formData.paymentMethod === "bank_transfer" && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Transaction ID / Ref{" "}
                        <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={formData.transactionId}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            transactionId: e.target.value,
                          })
                        }
                        placeholder="Enter Bank Ref"
                        className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      />
                    </div>
                  )}
                  {formData.paymentMethod === "cheque" && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Cheque Number <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={formData.chequeNumber}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            chequeNumber: e.target.value,
                          })
                        }
                        placeholder="Enter Cheque No"
                        className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      />
                    </div>
                  )}

                  {}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Client (Optional)
                    </label>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() =>
                          setIsFormClientDropdownOpen(!isFormClientDropdownOpen)
                        }
                        className={`w-full flex items-center justify-between p-2.5 bg-white border ${
                          isFormClientDropdownOpen
                            ? "border-primary-500 ring-2 ring-primary-500/20"
                            : "border-gray-300"
                        } rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-primary-400`}
                      >
                        <span className="truncate">
                          {formData.client
                            ? clients.find((c) => c._id === formData.client)
                                ?.name ||
                              clients.find((c) => c._id === formData.client)
                                ?.email ||
                              formData.client
                            : "-- Select client --"}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                            isFormClientDropdownOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>
                      {isFormClientDropdownOpen && (
                        <>
                          <div
                            className="fixed inset-0 z-[60]"
                            onClick={() => setIsFormClientDropdownOpen(false)}
                          />
                          <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 max-h-60 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-200">
                            <button
                              type="button"
                              onClick={() => {
                                setFormData({ ...formData, client: "" });
                                setIsFormClientDropdownOpen(false);
                              }}
                              className="w-full text-left px-4 py-2 text-sm text-gray-500 hover:bg-gray-50 border-b border-gray-50 italic"
                            >
                              -- Select client --
                            </button>
                            {clients.map((c) => (
                              <button
                                key={c._id}
                                type="button"
                                onClick={() => {
                                  setFormData({ ...formData, client: c._id });
                                  setIsFormClientDropdownOpen(false);
                                }}
                                className={`w-full text-left px-4 py-2 text-sm transition-colors border-b border-gray-50 last:border-0 ${
                                  formData.client === c._id
                                    ? "bg-primary-50 text-primary-700 font-bold"
                                    : "text-gray-700 hover:bg-primary-50/50"
                                }`}
                              >
                                <ClientName name={c.name} id={c._id} /> {c.email ? `(${c.email})` : ""}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {}
              {user && user.role === "chairman" ? (
                <div className="mt-4">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Branch <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        setIsFormBranchDropdownOpen(!isFormBranchDropdownOpen)
                      }
                      className={`w-full flex items-center justify-between p-2.5 bg-white border ${
                        isFormBranchDropdownOpen
                          ? "border-primary-500 ring-2 ring-primary-500/20"
                          : "border-gray-300"
                      } rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-primary-400`}
                    >
                      <span className="truncate">
                        {selectedBranch
                          ? branches.find((b) => b._id === selectedBranch)
                              ?.name ||
                            branches.find((b) => b._id === selectedBranch)
                              ?.companyName ||
                            branches.find((b) => b._id === selectedBranch)
                              ?.code ||
                            selectedBranch
                          : "-- Select branch --"}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                          isFormBranchDropdownOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {isFormBranchDropdownOpen && (
                      <>
                        <div
                          className="fixed inset-0 z-[60]"
                          onClick={() => setIsFormBranchDropdownOpen(false)}
                        />
                        <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 max-h-60 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-200">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedBranch("");
                              setIsFormBranchDropdownOpen(false);
                            }}
                            className="w-full text-left px-4 py-2 text-sm text-gray-500 hover:bg-gray-50 border-b border-gray-50 italic"
                          >
                            -- Select branch --
                          </button>
                          {branches.map((b) => (
                            <button
                              key={b._id}
                              type="button"
                              onClick={() => {
                                setSelectedBranch(b._id);
                                setIsFormBranchDropdownOpen(false);
                              }}
                              className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                                selectedBranch === b._id
                                  ? "bg-primary-50 text-primary-700 font-bold"
                                  : "text-gray-700 hover:bg-primary-50/50"
                              }`}
                            >
                              {b.name || b.companyName || b.code}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              ) : (
                user?.branchId && (
                  <div className="mt-4">
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Branch
                    </label>
                    <div className="p-2.5 border border-gray-200 rounded-lg bg-gray-50 text-gray-600">
                      {getBranchName(user.branchId)}
                    </div>
                  </div>
                )
              )}

              {}
              <div className="mt-4">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Notes (Optional)
                </label>
                <textarea
                  placeholder="Enter any additional notes..."
                  value={formData.notes}
                  onChange={(e) =>
                    setFormData({ ...formData, notes: e.target.value })
                  }
                  rows={3}
                  className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                />
              </div>

              {}
              {showAddPurpose && (
                <div className="mt-4 p-4 bg-gray-50 border border-gray-200 rounded-lg">
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">
                    Add New Purpose
                  </h4>
                  <div className="purpose-edit-row">
                    <input
                      placeholder="Enter purpose name"
                      value={newPurposeName}
                      onChange={(e) => setNewPurposeName(e.target.value)}
                      className="flex-1 p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
                    />
                    <button
                      onClick={async () => {
                        if (!newPurposeName || !newPurposeName.trim()) return;
                        try {
                          const res = await dailyExpensesAPI.createPurpose({
                            name: newPurposeName.trim(),
                          });
                          const created = (res && (res.data || res)) || res;
                          setPurposes((prev) => [created, ...prev]);
                          setFormData({
                            ...formData,
                            purpose: created.name || created,
                          });
                          setNewPurposeName("");
                          setShowAddPurpose(false);
                          addNotification({
                            type: "success",
                            title: "Added",
                            message: "Purpose added",
                          });
                        } catch (err: any) {
                          addNotification({
                            type: "error",
                            title: "Error",
                            message:
                              err?.response?.data?.message ||
                              "Failed to add purpose",
                          });
                        }
                      }}
                      className="purpose-icon-btn is-save"
                      aria-label="Save purpose"
                      title="Save"
                    >
                      <Check className="w-5 h-5" />
                    </button>
                    <button
                      onClick={() => {
                        setShowAddPurpose(false);
                        setNewPurposeName("");
                      }}
                      className="purpose-icon-btn"
                      aria-label="Cancel"
                      title="Cancel"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              )}

              {}
              {editingPurposeId && (
                <div className="mt-4 p-4 bg-secondary-50 border border-secondary-200 rounded-lg">
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">
                    Edit Purpose
                  </h4>
                  <div className="purpose-edit-row">
                    <input
                      placeholder="Edit purpose name"
                      value={editingPurposeName}
                      onChange={(e) => setEditingPurposeName(e.target.value)}
                      className="flex-1 p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-secondary-500"
                    />
                    <button
                      onClick={async () => {
                        if (!editingPurposeName || !editingPurposeName.trim())
                          return;
                        try {
                          const res = await dailyExpensesAPI.updatePurpose(
                            editingPurposeId as string,
                            { name: editingPurposeName.trim() },
                          );
                          const updated = (res && (res.data || res)) || res;
                          setPurposes((prev) =>
                            prev.map((p) =>
                              p._id === updated._id ? updated : p,
                            ),
                          );
                          if (
                            formData.purpose &&
                            formData.purpose ===
                              purposes.find((p) => p._id === updated._id)?.name
                          ) {
                            setFormData({ ...formData, purpose: updated.name });
                          }
                          setEditingPurposeId(null);
                          setEditingPurposeName("");
                          addNotification({
                            type: "success",
                            title: "Updated",
                            message: "Purpose updated",
                          });
                        } catch (err: any) {
                          addNotification({
                            type: "error",
                            title: "Error",
                            message:
                              err?.response?.data?.message ||
                              "Failed to update purpose",
                          });
                        }
                      }}
                      className="purpose-icon-btn is-save"
                      aria-label="Save purpose"
                      title="Save"
                    >
                      <Check className="w-5 h-5" />
                    </button>
                    <button
                      onClick={() => {
                        setEditingPurposeId(null);
                        setEditingPurposeName("");
                      }}
                      className="purpose-icon-btn"
                      aria-label="Cancel"
                      title="Cancel"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              )}

              {}
              <div className="flex justify-end space-x-3 mt-6">
                <button
                  onClick={() => {
                    setShowForm(false);
                    setFormData({
                      date: "",
                      purpose: "",
                      amount: "",
                      notes: "",
                      client: "",
                    });
                  }}
                  className="px-5 py-2.5 border border-gray-300 rounded-lg hover:bg-gray-50 transition font-medium"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreate}
                  className="px-5 py-2.5 bg-primary  text-white rounded-lg hover:bg-primary  transition font-medium flex items-center"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Save Expense
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showFixedExpenses && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-40 p-4">
          <div className="fixed-expenses-dialog">
            <FixedExpenses onClose={() => setShowFixedExpenses(false)} />
          </div>
        </div>
      )}

      {}
      {showEditModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="crm-popup-heading sticky top-0 px-6 py-4">
              <h3 className="text-xl font-bold">Edit Expense</h3>
              <p className="text-primary-100 text-sm mt-1">
                Update expense details
              </p>
            </div>

            <div className="p-6 space-y-4">
              {}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  value={editFormData.date}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, date: e.target.value })
                  }
                  className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent text-base"
                  style={{ WebkitAppearance: "none", appearance: "none" }}
                />
                {editFormData.date && (
                  <p className="mt-1 text-xs text-gray-500">
                    {formatDateDMY(editFormData.date)}
                  </p>
                )}
              </div>

              {}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Amount (₹) <span className="text-red-500">*</span>
                </label>
                <input
                  placeholder="Enter amount"
                  type="text"
                  value={editFormData.amount}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, amount: e.target.value })
                  }
                  className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                />
              </div>

              {}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Payment Method
                </label>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() =>
                      setIsEditFormPaymentMethodDropdownOpen(
                        !isEditFormPaymentMethodDropdownOpen,
                      )
                    }
                    className={`w-full flex items-center justify-between p-2.5 bg-white border ${
                      isEditFormPaymentMethodDropdownOpen
                        ? "border-primary-500 ring-2 ring-primary-500/20"
                        : "border-gray-300"
                    } rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-primary-400`}
                  >
                    <span className="truncate capitalize">
                      {editFormData.paymentMethod
                        ? editFormData.paymentMethod.replace("_", " ")
                        : "Cash"}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                        isEditFormPaymentMethodDropdownOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isEditFormPaymentMethodDropdownOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-[60]"
                        onClick={() =>
                          setIsEditFormPaymentMethodDropdownOpen(false)
                        }
                      />
                      <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200">
                        {[
                          { id: "cash", label: "Cash" },
                          { id: "upi", label: "UPI" },
                          { id: "bank_transfer", label: "Bank Transfer" },
                          { id: "cheque", label: "Cheque" },
                        ].map((method) => (
                          <button
                            key={method.id}
                            type="button"
                            onClick={() => {
                              setEditFormData({
                                ...editFormData,
                                paymentMethod: method.id,
                              });
                              setIsEditFormPaymentMethodDropdownOpen(false);
                            }}
                            className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                              editFormData.paymentMethod === method.id
                                ? "bg-primary-50 text-primary-700 font-bold"
                                : "text-gray-700 hover:bg-primary-50/50"
                            }`}
                          >
                            {method.label}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>

              {}
              {editFormData.paymentMethod === "upi" && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Transaction ID <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={editFormData.transactionId}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        transactionId: e.target.value,
                      })
                    }
                    placeholder="Enter UPI details"
                    className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  />
                </div>
              )}
              {editFormData.paymentMethod === "bank_transfer" && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Transaction ID / Ref <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={editFormData.transactionId}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        transactionId: e.target.value,
                      })
                    }
                    placeholder="Enter Bank Ref"
                    className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  />
                </div>
              )}
              {editFormData.paymentMethod === "cheque" && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Cheque Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={editFormData.chequeNumber}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        chequeNumber: e.target.value,
                      })
                    }
                    placeholder="Enter Cheque No"
                    className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  />
                </div>
              )}

              {}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Purpose <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() =>
                      setIsEditFormPurposeDropdownOpen(
                        !isEditFormPurposeDropdownOpen,
                      )
                    }
                    className={`w-full flex items-center justify-between p-2.5 bg-white border ${
                      isEditFormPurposeDropdownOpen
                        ? "border-primary-500 ring-2 ring-primary-500/20"
                        : "border-gray-300"
                    } rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-primary-400`}
                  >
                    <span className="truncate">
                      {editFormData.purpose || "-- Select purpose --"}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                        isEditFormPurposeDropdownOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isEditFormPurposeDropdownOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-[60]"
                        onClick={() => setIsEditFormPurposeDropdownOpen(false)}
                      />
                      <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 max-h-60 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-200">
                        <button
                          type="button"
                          onClick={() => {
                            setEditFormData({ ...editFormData, purpose: "" });
                            setIsEditFormPurposeDropdownOpen(false);
                          }}
                          className="w-full text-left px-4 py-2 text-sm text-gray-500 hover:bg-gray-50 border-b border-gray-50 italic"
                        >
                          -- Select purpose --
                        </button>
                        {purposes.map((p) => (
                          <button
                            key={p._id || p.id || p.name}
                            type="button"
                            onClick={() => {
                              setEditFormData({
                                ...editFormData,
                                purpose: p.name,
                              });
                              setIsEditFormPurposeDropdownOpen(false);
                            }}
                            className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                              editFormData.purpose === p.name
                                ? "bg-primary-50 text-primary-700 font-bold"
                                : "text-gray-700 hover:bg-primary-50/50"
                            }`}
                          >
                            {p.name}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>

              {}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Client (Optional)
                </label>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() =>
                      setIsEditFormClientDropdownOpen(
                        !isEditFormClientDropdownOpen,
                      )
                    }
                    className={`w-full flex items-center justify-between p-2.5 bg-white border ${
                      isEditFormClientDropdownOpen
                        ? "border-primary-500 ring-2 ring-primary-500/20"
                        : "border-gray-300"
                    } rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-primary-400`}
                  >
                    <span className="truncate">
                      {editFormData.client
                        ? clients.find((c) => c._id === editFormData.client)
                            ?.name ||
                          clients.find((c) => c._id === editFormData.client)
                            ?.email ||
                          editFormData.client
                        : "-- Select client --"}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                        isEditFormClientDropdownOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isEditFormClientDropdownOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-[60]"
                        onClick={() => setIsEditFormClientDropdownOpen(false)}
                      />
                      <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 max-h-60 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-200">
                        <button
                          type="button"
                          onClick={() => {
                            setEditFormData({ ...editFormData, client: "" });
                            setIsEditFormClientDropdownOpen(false);
                          }}
                          className="w-full text-left px-4 py-2 text-sm text-gray-500 hover:bg-gray-50 border-b border-gray-50 italic"
                        >
                          -- Select client --
                        </button>
                        {clients.map((c) => (
                          <button
                            key={c._id}
                            type="button"
                            onClick={() => {
                              setEditFormData({
                                ...editFormData,
                                client: c._id,
                              });
                              setIsEditFormClientDropdownOpen(false);
                            }}
                            className={`w-full text-left px-4 py-2 text-sm transition-colors border-b border-gray-50 last:border-0 ${
                              editFormData.client === c._id
                                ? "bg-primary-50 text-primary-700 font-bold"
                                : "text-gray-700 hover:bg-primary-50/50"
                            }`}
                          >
                            <ClientName name={c.name} id={c._id} /> {c.email ? `(${c.email})` : ""}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>

              {}
              {user && user.role === "chairman" ? (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Branch <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        setIsEditFormBranchDropdownOpen(
                          !isEditFormBranchDropdownOpen,
                        )
                      }
                      className={`w-full flex items-center justify-between p-2.5 bg-white border ${
                        isEditFormBranchDropdownOpen
                          ? "border-primary-500 ring-2 ring-primary-500/20"
                          : "border-gray-300"
                      } rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-primary-400`}
                    >
                      <span className="truncate">
                        {editFormData.branch
                          ? branches.find((b) => b._id === editFormData.branch)
                              ?.name ||
                            branches.find((b) => b._id === editFormData.branch)
                              ?.companyName ||
                            branches.find((b) => b._id === editFormData.branch)
                              ?.code ||
                            editFormData.branch
                          : "-- Select branch --"}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                          isEditFormBranchDropdownOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {isEditFormBranchDropdownOpen && (
                      <>
                        <div
                          className="fixed inset-0 z-[60]"
                          onClick={() => setIsEditFormBranchDropdownOpen(false)}
                        />
                        <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 max-h-60 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-200">
                          <button
                            type="button"
                            onClick={() => {
                              setEditFormData({ ...editFormData, branch: "" });
                              setIsEditFormBranchDropdownOpen(false);
                            }}
                            className="w-full text-left px-4 py-2 text-sm text-gray-500 hover:bg-gray-50 border-b border-gray-50 italic"
                          >
                            -- Select branch --
                          </button>
                          {branches.map((b) => (
                            <button
                              key={b._id}
                              type="button"
                              onClick={() => {
                                setEditFormData({
                                  ...editFormData,
                                  branch: b._id,
                                });
                                setIsEditFormBranchDropdownOpen(false);
                              }}
                              className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                                editFormData.branch === b._id
                                  ? "bg-primary-50 text-primary-700 font-bold"
                                  : "text-gray-700 hover:bg-primary-50/50"
                              }`}
                            >
                              {b.name || b.companyName || b.code}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              ) : (
                editFormData.branch && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Branch
                    </label>
                    <div className="p-2.5 border border-gray-200 rounded-lg bg-gray-50 text-gray-600">
                      {getBranchName(editFormData.branch)}
                    </div>
                  </div>
                )
              )}

              {}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Notes (Optional)
                </label>
                <textarea
                  placeholder="Enter any additional notes..."
                  value={editFormData.notes}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, notes: e.target.value })
                  }
                  rows={3}
                  className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                />
              </div>
            </div>

            {}
            <div className="sticky bottom-0 bg-gray-50 px-6 py-4 rounded-b-lg flex justify-end space-x-3 border-t border-gray-200">
              <button
                onClick={() => {
                  setShowEditModal(false);
                  setEditingId(null);
                  setEditFormData({
                    date: "",
                    purpose: "",
                    amount: "",
                    notes: "",
                    client: "",
                    branch: "",
                  });
                }}
                className="px-5 py-2.5 border border-gray-300 rounded-lg hover:bg-gray-100 transition font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleUpdate}
                className="px-5 py-2.5 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition font-medium flex items-center"
              >
                <Edit className="w-4 h-4 mr-2" />
                Update Expense
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid expense-summary-grid" aria-label="Expense summary">
        {loading ? <ExpenseCardSkeleton /> : <DashboardMetricCard title="Today's expense" value={rupees(todayTotal)} icon={CalendarDays} detail="Today" />}
        {loading ? <ExpenseCardSkeleton /> : <DashboardMetricCard title="Monthly expense" value={rupees(monthTotal)} icon={Calendar} detail="Daily expenses this month" />}
        {user?.role !== "client" && <>
          {fixedLoading ? <ExpenseCardSkeleton /> : <DashboardMetricCard title="Fixed expenses" value={fixedSummary ? rupees(fixedSummary.total) : "Unavailable"} icon={Wallet} detail="Due this month" />}
          {fixedLoading ? <ExpenseCardSkeleton /> : <DashboardMetricCard title="Fixed paid" value={fixedSummary ? rupees(fixedSummary.paid) : "Unavailable"} icon={CheckCircle2} detail="Paid for this month" />}
        </>}
        {loading ? <ExpenseCardSkeleton /> : <div className="crm-activity-card expense-top-purpose">
          <span className="crm-activity-icon"><Trophy width={19} height={19} aria-hidden="true" /></span>
          <div className="crm-activity-main">
            <p>Top purpose</p>
            <strong title={topPurpose?.[0]}>{topPurpose?.[0] || "—"}</strong>
            <small>{topPurpose ? `${rupees(topPurpose[1])} this month` : "No expenses this month"}</small>
          </div>
        </div>}
      </div>

      {/* Expense toolbar */}
      <div data-own-filters className="payment-filter-row expense-filter-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
          <input type="text" placeholder="Search purpose, client, notes..." value={filterSearch}
            onChange={e => setFilterSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm border rounded-lg" />
        </div>
        <div className="crm-client-filters"
          onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setIsFilterPurposeOpen(false); }}
          onKeyDown={e => { if (e.key === "Escape") setIsFilterPurposeOpen(false); }}>
          <button type="button" className="crm-client-filter-trigger" aria-expanded={isFilterPurposeOpen}
            onClick={() => setIsFilterPurposeOpen(open => !open)}>
            <Filter size={16} /> Filters <ChevronDown size={14} />
          </button>
          {isFilterPurposeOpen && <div className="crm-client-filter-panel payment-filter-panel">
            <label>Purpose
              <select value={filterPurpose} onChange={e => setFilterPurpose(e.target.value)}>
                <option value="all">All Purposes</option>
                {Array.from(new Set(expenses.map(e => e.purpose).filter(Boolean))).sort().map((purpose: any) =>
                  <option key={purpose} value={purpose}>{purpose}</option>)}
              </select>
            </label>
            <label>From date
              <input type="date" value={filterDateFrom} max={filterDateTo || undefined}
                onChange={e => setFilterDateFrom(e.target.value)} />
            </label>
            <label>To date
              <input type="date" value={filterDateTo} min={filterDateFrom || undefined}
                onChange={e => setFilterDateTo(e.target.value)} />
            </label>
            <button type="button" onClick={() => { setFilterPurpose("all"); setFilterDateFrom(""); setFilterDateTo(""); }}>
              Reset filters
            </button>
          </div>}
        </div>
          <button
            onClick={() => setShowForm(true)}
            className="flex-1 md:flex-none inline-flex items-center justify-center px-5 py-2.5 bg-primary text-white rounded-xl hover:bg-primary/90 transition-all shadow-md shadow-primary/20 active:scale-95 gap-2 font-medium"
          >
            <Plus className="w-5 h-5" />
            <span>Add Expense</span>
          </button>
          <button
            onClick={() => setShowFixedExpenses((s) => !s)}
            className="flex-1 md:flex-none inline-flex items-center justify-center px-5 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 transition-all shadow-sm active:scale-95 gap-2 font-medium"
            title="Fixed Expenses"
            aria-label="Fixed Expenses"
            data-crm-mobile-icon="1"
          >
            <CalendarClock className="w-5 h-5" />
            <span>Fixed Expenses</span>
          </button>
          {canEditDesigns(user) && (
            <button
              type="button"
              onClick={() => setEditingTemplate(true)}
              aria-label="Receipt template"
              className="payment-record-button flex-1 md:flex-none inline-flex items-center justify-center px-5 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 transition-all shadow-sm active:scale-95 gap-2 font-medium"
            >
              <Palette className="w-5 h-5" />
              <span>Receipt template</span>
            </button>
          )}
      </div>
      {expenses.length !== filteredExpenses.length && (
        <p className="text-xs text-gray-400">Showing {filteredExpenses.length} of {expenses.length} expenses</p>
      )}

      {}
      <div className="expense-list-panel flex flex-col bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {loading ? (
          <PageSkeleton variant="table" />
        ) : expenses.length === 0 ? (
          <div className="text-center py-12">
            <IndianRupee className="w-12 h-12 mx-auto text-gray-300 mb-3" />
            <p className="text-gray-500 text-lg">No expenses recorded yet</p>
            <p className="text-gray-400 text-sm mt-1">
              Click "Add Expense" to get started
            </p>
          </div>
        ) : filteredExpenses.length === 0 ? (
          <div className="text-center py-12">
            <Search className="w-10 h-10 mx-auto text-gray-300 mb-3" />
            <p className="text-gray-500">No expenses match the filters</p>
            <button
              onClick={() => {
                setFilterSearch("");
                setFilterPurpose("all");
                setFilterDateFrom("");
                setFilterDateTo("");
              }}
              className="mt-3 text-sm text-primary underline"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <>
            {}
            <div className="md:hidden crm-separated-cards">
              {pager.rows(filteredExpenses).map((exp) => (
                <div key={exp._id} className="crm-separated-card p-4 hover:bg-gray-50 transition">
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="min-w-0 break-words">
                      <span className={categoryBadgeClass(exp.purpose)}>
                        {exp.purpose}
                      </span>
                      <p className="text-xs text-gray-400 mt-1">
                        {formatDateDMY(exp.date || exp.createdAt)}
                      </p>
                    </div>
                    <p className="shrink-0 text-base font-bold text-gray-900">
                      ₹{exp.amount?.toLocaleString("en-IN")}
                    </p>
                  </div>
                  {exp.client && (
                    <div className="payment-client-person text-sm text-gray-600 mb-1">
                      <ExpenseClientAvatar photo={clientPhotos[exp.client._id]} />
                      <span>
                        <span className="font-medium">Client:</span>{" "}
                        {exp.client.name}
                      </span>
                    </div>
                  )}
                  {exp.paidBy?.name && (
                    <div className="payment-client-person text-sm mb-1">
                      <ExpenseClientAvatar photo={exp.paidBy.avatarUrl} />
                      <span>{exp.paidBy.name}</span>
                    </div>
                  )}
                  {user && user.role === "chairman" && (
                    <p className="text-sm text-gray-600 mb-1">
                      <span className="font-medium">Branch:</span>{" "}
                      {getBranchName(exp.branch)}
                    </p>
                  )}
                  {exp.notes && (
                    <p className="text-xs text-gray-500 mb-2 truncate">
                      {exp.notes}
                    </p>
                  )}
                  <div className="flex items-center gap-2 mt-2">
                    <button
                      onClick={() => {
                        downloadExpenseVoucherPdf(exp).catch((e) =>
                          addNotification({
                            type: "error",
                            title: "Voucher",
                            message: e?.message || "Failed to create voucher",
                          }),
                        );
                      }}
                      className={ACTION_BTN.download}
                      title="Download Voucher"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleEdit(exp)}
                      className={ACTION_BTN.edit}
                      title="Edit"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(exp._id)}
                      className={ACTION_BTN.delete}
                      title="Delete"
                    >
                      <Trash className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {}
            <div className="hidden md:block overflow-x-auto">
              <table data-native-filters="1" className="w-full">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                      Date
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                      Purpose
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                      Amount
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                      Client
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                      Paid By
                    </th>
                    {user && user.role === "chairman" && (
                      <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                        Branch
                      </th>
                    )}
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                      Notes
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-100">
                  {pager.rows(filteredExpenses).map((exp) => (
                    <tr key={exp._id} className="hover:bg-gray-50 transition">
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {formatDateDMY(exp.date || exp.createdAt)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={categoryBadgeClass(exp.purpose)}>
                          {exp.purpose}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-gray-900">
                        ₹{exp.amount?.toLocaleString("en-IN")}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                        {exp.client ? (
                          <div className="payment-client-person">
                            <ExpenseClientAvatar photo={clientPhotos[exp.client._id]} />
                            <span>{exp.client.name}</span>
                          </div>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                        {exp.paidBy?.name ? <div className="payment-client-person">
                          <ExpenseClientAvatar photo={exp.paidBy.avatarUrl} />
                          <span>{exp.paidBy.name}</span>
                        </div> : "-"}
                      </td>
                      {user && user.role === "chairman" && (
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                          {getBranchName(exp.branch)}
                        </td>
                      )}
                      <td className="px-6 py-4 text-sm text-gray-700 max-w-xs truncate">
                        {exp.notes || <span className="text-gray-400">-</span>}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <div className="flex items-center space-x-2 flex-nowrap gap-1">
                          <button
                            onClick={() => {
                              downloadExpenseVoucherPdf(exp).catch((e) =>
                                addNotification({
                                  type: "error",
                                  title: "Voucher",
                                  message:
                                    e?.message || "Failed to create voucher",
                                }),
                              );
                            }}
                            className={ACTION_BTN.download}
                            title="Download Voucher"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          {/* WhatsApp expense confirmation — sent to the client/staff associated */}
                          {(() => {
                            const clientObj =
                              typeof exp.client === "object"
                                ? exp.client
                                : null;
                            const phone =
                              clientObj?.whatsapp ||
                              clientObj?.phone ||
                              exp.clientPhone ||
                              "";
                            const recipientName =
                              clientObj?.name || exp.paidBy?.name || "Staff";
                            const dateStr = exp.date
                              ? new Date(exp.date).toLocaleDateString("en-IN", {
                                  day: "2-digit",
                                  month: "short",
                                  year: "numeric",
                                })
                              : "";
                            return phone ? (
                              <WhatsAppButton
                                entityType="expense"
                                entityId={exp._id}
                                templateName="expense_confirmation"
                                templateDisplayName="Expense Confirmation"
                                recipientPhone={phone}
                                recipientName={recipientName}
                                recipientType="client"
                                size="sm"
                                label=""
                                variablePreview={[
                                  { label: "Recipient", value: recipientName },
                                  {
                                    label: "Expense",
                                    value: exp.purpose || "",
                                  },
                                  {
                                    label: "Amount",
                                    value: `₹${exp.amount || 0}`,
                                  },
                                  { label: "Date", value: dateStr },
                                  { label: "Status", value: "Confirmed" },
                                ]}
                                sendFn={() =>
                                  dailyExpensesAPI.sendWhatsAppPayout(exp._id)
                                }
                              />
                            ) : null;
                          })()}
                          <button
                            onClick={() => handleEdit(exp)}
                            className={ACTION_BTN.edit}
                            title="Edit"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(exp._id)}
                            className={ACTION_BTN.delete}
                            title="Delete"
                          >
                            <Trash className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PagerBar pager={pager} total={filteredExpenses.length} />
          </>
        )}
      </div>

      {}
      <div style={{ display: "none" }}>
        {selectedExpenseForPDF && (
          <ExpensePDFTemplate ref={pdfRef} data={selectedExpenseForPDF} />
        )}
      </div>
      {editingTemplate && (
        <Suspense fallback={null}>
          <ReceiptDesigner
            type="receipt-expense"
            onClose={() => setEditingTemplate(false)}
          />
        </Suspense>
      )}
    </div>
  );
};

export default DailyExpenses;

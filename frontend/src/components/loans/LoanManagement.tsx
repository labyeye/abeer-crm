import ClientName from "../dashboard/ClientName";
import React, { useEffect, useState } from "react";
import { PagerBar, usePager } from "../ui/Pager";
import { loanAPI, branchAPI, clientAPI } from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import StatCard from "../ui/StatCard";
import { SearchableSelect } from "../common/SearchableSelect";
import {
  CreditCard,
  Calendar,
  CheckCircle,
  ChevronDown,
  Plus,
  Search,
  Filter,
} from "lucide-react";
import { useNotification } from "../../contexts/NotificationContext";

const BANK_NAMES = [
  "State Bank of India", "HDFC Bank", "ICICI Bank", "Axis Bank", "Kotak Mahindra Bank",
  "Punjab National Bank", "Bank of Baroda", "Canara Bank", "Union Bank of India",
  "Bank of India", "Indian Bank", "Central Bank of India", "UCO Bank", "IDBI Bank",
  "IndusInd Bank", "YES Bank", "Federal Bank", "IDFC FIRST Bank", "Bandhan Bank",
  "AU Small Finance Bank", "Bihar Gramin Bank",
];

const BankNamePicker: React.FC<{ value: string; onChange: (value: string) => void }> = ({ value, onChange }) => {
  const [custom, setCustom] = useState(false);
  return custom ? (
    <div className="space-y-1">
      <input value={value} onChange={e => onChange(e.target.value)} placeholder="Enter bank name" className="w-full border px-3 py-2 rounded-lg" />
      <button type="button" className="text-xs text-teal-700" onClick={() => { setCustom(false); onChange(""); }}>Choose from bank list</button>
    </div>
  ) : (
    <SearchableSelect value={value} className="w-full flex items-center justify-between px-3 py-2 bg-white border rounded-lg text-sm"
      onChange={e => {
        if (e.target.value === "__custom__") { setCustom(true); onChange(""); }
        else onChange(e.target.value);
      }}>
      <option value="">Select bank</option>
      {value && !BANK_NAMES.includes(value) && <option value={value}>{value}</option>}
      {BANK_NAMES.map(bank => <option key={bank} value={bank}>{bank}</option>)}
      <option value="__custom__">Other bank</option>
    </SearchableSelect>
  );
};

const LoanManagement: React.FC = () => {
  const { addNotification } = useNotification();
  const { user } = useAuth();

  const getStatusBadgeClasses = (status: string) => {
    const baseClasses =
      "inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium";
    switch (status?.toLowerCase()) {
      case "active":
        return `${baseClasses} crm-badge-active`;
      case "paid":
      case "closed":
        return `${baseClasses} crm-badge-active`;
      case "overdue":
        return `${baseClasses} crm-pill-overdue`;
      case "pending":
        return `${baseClasses} bg-amber-100 text-amber-700`;
      default:
        return `${baseClasses} bg-gray-100 text-gray-700`;
    }
  };

  const getLoanStatus = (loan: any) => {
    const remaining = Number(loan.remainingAmount || 0);
    if (remaining <= 0) return "paid";

    const now = new Date();
    const repayments = Array.isArray(loan.repayments) ? loan.repayments : [];
    const paidThisMonth = repayments.some((r: any) => {
      if (!r?.date) return false;
      const d = new Date(r.date);
      return (
        d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
      );
    });
    if (paidThisMonth) return "active";

    const dateReceived = new Date(loan.dateReceived);
    let tenureInMonths = Number(loan.tenure || 0);
    if (loan.tenureUnit === "years") tenureInMonths *= 12;
    const dueDate = new Date(dateReceived);
    dueDate.setMonth(dueDate.getMonth() + tenureInMonths);
    if (now > dueDate && remaining > 0) return "overdue";
    return "active";
  };

  const getNormalizedMonthlyRate = (loan: any) => {
    const rawRate = Number(loan?.interestRate || 0);
    if (!rawRate || rawRate <= 0) return 0;

    const unit = String(loan?.interestPeriodUnit || "yearly").toLowerCase();
    const looksAnnualButMarkedMonthly = unit === "monthly" && rawRate > 3;

    if (unit === "monthly" && !looksAnnualButMarkedMonthly) {
      return rawRate / 100;
    }
    return rawRate / 100 / 12;
  };

  const [branches, setBranches] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [loans, setLoans] = useState<any[]>([]);
  const [loanSearch, setLoanSearch] = useState("");
  const [loanStatusFilter, setLoanStatusFilter] = useState("all");
  const [loanTypeFilter, setLoanTypeFilter] = useState("all");
  const pager = usePager([loanSearch, loanStatusFilter, loanTypeFilter]);
  const [loanFiltersOpen, setLoanFiltersOpen] = useState(false);
  const [summary, setSummary] = useState<any>({
    count: 0,
    totalTaken: 0,
    totalRemaining: 0,
    totalPaid: 0,
  });
  const [modalLoan, setModalLoan] = useState<any | null>(null);
  const [repayAmount, setRepayAmount] = useState<number | null>(null);
  const [repayDate, setRepayDate] = useState<string>(
    new Date().toISOString().slice(0, 10),
  );
  const [repayTransactionId, setRepayTransactionId] = useState("");
  const [showSchedule, setShowSchedule] = useState(false);
  const [schedule, setSchedule] = useState<any[]>([]);
  const emptyForm = {
    type: "bank",
    branch: "",
    amount: 0,
    dateReceived: new Date().toISOString().slice(0, 10),
    interestRate: 0,
    interestPeriodUnit: "yearly",
    tenure: 0,
    tenureUnit: "months",
    purpose: "",
  };
  const [form, setForm] = useState<any>(emptyForm);
  const [showAddModal, setShowAddModal] = useState(false);

  const [isTypeDropdownOpen, setIsTypeDropdownOpen] = useState(false);
  const [isBranchDropdownOpen, setIsBranchDropdownOpen] = useState(false);
  const [isClientDropdownOpen, setIsClientDropdownOpen] = useState(false);
  const [isInterestPeriodDropdownOpen, setIsInterestPeriodDropdownOpen] =
    useState(false);
  const [isTenureUnitDropdownOpen, setIsTenureUnitDropdownOpen] =
    useState(false);

  const [isEditTypeDropdownOpen, setIsEditTypeDropdownOpen] = useState(false);
  const [isEditBranchDropdownOpen, setIsEditBranchDropdownOpen] =
    useState(false);
  const [isEditClientDropdownOpen, setIsEditClientDropdownOpen] =
    useState(false);
  const [
    isEditInterestPeriodDropdownOpen,
    setIsEditInterestPeriodDropdownOpen,
  ] = useState(false);
  const [isEditTenureUnitDropdownOpen, setIsEditTenureUnitDropdownOpen] =
    useState(false);

  useEffect(() => {
    (async () => {
      try {
        const b: any = await branchAPI.getBranches();
        const allBranches = b.data || b || [];

        if (user?.branchId && user?.role !== "chairman") {
          const only = allBranches.filter(
            (br: any) => String(br._id) === String(user.branchId),
          );
          setBranches(only);

          setForm((f: any) => ({ ...f, branch: f.branch || user.branchId }));
        } else {
          setBranches(allBranches);
        }
      } catch (e) {}
      try {
        const c: any = await clientAPI.getClients();
        const allClients = [...(c.data || c || [])].sort((a: any, b: any) =>
          String(a.name || "").trim().localeCompare(
            String(b.name || "").trim(),
            "en",
            { sensitivity: "base", numeric: true },
          ),
        );
        if (user?.branchId && user?.role !== "chairman") {
          setClients(
            allClients.filter((cl: any) => {
              const cb = cl.branch?._id || cl.branch || cl.branchId || "";
              return String(cb) === String(user.branchId);
            }),
          );
        } else {
          setClients(allClients);
        }
      } catch (e) {}
      fetchLoans();
    })();
  }, [user]);

  const fetchLoans = async () => {
    try {
      const res: any = await loanAPI.listLoans();
      const loansList = res.data || res || [];

      const visibleLoans =
        user?.branchId && user?.role !== "chairman"
          ? (Array.isArray(loansList) ? loansList : []).filter((ln: any) => {
              const bid =
                ln.branch?._id ||
                ln.branch ||
                ln.branchId ||
                ln.loanBranch ||
                "";
              return String(bid) === String(user.branchId);
            })
          : Array.isArray(loansList)
            ? loansList
            : [];
      setLoans(visibleLoans);

      try {
        let totalTaken = 0,
          totalPaid = 0,
          totalRemaining = 0,
          totalRemainingWithInterest = 0,
          thisMonthEMI = 0;
        const now = new Date();
        (visibleLoans || []).forEach((ln: any) => {
          totalTaken += Number(ln.amount || 0);
          const paid = (ln.repayments || []).reduce(
            (s: number, r: any) => s + Number(r.amount || 0),
            0,
          );

          (ln.repayments || []).forEach((r: any) => {
            try {
              const rd = r.date
                ? new Date(r.date)
                : r.createdAt
                  ? new Date(r.createdAt)
                  : null;
              if (
                rd &&
                rd.getMonth() === now.getMonth() &&
                rd.getFullYear() === now.getFullYear()
              ) {
                thisMonthEMI += Number(r.amount || 0);
              }
            } catch (e) {}
          });
          totalPaid += paid;
          const principalRemaining = Number(ln.remainingAmount || 0);
          totalRemaining += principalRemaining;

          const msDiff = now.getTime() - new Date(ln.dateReceived).getTime();
          const daysSince = Math.floor(msDiff / (1000 * 60 * 60 * 24));
          let accrued = 0;
          if (daysSince > 5 && principalRemaining > 0) {
            const rate = Number(ln.interestRate || 0) / 100;
            accrued = principalRemaining * rate * (daysSince / 365);
            accrued = Math.round(accrued * 100) / 100;
          }
          totalRemainingWithInterest += principalRemaining + accrued;
        });
        setSummary({
          count: (visibleLoans || []).length,
          totalTaken: Math.round(totalTaken * 100) / 100,
          totalRemaining: Math.round(totalRemaining * 100) / 100,
          totalPaid: Math.round(totalPaid * 100) / 100,
          totalRemainingWithInterest:
            Math.round(totalRemainingWithInterest * 100) / 100,
          thisMonthEMI: Math.round(thisMonthEMI * 100) / 100,
        });
      } catch (err) {}
    } catch (e: any) {
      addNotification({
        type: "error",
        title: "Error",
        message: e?.message || "Failed to load loans",
      });
    }
  };

  const getBranchName = (loan: any) => {
    const branchObj = loan.branch;
    if (branchObj && typeof branchObj === "object")
      return branchObj.name || "-";
    const possibleId =
      loan.branch ||
      loan.branchId ||
      loan.loanBranch ||
      (loan.branch && loan.branch._id);
    if (!possibleId) return "-";
    const found = branches.find((b) => String(b._id) === String(possibleId));
    if (found) return found.name;

    return typeof possibleId === "string" ? possibleId : "-";
  };

  const openRepayModal = (loan: any) => {
    setModalLoan(loan);
    setRepayAmount(null);
    setRepayTransactionId("");
    setRepayDate(new Date().toISOString().slice(0, 10));
    setShowSchedule(false);
    setSchedule([]);
  };

  const openEditModal = (loan: any) => {
    setModalLoan({ ...loan, _editing: true });
    setForm({
      type: loan.type,
      branch: loan.branch?._id || loan.branch,
      bankName: loan.bankName || "",
      bankAccountNumber: loan.bankAccountNumber || "",
      bankBranch: loan.bankBranch || "",
      client: loan.client?._id || loan.client,
      amount: loan.amount || 0,
      dateReceived: new Date(loan.dateReceived).toISOString().slice(0, 10),
      interestRate: loan.interestRate || 0,
      interestPeriodUnit: loan.interestPeriodUnit || "yearly",
      tenure: loan.tenure || 0,
      tenureUnit: loan.tenureUnit || "months",
      purpose: loan.purpose || "",
    });
  };

  const handleSaveEdit = async () => {
    if (!modalLoan) return;
    try {
      const payload = { ...form };
      await loanAPI.updateLoan(modalLoan._id, payload);
      addNotification({
        type: "success",
        title: "Saved",
        message: "Loan updated",
      });
      fetchLoans();
      closeModal();
    } catch (e: any) {
      addNotification({
        type: "error",
        title: "Error",
        message: e?.response?.data?.message || e?.message || "Failed to update",
      });
    }
  };

  const handleDelete = async (loan: any) => {
    if (!window.confirm("Delete this loan? This is a soft delete.")) return;
    try {
      await loanAPI.deleteLoan(loan._id);
      addNotification({
        type: "success",
        title: "Deleted",
        message: "Loan deleted",
      });
      fetchLoans();
    } catch (e: any) {
      addNotification({
        type: "error",
        title: "Error",
        message: e?.response?.data?.message || e?.message || "Failed to delete",
      });
    }
  };

  const closeModal = () => {
    setModalLoan(null);
    setRepayAmount(null);
    setShowSchedule(false);
    setSchedule([]);
  };

  const computeFullPayPreview = (loan: any) => {
    const paidAt = new Date();
    const msDiff = paidAt.getTime() - new Date(loan.dateReceived).getTime();
    const daysSince = Math.floor(msDiff / (1000 * 60 * 60 * 24));
    let appliedInterest = 0;
    const principal = Number(loan.remainingAmount || loan.amount || 0);
    if (daysSince <= 5) appliedInterest = 0;
    else {
      const annualRate = getNormalizedMonthlyRate(loan) * 12;
      appliedInterest =
        Math.round(principal * annualRate * (daysSince / 365) * 100) / 100;
    }
    const total = Math.round((principal + appliedInterest) * 100) / 100;
    return { appliedInterest, total, daysSince };
  };

  const handleFullPay = async (loan: any) => {
    try {
      const confirmMsg = window.confirm("Confirm full payment for this loan?");
      if (!confirmMsg) return;
      const res: any = await loanAPI.repayLoan(loan._id, {
        full: true,
        date: repayDate,
        transactionId: repayTransactionId.trim(),
      });
      addNotification({
        type: "success",
        title: "Paid",
        message: `Paid ₹${res.paidAmount} (interest ₹${res.appliedInterest})`,
      });
      fetchLoans();

      try {
        window.dispatchEvent(new Event("loan:repay"));
        window.dispatchEvent(new Event("loan:updated"));
      } catch (e) {}
      closeModal();
    } catch (e: any) {
      addNotification({
        type: "error",
        title: "Error",
        message: e?.response?.data?.message || e?.message || "Failed to repay",
      });
    }
  };

  const handleCustomPay = async (loan: any) => {
    try {
      if (!repayAmount || repayAmount <= 0)
        return addNotification({
          type: "error",
          title: "Invalid",
          message: "Enter a positive amount",
        });
      await loanAPI.repayLoan(loan._id, {
        amount: repayAmount,
        date: repayDate,
        transactionId: repayTransactionId.trim(),
      });
      addNotification({
        type: "success",
        title: "Paid",
        message: `Paid ₹${repayAmount}`,
      });
      fetchLoans();

      try {
        window.dispatchEvent(new Event("loan:repay"));
        window.dispatchEvent(new Event("loan:updated"));
      } catch (e) {}
      closeModal();
    } catch (e: any) {
      addNotification({
        type: "error",
        title: "Error",
        message: e?.response?.data?.message || e?.message || "Failed to repay",
      });
    }
  };

  const generateEMISchedule = (loan: any) => {
    const principal = Number(loan.amount || 0);
    let months = Number(loan.tenure || 0);
    if (loan.tenureUnit === "years") months = months * 12;
    if (!months || months <= 0) return [];
    const monthlyRate = getNormalizedMonthlyRate(loan);
    const r = monthlyRate;
    const n = months;
    const emi =
      r === 0
        ? principal / n
        : (principal * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
    const scheduleArr: any[] = [];
    let outstanding = principal;
    let installmentDate = new Date(loan.dateReceived);
    for (let i = 1; i <= n; i++) {
      const interest = Math.round(outstanding * r * 100) / 100;
      const principalPart =
        i === n
          ? Math.round(outstanding * 100) / 100
          : Math.round((emi - interest) * 100) / 100;
      const amount = Math.round((principalPart + interest) * 100) / 100;
      outstanding = Math.max(
        0,
        Math.round((outstanding - principalPart) * 100) / 100,
      );
      installmentDate = new Date(
        installmentDate.setMonth(installmentDate.getMonth() + 1),
      );
      scheduleArr.push({
        instalment: i,
        date: new Date(installmentDate),
        principalPart,
        interest,
        amount,
        outstanding,
      });
    }
    return scheduleArr;
  };

  const computeScheduleTotals = (scheduleArr: any[]) => {
    const totalPrincipal = scheduleArr.reduce(
      (s, it) => s + (it.principalPart || 0),
      0,
    );
    const totalInterest = scheduleArr.reduce(
      (s, it) => s + (it.interest || 0),
      0,
    );
    const totalPayable = scheduleArr.reduce((s, it) => s + (it.amount || 0), 0);
    return {
      totalPrincipal: Math.round(totalPrincipal * 100) / 100,
      totalInterest: Math.round(totalInterest * 100) / 100,
      totalPayable: Math.round(totalPayable * 100) / 100,
    };
  };

  const openAddModal = () => {
    setForm({
      ...emptyForm,
      branch: user?.role !== "chairman" ? user?.branchId || "" : "",
    });
    setShowAddModal(true);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await loanAPI.createLoan(form);
      addNotification({
        type: "success",
        title: "Saved",
        message: "Loan recorded",
      });
      setShowAddModal(false);
      fetchLoans();
    } catch (e: any) {
      addNotification({
        type: "error",
        title: "Error",
        message: e?.response?.data?.message || e?.message || "Failed",
      });
    }
  };

  const filteredLoans = loans.filter(loan => {
    const query = loanSearch.trim().toLowerCase();
    const searchable = [loan.bankName, loan.client?.name, loan.purpose, loan.type, getBranchName(loan)]
      .filter(Boolean).join(" ").toLowerCase();
    return (!query || searchable.includes(query)) &&
      (loanStatusFilter === "all" || getLoanStatus(loan) === loanStatusFilter) &&
      (loanTypeFilter === "all" || loan.type === loanTypeFilter);
  });

  return (
    <div className="space-y-6 page-animate py-10">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900 tracking-tight">
            Loan Management
          </h1>
          <p className="text-sm md:text-base text-gray-500 mt-1">
            Track loans, EMIs and repayments
          </p>
        </div>

      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard
          title="Loans"
          value={summary.count || 0}
          icon={Calendar}
          iconColor="text-white"
          color={"bg-secondary"}
          gradient
        />

        <StatCard
          title="Total Taken"
          value={`₹${(summary.totalTaken || 0).toLocaleString("en-IN")}`}
          icon={CreditCard}
          iconColor="text-white"
          color={"bg-primary"}
          gradient
        />

        <StatCard
          title="This Month EMI"
          value={`₹${(summary.thisMonthEMI || 0).toLocaleString("en-IN")}`}
          icon={Calendar}
          iconColor="text-white"
          color={"bg-secondary"}
          gradient
        />

        <StatCard
          title="Total Paid"
          value={`₹${(summary.totalPaid || 0).toLocaleString("en-IN")}`}
          icon={CheckCircle}
          color={"bg-primary"}
          gradient
        />
      </div>
      <div className="loan-actions-row flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input type="text" placeholder="Search loans..." value={loanSearch}
            onChange={e => setLoanSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border rounded-xl text-sm" />
        </div>
        <div className="crm-client-filters"
          onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setLoanFiltersOpen(false); }}
          onKeyDown={e => { if (e.key === "Escape") setLoanFiltersOpen(false); }}>
          <button type="button" className="crm-client-filter-trigger" aria-expanded={loanFiltersOpen}
            onClick={() => setLoanFiltersOpen(open => !open)}>
            <Filter size={16} /> Filters <ChevronDown size={14} />
          </button>
          {loanFiltersOpen && <div className="crm-client-filter-panel">
            <label>Status
              <select value={loanStatusFilter} onChange={e => setLoanStatusFilter(e.target.value)}>
                {["all", "active", "paid", "overdue"].map(s => <option key={s} value={s}>{s === "all" ? "All Status" : s[0].toUpperCase() + s.slice(1)}</option>)}
              </select>
            </label>
            <label>Type
              <select value={loanTypeFilter} onChange={e => setLoanTypeFilter(e.target.value)}>
                <option value="all">All Types</option><option value="bank">Bank</option><option value="third_party">Third Party</option>
              </select>
            </label>
            <button type="button" onClick={() => { setLoanStatusFilter("all"); setLoanTypeFilter("all"); }}>Reset filters</button>
          </div>}
        </div>
        <button
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-primary text-white rounded-xl hover:bg-primary/90 transition-all shadow-md shadow-primary/20 active:scale-95 text-sm font-medium whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Add Loan</span>
        </button>
      </div>
      {showAddModal && (
        <div className="fixed inset-0 bg-black bg-opacity-40 z-50 flex items-center justify-center p-4">
          <div className="bg-white loan-form-dialog rounded-xl shadow-xl w-full max-w-5xl max-h-[90vh] overflow-y-auto p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              Add New Loan
            </h3>
            <form
              onSubmit={submit}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
            >
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1.5">
                  Type
                </label>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsTypeDropdownOpen(!isTypeDropdownOpen)}
                    className={`w-full flex items-center justify-between px-3 py-1.5 bg-white border ${isTypeDropdownOpen ? "border-primary ring-2 ring-primary/20" : "border-gray-300"} rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-gray-400`}
                  >
                    <span className="truncate">
                      {form.type === "bank" ? "Bank" : "Third Party"}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isTypeDropdownOpen ? "rotate-180" : ""}`}
                    />
                  </button>

                  {isTypeDropdownOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-10"
                        onClick={() => setIsTypeDropdownOpen(false)}
                      />
                      <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-20 py-1 animate-in fade-in slide-in-from-top-2 duration-200">
                        {[
                          { id: "bank", label: "Bank" },
                          { id: "third_party", label: "Third Party" },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setForm({ ...form, type: opt.id });
                              setIsTypeDropdownOpen(false);
                            }}
                            className={`w-full text-left px-4 py-2 text-sm transition-colors ${form.type === opt.id ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1.5">
                  Branch
                </label>
                <div className="relative">
                  <button
                    type="button"
                    disabled={!!user?.branchId && user?.role !== "chairman"}
                    onClick={() =>
                      setIsBranchDropdownOpen(!isBranchDropdownOpen)
                    }
                    className={`w-full flex items-center justify-between px-3 py-1.5 bg-white border ${isBranchDropdownOpen ? "border-primary ring-2 ring-primary/20" : !!user?.branchId && user?.role !== "chairman" ? "bg-gray-50 border-gray-200 cursor-not-allowed" : "border-gray-300"} rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-gray-400`}
                  >
                    <span className="truncate">
                      {form.branch
                        ? branches.find((b) => b._id === form.branch)?.name ||
                          "Select Branch"
                        : "Select Branch"}
                    </span>
                    {!(!!user?.branchId && user?.role !== "chairman") && (
                      <ChevronDown
                        className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isBranchDropdownOpen ? "rotate-180" : ""}`}
                      />
                    )}
                  </button>

                  {isBranchDropdownOpen &&
                    !(!!user?.branchId && user?.role !== "chairman") && (
                      <>
                        <div
                          className="fixed inset-0 z-10"
                          onClick={() => setIsBranchDropdownOpen(false)}
                        />
                        <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-20 py-1 animate-in fade-in slide-in-from-top-2 duration-200">
                          <button
                            type="button"
                            onClick={() => {
                              setForm({ ...form, branch: "" });
                              setIsBranchDropdownOpen(false);
                            }}
                            className={`w-full text-left px-4 py-2 text-sm transition-colors ${!form.branch ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                          >
                            -- Select --
                          </button>
                          {branches.map((b) => (
                            <button
                              key={b._id}
                              type="button"
                              onClick={() => {
                                setForm({ ...form, branch: b._id });
                                setIsBranchDropdownOpen(false);
                              }}
                              className={`w-full text-left px-4 py-2 text-sm transition-colors ${form.branch === b._id ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                            >
                              {b.name}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                </div>
              </div>

              {form.type === "bank" ? (
                <>
                  <div>
                    <label className="text-sm font-medium text-gray-700 block mb-1.5">
                      Bank Name
                    </label>
                    <BankNamePicker value={form.bankName || ""} onChange={bankName => setForm({ ...form, bankName })} />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-700 block mb-1.5">
                      Account No
                    </label>
                    <input
                      value={form.bankAccountNumber || ""}
                      onChange={(e) =>
                        setForm({ ...form, bankAccountNumber: e.target.value })
                      }
                      className="w-full border border-gray-300 px-3 py-1.5 rounded-lg text-sm shadow-sm focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-700 block mb-1.5">
                      Bank Branch
                    </label>
                    <input
                      value={form.bankBranch || ""}
                      onChange={(e) =>
                        setForm({ ...form, bankBranch: e.target.value })
                      }
                      className="w-full border border-gray-300 px-3 py-1.5 rounded-lg text-sm shadow-sm focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all"
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className="text-sm font-medium text-gray-700 block mb-1.5">
                    Name
                  </label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        setIsClientDropdownOpen(!isClientDropdownOpen)
                      }
                      className={`w-full flex items-center justify-between px-3 py-1.5 bg-white border ${isClientDropdownOpen ? "border-primary ring-2 ring-primary/20" : "border-gray-300"} rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-gray-400`}
                    >
                      <span className="truncate">
                        {form.client
                          ? clients.find((c) => c._id === form.client)?.name ||
                            "Select Name"
                          : "Select Name"}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isClientDropdownOpen ? "rotate-180" : ""}`}
                      />
                    </button>

                    {isClientDropdownOpen && (
                      <>
                        <div
                          className="fixed inset-0 z-10"
                          onClick={() => setIsClientDropdownOpen(false)}
                        />
                        <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-20 py-1 max-h-60 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-200">
                          <button
                            type="button"
                            onClick={() => {
                              setForm({ ...form, client: "" });
                              setIsClientDropdownOpen(false);
                            }}
                            className={`w-full text-left px-4 py-2 text-sm transition-colors ${!form.client ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                          >
                            -- Select Name --
                          </button>
                          {clients.map((c) => (
                            <button
                              key={c._id}
                              type="button"
                              onClick={() => {
                                setForm({ ...form, client: c._id });
                                setIsClientDropdownOpen(false);
                              }}
                              className={`w-full text-left px-4 py-2 text-sm transition-colors ${form.client === c._id ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                            >
                              <div className="font-medium"><ClientName name={c.name} id={c._id} /></div>
                              <div className="text-[10px] opacity-60">
                                {c.phone}
                              </div>
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label className="text-sm">Amount</label>
                <input
                  type="text"
                  value={form.amount || 0}
                  onChange={(e) =>
                    setForm({ ...form, amount: Number(e.target.value) })
                  }
                  className="w-full border px-2 py-1 rounded-md"
                />
              </div>

              <div>
                <label className="text-sm">Date Received</label>
                <input
                  type="date"
                  value={form.dateReceived}
                  onChange={(e) =>
                    setForm({ ...form, dateReceived: e.target.value })
                  }
                  className="w-full border px-2 py-1 rounded-md text-base"
                  style={{ WebkitAppearance: "none", appearance: "none" }}
                />
              </div>

              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1.5">
                  Interest Rate (%)
                </label>
                <input
                  type="text"
                  value={form.interestRate || 0}
                  onChange={(e) =>
                    setForm({ ...form, interestRate: Number(e.target.value) })
                  }
                  className="w-full border border-gray-300 px-3 py-1.5 rounded-lg text-sm shadow-sm focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all"
                />
              </div>

              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1.5">
                  Interest Period
                </label>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() =>
                      setIsInterestPeriodDropdownOpen(
                        !isInterestPeriodDropdownOpen,
                      )
                    }
                    className={`w-full flex items-center justify-between px-3 py-1.5 bg-white border ${isInterestPeriodDropdownOpen ? "border-primary ring-2 ring-primary/20" : "border-gray-300"} rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-gray-400`}
                  >
                    <span className="truncate">
                      {form.interestPeriodUnit === "monthly"
                        ? "Monthly"
                        : "Yearly"}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isInterestPeriodDropdownOpen ? "rotate-180" : ""}`}
                    />
                  </button>

                  {isInterestPeriodDropdownOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-10"
                        onClick={() => setIsInterestPeriodDropdownOpen(false)}
                      />
                      <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-20 py-1 animate-in fade-in slide-in-from-top-2 duration-200">
                        {[
                          { id: "monthly", label: "Monthly" },
                          { id: "yearly", label: "Yearly" },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setForm({ ...form, interestPeriodUnit: opt.id });
                              setIsInterestPeriodDropdownOpen(false);
                            }}
                            className={`w-full text-left px-4 py-2 text-sm transition-colors ${form.interestPeriodUnit === opt.id ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1.5">
                  Tenure
                </label>
                <input
                  type="text"
                  value={form.tenure || 0}
                  onChange={(e) =>
                    setForm({ ...form, tenure: Number(e.target.value) })
                  }
                  className="w-full border border-gray-300 px-3 py-1.5 rounded-lg text-sm shadow-sm focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all"
                />
              </div>

              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1.5">
                  Tenure Unit
                </label>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() =>
                      setIsTenureUnitDropdownOpen(!isTenureUnitDropdownOpen)
                    }
                    className={`w-full flex items-center justify-between px-3 py-1.5 bg-white border ${isTenureUnitDropdownOpen ? "border-primary ring-2 ring-primary/20" : "border-gray-300"} rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-gray-400`}
                  >
                    <span className="truncate">
                      {form.tenureUnit === "months" ? "Months" : "Years"}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isTenureUnitDropdownOpen ? "rotate-180" : ""}`}
                    />
                  </button>

                  {isTenureUnitDropdownOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-10"
                        onClick={() => setIsTenureUnitDropdownOpen(false)}
                      />
                      <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-20 py-1 animate-in fade-in slide-in-from-top-2 duration-200">
                        {[
                          { id: "months", label: "Months" },
                          { id: "years", label: "Years" },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setForm({ ...form, tenureUnit: opt.id });
                              setIsTenureUnitDropdownOpen(false);
                            }}
                            className={`w-full text-left px-4 py-2 text-sm transition-colors ${form.tenureUnit === opt.id ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="text-sm">Purpose</label>
                <input
                  value={form.purpose || ""}
                  onChange={(e) =>
                    setForm({ ...form, purpose: e.target.value })
                  }
                  className="w-full border px-2 py-1 rounded-md"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90"
                >
                  Save Loan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {}
      <div className="md:hidden bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden divide-y divide-gray-100 mt-3">
        {filteredLoans.length === 0 ? (
          <div className="py-8 text-center text-gray-500 text-sm">
            No loans found
          </div>
        ) : (
          pager.rows(filteredLoans).map((l) => {
            const status = getLoanStatus(l);
            return (
              <div key={l._id} className="overflow-hidden">
                {}
                <div className="crm-mobile-card-heading px-4 py-3 flex items-center justify-between">
                  <div>
                    <p className="font-bold text-white text-sm capitalize">
                      {l.type.replace("_", " ")} Loan
                    </p>
                    <p className="text-xs text-white/70">
                      {l.type === "bank" || !l.client ? l.bankName : <ClientName name={l.client.name} id={l.client._id} />}
                    </p>
                  </div>
                  <span className={getStatusBadgeClasses(status)}>
                    {status}
                  </span>
                </div>
                {}
                <div className="p-4 hover:bg-gray-50 transition">
                  <div className="space-y-1 mb-3 text-xs text-gray-600">
                    <div className="flex justify-between">
                      <span className="text-gray-500">Date</span>
                      <span>
                        {new Date(l.dateReceived).toLocaleDateString("en-GB")}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Branch</span>
                      <span>{getBranchName(l)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Amount</span>
                      <span className="font-medium text-gray-900">
                        ₹{(l.amount || 0).toLocaleString("en-IN")}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Remaining</span>
                      <span className="font-medium text-gray-900">
                        ₹{(l.remainingAmount || 0).toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => openRepayModal(l)}
                      className="flex-1 px-3 py-1.5 bg-primary hover:bg-primary-dark text-white rounded-lg text-xs font-medium transition-colors"
                    >
                      Repay
                    </button>
                    <button
                      onClick={() => openEditModal(l)}
                      className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-medium transition-colors"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDelete(l)}
                      className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg text-xs font-medium transition-colors"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {}
      <div className="hidden md:block bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden mt-3">
        <div className="px-6 py-4 border-b border-gray-100">
          <h3 className="font-semibold text-gray-900">Loans</h3>
        </div>
        <div className="overflow-x-auto">
          <table data-native-filters="1" className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Date
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Branch
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Type
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Counterparty
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Amount
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Remaining
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-100">
              {pager.rows(filteredLoans).map((l) => {
                const status = getLoanStatus(l);
                return (
                  <tr key={l._id} className="hover:bg-gray-50 transition">
                    <td className="px-4 py-3">
                      {new Date(l.dateReceived).toLocaleDateString("en-GB")}
                    </td>
                    <td className="px-4 py-3">{getBranchName(l)}</td>
                    <td className="px-4 py-3 capitalize">
                      {l.type.replace("_", " ")}
                    </td>
                    <td className="px-4 py-3">
                      {l.type === "bank" || !l.client ? l.bankName : <ClientName name={l.client.name} id={l.client._id} />}
                    </td>
                    <td className="px-4 py-3 font-medium">
                      ₹{(l.amount || 0).toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-3 font-medium">
                      ₹{(l.remainingAmount || 0).toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-3">
                      <span className={getStatusBadgeClasses(status)}>
                        {status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => openRepayModal(l)}
                          className="px-3 py-1 bg-primary hover:bg-primary-dark text-white rounded-lg text-xs font-medium transition-colors"
                        >
                          Repay
                        </button>
                        <button
                          onClick={() => openEditModal(l)}
                          className="px-3 py-1 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-medium transition-colors"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleDelete(l)}
                          className="px-3 py-1 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg text-xs font-medium transition-colors"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredLoans.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="py-8 text-center text-gray-500 text-sm"
                  >
                    No loans found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <PagerBar pager={pager} total={filteredLoans.length} />
      {}
      {modalLoan && (
        <div className="fixed inset-0 bg-black bg-opacity-40 z-40 flex items-center justify-center p-4">
          <div className={`bg-white rounded-lg w-full ${modalLoan._editing ? "loan-form-dialog max-w-5xl" : "max-w-2xl"} max-h-[90vh] overflow-y-auto p-6`}>
            <h3 className="text-lg font-medium mb-2">
              {modalLoan._editing ? "Edit Loan" : "Repay Loan"} -{" "}
              {modalLoan.type === "bank"
                ? modalLoan.bankName
                : <ClientName name={modalLoan.client?.name} id={modalLoan.client?._id} />}
            </h3>
            {modalLoan && modalLoan._editing ? (
              <div className="grid grid-cols-1 gap-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-medium text-gray-700 block mb-1.5">
                      Type
                    </label>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() =>
                          setIsEditTypeDropdownOpen(!isEditTypeDropdownOpen)
                        }
                        className={`w-full flex items-center justify-between px-3 py-1.5 bg-white border ${isEditTypeDropdownOpen ? "border-primary ring-2 ring-primary/20" : "border-gray-300"} rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-gray-400`}
                      >
                        <span className="truncate">
                          {form.type === "bank" ? "Bank" : "Third Party"}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isEditTypeDropdownOpen ? "rotate-180" : ""}`}
                        />
                      </button>

                      {isEditTypeDropdownOpen && (
                        <>
                          <div
                            className="fixed inset-0 z-[60]"
                            onClick={() => setIsEditTypeDropdownOpen(false)}
                          />
                          <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200">
                            {[
                              { id: "bank", label: "Bank" },
                              { id: "third_party", label: "Third Party" },
                            ].map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  setForm({ ...form, type: opt.id });
                                  setIsEditTypeDropdownOpen(false);
                                }}
                                className={`w-full text-left px-4 py-2 text-sm transition-colors ${form.type === opt.id ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-700 block mb-1.5">
                      Branch
                    </label>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() =>
                          setIsEditBranchDropdownOpen(!isEditBranchDropdownOpen)
                        }
                        className={`w-full flex items-center justify-between px-3 py-1.5 bg-white border ${isEditBranchDropdownOpen ? "border-primary ring-2 ring-primary/20" : "border-gray-300"} rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-gray-400`}
                      >
                        <span className="truncate">
                          {form.branch
                            ? branches.find((b) => b._id === form.branch)
                                ?.name || "Select Branch"
                            : "Select Branch"}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isEditBranchDropdownOpen ? "rotate-180" : ""}`}
                        />
                      </button>

                      {isEditBranchDropdownOpen && (
                        <>
                          <div
                            className="fixed inset-0 z-[60]"
                            onClick={() => setIsEditBranchDropdownOpen(false)}
                          />
                          <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200 shadow-2xl">
                            <button
                              type="button"
                              onClick={() => {
                                setForm({ ...form, branch: "" });
                                setIsEditBranchDropdownOpen(false);
                              }}
                              className={`w-full text-left px-4 py-2 text-sm transition-colors ${!form.branch ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                            >
                              -- Select --
                            </button>
                            {branches.map((b) => (
                              <button
                                key={b._id}
                                type="button"
                                onClick={() => {
                                  setForm({ ...form, branch: b._id });
                                  setIsEditBranchDropdownOpen(false);
                                }}
                                className={`w-full text-left px-4 py-2 text-sm transition-colors ${form.branch === b._id ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                              >
                                {b.name}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                {form.type === "bank" ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="text-sm font-medium text-gray-700 block mb-1.5">
                        Bank Name
                      </label>
                      <BankNamePicker value={form.bankName || ""} onChange={bankName => setForm({ ...form, bankName })} />
                    </div>
                    <div>
                      <label className="text-sm font-medium text-gray-700 block mb-1.5">
                        Account No
                      </label>
                      <input
                        value={form.bankAccountNumber || ""}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            bankAccountNumber: e.target.value,
                          })
                        }
                        className="w-full border border-gray-300 px-3 py-1.5 rounded-lg text-sm shadow-sm focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all"
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium text-gray-700 block mb-1.5">
                        Bank Branch
                      </label>
                      <input
                        value={form.bankBranch || ""}
                        onChange={(e) =>
                          setForm({ ...form, bankBranch: e.target.value })
                        }
                        className="w-full border border-gray-300 px-3 py-1.5 rounded-lg text-sm shadow-sm focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="text-sm font-medium text-gray-700 block mb-1.5">
                      Name
                    </label>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() =>
                          setIsEditClientDropdownOpen(!isEditClientDropdownOpen)
                        }
                        className={`w-full flex items-center justify-between px-3 py-1.5 bg-white border ${isEditClientDropdownOpen ? "border-primary ring-2 ring-primary/20" : "border-gray-300"} rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-gray-400`}
                      >
                        <span className="truncate">
                          {form.client
                            ? clients.find((c) => c._id === form.client)
                                ?.name || "Select Name"
                            : "Select Name"}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isEditClientDropdownOpen ? "rotate-180" : ""}`}
                        />
                      </button>

                      {isEditClientDropdownOpen && (
                        <>
                          <div
                            className="fixed inset-0 z-[60]"
                            onClick={() => setIsEditClientDropdownOpen(false)}
                          />
                          <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 max-h-60 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-200 shadow-2xl">
                            <button
                              type="button"
                              onClick={() => {
                                setForm({ ...form, client: "" });
                                setIsEditClientDropdownOpen(false);
                              }}
                              className={`w-full text-left px-4 py-2 text-sm transition-colors ${!form.client ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                            >
                              -- Select Name --
                            </button>
                            {clients.map((c) => (
                              <button
                                key={c._id}
                                type="button"
                                onClick={() => {
                                  setForm({ ...form, client: c._id });
                                  setIsEditClientDropdownOpen(false);
                                }}
                                className={`w-full text-left px-4 py-2 text-sm transition-colors ${form.client === c._id ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                              >
                                <div className="font-medium"><ClientName name={c.name} id={c._id} /></div>
                                <div className="text-[10px] opacity-60">
                                  {c.phone}
                                </div>
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-sm font-medium text-gray-700 block mb-1.5">
                      Amount
                    </label>
                    <input
                      type="text"
                      value={form.amount || 0}
                      onChange={(e) =>
                        setForm({ ...form, amount: Number(e.target.value) })
                      }
                      className="w-full border border-gray-300 px-3 py-1.5 rounded-lg text-sm shadow-sm focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-700 block mb-1.5">
                      Date Received
                    </label>
                    <input
                      type="date"
                      value={form.dateReceived}
                      onChange={(e) =>
                        setForm({ ...form, dateReceived: e.target.value })
                      }
                      className="w-full border border-gray-300 px-3 py-1.5 rounded-lg text-sm shadow-sm focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all"
                      style={{ WebkitAppearance: "none", appearance: "none" }}
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-700 block mb-1.5">
                      Interest Rate (%)
                    </label>
                    <input
                      type="text"
                      value={form.interestRate || 0}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          interestRate: Number(e.target.value),
                        })
                      }
                      className="w-full border border-gray-300 px-3 py-1.5 rounded-lg text-sm shadow-sm focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-sm font-medium text-gray-700 block mb-1.5">
                      Interest Period
                    </label>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() =>
                          setIsEditInterestPeriodDropdownOpen(
                            !isEditInterestPeriodDropdownOpen,
                          )
                        }
                        className={`w-full flex items-center justify-between px-3 py-1.5 bg-white border ${isEditInterestPeriodDropdownOpen ? "border-primary ring-2 ring-primary/20" : "border-gray-300"} rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-gray-400`}
                      >
                        <span className="truncate">
                          {form.interestPeriodUnit === "monthly"
                            ? "Monthly"
                            : "Yearly"}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isEditInterestPeriodDropdownOpen ? "rotate-180" : ""}`}
                        />
                      </button>

                      {isEditInterestPeriodDropdownOpen && (
                        <>
                          <div
                            className="fixed inset-0 z-[60]"
                            onClick={() =>
                              setIsEditInterestPeriodDropdownOpen(false)
                            }
                          />
                          <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200">
                            {[
                              { id: "monthly", label: "Monthly" },
                              { id: "yearly", label: "Yearly" },
                            ].map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  setForm({
                                    ...form,
                                    interestPeriodUnit: opt.id,
                                  });
                                  setIsEditInterestPeriodDropdownOpen(false);
                                }}
                                className={`w-full text-left px-4 py-2 text-sm transition-colors ${form.interestPeriodUnit === opt.id ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-700 block mb-1.5">
                      Tenure
                    </label>
                    <input
                      type="text"
                      value={form.tenure || 0}
                      onChange={(e) =>
                        setForm({ ...form, tenure: Number(e.target.value) })
                      }
                      className="w-full border border-gray-300 px-3 py-1.5 rounded-lg text-sm shadow-sm focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-700 block mb-1.5">
                      Tenure Unit
                    </label>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() =>
                          setIsEditTenureUnitDropdownOpen(
                            !isEditTenureUnitDropdownOpen,
                          )
                        }
                        className={`w-full flex items-center justify-between px-3 py-1.5 bg-white border ${isEditTenureUnitDropdownOpen ? "border-primary ring-2 ring-primary/20" : "border-gray-300"} rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-gray-400`}
                      >
                        <span className="truncate">
                          {form.tenureUnit === "months" ? "Months" : "Years"}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isEditTenureUnitDropdownOpen ? "rotate-180" : ""}`}
                        />
                      </button>

                      {isEditTenureUnitDropdownOpen && (
                        <>
                          <div
                            className="fixed inset-0 z-[60]"
                            onClick={() =>
                              setIsEditTenureUnitDropdownOpen(false)
                            }
                          />
                          <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200">
                            {[
                              { id: "months", label: "Months" },
                              { id: "years", label: "Years" },
                            ].map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  setForm({ ...form, tenureUnit: opt.id });
                                  setIsEditTenureUnitDropdownOpen(false);
                                }}
                                className={`w-full text-left px-4 py-2 text-sm transition-colors ${form.tenureUnit === opt.id ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="text-sm">Purpose</label>
                  <input
                    value={form.purpose || ""}
                    onChange={(e) =>
                      setForm({ ...form, purpose: e.target.value })
                    }
                    className="w-full border px-2 py-1 rounded-md"
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 mb-4">
                  <div>
                    Principal:{" "}
                    <strong>
                      ₹
                      {(
                        modalLoan.remainingAmount ||
                        modalLoan.amount ||
                        0
                      ).toLocaleString("en-IN")}
                    </strong>
                  </div>
                  <div>
                    Date received:{" "}
                    {new Date(modalLoan.dateReceived).toLocaleDateString(
                      "en-GB",
                    )}
                  </div>
                  <div>
                    Interest rate: {modalLoan.interestRate || 0}% (
                    {modalLoan.interestPeriodUnit})
                  </div>
                  <div>
                    Tenure: {modalLoan.tenure} {modalLoan.tenureUnit}
                  </div>
                </div>

                <div className="mb-4">
                  <h4 className="font-medium">Full payoff preview</h4>
                  {(() => {
                    const preview = computeFullPayPreview(modalLoan);
                    return (
                      <div className="loan-payoff-preview">
                        <div>
                          Days since taken: <strong>{preview.daysSince}</strong>
                        </div>
                        <div>
                          Interest:{" "}
                          <strong>
                            ₹{preview.appliedInterest.toLocaleString("en-IN")}
                          </strong>
                        </div>
                        <div>
                          Total to pay:{" "}
                          <strong>
                            ₹{preview.total.toLocaleString("en-IN")}
                          </strong>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <div className="mb-4">
                  <button
                    onClick={() => handleFullPay(modalLoan)}
                    className="px-4 py-2 bg-primary text-white rounded mr-2"
                  >
                    Pay Full
                  </button>
                  <span className="ml-2 text-sm text-gray-600">
                    or pay custom amount
                  </span>
                  <div className="mt-2 mb-2 flex items-center gap-2">
                    <label className="text-sm text-gray-600 whitespace-nowrap">
                      Payment Date:
                    </label>
                    <input
                      type="date"
                      value={repayDate}
                      max={new Date().toISOString().slice(0, 10)}
                      onChange={(e) => setRepayDate(e.target.value)}
                      className="px-2 py-1 border rounded"
                    />
                  </div>
                  <div className="mt-2 mb-2">
                    <label
                      htmlFor="loan-repay-transaction-id"
                      className="text-sm text-gray-600 block mb-1"
                    >
                      Transaction ID
                    </label>
                    <input
                      id="loan-repay-transaction-id"
                      type="text"
                      value={repayTransactionId}
                      maxLength={100}
                      onChange={(e) => setRepayTransactionId(e.target.value)}
                      className="px-2 py-1 border rounded w-full"
                      placeholder="UPI / bank reference (optional)"
                    />
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      type="text"
                      value={repayAmount ?? ""}
                      onChange={(e) => setRepayAmount(Number(e.target.value))}
                      className="px-2 py-1 border rounded w-48"
                      placeholder="Amount"
                    />
                    <button
                      onClick={() => handleCustomPay(modalLoan)}
                      className="px-4 py-2 bg-green-600 text-white rounded whitespace-nowrap shrink-0"
                    >
                      Pay Custom
                    </button>
                  </div>
                </div>
              </>
            )}

            <div className="mb-4">
              <label className="no-field-icon flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={showSchedule}
                  onChange={(e) => {
                    setShowSchedule(e.target.checked);
                    if (e.target.checked)
                      setSchedule(generateEMISchedule(modalLoan));
                    else setSchedule([]);
                  }}
                />{" "}
                Show EMI schedule
              </label>
              {showSchedule && schedule.length > 0 && (
                <div className="mt-2">
                  {}
                  <div className="md:hidden crm-separated-cards">
                    {schedule.map((s) => (
                      <div
                        key={s.instalment}
                        className="crm-separated-card p-4 hover:bg-gray-50 transition"
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-semibold text-gray-900 text-sm">
                            Installment #{s.instalment}
                          </span>
                          <span className="text-xs text-gray-500">
                            {new Date(s.date).toLocaleDateString("en-GB")}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                          <div className="flex justify-between">
                            <span className="text-gray-400">EMI:</span>
                            <span className="font-semibold text-gray-900">
                              ₹{(s.amount || 0).toLocaleString("en-IN")}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-400">Outstanding:</span>
                            <span className="text-gray-700">
                              ₹{(s.outstanding || 0).toLocaleString("en-IN")}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-400">Principal:</span>
                            <span className="text-gray-700">
                              ₹{(s.principalPart || 0).toLocaleString("en-IN")}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-400">Interest:</span>
                            <span className="text-gray-700">
                              ₹{(s.interest || 0).toLocaleString("en-IN")}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                    {}
                    {(() => {
                      const totals = computeScheduleTotals(schedule);
                      return (
                        <div className="p-4 bg-blue-50 font-semibold">
                          <div className="text-sm font-bold text-gray-800 mb-2">
                            Totals
                          </div>
                          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                            <div className="flex justify-between">
                              <span className="text-gray-500">Principal:</span>
                              <span>
                                ₹
                                {(totals.totalPrincipal || 0).toLocaleString(
                                  "en-IN",
                                )}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-gray-500">Interest:</span>
                              <span>
                                ₹
                                {(totals.totalInterest || 0).toLocaleString(
                                  "en-IN",
                                )}
                              </span>
                            </div>
                            <div className="flex justify-between col-span-2">
                              <span className="text-gray-500">
                                Total Payable:
                              </span>
                              <span>
                                ₹
                                {(totals.totalPayable || 0).toLocaleString(
                                  "en-IN",
                                )}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-sm divide-y divide-gray-100">
                      <thead>
                        <tr className="text-left text-xs text-gray-500 bg-gray-50">
                          <th className="py-2 px-3">#</th>
                          <th className="py-2 px-3">Date</th>
                          <th className="py-2 px-3">Principal</th>
                          <th className="py-2 px-3">Interest</th>
                          <th className="py-2 px-3">Amount</th>
                          <th className="py-2 px-3">Outstanding</th>
                        </tr>
                      </thead>
                      <tbody>
                        {schedule.map((s) => (
                          <tr
                            key={s.instalment}
                            className="border-t hover:bg-gray-50"
                          >
                            <td className="py-2 px-3">{s.instalment}</td>
                            <td className="py-2 px-3">
                              {new Date(s.date).toLocaleDateString("en-GB")}
                            </td>
                            <td className="py-2 px-3 font-medium">
                              ₹{(s.principalPart || 0).toLocaleString("en-IN")}
                            </td>
                            <td className="py-2 px-3 font-medium">
                              ₹{(s.interest || 0).toLocaleString("en-IN")}
                            </td>
                            <td className="py-2 px-3 font-medium">
                              ₹{(s.amount || 0).toLocaleString("en-IN")}
                            </td>
                            <td className="py-2 px-3 font-medium">
                              ₹{(s.outstanding || 0).toLocaleString("en-IN")}
                            </td>
                          </tr>
                        ))}
                        {}
                        {(() => {
                          const totals = computeScheduleTotals(schedule);
                          return (
                            <tr className="border-t font-semibold bg-blue-50">
                              <td colSpan={2} className="py-2 px-3">
                                Totals
                              </td>
                              <td className="py-2 px-3">
                                ₹
                                {(totals.totalPrincipal || 0).toLocaleString(
                                  "en-IN",
                                )}
                              </td>
                              <td className="py-2 px-3">
                                ₹
                                {(totals.totalInterest || 0).toLocaleString(
                                  "en-IN",
                                )}
                              </td>
                              <td className="py-2 px-3">
                                ₹
                                {(totals.totalPayable || 0).toLocaleString(
                                  "en-IN",
                                )}
                              </td>
                              <td className="py-2 px-3"></td>
                            </tr>
                          );
                        })()}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {}
            {modalLoan &&
              modalLoan.repayments &&
              modalLoan.repayments.length > 0 && (
                <div className="mb-4">
                  <h4 className="font-medium mb-2">Repayment History</h4>
                  <div className="mt-2">
                    {}
                    <div className="md:hidden crm-separated-cards">
                      {modalLoan.repayments.map((r: any, idx: number) => (
                        <div
                          key={idx}
                          className="crm-separated-card p-4 hover:bg-gray-50 transition flex items-center justify-between"
                        >
                          <div>
                            <div className="text-sm font-medium text-gray-900">
                              ₹{(r.amount || 0).toLocaleString("en-IN")}
                            </div>
                            <div className="text-xs text-gray-500 mt-0.5">
                              {new Date(r.date).toLocaleDateString("en-GB")}
                            </div>
                            {r.transactionId && (
                              <div className="text-xs text-gray-500 mt-0.5 break-all">
                                Txn ID: {r.transactionId}
                              </div>
                            )}
                          </div>
                          <span className={getStatusBadgeClasses("paid")}>
                            paid
                          </span>
                        </div>
                      ))}
                    </div>

                    {}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-sm divide-y divide-gray-100">
                        <thead>
                          <tr className="text-left text-xs text-gray-500 bg-gray-50">
                            <th className="py-2 px-3">Date</th>
                            <th className="py-2 px-3">Amount</th>
                            <th className="py-2 px-3">Transaction ID</th>
                            <th className="py-2 px-3">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {modalLoan.repayments.map((r: any, idx: number) => (
                            <tr key={idx} className="border-t hover:bg-gray-50">
                              <td className="py-2 px-3">
                                {new Date(r.date).toLocaleDateString("en-GB")}
                              </td>
                              <td className="py-2 px-3 font-medium">
                                ₹{(r.amount || 0).toLocaleString("en-IN")}
                              </td>
                              <td className="py-2 px-3 break-all">
                                {r.transactionId || "-"}
                              </td>
                              <td className="py-2 px-3">
                                <span className={getStatusBadgeClasses("paid")}>
                                  paid
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

            <div className="flex items-center justify-end gap-2">
              {modalLoan && modalLoan._editing ? (
                <>
                  <button
                    onClick={handleSaveEdit}
                    className="px-4 py-2 bg-primary text-white rounded"
                  >
                    Save
                  </button>
                  <button
                    onClick={closeModal}
                    className="px-3 py-1 border rounded"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  onClick={closeModal}
                  className="px-3 py-1 border rounded"
                >
                  Close
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LoanManagement;

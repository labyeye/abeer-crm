import React, { useEffect, useState, useMemo } from "react";
import { useNotification } from "../../contexts/NotificationContext";
import { useAuth } from "../../contexts/AuthContext";
import {
  staffAPI,
  advanceAPI,
  bookingAPI,
  fixedExpenseAPI,
} from "../../services/api";
import WhatsAppButton from "../whatsapp/WhatsAppButton";
import {
  IndianRupee,
  Loader2,
  Edit,
  Trash2,
  Search,
  Filter,
  Plus,
  ChevronDown,
  Printer,
  Download,
  UserRound,
} from "lucide-react";
import StatCard from "../ui/StatCard";
import PageSkeleton from "../ui/PageSkeleton";
import CrewOptionDetails from "./CrewOptionDetails";
import { exportTabularData } from "../../utils/uiEnhancer";
import { previewSalaryVoucherPdf } from "./salaryVoucherPdf";
import { ACTION_BTN } from "../ui/ActionButton";

const SalaryStaffPerson = ({ name, photo }: { name: string; photo?: string }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [photo]);
  return <span className="salary-staff-person">
    <span className="salary-staff-avatar" aria-hidden="true">
      {photo && !failed ? <img src={photo} alt="" onError={() => setFailed(true)} /> : <UserRound size={17} />}
    </span>
    <span>{name}</span>
  </span>;
};

const SalaryManagement = () => {
  const { addNotification } = useNotification();
  const { user } = useAuth();
  const [staffList, setStaffList] = useState<any[]>([]);
  const staffPhoto = (person: any) => {
    const id = typeof person === "string" ? person : person?._id;
    return person?.avatarUrl || (id ? staffList.find(s => s._id === id)?.avatarUrl : "") || "";
  };

  const [showAdvanceModal, setShowAdvanceModal] = useState(false);
  const [editAdvanceId, setEditAdvanceId] = useState<string | null>(null);
  const [advanceForm, setAdvanceForm] = useState({
    staffId: "",
    amount: 0,
    date: new Date().toISOString().slice(0, 10),
    notes: "",
  });
  const [modalAdvances, setModalAdvances] = useState<any[]>([]);
  const [selectedAdvanceDeductions, setSelectedAdvanceDeductions] = useState<
    Record<string, number>
  >({});
  const [selectedAdvanceFlags, setSelectedAdvanceFlags] = useState<
    Record<string, boolean>
  >({});

  const getStatusBadgeClasses = (status: string) => {
    const normalized = (status || "").toLowerCase();
    const tone = ["paid", "returned", "applied", "deducted"].includes(normalized)
      ? "positive" : ["partial", "pending"].includes(normalized) ? "waiting" : "neutral";
    return `salary-badge salary-badge-${tone}`;
  };

  const getAdvanceStatus = (a: any) =>
    a.status === "returned" ? "returned" : a.status === "deducted" ? "deducted" :
      a.repaymentStatus === "paid" ? "applied" : a.repaymentStatus === "partial" ? "partial" : "pending";

  const openAdvanceModal = (prefillStaffId?: string) => {
    setAdvanceForm((f) => ({
      ...f,
      staffId: prefillStaffId || f.staffId || selectedStaffId || "",
      date: new Date().toISOString().slice(0, 10),
      amount: 0,
      notes: "",
    }));
    setShowAdvanceModal(true);
  };

  const saveAdvance = async () => {
    const sid = advanceForm.staffId || modalPaymentStaffId || selectedStaffId;
    if (!sid) {
      addNotification({
        type: "error",
        title: "Staff",
        message: "Select a staff",
      });
      return;
    }
    try {
      setLoading(true);
      if (editAdvanceId) {
        await advanceAPI.updateAdvance(editAdvanceId, {
          amount: Number(advanceForm.amount || 0),
          date: advanceForm.date,
          notes: advanceForm.notes,
        });
      } else {
        await advanceAPI.createAdvanceForStaff(sid, {
          amount: Number(advanceForm.amount || 0),
          date: advanceForm.date,
          notes: advanceForm.notes,
        });
      }
      addNotification({
        type: "success",
        title: "Saved",
        message: "Advance recorded",
      });

      try {
        const advancePromises = staffList.map(async (s: any) => {
          try {
            const ar: any = await advanceAPI.listAdvancesForStaff(s._id);
            const advs = Array.isArray(ar)
              ? ar
              : ar.data || ar.data?.data || [];
            return advs.map((a: any) => ({ ...a, staff: a.staff || s }));
          } catch (e) {
            return [];
          }
        });
        const advanceResults = await Promise.all(advancePromises);
        const allAdvances = advanceResults.flat().filter(Boolean);
        setAdvances(allAdvances);
        setModalAdvances(
          (allAdvances || []).filter((a: any) => (a.remaining || 0) > 0),
        );
      } catch (e) {
        console.error("Failed to refresh advances:", e);
      }
      setShowAdvanceModal(false);
      setEditAdvanceId(null);
    } catch (err: any) {
      addNotification({
        type: "error",
        title: "Error",
        message:
          err?.response?.data?.message ||
          err?.message ||
          "Failed to save advance",
      });
    } finally {
      setLoading(false);
    }
  };

  const toggleAdvanceSelection = (advId: string, checked: boolean) => {
    setSelectedAdvanceFlags((s) => ({ ...s, [advId]: checked }));
    if (!checked) {
      setSelectedAdvanceDeductions((d) => ({ ...d, [advId]: 0 }));
    }
  };

  const updateAdvanceDeduction = (advId: string, val: number) => {
    setSelectedAdvanceDeductions((d) => ({ ...d, [advId]: Number(val) || 0 }));
  };

  const selectedAdvanceTotal = useMemo(() => {
    return Object.keys(selectedAdvanceFlags || {}).reduce((s, k) => {
      if (selectedAdvanceFlags[k])
        return s + (selectedAdvanceDeductions[k] || 0);
      return s;
    }, 0);
  }, [selectedAdvanceFlags, selectedAdvanceDeductions]);
  const [selectedStaffId, _setSelectedStaffId] = useState<string>("");
  const [, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadVersion, setLoadVersion] = useState(0);
  const [loadingAssigned, setLoadingAssigned] = useState(false);
  const [salaryRecords, setSalaryRecords] = useState<any[]>([]);
  const [advances, setAdvances] = useState<any[]>([]);
  const [unpaidBookings, setUnpaidBookings] = useState<any[]>([]);
  const [unpaidBookingDetails, setUnpaidBookingDetails] = useState<any[]>([]);
  const [unpaidTasks, setUnpaidTasks] = useState<any[]>([]);
  const [paymentSummary, setPaymentSummary] = useState<any | null>(null);
  const [bookingsAssigned, setBookingsAssigned] = useState<any[]>([]);
  const [currentSalarySummary, setCurrentSalarySummary] = useState<any | null>(
    null,
  );
  const [monthlyFixedPaid, setMonthlyFixedPaid] = useState<boolean>(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [modalPaymentStaffId, setModalPaymentStaffId] = useState<string>("");
  const [availableAdvance, setAvailableAdvance] = useState<number>(0);
  const [editSalaryId, setEditSalaryId] = useState<string | null>(null);
  const [salarySearchTerm, setSalarySearchTerm] = useState("");
  const [salaryStatusFilter, setSalaryStatusFilter] = useState("all");
  const [isStatusDropdownOpen, setIsStatusDropdownOpen] = useState(false);
  const [isStaffPaymentDropdownOpen, setIsStaffPaymentDropdownOpen] =
    useState(false);
  const [isStaffAdvanceDropdownOpen, setIsStaffAdvanceDropdownOpen] =
    useState(false);
  const [isMonthDropdownOpen, setIsMonthDropdownOpen] = useState(false);
  const [isPaymentStatusDropdownOpen, setIsPaymentStatusDropdownOpen] =
    useState(false);
  const [isPaymentMethodDropdownOpen, setIsPaymentMethodDropdownOpen] =
    useState(false);
  const [openStatusDropdownId, setOpenStatusDropdownId] = useState<
    string | null
  >(null);
  const [, setIncludeAdvance] = useState<boolean>(false);

  const sortSalaries = (recs: any[]) => {
    return [...recs].sort((a: any, b: any) => {
      const getVal = (r: any) => {
        if (r.paymentDate) return new Date(r.paymentDate).getTime();
        if (r.date) return new Date(r.date).getTime();
        if (r.createdAt) return new Date(r.createdAt).getTime();
        if (r.year && r.month) return new Date(r.year, r.month - 1).getTime();
        return 0;
      };
      const valA = getVal(a);
      const valB = getVal(b);
      return valB - valA;
    });
  };

  const sortAdvances = (advs: any[]) => {
    return [...advs].sort((a: any, b: any) => {
      const getVal = (v: any) => {
        if (v.date) return new Date(v.date).getTime();
        if (v.createdAt) return new Date(v.createdAt).getTime();
        return 0;
      };
      return getVal(b) - getVal(a);
    });
  };

  const getExpectedBasicForStaff = (staff: any) => {
    if (!staff) return 0;
    const sType = (staff.staffType || "").toString().toLowerCase();
    let basic = 0;
    if (typeof staff.salary === "number") basic = Number(staff.salary) || 0;
    else if (typeof staff.salary === "object" && staff.salary !== null) {
      basic = Number(staff.salary.basic || staff.salary.rate || 0) || 0;
    } else if (staff.salary) basic = Number(staff.salary) || 0;
    else if (staff.rate) basic = Number(staff.rate) || 0;

    if (sType === "per_day") {
      return Number(staff.dailyRate || basic || 0) || 0;
    }
    if (sType === "per_task") return 0;
    return basic;
  };
  const [companyTotals, setCompanyTotals] = useState<any>({
    totalPerTask: 0,
    totalPerDay: 0,

    perDayRaw: 0,
    totalPerMonth: 0,
    totalGiven: 0,
    totalAdvanceTaken: 0,
    remainingToPay: 0,
    chairmanDue: 0,
    totalThisMonth: 0,
  });

  const filteredSalaryRecords = useMemo(() => {
    const term = salarySearchTerm.trim().toLowerCase();
    return salaryRecords.filter((s: any) => {
      const staffName = (
        s.staff?.name ||
        s.staffName ||
        staffList.find((st) => st._id === (s.staffId || s.staff))?.name ||
        ""
      ).toLowerCase();
      const monthStr = s.month ? s.month.toString() : "";
      const yearStr = s.year ? s.year.toString() : "";
      const statusMatches =
        salaryStatusFilter === "all" ||
        (s.paymentStatus || "paid").toLowerCase() ===
          salaryStatusFilter.toLowerCase();
      return (
        statusMatches &&
        (staffName.includes(term) ||
          monthStr.includes(term) ||
          yearStr.includes(term) ||
          (s.notes || "").toLowerCase().includes(term))
      );
    });
  }, [salaryRecords, salarySearchTerm, salaryStatusFilter, staffList]);

  const filteredAdvances = useMemo(() => {
    const term = salarySearchTerm.trim().toLowerCase();
    return advances.filter((a: any) => {
      const staffName = (
        a.staff?.name ||
        a.staffName ||
        staffList.find((st) => st._id === (a.staffId || a.staff))?.name ||
        ""
      ).toLowerCase();
      return (salaryStatusFilter === "all" || getAdvanceStatus(a) === salaryStatusFilter) &&
        (staffName.includes(term) || (a.notes || "").toLowerCase().includes(term));
    });
  }, [advances, salarySearchTerm, salaryStatusFilter, staffList]);

  const combinedRecords = useMemo(() => {
    const salaryItems = filteredSalaryRecords.map((s: any) => ({
      ...s,
      recordType: "salary" as const,
      _sortDate: s.paymentDate
        ? new Date(s.paymentDate).getTime()
        : s.date
          ? new Date(s.date).getTime()
          : s.createdAt
            ? new Date(s.createdAt).getTime()
            : s.year && s.month
              ? new Date(s.year, s.month - 1).getTime()
              : 0,
    }));
    const advanceItems = filteredAdvances.map((a: any) => ({
      ...a,
      recordType: "advance" as const,
      _sortDate: a.date
        ? new Date(a.date).getTime()
        : a.createdAt
          ? new Date(a.createdAt).getTime()
          : 0,
    }));
    return [...salaryItems, ...advanceItems].sort(
      (a, b) => b._sortDate - a._sortDate,
    );
  }, [filteredSalaryRecords, filteredAdvances]);

  const exportRecords = () => {
    const rows = combinedRecords.map((r: any) => {
      const staff = typeof r.staff === "object" ? r.staff :
        staffList.find(s => s._id === (r.staff || r.staffId));
      const date = r.paymentDate || r.date || r.createdAt;
      return [
        staff?.name || r.staffName || "—",
        date ? new Date(date).toLocaleDateString("en-GB") : r.month && r.year ? `${r.month}/${r.year}` : "—",
        r.recordType === "advance" ? "Advance" : "Salary",
        r.notes || (r.recordType === "salary" && r.month && r.year ? `${r.month}/${r.year}` : "—"),
        String(r.recordType === "advance" ? (r.amount ?? 0) : (r.netSalary ?? r.basicSalary ?? 0)),
        r.recordType === "advance" ? getAdvanceStatus(r) : (r.paymentStatus || "paid"),
      ];
    });
    if (!rows.length) {
      addNotification({ type: "info", title: "Export", message: "No records to export." });
      return;
    }
    exportTabularData("Salary and advances", ["Staff", "Date", "Type", "Details", "Amount", "Status"], rows, "xls")
      .catch((err: any) => addNotification({ type: "error", title: "Export failed", message: err?.message || "Could not export records" }));
  };

  const [paymentForm, setPaymentForm] = useState({
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear(),
    date: new Date().toISOString().slice(0, 10),
    basicSalary: 0,
    deductions: { advance: 0, loan: 0, emi: 0, other: 0 },
    paymentStatus: "paid",
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentMethod: "bank_transfer",
    transactionId: "",
    paymentReference: "",
    chequeNumber: "",
    distributeAdvance: false,
    distributeMonths: 1,
    notes: "",
    applyAdvance: true,
    customAdvanceAmount: 0,
    useCustomAdvance: false,
  });
  const [selectedTaskRows, setSelectedTaskRows] = useState<
    Record<string, boolean>
  >({});
  const [editSalaryPaidTasks, setEditSalaryPaidTasks] = useState<any[]>([]);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setInitialLoading(true);
      setLoadError(null);
      try {
        const res: any = await staffAPI.getStaff();
        if (!mounted) return;
        if (res?.success === false) throw new Error(res.message || "Failed to load staff");
        const list = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data :
          Array.isArray(res?.data?.data) ? res.data.data : [];
        setStaffList(list);
        if (user?.role === "staff" && list.length) _setSelectedStaffId(list[0]._id);
        if (!list.length) setInitialLoading(false);
      } catch (err: any) {
        if (!mounted) return;
        setStaffList([]);
        setLoadError(err?.message || "Failed to load staff");
        setInitialLoading(false);
      }
    };
    load();
    return () => { mounted = false; };
  }, [user?.role, loadVersion]);

  useEffect(() => {
    if (!staffList || staffList.length === 0) return;
    let mounted = true;
    (async () => {
      try {
        let fetchFailed = false;
        setLoading(true);

        const salaryPromises = staffList.map(async (s: any) => {
          try {
            const res: any = await staffAPI.getStaffSalary(s._id);
            if (res?.success === false) throw new Error("Salary request failed");
            let recs: any[] = [];
            if (Array.isArray(res)) recs = res;
            else if (Array.isArray(res.data)) recs = res.data;
            else if (Array.isArray(res.data?.data)) recs = res.data.data;
            else recs = res.data || res.data?.data || [];

            return recs.map((r: any) => ({ ...r, staff: r.staff && typeof r.staff === "object" ? r.staff : s }));
          } catch (e) {
            fetchFailed = true;
            return [];
          }
        });
        const salaryResults = await Promise.all(salaryPromises);
        if (!mounted) return;
        const allSalaryRecords = sortSalaries(salaryResults.flat());

        const advancePromises = staffList.map(async (s: any) => {
          try {
            const ar: any = await advanceAPI.listAdvancesForStaff(s._id);
            if (ar?.success === false) throw new Error("Advance request failed");
            const advs = Array.isArray(ar)
              ? ar
              : ar.data || ar.data?.data || [];

            return advs.map((a: any) => ({ ...a, staff: a.staff && typeof a.staff === "object" ? a.staff : s }));
          } catch (e) {
            fetchFailed = true;
            return [];
          }
        });
        const advanceResults = await Promise.all(advancePromises);
        if (!mounted) return;
        if (fetchFailed) setLoadError("Some salary or advance records could not be loaded. Please retry.");
        const allAdvances = sortAdvances(advanceResults.flat().filter(Boolean));

        setSalaryRecords(allSalaryRecords);
        setAdvances(allAdvances);

        if (selectedStaffId) {
          const staff = staffList.find((s) => s._id === selectedStaffId);
          console.log("🔍 Selected staff:", staff);
          console.log("📋 Staff type:", staff?.staffType);
          if (staff && (staff.staffType || "").toString() === "per_task") {
            await fetchAssignedBookings(selectedStaffId);

            try {
              console.log(
                "🔄 Fetching unpaid tasks for staff:",
                selectedStaffId,
              );
              const tasksRes: any =
                await staffAPI.getUnpaidTasks(selectedStaffId);
              console.log("✅ Tasks API response:", tasksRes);
              const tasksList = Array.isArray(tasksRes)
                ? tasksRes
                : tasksRes.data || tasksRes.data?.data || [];
              console.log("📦 Parsed tasks list:", tasksList);
              setUnpaidTasks(tasksList);
            } catch (e) {
              console.error("❌ Failed to fetch unpaid tasks:", e);
              setUnpaidTasks([]);
            }

            try {
              const up: any = await staffAPI.getUnpaidBookings(selectedStaffId);
              const upList = Array.isArray(up)
                ? up
                : up.data || up.data?.data || [];
              setUnpaidBookings(upList);

              try {
                if (
                  Array.isArray(upList) &&
                  upList.length > 0 &&
                  upList[0].bookingId
                ) {
                  const detailPromises = upList.map((u: any) =>
                    bookingAPI
                      .getBooking(u.bookingId)
                      .then((r: any) => (r.data ? r.data : r)),
                  );
                  const details = await Promise.all(detailPromises);
                  setUnpaidBookingDetails(details || []);
                } else {
                  setUnpaidBookingDetails([]);
                }
              } catch (e) {
                setUnpaidBookingDetails([]);
              }
            } catch (e) {
              setUnpaidBookings([]);
            }
            try {
              const sum: any =
                await staffAPI.getPaymentSummary(selectedStaffId);
              const sdata = sum?.data || sum || null;
              setPaymentSummary(sdata);
            } catch (e) {
              setPaymentSummary(null);
            }
          } else {
            setBookingsAssigned([]);
          }

          try {
            const fxRes: any = await fixedExpenseAPI.getFixedExpenses({
              staff: selectedStaffId,
              source: "salary",
            });
            const fxList = Array.isArray(fxRes)
              ? fxRes
              : fxRes.data || fxRes.data?.data || [];

            const fxFiltered = fxList.filter((f: any) => {
              if (!f) return false;
              const sid = f.staff ? f.staff._id || f.staff : undefined;
              return (
                sid &&
                sid.toString &&
                sid.toString() === selectedStaffId.toString()
              );
            });
            if (fxFiltered.length > 0) {
              const fx = fxFiltered[0];
              const payments = fx.payments || [];
              payments.forEach((p: any) => {
                if (!p || !p.month) return;
                const dt = new Date(p.month);
                const month = dt.getMonth() + 1;
                const year = dt.getFullYear();
                const existsIdx = allSalaryRecords.findIndex(
                  (r: any) =>
                    Number(r.month) === month &&
                    Number(r.year) === year &&
                    r.staff._id === selectedStaffId,
                );
                if (existsIdx >= 0) {
                  // A real Salary document already exists for this staff/period —
                  // it is the source of truth (this is what the fix for
                  // Abhishek Kumar addresses: a fixed-expense payment entry with
                  // paid=false was silently overwriting an already-"paid" Salary
                  // record's status). Don't let synthesized fixed-expense data
                  // clobber it; leave the real record untouched.
                  return;
                }
                const merged = {
                  month,
                  year,
                  basicSalary: Number(p.amount || fx.amount || 0),
                  deductions: {},
                  netSalary: Number(p.amount || fx.amount || 0),
                  paymentStatus: p.paid ? "paid" : "pending",
                  paymentDate:
                    p.paidAt ||
                    (p.paid
                      ? p.updatedAt || new Date().toISOString()
                      : undefined),
                  notes: `Fixed expense payment (${fx.title || "Salary"})`,
                  staff: staff,
                };
                allSalaryRecords.push(merged as any);
              });
            }
          } catch (e) {}

          if (allSalaryRecords.length > 0) {
            const latest = allSalaryRecords.find(
              (r) => r.staff._id === selectedStaffId,
            );
            if (latest) {
              setCurrentSalarySummary({
                basic: latest.basicSalary,
                net: latest.netSalary,
              });
            } else {
              const salaryObj =
                typeof staff.salary === "object"
                  ? staff.salary
                  : { basic: staff.salary || 0 };
              setCurrentSalarySummary({
                basic: salaryObj.basic,
                net: salaryObj.basic || 0,
              });
            }
          } else {
            const salaryObj =
              typeof staff.salary === "object"
                ? staff.salary
                : { basic: staff.salary || 0 };
            setCurrentSalarySummary({
              basic: salaryObj.basic,
              net: salaryObj.basic || 0,
            });
          }

          try {
            setMonthlyFixedPaid(false);
            const fxRes2: any = await fixedExpenseAPI.getFixedExpenses({
              staff: selectedStaffId,
              source: "salary",
            });
            const fxList2 = Array.isArray(fxRes2)
              ? fxRes2
              : fxRes2.data || fxRes2.data?.data || [];
            const fxFiltered2 = fxList2.filter((f: any) => {
              if (!f) return false;
              const sid = f.staff ? f.staff._id || f.staff : undefined;
              return (
                sid &&
                sid.toString &&
                sid.toString() === selectedStaffId.toString()
              );
            });
            if (fxFiltered2.length > 0) {
              const fx = fxFiltered2[0];
              const now = new Date();
              const monthStart = new Date(
                now.getFullYear(),
                now.getMonth(),
                1,
              ).getTime();
              const payment = (fx.payments || []).find(
                (p: any) =>
                  p.month &&
                  new Date(p.month).setDate(1) === monthStart &&
                  p.paid,
              );
              if (payment) setMonthlyFixedPaid(true);
            }
          } catch (e) {
            setMonthlyFixedPaid(false);
          }

          setSalaryRecords(sortSalaries(allSalaryRecords));
        }
      } catch (err: any) {
        if (mounted) setLoadError(err?.message || "Failed to load salary records");
      } finally {
        if (mounted) { setLoading(false); setInitialLoading(false); }
      }
    })();
    return () => {
      mounted = false;
    };
  }, [staffList, selectedStaffId]);

  useEffect(() => {}, [paymentSummary]);
  const fetchAssignedBookings = async (staffId: string) => {
    try {
      setLoadingAssigned(true);
      const bRes: any = await bookingAPI.getBookingsForStaff(staffId);
      const bList = Array.isArray(bRes)
        ? bRes
        : bRes.data || bRes.data?.data || [];
      setBookingsAssigned(bList);
    } catch (err) {
      setBookingsAssigned([]);
    } finally {
      setLoadingAssigned(false);
    }
  };

  const fetchUnpaidTasksForModal = async (staffId: string) => {
    const staff = staffList.find((s) => s._id === staffId);
    const sType = (staff?.staffType || "").toString().toLowerCase();
    if (sType !== "per_task") return;
    try {
      const tasksRes: any = await staffAPI.getUnpaidTasks(staffId);
      const tasksList = Array.isArray(tasksRes)
        ? tasksRes
        : tasksRes.data || tasksRes.data?.data || [];
      setUnpaidTasks(tasksList);
    } catch (e) {
      setUnpaidTasks([]);
    }
    try {
      const advRes: any = await advanceAPI.listAdvancesForStaff(staffId);
      const advs = Array.isArray(advRes)
        ? advRes
        : advRes.data || advRes.data?.data || [];
      setAvailableAdvance(
        advs.reduce((s: number, a: any) => s + (a.remaining || 0), 0),
      );
      const remainingOnly = (advs || []).filter(
        (a: any) => (a.remaining || 0) > 0,
      );
      setModalAdvances(remainingOnly);
      const selFlags: Record<string, boolean> = {};
      const selDeds: Record<string, number> = {};
      (remainingOnly || []).forEach((a: any) => {
        selFlags[a._id] = false;
        selDeds[a._id] = 0;
      });
      setSelectedAdvanceFlags(selFlags);
      setSelectedAdvanceDeductions(selDeds);
    } catch (e) {
      setAvailableAdvance(0);
      setModalAdvances([]);
    }
  };

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let attempts = 0;
    if (!selectedStaffId) return;
    const staff = staffList.find((s) => s._id === selectedStaffId);
    if (!staff || (staff.staffType || "").toString() !== "per_task") return;

    const poll = async () => {
      attempts += 1;
      try {
        await fetchAssignedBookings(selectedStaffId);
      } catch (e) {}
      if (attempts < 6) {
        timer = setTimeout(poll, 3000);
      }
    };
    poll();
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [selectedStaffId]);

  const perTaskSummary = React.useMemo(() => {
    if (!selectedStaffId) return { rows: [], totalTasks: 0, totalAmount: 0 };
    const staff = staffList.find((s) => s._id === selectedStaffId);
    let rate = 0;
    if (staff) {
      if (typeof staff.salary === "number") rate = staff.salary;
      else if (typeof staff.salary === "object" && staff.salary !== null) {
        rate = Number(staff.salary.basic || staff.salary.rate || 0) || 0;
      } else if (staff.salary) {
        rate = Number(staff.salary) || 0;
      } else if (staff.rate) {
        rate = Number(staff.rate) || 0;
      }
    }
    const rows: any[] = [];
    let totalTasks = 0;

    let sourceBookings: any[] = bookingsAssigned;
    if (staff && (staff.staffType || "").toString() === "per_task") {
      if (
        Array.isArray(unpaidBookingDetails) &&
        unpaidBookingDetails.length > 0
      ) {
        sourceBookings = unpaidBookingDetails;
      } else if (
        Array.isArray(unpaidBookings) &&
        unpaidBookings.length > 0 &&
        unpaidBookings[0].bookingId
      ) {
        sourceBookings = bookingsAssigned;
      } else if (Array.isArray(unpaidBookings) && unpaidBookings.length > 0) {
        sourceBookings = unpaidBookings;
      } else {
        sourceBookings = bookingsAssigned;
      }
    }
    sourceBookings.forEach((b: any) => {
      let count = 0;
      const tasks: string[] = [];
      const services: string[] = [];
      const types: string[] = [];
      const dates: string[] = [];
      if (Array.isArray(b.functionDetailsList)) {
        b.functionDetailsList.forEach((fd: any) => {
          if (Array.isArray(fd.assignedStaff)) {
            fd.assignedStaff.forEach((as: any) => {
              const id = as && (as._id || (as && as.toString && as.toString()));
              if (!id) return;
              if (id.toString() === selectedStaffId.toString()) {
                count += 1;

                const taskName = fd.service || fd.event || "Task";
                tasks.push(taskName);
                services.push(fd.service || fd.event || "");
                types.push(
                  Array.isArray(fd.serviceType)
                    ? fd.serviceType.join(", ")
                    : fd.serviceType || "",
                );
                dates.push(
                  fd.date
                    ? new Date(fd.date).toLocaleDateString("en-GB")
                    : b.functionDetails?.date
                      ? new Date(b.functionDetails.date).toLocaleDateString(
                          "en-GB",
                        )
                      : "",
                );
              }
            });
          }
        });
      }

      if (count === 0 && Array.isArray(b.staffAssignment)) {
        b.staffAssignment.forEach((sa: any) => {
          if (sa.staff && sa.staff.toString() === selectedStaffId.toString())
            count += 1;
        });
      }
      if (count > 0) {
        const amt = count * rate;
        rows.push({
          bookingNumber: b.bookingNumber || b._id,
          count,
          rate,
          amount: amt,
          tasks,
          services,
          types,
          dates,
          bookingDate:
            b.functionDetails?.date ||
            (b.functionDetailsList && b.functionDetailsList[0]?.date) ||
            b.createdAt,
        });
        totalTasks += count;
      }
    });
    const totalAmount = rows.reduce((s, r) => s + (r.amount || 0), 0);
    return { rows, totalTasks, totalAmount };
  }, [bookingsAssigned, unpaidBookings, selectedStaffId, staffList]);

  const dateBreakdown = useMemo(() => {
    const map: Record<string, any> = {};
    if (!selectedStaffId) return map;
    perTaskSummary.rows.forEach((r: any) => {
      const taskCount = r.count || 0;
      const rate = Number(r.rate || 0);

      const tasks = Array.isArray(r.tasks) ? r.tasks : [];
      const dates =
        Array.isArray(r.dates) && r.dates.length
          ? r.dates
          : [
              r.bookingDate
                ? new Date(r.bookingDate).toLocaleDateString("en-GB")
                : new Date().toLocaleDateString("en-GB"),
            ];

      for (let i = 0; i < Math.max(taskCount, tasks.length || 0); i++) {
        const taskName = tasks[i] || tasks[0] || `Task ${i + 1}`;
        const dateRaw = dates[i] || dates[0];
        const dateKey = dateRaw
          ? new Date(dateRaw).toLocaleDateString("en-GB")
          : new Date().toLocaleDateString("en-GB");
        const amt = rate;
        if (!map[dateKey])
          map[dateKey] = { totalAmount: 0, totalTasks: 0, items: [] };
        map[dateKey].totalAmount += amt;
        map[dateKey].totalTasks += 1;
        map[dateKey].items.push({
          booking: r.bookingNumber,
          task: taskName,
          amount: amt,
        });
      }
    });

    const arr = Object.keys(map).map((d) => ({ date: d, ...map[d] }));
    arr.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    return arr;
  }, [perTaskSummary.rows, selectedStaffId]);

  const openPaymentModal = () => {
    const todayDate = new Date().toISOString().slice(0, 10);
    setPaymentForm((pf) => ({
      ...pf,
      month: new Date().getMonth() + 1,
      year: new Date().getFullYear(),
      basicSalary: 0,
      paymentDate: todayDate,
    }));
    setSelectedTaskRows({});
    setModalPaymentStaffId("");
    setEditSalaryId(null);
    setIncludeAdvance(false);
    setAvailableAdvance(0);
    setShowPaymentModal(true);
  };

  const openEditSalaryModal = (salary: any) => {
    const staffId = salary.staff?._id || salary.staffId || salary.staff;
    setModalPaymentStaffId(staffId);
    setEditSalaryId(salary._id);

    const sType = (salary.staff?.staffType || "").toString().toLowerCase();

    setPaymentForm({
      month: salary.month || new Date().getMonth() + 1,
      year: salary.year || new Date().getFullYear(),
      date: salary.date
        ? new Date(salary.date).toISOString().slice(0, 10)
        : new Date().toISOString().slice(0, 10),
      basicSalary: salary.basicSalary || 0,
      deductions: salary.deductions || {
        advance: 0,
        loan: 0,
        emi: 0,
        other: 0,
      },
      paymentStatus: salary.paymentStatus || "paid",
      paymentDate: salary.paymentDate
        ? new Date(salary.paymentDate).toISOString().slice(0, 10)
        : new Date().toISOString().slice(0, 10),
      paymentMethod: salary.paymentMethod || "bank_transfer",
      transactionId: salary.transactionId || "",
      paymentReference:
        salary.paymentReference ||
        salary.transactionId ||
        salary?.paidTasks?.[0]?.paymentReference ||
        salary?.paidTasks?.[0]?.transactionId ||
        "",
      chequeNumber: salary.chequeNumber || "",
      distributeAdvance: false,
      distributeMonths: 1,
      notes: salary.notes || "",
      applyAdvance: false,
      customAdvanceAmount: 0,
      useCustomAdvance: false,
    });

    if (sType === "per_task" && salary.paidTasks) {
      const taskRows: Record<string, boolean> = {};
      salary.paidTasks.forEach((t: any) => {
        if (t.taskKey) taskRows[t.taskKey] = true;
      });
      setSelectedTaskRows(taskRows);
    }

    setEditSalaryPaidTasks(salary.paidTasks || []);
    fetchUnpaidTasksForModal(staffId);

    setShowPaymentModal(true);
  };

  const handleDeleteSalary = async (salaryId: string) => {
    if (!window.confirm("Are you sure you want to delete this salary record?"))
      return;
    try {
      setLoading(true);
      await staffAPI.deleteSalary(salaryId);
    } catch (err: any) {
      const is404 = err?.response?.status === 404;
      if (!is404) {
        addNotification({
          type: "error",
          title: "Error",
          message: err?.message || "Failed to delete salary record",
        });
        setLoading(false);
        return;
      }
    }

    setSalaryRecords((prev) =>
      sortSalaries(prev.filter((s: any) => String(s._id) !== String(salaryId))),
    );
    addNotification({
      type: "success",
      title: "Deleted",
      message: "Salary record deleted successfully",
    });
    setLoading(false);
  };

  const handleStaffSelectForPayment = async (staffId: string) => {
    setModalPaymentStaffId(staffId);
    if (!staffId) return;
    const staff = staffList.find((s) => s._id === staffId);
    if (!staff) return;
    const sType = (staff.staffType || "").toString().toLowerCase();

    console.log("👤 handleStaffSelectForPayment - Staff ID:", staffId);
    console.log("👤 handleStaffSelectForPayment - Staff:", staff);
    console.log("👤 handleStaffSelectForPayment - Staff Type (sType):", sType);
    console.log(
      "👤 handleStaffSelectForPayment - Raw staffType:",
      staff.staffType,
    );
    console.log(
      '👤 Condition check: sType === "per_task"?',
      sType === "per_task",
    );

    if (sType === "per_task" || sType.includes("task") || sType === "pertask") {
      console.log("✅ INSIDE per_task condition block!");
      try {
        console.log("🔄 Fetching unpaid tasks for payment modal...");
        const tasksRes: any = await staffAPI.getUnpaidTasks(staffId);
        console.log("✅ Tasks response in modal:", tasksRes);
        const tasksList = Array.isArray(tasksRes)
          ? tasksRes
          : tasksRes.data || tasksRes.data?.data || [];
        console.log("📦 Tasks list in modal:", tasksList);
        setUnpaidTasks(tasksList);
      } catch (e) {
        console.error("❌ Failed to fetch unpaid tasks in modal:", e);
        setUnpaidTasks([]);
      }
    } else {
      console.log("❌ NOT in per_task condition block. sType is:", sType);
    }

    let basic = 0;
    if (typeof staff.salary === "number") basic = Number(staff.salary) || 0;
    else if (typeof staff.salary === "object" && staff.salary !== null) {
      basic = Number(staff.salary.basic || staff.salary.rate || 0) || 0;
    } else if (staff.salary) basic = Number(staff.salary) || 0;
    else if (staff.rate) basic = Number(staff.rate) || 0;

    if (sType === "per_day") {
      const daily = Number(staff.dailyRate || basic || 0) || 0;
      basic = daily;
    }

    if (sType === "per_task") {
      basic = 0;
    }

    let paidThisMonth = 0;
    try {
      const res: any = await staffAPI.getStaffSalary(staffId);
      let recs: any[] = [];
      if (Array.isArray(res)) recs = res;
      else if (Array.isArray(res.data)) recs = res.data;
      else if (Array.isArray(res.data?.data)) recs = res.data.data;
      else recs = res.data || res.data?.data || [];
      const month = Number(paymentForm.month);
      const year = Number(paymentForm.year);
      paidThisMonth = recs
        .filter(
          (r: any) => Number(r.month) === month && Number(r.year) === year,
        )
        .reduce(
          (s: number, r: any) =>
            s +
            (Number(r.netSalary || r.net || r.amount || r.paidAmount || 0) ||
              0),
          0,
        );
    } catch (e) {
      paidThisMonth = 0;
    }

    let availableAdv = 0;
    try {
      const advRes: any = await advanceAPI.listAdvancesForStaff(staffId);
      const advs = Array.isArray(advRes)
        ? advRes
        : advRes.data || advRes.data?.data || [];
      availableAdv = advs.reduce(
        (s: number, a: any) => s + (a.remaining || 0),
        0,
      );
    } catch (e) {
      availableAdv = 0;
    }
    setAvailableAdvance(availableAdv);

    try {
      const advRes2: any = await advanceAPI.listAdvancesForStaff(staffId);
      const advs2 = Array.isArray(advRes2)
        ? advRes2
        : advRes2.data || advRes2.data?.data || [];
      const remainingOnly = (advs2 || []).filter(
        (a: any) => (a.remaining || 0) > 0,
      );
      setModalAdvances(remainingOnly);

      const selFlags: Record<string, boolean> = {};
      const selDeds: Record<string, number> = {};
      (remainingOnly || []).forEach((a: any) => {
        selFlags[a._id] = false;
        selDeds[a._id] = 0;
      });
      setSelectedAdvanceFlags(selFlags);
      setSelectedAdvanceDeductions(selDeds);
    } catch (e) {
      setModalAdvances([]);
    }

    let expectedForMonth = 0;
    if (sType === "per_task") {
      expectedForMonth = 0;
    } else if (sType === "per_day") {
      expectedForMonth = Number(staff.dailyRate || basic || 0) || 0;
    } else if (typeof staff.salary === "object" && staff.salary !== null) {
      expectedForMonth =
        Number(staff.salary.basic || staff.salary.rate || staff.rate || 0) || 0;
    } else {
      expectedForMonth = Number(staff.salary || staff.rate || 0) || 0;
    }

    const remaining = Math.max(0, expectedForMonth - (paidThisMonth || 0));

    const prefillBasic = sType === "per_task" ? 0 : remaining;

    const isPartial =
      paidThisMonth > 0 ||
      (prefillBasic > 0 && prefillBasic < expectedForMonth);
    setPaymentForm((pf) => ({
      ...pf,
      basicSalary: prefillBasic,
      paymentStatus: isPartial ? "partial" : "paid",
      applyAdvance: false,
      deductions: { ...pf.deductions, advance: 0 },
    }));
  };

  useEffect(() => {
    if (!staffList || staffList.length === 0 || !salaryRecords || !advances)
      return;
    let mounted = true;
    (async () => {
      try {
        const promises = staffList.map(async (s: any) => {
          const sid = s._id;
          let perTaskAmount = 0;
          let perMonthAmount = 0;
          let perDayRaw = 0;
          let perDayPresent = 0;
          const sType = (s.staffType || "").toString().toLowerCase();

          const rateGetter = () => {
            if (typeof s.salary === "number") return Number(s.salary) || 0;
            if (typeof s.salary === "object" && s.salary !== null)
              return Number(s.salary.basic || s.salary.rate || 0) || 0;
            if (s.salary) return Number(s.salary) || 0;
            if (s.rate) return Number(s.rate) || 0;
            if (s.dailyRate) return Number(s.dailyRate) || 0;
            return 0;
          };
          if (sType === "per_task") {
            perTaskAmount = 0;
          } else if (sType === "per_day") {
            perDayRaw = rateGetter();
            try {
              const today = new Date();
              const dateStr = today.toISOString().split("T")[0];
              const attRes: any = await staffAPI.getStaffAttendance(sid, {
                date: dateStr,
              });
              const attList = Array.isArray(attRes)
                ? attRes
                : attRes.data || attRes.data?.data || [];
              const presentToday = Array.isArray(attList)
                ? attList.length > 0
                : !!attList;
              perDayPresent = presentToday ? perDayRaw : 0;
            } catch (e) {
              perDayPresent = 0;
            }
          } else {
            perMonthAmount =
              Number(
                (s.salary && (s.salary.basic || s.salary)) || s.rate || 0,
              ) || 0;
          }

          const staffAdvances = advances.filter((a: any) => {
            const aStaffId = a.staff ? a.staff._id || a.staff : a.staffId;
            return aStaffId && aStaffId.toString() === sid.toString();
          });
          const advTotal = staffAdvances.reduce(
            (acc: number, a: any) => acc + (a.amount || 0),
            0,
          );

          const staffSalaries = salaryRecords.filter((r: any) => {
            const rStaffId = r.staff ? r.staff._id || r.staff : r.staffId;
            return rStaffId && rStaffId.toString() === sid.toString();
          });
          const givenTotal = staffSalaries.reduce(
            (acc: number, r: any) => acc + (r.netSalary || 0),
            0,
          );

          return {
            perTaskAmount,
            perMonthAmount,
            perDayRaw,
            perDayPresent,
            advTotal,
            givenTotal,
          };
        });
        const results = await Promise.all(promises);
        if (!mounted) return;
        const totals = results.reduce(
          (acc: any, r: any) => {
            acc.totalPerTask += r.perTaskAmount || 0;
            acc.totalPerDayRaw += r.perDayRaw || 0;
            acc.totalPerDayPresent += r.perDayPresent || 0;
            acc.totalPerMonth += r.perMonthAmount || 0;
            acc.totalAdvanceTaken += r.advTotal || 0;
            acc.totalGiven += r.givenTotal || 0;
            return acc;
          },
          {
            totalPerTask: 0,
            totalPerDayRaw: 0,
            totalPerDayPresent: 0,
            totalPerMonth: 0,
            totalAdvanceTaken: 0,
            totalGiven: 0,
          },
        );

        const perDayRawSum = totals.totalPerDayRaw || 0;
        const totalPerDayToday =
          Math.round((totals.totalPerDayPresent || 0) * 100) / 100;

        const remainingToPay = Math.max(
          0,
          (totals.totalPerTask || 0) +
            (totals.totalPerMonth || 0) -
            (totals.totalGiven || 0),
        );
        const chairmanDue = remainingToPay;
        setCompanyTotals({
          totalPerTask: totals.totalPerTask,

          totalPerDay: totalPerDayToday,

          perDayRaw: perDayRawSum,
          totalPerMonth: totals.totalPerMonth,
          totalGiven: totals.totalGiven,
          totalAdvanceTaken: totals.totalAdvanceTaken,
          remainingToPay,
          chairmanDue,

          totalThisMonth: (() => {
            const dailyMonthly =
              (totals.totalPerDayPresent || 0) > 0
                ? Math.round((totals.totalPerDayPresent || 0) * 100) / 100
                : 0;
            return (
              Math.round(
                ((totals.totalPerTask || 0) +
                  (totals.totalPerMonth || 0) +
                  dailyMonthly) *
                  100,
              ) / 100
            );
          })(),
        });
      } catch (e) {}
    })();
    return () => {
      mounted = false;
    };
  }, [staffList, salaryRecords, advances]);

  // Crew Member Payment Voucher (printed template) for one salary payment
  const handlePrintSalaryVoucher = async (s: any) => {
    try {
      const idOf = (x: any) => (x && typeof x === "object" ? x._id : x);
      const sid = String(idOf(s.staff) || "");
      const staff: any =
        staffList.find((x: any) => String(x._id) === sid) ||
        (typeof s.staff === "object" ? s.staff : {}) ||
        {};
      const sum = (arr: any[], f: (r: any) => number) =>
        arr.reduce((acc, r) => acc + (Number(f(r)) || 0), 0);

      const mine = (salaryRecords || []).filter(
        (r: any) => String(idOf(r.staff) || r.staffId || "") === sid,
      );
      const deducted = (r: any) =>
        Number(r.deductions?.total) ||
        sum([r.deductions || {}], (d) =>
          Object.values(d)
            .map(Number)
            .filter((n) => Number.isFinite(n))
            .reduce((a, b) => a + b, 0),
        );
      const isPending = (r: any) => r.paymentStatus === "pending";
      const totalPaid = sum(
        mine.filter((r: any) => !isPending(r)),
        (r) => r.netSalary,
      );
      let totalPending = sum(mine.filter(isPending), (r) => r.netSalary);
      let totalEarned = totalPaid + totalPending + sum(mine, deducted);

      // Per-task staff: completed tasks not yet paid are earned and pending too
      if (String(staff.staffType || "").toLowerCase() === "per_task") {
        try {
          const tRes: any = await staffAPI.getUnpaidTasks(sid);
          const tl: any[] = Array.isArray(tRes) ? tRes : tRes?.data || [];
          const unpaidAmt = tl
            .filter((t: any) => !t.isPaid)
            .reduce((a: number, t: any) => a + (Number(t.amount) || 0), 0);
          totalPending += unpaidAmt;
          totalEarned += unpaidAmt;
        } catch (e) {
          console.warn("Could not load unpaid tasks for voucher", e);
        }
      }

      const myAdv = (advances || []).filter(
        (a: any) =>
          String(idOf(a.staff) || a.staffId || "") === sid &&
          a.status !== "rejected",
      );
      const advanceTaken = sum(myAdv, (a) => a.amount);
      const advanceBalance = sum(
        myAdv.filter((a: any) => a.status !== "returned"),
        (a) => a.remaining,
      );
      const advanceRepaid = Math.max(0, advanceTaken - advanceBalance);

      // Only what was typed when the salary was given — the auto-added
      // "BOOKING-NO: service" task list must not appear on the voucher.
      const autoNote = (s.paidTasks || [])
        .map((t: any) => `${t.bookingNumber}: ${t.service}`)
        .join("; ");
      let userNote = String(s.notes || "").trim();
      if (autoNote) {
        if (userNote === autoNote) userNote = "";
        else if (userNote.endsWith(` | ${autoNote}`))
          userNote = userNote.slice(0, -` | ${autoNote}`.length).trim();
      }

      const typeMap: Record<string, string> = {
        per_task: "Per Task",
        per_day: "Per Day",
        monthly: "Monthly",
      };
      const sType = String(staff.staffType || "").toLowerCase();

      await previewSalaryVoucherPdf({
        name: staff.name || s.staff?.name,
        employeeId: staff.employeeId,
        phone: staff.phone || staff.whatsapp,
        department: staff.department,
        designation: staff.designation,
        salaryType: typeMap[sType] || staff.staffType,
        date: s.paymentDate || s.date || s.createdAt,
        amount: Number(s.netSalary || s.basicSalary || 0),
        method: s.paymentMethod,
        transactionId:
          s.transactionId || s.paymentReference || s.chequeNumber || "",
        totalEarned,
        totalPaid,
        totalPending,
        advanceTaken,
        advanceRepaid,
        advanceBalance,
        // pending salary still owed minus advance still to be recovered
        netBalance: totalPending - advanceBalance,
        notes: userNote,
      });
    } catch (e) {
      console.error("Salary voucher failed", e);
      addNotification({
        type: "error",
        title: "Error",
        message: "Failed to generate salary voucher",
      });
    }
  };

  const submitPayment = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!modalPaymentStaffId) {
      addNotification({
        type: "error",
        title: "Select crew",
        message: "Please select a staff member before saving the salary.",
      });
      return;
    }

    if (
      !editSalaryId &&
      paymentForm.paymentMethod === "upi" &&
      !paymentForm.transactionId &&
      !paymentForm.paymentReference
    ) {
      addNotification({
        type: "error",
        title: "Required",
        message: "Transaction ID / Reference is required for UPI",
      });
      return;
    }
    if (
      !editSalaryId &&
      paymentForm.paymentMethod === "bank_transfer" &&
      !paymentForm.transactionId &&
      !paymentForm.paymentReference
    ) {
      addNotification({
        type: "error",
        title: "Required",
        message: "Transaction ID / Ref is required for Bank Transfer",
      });
      return;
    }
    if (
      !editSalaryId &&
      paymentForm.paymentMethod === "cheque" &&
      !paymentForm.chequeNumber
    ) {
      addNotification({
        type: "error",
        title: "Required",
        message: "Cheque Number is required",
      });
      return;
    }

    try {
      setLoading(true);
      const staff = staffList.find((s) => s._id === modalPaymentStaffId);

      let payload: any;
      if (staff && (staff.staffType || "").toString() === "per_task") {
        const selectedKeys = Object.keys(selectedTaskRows).filter(
          (k) => selectedTaskRows[k],
        );
        const selectedTasks = editSalaryId
          ? [
              ...editSalaryPaidTasks.filter((t: any) =>
                selectedKeys.includes(t.taskKey),
              ),
              ...unpaidTasks.filter(
                (task: any) =>
                  selectedKeys.includes(task.taskKey) &&
                  !editSalaryPaidTasks.some(
                    (ep: any) => ep.taskKey === task.taskKey,
                  ),
              ),
            ]
          : unpaidTasks.filter((task: any) =>
              selectedKeys.includes(task.taskKey),
            );

        const basicTotal = selectedTasks.reduce(
          (s: number, t: any) => s + (t.amount || 0),
          0,
        );

        const paidTasks = selectedTasks.map((task: any) => {
          return {
            taskKey: task.taskKey,
            taskId: task.taskId,
            bookingId: task.bookingId,
            bookingNumber: task.bookingNumber,
            service: task.service,
            serviceType: task.serviceType,
            taskDate: task.taskDate,
            taskRate: task.taskRate,
            taskCount: 1,
            amount: task.amount || 0,
            paymentMethod: paymentForm.paymentMethod,
            paymentReference:
              paymentForm.paymentReference || paymentForm.transactionId,
            transactionId:
              paymentForm.transactionId || paymentForm.paymentReference,
          };
        });

        const notes = selectedTasks
          .map((t: any) => `${t.bookingNumber}: ${t.service}`)
          .join("; ");

        const basicSalaryBeforeDeduction = basicTotal;

        payload = {
          month: Number(paymentForm.month),
          year: Number(paymentForm.year),
          basicSalary: Number(basicSalaryBeforeDeduction),
          deductions: {
            advance: 0,
            loan: 0,
            emi: 0,
            other: 0,
          },
          paymentStatus: paymentForm.paymentStatus,
          paymentDate: paymentForm.paymentDate
            ? new Date(paymentForm.paymentDate).toISOString()
            : undefined,
          paymentMethod: paymentForm.paymentMethod,
          paymentReference:
            paymentForm.paymentReference || paymentForm.transactionId,
          transactionId:
            paymentForm.transactionId || paymentForm.paymentReference,
          chequeNumber: paymentForm.chequeNumber,
          notes: paymentForm.notes ? paymentForm.notes + " | " + notes : notes,
          paidTasks: paidTasks,

          selectedAdvances: Object.keys(selectedAdvanceFlags || {})
            .filter((k) => selectedAdvanceFlags[k])
            .map((id) => {
              const adv = (modalAdvances || []).find(
                (a: any) => (a._id || a.id) == id,
              );
              const remaining = adv ? Number(adv.remaining || 0) : 0;
              const requested = Number(selectedAdvanceDeductions[id] || 0) || 0;
              return { id, amount: Math.min(requested, remaining) };
            })
            .filter((a) => a.amount > 0),
        };
      } else {
        const sType = (staff?.staffType || "").toString().toLowerCase();

        payload = {
          ...(sType === "per_day"
            ? { date: paymentForm.date }
            : {
                month: Number(paymentForm.month),
                year: Number(paymentForm.year),
              }),
          basicSalary: Number(paymentForm.basicSalary),
          deductions: { ...paymentForm.deductions, advance: 0 },
          paymentStatus: paymentForm.paymentStatus,
          paymentDate: paymentForm.paymentDate
            ? new Date(paymentForm.paymentDate).toISOString()
            : undefined,
          paymentMethod: paymentForm.paymentMethod,
          paymentReference:
            paymentForm.paymentReference || paymentForm.transactionId,
          transactionId:
            paymentForm.transactionId || paymentForm.paymentReference,
          chequeNumber: paymentForm.chequeNumber,
          notes: paymentForm.notes,
        };
      }

      const adv = Number(paymentForm.deductions?.advance || 0);
      if (paymentForm.distributeAdvance && adv > 0) {
        const months = Number(paymentForm.distributeMonths) || 1;
        const monthly = Math.round((adv / months) * 100) / 100;
        payload.advanceSchedule = { total: adv, months, monthly };
      }

      const selectedAdvArray = Object.keys(selectedAdvanceFlags || {})
        .filter((k) => selectedAdvanceFlags[k])
        .map((id) => {
          const raw = Number(selectedAdvanceDeductions[id] || 0) || 0;

          const adv = (modalAdvances || []).find(
            (a: any) => (a._id || a.id) == id,
          );
          const remaining = adv ? Number(adv.remaining || 0) : raw;
          const amount = Math.max(0, Math.min(raw, remaining));
          return { id, amount };
        })
        .filter((a) => a.amount > 0);
      if (selectedAdvArray.length > 0) {
        payload.selectedAdvances = selectedAdvArray;
        payload.deductions = payload.deductions || {};
        payload.deductions.advance =
          (payload.deductions.advance || 0) +
          selectedAdvArray.reduce(
            (s: number, a: any) => s + (Number(a.amount || 0) || 0),
            0,
          );
      }

      try {
        if (editSalaryId) {
          await staffAPI.updateSalary(editSalaryId, payload as any);
        } else {
          await staffAPI.createStaffSalary(modalPaymentStaffId, payload as any);
        }
        addNotification({
          type: "success",
          title: "Saved",
          message: editSalaryId
            ? "Salary record updated"
            : "Salary record saved",
        });
        setShowPaymentModal(false);
        setEditSalaryId(null);

        if (staff && (staff.staffType || "").toString() === "per_task") {
          const refreshedBookings: any =
            await bookingAPI.getBookingsForStaff(modalPaymentStaffId);
          const bList = Array.isArray(refreshedBookings)
            ? refreshedBookings
            : refreshedBookings.data || refreshedBookings.data?.data || [];
          setBookingsAssigned(bList);
        }
      } catch (err: any) {
        const status = err?.response?.status;
        const data = err?.response?.data || {};
        if (status === 409 && data.code === "ALREADY_PAID") {
          const formAdvance = Number(paymentForm.deductions?.advance || 0) || 0;
          const selectedAdvanceTotalLocal = (selectedAdvArray || []).reduce(
            (s: number, a: any) => s + (Number(a.amount || 0) || 0),
            0,
          );
          const totalAdvanceAmount = formAdvance + selectedAdvanceTotalLocal;

          if (totalAdvanceAmount > 0) {
            let nextMonth = Number(paymentForm.month) + 1;
            let nextYear = Number(paymentForm.year);
            if (nextMonth > 12) {
              nextMonth = 1;
              nextYear += 1;
            }
            const adv = totalAdvanceAmount;
            const months = paymentForm.distributeAdvance
              ? Number(paymentForm.distributeMonths) || 1
              : 1;
            const monthly = Math.round((adv / months) * 100) / 100;
            const advancePayload = {
              ...payload,
              month: nextMonth,
              year: nextYear,
              paymentStatus: "partial",
              deductions: { ...(paymentForm.deductions || {}), advance: adv },
              advanceSchedule: { total: adv, months, monthly },
            };
            await staffAPI.createStaffSalary(
              modalPaymentStaffId || selectedStaffId,
              advancePayload as any,
            );
            addNotification({
              type: "success",
              title: "Saved",
              message: "Advance recorded for next month",
            });
            setShowPaymentModal(false);
          } else {
            addNotification({
              type: "warning",
              title: "Already Paid",
              message: "Salary already paid for this month.",
            });
            setShowPaymentModal(false);
          }
        } else if (status === 400 && data.code === "NO_ATTENDANCE") {
          const confirmAdvance = window.confirm(
            "This staff is absent for this date. Do you want to add this amount as Advance?",
          );
          if (confirmAdvance) {
            const advancePayload = { ...payload, forceAdvance: true } as any;
            await staffAPI.createStaffSalary(
              modalPaymentStaffId || selectedStaffId,
              advancePayload,
            );
            addNotification({
              type: "success",
              title: "Advance",
              message: "Amount recorded as advance",
            });
            setShowPaymentModal(false);
          }
        } else if (status === 409 && data.code === "ALREADY_EXISTS") {
          addNotification({
            type: "warning",
            title: "Exists",
            message:
              "A salary record already exists for this month (pending/partial). Please update it instead.",
          });
          setShowPaymentModal(false);
        } else {
          throw err;
        }
      }

      const refreshFor = selectedStaffId || modalPaymentStaffId;
      if (refreshFor) {
        try {
          const advRes: any = await advanceAPI.listAdvancesForStaff(refreshFor);
          const advs = Array.isArray(advRes)
            ? advRes
            : advRes.data || advRes.data?.data || [];
          setAdvances(sortAdvances(advs));
          setModalAdvances(
            (advs || []).filter((a: any) => (a.remaining || 0) > 0),
          );
        } catch (e) {}
        try {
          const refreshed: any = await staffAPI.getStaffSalary(refreshFor);
          let recs: any[] = [];
          if (Array.isArray(refreshed)) recs = refreshed;
          else if (Array.isArray(refreshed.data)) recs = refreshed.data;
          else if (Array.isArray(refreshed.data?.data))
            recs = refreshed.data.data;
          else recs = refreshed.data || refreshed.data?.data || [];
          setSalaryRecords((prev) => {
            const others = prev.filter((s: any) => {
              const sid = s.staff?._id || s.staff;
              return String(sid) !== String(refreshFor);
            });
            return sortSalaries([...others, ...recs]);
          });
        } catch (e) {}
      }
    } catch (err: any) {
      addNotification({
        type: "error",
        title: "Error",
        message: err?.message || "Failed to save salary",
      });
    } finally {
      setLoading(false);
    }
  };

  const modalSelectedStaff = staffList.find(
    (s) => s._id === modalPaymentStaffId,
  );
  const modalExpectedBasic = getExpectedBasicForStaff(modalSelectedStaff);
  const modalAdvancePreview = Math.max(
    0,
    (paymentForm.basicSalary || 0) - modalExpectedBasic,
  );

  if (initialLoading) return <PageSkeleton />;

  return (
    <>
      <div className="space-y-6 page-animate w-full py-10">
        {}
        {user?.role !== "staff" &&
          (() => {
            const day = new Date().getDate();
            if (day >= 1 && day <= 5) {
              return (
                <div className="bg-amber-50 border-l-4 border-amber-500 p-4 rounded-xl shadow-sm">
                  <div className="flex items-center justify-between">
                    <div className="text-sm text-gray-700">
                      <strong className="text-amber-900">
                        Payroll reminder:
                      </strong>{" "}
                      It's the start of the month. Mark salaries as given for
                      staff if you have paid them.
                    </div>
                    <div>
                      {!(
                        monthlyFixedPaid &&
                        (
                          staffList.find((s) => s._id === selectedStaffId)
                            ?.staffType || ""
                        ).toString() === "monthly"
                      ) && (
                        <button
                          onClick={() => {
                            if (!selectedStaffId) {
                              addNotification({
                                type: "error",
                                title: "Select crew",
                                message:
                                  "Select a staff member to mark salary given.",
                              });
                              return;
                            }
                            setPaymentForm((pf) => ({
                              ...pf,
                              month: new Date().getMonth() + 1,
                              year: new Date().getFullYear(),
                            }));
                            setShowPaymentModal(true);
                          }}
                          className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg font-medium transition-all shadow-sm hover:shadow-md"
                        >
                          Mark Salary Given
                        </button>
                      )}
                    </div>
                  </div>

                  {modalPaymentStaffId && modalAdvancePreview > 0 && (
                    <div className="p-2 bg-amber-50 border border-amber-200 rounded text-sm text-amber-900">
                      This payment includes ₹
                      {modalAdvancePreview.toLocaleString()} advance — it will
                      be recorded automatically.
                    </div>
                  )}
                </div>
              );
            }
            return null;
          })()}

        {/* Header */}
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900 tracking-tight">
            {user?.role === "staff" ? "My Salary" : "Salary Management"}
          </h1>
          <p className="text-sm md:text-base text-gray-500 mt-1">
            {user?.role === "staff"
              ? "Track your earnings and advances"
              : "Manage payroll and staff advances"}
          </p>
        </div>

        {loadError && (
          <div role="alert" className="flex items-center justify-between gap-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            <span>{loadError}</span>
            <button type="button" onClick={() => { setStaffList([]); setLoadVersion(v => v + 1); setInitialLoading(true); }} className="px-3 py-1 font-semibold">Retry</button>
          </div>
        )}
        {/* Top stat cards */}
        {user?.role === "staff" ? (
          /* Staff View - Show personal salary stats */
          <div className="space-y-4">
            <div className="salary-metrics grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                title="Total Salary Received"
                value={`₹${(
                  salaryRecords.reduce((s, r) => s + (r.netSalary || 0), 0) || 0
                ).toLocaleString()}`}
                icon={IndianRupee}
                iconColor="text-white"
                color="bg-green-600"
              />
              <StatCard
                title="Advance Taken"
                value={`₹${(
                  advances.reduce((s, a) => s + (a.amount || 0), 0) || 0
                ).toLocaleString()}`}
                icon={IndianRupee}
                iconColor="text-white"
                color="bg-orange-500"
              />
              <StatCard
                title="Advance Remaining"
                value={`₹${(
                  advances.reduce((s, a) => s + (a.remaining || 0), 0) || 0
                ).toLocaleString()}`}
                icon={IndianRupee}
                iconColor="text-white"
                color="bg-amber-500"
              />
              <StatCard
                title="Advance Repaid"
                value={`₹${(
                  advances.reduce(
                    (s, a) => s + ((a.amount || 0) - (a.remaining || 0)),
                    0,
                  ) || 0
                ).toLocaleString()}`}
                icon={IndianRupee}
                iconColor="text-white"
                color="bg-blue-600"
              />
            </div>
          </div>
        ) : (
          /* Admin View - Show company-level stats */
          <div className="space-y-4">
            <div className="salary-metrics grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
              <StatCard
                title="This Month Total"
                value={`₹${(
                  (selectedStaffId
                    ? Math.round(
                        ((perTaskSummary.totalAmount || 0) +
                          (currentSalarySummary?.net || 0) +
                          (Array.isArray(dateBreakdown)
                            ? dateBreakdown[0]?.totalAmount || 0
                            : 0)) *
                          100,
                      ) / 100
                    : companyTotals.totalThisMonth) || 0
                ).toLocaleString()}`}
                icon={IndianRupee}
                iconColor="text-white"
                color="bg-primary"
              />
              <StatCard
                title="Total Per-task"
                value={`₹${(
                  (selectedStaffId
                    ? perTaskSummary.totalAmount
                    : companyTotals.totalPerTask) || 0
                ).toLocaleString()}`}
                icon={IndianRupee}
                iconColor="text-white"
                color="bg-secondary"
              />
              <StatCard
                title="Total Per-day"
                value={`₹${(
                  (selectedStaffId
                    ? Array.isArray(dateBreakdown)
                      ? dateBreakdown[0]?.totalAmount
                      : 0
                    : companyTotals.totalPerDay) || 0
                ).toLocaleString()}`}
                icon={IndianRupee}
                iconColor="text-white"
                color="bg-primary"
              />
              <StatCard
                title="Total Per-month"
                value={`₹${(
                  (selectedStaffId
                    ? salaryRecords.reduce((s, r) => s + (r.netSalary || 0), 0)
                    : companyTotals.totalPerMonth) || 0
                ).toLocaleString()}`}
                icon={IndianRupee}
                iconColor="text-white"
                color="bg-secondary"
              />
              <StatCard
                title="Given Total"
                value={`₹${(
                  (selectedStaffId
                    ? salaryRecords.reduce(
                        (s, r) => s + (r.basicSalary || 0),
                        0,
                      ) // Changed from netSalary to basicSalary
                    : companyTotals.totalGiven) || 0
                ).toLocaleString()}`}
                icon={IndianRupee}
                iconColor="text-white"
                color="bg-primary"
              />
              <StatCard
                title="Advance Taken"
                value={`₹${(
                  (selectedStaffId
                    ? advances.reduce((s, a) => s + (a.amount || 0), 0)
                    : companyTotals.totalAdvanceTaken) || 0
                ).toLocaleString()}`}
                icon={IndianRupee}
                iconColor="text-white"
                color="bg-secondary"
              />
            </div>
          </div>
        )}

        {/* Staff selection moved into modals; cards appear below */}

        {/* Recent Salary and Advances */}
        {(true || user?.role !== "staff") && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 w-full md:min-w-[200px]">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
                <input
                  type="text"
                  placeholder="Search by staff name..."
                  className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all shadow-sm"
                  value={salarySearchTerm}
                  onChange={(e) => setSalarySearchTerm(e.target.value)}
                />
              </div>

              <div className="flex items-center w-full md:w-auto">
                <div className="relative flex-1 sm:min-w-[140px]">
                  <button
                    type="button"
                    onClick={() =>
                      setIsStatusDropdownOpen(!isStatusDropdownOpen)
                    }
                    className={`w-full flex items-center justify-between pl-4 pr-3 py-2.5 bg-white border ${isStatusDropdownOpen ? "border-primary ring-2 ring-primary/20" : "border-gray-200"} rounded-xl transition-all outline-none text-sm font-medium text-gray-700 shadow-sm hover:border-gray-300`}
                  >
                    <Filter className="w-4 h-4 mr-2 shrink-0 text-gray-500" />
                    <span className="flex-1 text-left truncate">
                      {salaryStatusFilter === "all"
                        ? "All Status"
                        : salaryStatusFilter.charAt(0).toUpperCase() +
                          salaryStatusFilter.slice(1)}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isStatusDropdownOpen ? "rotate-180" : ""}`}
                    />
                  </button>

                  {isStatusDropdownOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-[60]"
                        onClick={() => setIsStatusDropdownOpen(false)}
                      />
                      <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200 overflow-hidden">
                        {["all", "paid", "pending", "partial"].map((status) => (
                          <button
                            key={status}
                            onClick={() => {
                              setSalaryStatusFilter(status);
                              setIsStatusDropdownOpen(false);
                            }}
                            className={`w-full text-left px-4 py-2 text-sm transition-colors ${salaryStatusFilter === status ? "bg-primary/10 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                          >
                            {status === "all"
                              ? "All Status"
                              : status.charAt(0).toUpperCase() +
                                status.slice(1)}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
              <div data-crm-export-menu className="salary-export-control">
                <button type="button" onClick={exportRecords} className="salary-export-button" title="Export" aria-label="Export">
                  <Download size={16} /> <span>Export</span>
                </button>
              </div>
              {user?.role !== "staff" && (
                <>
                  <button
                    onClick={openPaymentModal}
                    data-crm-mobile-icon="1"
                    title="Record Salary"
                    aria-label="Record Salary"
                    className="flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-primary hover:bg-primary/90 text-white rounded-xl shadow-md shadow-primary/20 transition-all font-medium text-sm whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Record Salary</span>
                  </button>
                  <button
                    onClick={() => openAdvanceModal()}
                    data-crm-mobile-icon="1"
                    title="Advance"
                    aria-label="Advance"
                    className="flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl shadow-md shadow-amber-500/20 transition-all font-medium text-sm whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Advance</span>
                  </button>
                </>
              )}
            </div>
            {/* Unified Salary + Advance Records Table */}
            <div className="salary-records bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-100">
                <h4 className="font-semibold text-gray-800">
                  All Records (Salary & Advances)
                </h4>
              </div>

              {/* Mobile card view */}
              <div className="md:hidden crm-separated-cards salary-mobile-cards">
                {combinedRecords.length === 0 ? (
                  <div className="py-6 text-center text-sm text-gray-500">
                    No records found
                  </div>
                ) : (
                  combinedRecords.map((rec: any, idx: number) => {
                    if (rec.recordType === "advance") {
                      const a = rec;
                      const staffObj = a.staff
                        ? typeof a.staff === "object"
                          ? a.staff
                          : staffList.find((st: any) => st._id === a.staff)
                        : staffList.find(
                            (st: any) =>
                              st._id === (a.staffId || selectedStaffId),
                          );
                      const staffName =
                        staffObj?.name || staffObj?.staffName || "-";
                      const statusText =
                        a.status === "returned"
                          ? "returned"
                          : a.status === "deducted"
                            ? "deducted"
                            : a.repaymentStatus === "paid"
                              ? "applied"
                              : a.repaymentStatus === "partial"
                                ? "partial"
                                : "pending";
                      return (
                        <div
                          key={`adv-${a._id || idx}`}
                          className="crm-separated-card p-4 hover:bg-gray-50 transition"
                        >
                          <div className="flex items-start justify-between mb-1">
                            <div>
                              <SalaryStaffPerson name={staffName} photo={staffPhoto(staffObj)} />
                              <p className="text-xs text-gray-500">
                                {new Date(
                                  a.date || a.createdAt,
                                ).toLocaleDateString("en-GB")}
                              </p>
                            </div>
                            <div className="flex flex-col items-end gap-1">
                              <span className="salary-badge salary-badge-advance">
                                Advance
                              </span>
                              <span
                                className={getStatusBadgeClasses(statusText)}
                              >
                                {statusText}
                              </span>
                            </div>
                          </div>
                          <p className="text-sm font-medium text-gray-900 mt-1">
                            ₹{(a.amount || 0).toLocaleString()}
                          </p>
                          {a.notes && (
                            <p className="text-xs text-gray-400 italic mt-1">
                              {a.notes}
                            </p>
                          )}
                        </div>
                      );
                    } else {
                      const s = rec;
                      const st = s.staff;
                      const nameFromObj =
                        st && (st.name || st.staffName || st.staff_name);
                      const idFromObj =
                        st && (st._id || (typeof st === "string" ? st : null));
                      const lookup = idFromObj
                        ? staffList.find((x: any) => x._id === idFromObj)
                        : null;
                      const staffName =
                        nameFromObj ||
                        lookup?.name ||
                        (typeof st === "string" ? st : "-");
                      const sType = (lookup?.staffType || st?.staffType || "")
                        .toString()
                        .toLowerCase();
                      const dateDisplay = s.paymentDate
                        ? new Date(s.paymentDate).toLocaleDateString("en-GB")
                        : s.date
                          ? new Date(s.date).toLocaleDateString("en-GB")
                          : s.month && s.year
                            ? `${s.month}/${s.year}`
                            : "-";
                      const details = sType.includes("task")
                        ? `${(s.paidTasks || []).length} task(s)`
                        : sType.includes("day")
                          ? s.date
                            ? new Date(s.date).toLocaleDateString("en-GB")
                            : "-"
                          : (() => {
                              const m = Number(s.month);
                              const y = Number(s.year);
                              return m && y
                                ? new Date(y, m - 1, 1).toLocaleDateString(
                                    "en-US",
                                    { month: "short", year: "numeric" },
                                  )
                                : "-";
                            })();
                      return (
                        <div
                          key={`sal-${s._id || idx}`}
                          className="crm-separated-card p-4 hover:bg-gray-50 transition"
                        >
                          <div className="flex items-start justify-between mb-1">
                            <div>
                              <SalaryStaffPerson name={staffName} photo={staffPhoto(st)} />
                              <p className="text-xs text-gray-500">
                                {dateDisplay}
                              </p>
                            </div>
                            <div className="flex flex-col items-end gap-1">
                              <span className="salary-badge salary-badge-salary">
                                Salary
                              </span>
                              <span
                                className={getStatusBadgeClasses(
                                  s.paymentStatus || "paid",
                                )}
                              >
                                {s.paymentStatus || "paid"}
                              </span>
                            </div>
                          </div>
                          <p className="text-xs text-gray-500">{details}</p>
                          <p className="text-sm font-medium text-gray-900 mt-1">
                            ₹
                            {(
                              s.netSalary ||
                              s.basicSalary ||
                              0
                            ).toLocaleString()}
                          </p>
                        </div>
                      );
                    }
                  })
                )}
              </div>

              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table data-no-toolbar className="min-w-full divide-y divide-gray-100 text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                        Staff
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                        Date
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                        Type
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                        Details
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">
                        Amount
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                        Status
                      </th>
                      {user?.role !== "staff" && (
                        <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">
                          Actions
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-100">
                    {combinedRecords.length === 0 ? (
                      <tr>
                        <td
                          colSpan={user?.role !== "staff" ? 7 : 6}
                          className="py-8 text-center text-gray-500 text-sm"
                        >
                          No records found
                        </td>
                      </tr>
                    ) : (
                      combinedRecords.map((rec: any, idx: number) => {
                        if (rec.recordType === "advance") {
                          const a = rec;
                          const staffObj = a.staff
                            ? typeof a.staff === "object"
                              ? a.staff
                              : staffList.find((st: any) => st._id === a.staff)
                            : staffList.find(
                                (st: any) =>
                                  st._id === (a.staffId || selectedStaffId),
                              );
                          const staffName =
                            staffObj?.name || staffObj?.staffName || "-";
                          const statusText =
                            a.status === "returned"
                              ? "returned"
                              : a.status === "deducted"
                                ? "deducted"
                                : a.repaymentStatus === "paid"
                                  ? "applied"
                                  : a.repaymentStatus === "partial"
                                    ? "partial"
                                    : "pending";
                          const dateDisplay = new Date(
                            a.date || a.createdAt,
                          ).toLocaleDateString("en-GB");
                          return (
                            <tr
                              key={`adv-${a._id || idx}`}
                              className="hover:bg-amber-50/30 transition"
                            >
                              <td className="px-4 py-3 whitespace-nowrap font-medium text-gray-900">
                                <SalaryStaffPerson name={staffName} photo={staffPhoto(staffObj)} />
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap text-gray-500">
                                {dateDisplay}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap">
                                <span className="salary-badge salary-badge-advance">
                                  Advance
                                </span>
                              </td>
                              <td className="px-4 py-3 text-gray-500 max-w-[200px] truncate">
                                {a.notes || "-"}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap text-right font-medium text-gray-900">
                                ₹{(a.amount || 0).toLocaleString()}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap">
                                <span
                                  className={getStatusBadgeClasses(statusText)}
                                >
                                  {statusText}
                                </span>
                              </td>
                              {user?.role !== "staff" && (
                                <td className="px-4 py-3 whitespace-nowrap text-right">
                                  <div className="flex items-center justify-end gap-2">
                                    {/* Advance status dropdown */}
                                    <div className="relative">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setOpenStatusDropdownId(
                                            openStatusDropdownId === a._id
                                              ? null
                                              : a._id,
                                          )
                                        }
                                        className={`flex items-center gap-1.5 px-3 py-1.5 border rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all ${
                                          a.status === "returned"
                                            ? "bg-purple-50 border-purple-200 text-purple-700 hover:bg-purple-100"
                                            : a.status === "deducted" ||
                                                a.repaymentStatus === "paid"
                                              ? "bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100"
                                              : "bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100"
                                        }`}
                                      >
                                        <span>
                                          {a.status === "returned"
                                            ? "Returned"
                                            : a.status === "deducted" ||
                                                a.repaymentStatus === "paid"
                                              ? "Deducted"
                                              : "Pending"}
                                        </span>
                                        <ChevronDown
                                          className={`w-3 h-3 transition-transform ${openStatusDropdownId === a._id ? "rotate-180" : ""}`}
                                        />
                                      </button>
                                      {openStatusDropdownId === a._id && (
                                        <>
                                          <div
                                            className="fixed inset-0 z-[60]"
                                            onClick={() =>
                                              setOpenStatusDropdownId(null)
                                            }
                                          />
                                          <div className="absolute right-0 top-full mt-1 w-40 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-1 duration-200">
                                            {[
                                              {
                                                id: "pending",
                                                label: "Pending",
                                              },
                                              {
                                                id: "deducted",
                                                label: "Deduct Salary",
                                              },
                                              {
                                                id: "returned",
                                                label: "Returned",
                                              },
                                            ].map((opt) => (
                                              <button
                                                key={opt.id}
                                                type="button"
                                                onClick={async () => {
                                                  const status = opt.id;
                                                  if (status === "returned") {
                                                    if (
                                                      !window.confirm(
                                                        "Are you sure? This will mark the advance as returned and reverse any salary deduction.",
                                                      )
                                                    )
                                                      return;
                                                  }
                                                  try {
                                                    setLoading(true);
                                                    setOpenStatusDropdownId(
                                                      null,
                                                    );
                                                    await advanceAPI.updateAdvance(
                                                      a._id,
                                                      { status },
                                                    );
                                                    const advancePromises =
                                                      staffList.map(
                                                        async (s: any) => {
                                                          try {
                                                            const ar: any =
                                                              await advanceAPI.listAdvancesForStaff(
                                                                s._id,
                                                              );
                                                            const advs =
                                                              Array.isArray(ar)
                                                                ? ar
                                                                : ar.data ||
                                                                  ar.data
                                                                    ?.data ||
                                                                  [];
                                                            return advs.map(
                                                              (adv: any) => ({
                                                                ...adv,
                                                                staff:
                                                                  adv.staff ||
                                                                  s,
                                                              }),
                                                            );
                                                          } catch (e) {
                                                            return [];
                                                          }
                                                        },
                                                      );
                                                    const advanceResults =
                                                      await Promise.all(
                                                        advancePromises,
                                                      );
                                                    setAdvances(
                                                      advanceResults
                                                        .flat()
                                                        .filter(Boolean),
                                                    );
                                                  } catch (err: any) {
                                                    addNotification({
                                                      type: "error",
                                                      title: "Error",
                                                      message:
                                                        err?.response?.data
                                                          ?.message ||
                                                        err?.message ||
                                                        "Failed to update advance",
                                                    });
                                                  } finally {
                                                    setLoading(false);
                                                  }
                                                }}
                                                className={`w-full text-left px-4 py-2 text-xs transition-colors ${(a.status || "pending") === opt.id ? "bg-gray-50 text-primary font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                                              >
                                                {opt.label}
                                              </button>
                                            ))}
                                          </div>
                                        </>
                                      )}
                                    </div>
                                    {/* Edit advance */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditAdvanceId(a._id);
                                        setAdvanceForm((f) => ({
                                          ...f,
                                          staffId:
                                            a.staff?._id ||
                                            a.staff ||
                                            f.staffId,
                                          amount: a.amount || 0,
                                          date: a.date
                                            ? new Date(a.date)
                                                .toISOString()
                                                .slice(0, 10)
                                            : a.createdAt
                                              ? new Date(a.createdAt)
                                                  .toISOString()
                                                  .slice(0, 10)
                                              : new Date()
                                                  .toISOString()
                                                  .slice(0, 10),
                                          notes: a.notes || "",
                                        }));
                                        setShowAdvanceModal(true);
                                      }}
                                      className="px-2 py-1 border rounded text-xs bg-white hover:bg-gray-50"
                                    >
                                      Edit
                                    </button>
                                    {/* WhatsApp advance */}
                                    {(() => {
                                      const staffObj2 = staffList.find(
                                        (s: any) =>
                                          s._id === (a.staff?._id || a.staff),
                                      );
                                      const phone =
                                        staffObj2?.whatsapp ||
                                        staffObj2?.phone ||
                                        a.staff?.whatsapp ||
                                        a.staff?.phone ||
                                        "";
                                      const name =
                                        staffObj2?.name ||
                                        a.staff?.name ||
                                        "Staff";
                                      return phone ? (
                                        <WhatsAppButton
                                          entityType="salary"
                                          entityId={a._id}
                                          templateName="salary_advance"
                                          templateDisplayName="Salary Advance"
                                          recipientPhone={phone}
                                          recipientName={name}
                                          recipientType="staff"
                                          size="sm"
                                          label=""
                                          variablePreview={[
                                            { label: "Staff", value: name },
                                            {
                                              label: "Amount",
                                              value: `₹${a.amount || 0}`,
                                            },
                                            {
                                              label: "Status",
                                              value:
                                                a.repaymentStatus ||
                                                "not_repaid",
                                            },
                                          ]}
                                          sendFn={() =>
                                            advanceAPI.sendWhatsAppAdvance(
                                              a._id,
                                            )
                                          }
                                        />
                                      ) : null;
                                    })()}
                                    {/* Delete advance */}
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        if (!confirm("Delete this advance?"))
                                          return;
                                        try {
                                          setLoading(true);
                                          await advanceAPI.deleteAdvance(a._id);
                                          const advancePromises = staffList.map(
                                            async (s: any) => {
                                              try {
                                                const ar: any =
                                                  await advanceAPI.listAdvancesForStaff(
                                                    s._id,
                                                  );
                                                const advs = Array.isArray(ar)
                                                  ? ar
                                                  : ar.data ||
                                                    ar.data?.data ||
                                                    [];
                                                return advs.map((adv: any) => ({
                                                  ...adv,
                                                  staff: adv.staff || s,
                                                }));
                                              } catch (e) {
                                                return [];
                                              }
                                            },
                                          );
                                          const advanceResults =
                                            await Promise.all(advancePromises);
                                          setAdvances(
                                            advanceResults
                                              .flat()
                                              .filter(Boolean),
                                          );
                                          addNotification({
                                            type: "success",
                                            title: "Deleted",
                                            message: "Advance removed",
                                          });
                                        } catch (err: any) {
                                          addNotification({
                                            type: "error",
                                            title: "Error",
                                            message:
                                              err?.message ||
                                              "Failed to delete advance",
                                          });
                                        } finally {
                                          setLoading(false);
                                        }
                                      }}
                                      className="px-2 py-1 border rounded text-xs text-red-600 bg-white hover:bg-red-50"
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </td>
                              )}
                            </tr>
                          );
                        } else {
                          const s = rec;
                          const st = s.staff;
                          const nameFromObj =
                            st && (st.name || st.staffName || st.staff_name);
                          const idFromObj =
                            st &&
                            (st._id || (typeof st === "string" ? st : null));
                          const lookup = idFromObj
                            ? staffList.find((x: any) => x._id === idFromObj)
                            : null;
                          const staffName =
                            nameFromObj ||
                            lookup?.name ||
                            lookup?.staffName ||
                            (typeof st === "string" ? st : null) ||
                            "-";
                          const sType = (
                            lookup?.staffType ||
                            st?.staffType ||
                            ""
                          )
                            .toString()
                            .toLowerCase();
                          const dateDisplay = s.paymentDate
                            ? new Date(s.paymentDate).toLocaleDateString(
                                "en-GB",
                              )
                            : s.date
                              ? new Date(s.date).toLocaleDateString("en-GB")
                              : s.month && s.year
                                ? `${s.month}/${s.year}`
                                : "-";
                          const details = sType.includes("task")
                            ? (() => {
                                const tasks = s.paidTasks || [];
                                const bookings = [
                                  ...new Set(
                                    tasks
                                      .map((t: any) => t.bookingNumber)
                                      .filter(Boolean),
                                  ),
                                ];
                                return `${tasks.length} task(s)${bookings.length ? ` | ${bookings.slice(0, 2).join(", ")}${bookings.length > 2 ? "…" : ""}` : ""}`;
                              })()
                            : sType.includes("day")
                              ? s.date
                                ? `Day: ${new Date(s.date).toLocaleDateString("en-GB")}`
                                : "-"
                              : (() => {
                                  const m = Number(s.month);
                                  const y = Number(s.year);
                                  return m && y
                                    ? new Date(y, m - 1, 1).toLocaleDateString(
                                        "en-US",
                                        { month: "short", year: "numeric" },
                                      )
                                    : "-";
                                })();
                          const staffIdForWA = idFromObj;
                          const staffObjForWA = staffIdForWA
                            ? staffList.find((x: any) => x._id === staffIdForWA)
                            : null;
                          const phoneForWA =
                            staffObjForWA?.whatsapp ||
                            staffObjForWA?.phone ||
                            st?.phone ||
                            "";
                          const staffNameForWA =
                            st?.name || staffObjForWA?.name || "";
                          const netSalary = s.netSalary || s.basicSalary || 0;
                          const m = Number(s.month);
                          const y = Number(s.year);
                          let period =
                            s.period ||
                            (m && y && !Number.isNaN(m) && !Number.isNaN(y)
                              ? new Date(y, m - 1, 1).toLocaleDateString(
                                  "en-US",
                                  { month: "long", year: "numeric" },
                                )
                              : `${s.month || ""}/${s.year || ""}`);
                          if (sType === "per_task" || sType.includes("task")) {
                            const taskCount = (s.paidTasks || []).reduce(
                              (acc: number, t: any) =>
                                acc + (Number(t.taskCount) || 1),
                              0,
                            );
                            if (taskCount > 0)
                              period = `${period} (${taskCount} Tasks)`;
                          } else if (/daily|per_day|per-day|day/.test(sType)) {
                            const days = s.attendance?.presentDays || 0;
                            if (days > 0) period = `${period} (${days} Days)`;
                          }
                          return (
                            <tr
                              key={`sal-${s._id || idx}`}
                              className="hover:bg-primary/5 transition"
                            >
                              <td className="px-4 py-3 whitespace-nowrap font-medium text-gray-900">
                                <SalaryStaffPerson name={staffName} photo={staffPhoto(st)} />
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap text-gray-500">
                                {dateDisplay}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap">
                                <span className="salary-badge salary-badge-salary">
                                  Salary
                                </span>
                              </td>
                              <td
                                className="px-4 py-3 text-gray-500 max-w-[220px] truncate"
                                title={details}
                              >
                                {details}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap text-right font-medium text-gray-900">
                                ₹{netSalary.toLocaleString()}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap">
                                <span
                                  className={getStatusBadgeClasses(
                                    s.paymentStatus || "paid",
                                  )}
                                >
                                  {s.paymentStatus || "paid"}
                                </span>
                              </td>
                              {user?.role !== "staff" && (
                                <td className="px-4 py-3 whitespace-nowrap text-right">
                                  <div className="flex items-center justify-end gap-2">
                                    {phoneForWA && (
                                      <WhatsAppButton
                                        entityType="salary"
                                        entityId={s._id}
                                        templateName="salary_paid"
                                        templateDisplayName="Salary Paid"
                                        recipientPhone={phoneForWA}
                                        recipientName={staffNameForWA}
                                        recipientType="staff"
                                        size="sm"
                                        label=""
                                        variablePreview={[
                                          {
                                            label: "Staff",
                                            value: staffNameForWA,
                                          },
                                          {
                                            label: "Net Salary",
                                            value: `₹${netSalary.toLocaleString()}`,
                                          },
                                          {
                                            label: "Method",
                                            value:
                                              s.paymentMethod ||
                                              "Bank Transfer",
                                          },
                                          { label: "Period", value: period },
                                        ]}
                                        sendFn={() =>
                                          staffAPI.sendWhatsAppSalary(s._id)
                                        }
                                      />
                                    )}
                                    <button
                                      onClick={() =>
                                        handlePrintSalaryVoucher(s)
                                      }
                                      className={ACTION_BTN.print}
                                      title="Print Voucher"
                                    >
                                      <Printer className="w-4 h-4" />
                                    </button>
                                    <button
                                      onClick={() => openEditSalaryModal(s)}
                                      className={ACTION_BTN.edit}
                                      title="Edit"
                                    >
                                      <Edit className="w-4 h-4" />
                                    </button>
                                    <button
                                      onClick={() => handleDeleteSalary(s._id)}
                                      className={ACTION_BTN.delete}
                                      title="Delete"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </td>
                              )}
                            </tr>
                          );
                        }
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Payment Modal */}
      {showPaymentModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4 backdrop-blur-sm overflow-y-auto">
          <div className="crm-form-dialog bg-white shadow-2xl rounded-2xl w-full max-w-4xl my-auto">
            <div className="crm-form-heading sticky top-0 px-6 py-4">
              <h3 className="text-xl font-bold text-white">
                {editSalaryId ? "Edit Salary" : "Record Salary Payment"}
              </h3>
              <p className="text-green-100 text-sm mt-1">
                Record payments and manage advances
              </p>
            </div>
            <div className="p-6">
              <form onSubmit={submitPayment} className="space-y-5">
                <div>
                  <label className="block mb-1.5 text-sm font-medium text-gray-700">Crew member</label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        setIsStaffPaymentDropdownOpen(
                          !isStaffPaymentDropdownOpen,
                        )
                      }
                      className={`w-full flex items-center justify-between px-4 py-2.5 bg-white border-2 ${isStaffPaymentDropdownOpen ? "border-green-500 ring-2 ring-green-500/20" : "border-gray-200"} rounded-xl transition-all outline-none text-sm font-medium text-gray-700 shadow-sm hover:border-gray-300`}
                    >
                      {modalPaymentStaffId && staffList.find(s => s._id === modalPaymentStaffId)
                        ? <CrewOptionDetails key={modalPaymentStaffId} staff={staffList.find(s => s._id === modalPaymentStaffId)} />
                        : <span>-- Select crew --</span>}
                      <ChevronDown
                        className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isStaffPaymentDropdownOpen ? "rotate-180" : ""}`}
                      />
                    </button>

                    {isStaffPaymentDropdownOpen && (
                      <>
                        <div
                          className="fixed inset-0 z-[60]"
                          onClick={() => setIsStaffPaymentDropdownOpen(false)}
                        />
                        <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200 max-h-[300px] overflow-y-auto">
                          {staffList.map((s) => (
                            <button
                              key={s._id}
                              type="button"
                              onClick={() => {
                                handleStaffSelectForPayment(s._id);
                                setIsStaffPaymentDropdownOpen(false);
                              }}
                              disabled={s.isActive === false}
                              className={`w-full text-left px-4 py-2 text-sm transition-colors ${modalPaymentStaffId === s._id ? "bg-green-100 text-green-700 font-bold" : "text-gray-600 hover:bg-gray-50"} ${s.isActive === false ? "opacity-50 cursor-not-allowed" : ""}`}
                            >
                              <CrewOptionDetails staff={s} />
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>
                {(() => {
                  const ms = modalSelectedStaff;
                  const sType = (ms?.staffType || "").toString().toLowerCase();
                  if (sType === "per_day") {
                    return (
                      <div>
                        <label className="text-sm text-gray-600">Date</label>
                        <input
                          type="date"
                          value={paymentForm.date || ""}
                          onChange={(e) =>
                            setPaymentForm({
                              ...paymentForm,
                              date: e.target.value,
                            })
                          }
                          className="w-full px-2 py-1 border rounded text-base"
                          style={{
                            WebkitAppearance: "none",
                            appearance: "none",
                          }}
                        />
                      </div>
                    );
                  }
                  // Hide Month/Year selectors for per_task staff
                  if (sType === "per_task") return null;
                  return (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-sm text-gray-600">Month</label>
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() =>
                              setIsMonthDropdownOpen(!isMonthDropdownOpen)
                            }
                            className={`w-full flex items-center justify-between px-2 py-1 bg-white border ${isMonthDropdownOpen ? "border-green-500 ring-2 ring-green-500/20" : "border-gray-200"} rounded transition-all outline-none text-sm font-medium text-gray-700 shadow-sm hover:border-gray-300`}
                          >
                            <span className="truncate">
                              {new Date(
                                2020,
                                paymentForm.month - 1,
                              ).toLocaleString("default", { month: "long" })}
                            </span>
                            <ChevronDown
                              className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isMonthDropdownOpen ? "rotate-180" : ""}`}
                            />
                          </button>

                          {isMonthDropdownOpen && (
                            <>
                              <div
                                className="fixed inset-0 z-[60]"
                                onClick={() => setIsMonthDropdownOpen(false)}
                              />
                              <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-100 rounded-lg shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-1 duration-200 max-h-[200px] overflow-y-auto">
                                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(
                                  (m) => (
                                    <button
                                      key={m}
                                      type="button"
                                      onClick={() => {
                                        setPaymentForm({
                                          ...paymentForm,
                                          month: m,
                                        });
                                        setIsMonthDropdownOpen(false);
                                      }}
                                      className={`w-full text-left px-3 py-1.5 text-xs transition-colors ${paymentForm.month === m ? "bg-green-100 text-green-700 font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                                    >
                                      {new Date(2020, m - 1).toLocaleString(
                                        "default",
                                        { month: "long" },
                                      )}
                                    </button>
                                  ),
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                      <div>
                        <label htmlFor="salary-payment-year" className="text-sm text-gray-600">Year</label>
                        <div className="relative">
                          <select
                            id="salary-payment-year"
                            value={paymentForm.year}
                            onChange={(e) => setPaymentForm(prev => ({ ...prev, year: Number(e.target.value) }))}
                            className="w-full px-2 py-1 pr-8 border rounded appearance-none bg-white text-sm"
                          >
                            {Array.from(new Set([
                              paymentForm.year,
                              ...Array.from({ length: 21 }, (_, i) => new Date().getFullYear() + 5 - i),
                            ])).filter(Boolean).sort((a, b) => b - a).map(year => (
                              <option key={year} value={year}>{year}</option>
                            ))}
                          </select>
                          <ChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        </div>
                      </div>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="text-sm text-gray-600">
                      Basic Salary
                    </label>
                    <input
                      type="text"
                      value={paymentForm.basicSalary}
                      onChange={(e) =>
                        setPaymentForm({
                          ...paymentForm,
                          basicSalary: Number(e.target.value),
                        })
                      }
                      className="w-full px-2 py-1 border rounded"
                    />
                  </div>

                  <div>
                    <label className="text-sm text-gray-600">Advance</label>
                    {availableAdvance > 0 && (
                      <div className="flex flex-col gap-2">
                        <label className="flex items-center space-x-2">
                          <input
                            type="checkbox"
                            checked={paymentForm.applyAdvance}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setPaymentForm({
                                ...paymentForm,
                                applyAdvance: checked,
                                deductions: {
                                  ...paymentForm.deductions,
                                  advance: checked ? availableAdvance : 0,
                                },
                              });
                            }}
                          />
                          <span className="text-sm">Include advances</span>
                        </label>
                        {paymentForm.applyAdvance && (
                          <div className="text-sm text-green-600">
                            Available advances to include: ₹
                            {availableAdvance.toLocaleString()}
                          </div>
                        )}
                        {paymentForm.applyAdvance && (
                          <div className="flex items-center gap-2">
                            <label className="flex items-center space-x-2">
                              <input
                                type="checkbox"
                                checked={paymentForm.useCustomAdvance}
                                onChange={(e) =>
                                  setPaymentForm({
                                    ...paymentForm,
                                    useCustomAdvance: e.target.checked,
                                  })
                                }
                              />
                              <span className="text-sm">
                                Use custom advance amount
                              </span>
                            </label>
                            {paymentForm.useCustomAdvance && (
                              <input
                                type="text"
                                value={paymentForm.customAdvanceAmount}
                                onChange={(e) =>
                                  setPaymentForm({
                                    ...paymentForm,
                                    customAdvanceAmount: Number(e.target.value),
                                  })
                                }
                                className="w-28 px-2 py-1 border rounded"
                              />
                            )}
                            {/* Show advance list with selection and custom deduction per advance */}
                            {modalAdvances &&
                              modalAdvances.length > 0 &&
                              paymentForm.applyAdvance && (
                                <div className="mt-3 border rounded p-3 bg-gray-50">
                                  <div className="text-sm font-medium mb-2">
                                    Outstanding Advances
                                  </div>
                                  <div className="overflow-x-auto">
                                    <table className="w-full text-sm">
                                      <thead>
                                        <tr className="text-left text-xs text-gray-600">
                                          <th>Date</th>
                                          <th>Reason</th>
                                          <th>Balance</th>
                                          <th className="text-center">Apply</th>
                                          <th>Deduction</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {modalAdvances.map((a: any) => (
                                          <tr key={a._id} className="border-t">
                                            <td className="py-2">
                                              {new Date(
                                                a.date || a.createdAt,
                                              ).toLocaleDateString("en-GB")}
                                            </td>
                                            <td className="py-2">
                                              {a.notes || "-"}
                                            </td>
                                            <td className="py-2">
                                              ₹
                                              {(
                                                a.remaining || 0
                                              ).toLocaleString()}
                                            </td>
                                            <td className="py-2 text-center">
                                              <input
                                                type="checkbox"
                                                checked={
                                                  !!selectedAdvanceFlags[a._id]
                                                }
                                                onChange={(e) =>
                                                  toggleAdvanceSelection(
                                                    a._id,
                                                    e.target.checked,
                                                  )
                                                }
                                              />
                                            </td>
                                            <td className="py-2">
                                              <input
                                                type="number"
                                                min={0}
                                                max={a.remaining || 0}
                                                step={1}
                                                value={
                                                  selectedAdvanceDeductions[
                                                    a._id
                                                  ] || ""
                                                }
                                                onChange={(e) =>
                                                  updateAdvanceDeduction(
                                                    a._id,
                                                    Number(e.target.value) || 0,
                                                  )
                                                }
                                                className="w-28 px-2 py-1 border rounded"
                                              />
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                  <div className="text-sm text-right mt-2">
                                    Total selected deduction: ₹
                                    {selectedAdvanceTotal.toLocaleString()}
                                  </div>
                                </div>
                              )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-2 space-y-2">
                  <label className="text-sm font-medium">
                    Advance Distribution
                  </label>
                  <div className="flex items-center gap-3">
                    <label className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        checked={paymentForm.distributeAdvance}
                        onChange={(e) =>
                          setPaymentForm({
                            ...paymentForm,
                            distributeAdvance: e.target.checked,
                          })
                        }
                      />
                      <span className="text-sm">
                        Distribute advance across months
                      </span>
                    </label>
                    {paymentForm.distributeAdvance && (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          min={1}
                          value={paymentForm.distributeMonths}
                          onChange={(e) =>
                            setPaymentForm({
                              ...paymentForm,
                              distributeMonths: Number(e.target.value) || 1,
                            })
                          }
                          className="w-20 px-2 py-1 border rounded"
                        />
                        <span className="text-sm">month(s)</span>
                      </div>
                    )}

                    {/* show computed monthly deduction and resulting net for this month */}
                    <div className="ml-auto text-sm">
                      {Number(paymentForm.deductions?.advance || 0) > 0 &&
                      paymentForm.distributeAdvance
                        ? (() => {
                            const adv = Number(
                              paymentForm.deductions.advance || 0,
                            );
                            const months =
                              Number(paymentForm.distributeMonths) || 1;
                            const monthly =
                              Math.round((adv / months) * 100) / 100;
                            const gross = Number(paymentForm.basicSalary || 0);
                            const otherDeductions =
                              Number(paymentForm.deductions.loan || 0) +
                              Number(paymentForm.deductions.emi || 0) +
                              Number(paymentForm.deductions.other || 0);
                            const netAfter =
                              Math.round(
                                (gross - monthly - otherDeductions) * 100,
                              ) / 100;
                            return (
                              <div>
                                <div>
                                  Monthly advance deduction:{" "}
                                  <strong>₹{monthly.toLocaleString()}</strong>
                                </div>
                                <div>
                                  Net this month after advance:{" "}
                                  <strong>₹{netAfter.toLocaleString()}</strong>
                                </div>
                              </div>
                            );
                          })()
                        : null}
                    </div>
                  </div>
                </div>

                {/* Per-task selection (for per_task staff) */}
                {(() => {
                  const staff = staffList.find(
                    (s) => s._id === modalPaymentStaffId,
                  );
                  if (
                    staff &&
                    (staff.staffType || "").toString() === "per_task"
                  ) {
                    // In edit mode: show only this record's tasks so user can uncheck/remove them
                    // In create mode: show unpaid tasks to select what to pay
                    const isEditMode = !!editSalaryId;
                    const sortedTasks = isEditMode
                      ? [...editSalaryPaidTasks].sort((a, b) => {
                          const dateA = a.taskDate
                            ? new Date(a.taskDate).getTime()
                            : 0;
                          const dateB = b.taskDate
                            ? new Date(b.taskDate).getTime()
                            : 0;
                          return dateB - dateA;
                        })
                      : [...unpaidTasks].sort((a, b) => {
                          if (!a.isPaid && b.isPaid) return -1;
                          if (a.isPaid && !b.isPaid) return 1;
                          const dateA = a.taskDate
                            ? new Date(a.taskDate).getTime()
                            : 0;
                          const dateB = b.taskDate
                            ? new Date(b.taskDate).getTime()
                            : 0;
                          return dateB - dateA;
                        });

                    return (
                      <div className="mt-4">
                        <div className="flex items-center justify-between">
                          <h4 className="font-medium mb-2">
                            {isEditMode
                              ? "Tasks in this Payment (uncheck to remove)"
                              : "Select Tasks to Pay"}
                          </h4>
                          {loadingAssigned && (
                            <Loader2 className="w-5 h-5 text-gray-500 animate-spin" />
                          )}
                        </div>
                        <div className="overflow-x-auto max-h-96">
                          <table className="w-full text-sm divide-y divide-gray-200">
                            <thead className="bg-gray-50 sticky top-0">
                              <tr className="text-left text-xs text-gray-700 uppercase">
                                <th className="p-2">
                                  <input
                                    type="checkbox"
                                    checked={
                                      sortedTasks.length > 0 &&
                                      sortedTasks
                                        .filter((t) => isEditMode || !t.isPaid)
                                        .every(
                                          (t) => !!selectedTaskRows[t.taskKey],
                                        )
                                    }
                                    onChange={(e) => {
                                      const checked = e.target.checked;
                                      const newSel: Record<string, boolean> =
                                        {};
                                      sortedTasks.forEach((t) => {
                                        if (!isEditMode && t.isPaid) return;
                                        newSel[t.taskKey] = checked;
                                      });
                                      setSelectedTaskRows(newSel);
                                    }}
                                    title={
                                      isEditMode
                                        ? "Select/deselect all tasks"
                                        : "Select/deselect all unpaid tasks"
                                    }
                                  />
                                </th>
                                <th className="p-2">Booking #</th>
                                <th className="p-2">Client</th>
                                <th className="p-2">Service</th>
                                <th className="p-2">Date</th>
                                <th className="p-2">Venue</th>
                                <th className="p-2 text-right">Rate</th>
                                <th className="p-2 text-right">Amount</th>
                                <th className="p-2">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                              {sortedTasks.length === 0 ? (
                                <tr>
                                  <td
                                    colSpan={9}
                                    className="p-4 text-center text-gray-500"
                                  >
                                    No tasks found for this staff member
                                  </td>
                                </tr>
                              ) : (
                                sortedTasks.map((task: any) => (
                                  <tr
                                    key={task.taskKey}
                                    className={`hover:bg-gray-50 ${
                                      isEditMode
                                        ? selectedTaskRows[task.taskKey] ===
                                          false
                                          ? "bg-red-50 opacity-60"
                                          : ""
                                        : task.isPaid
                                          ? "bg-green-50"
                                          : ""
                                    }`}
                                  >
                                    <td className="p-2">
                                      <input
                                        type="checkbox"
                                        checked={
                                          isEditMode
                                            ? selectedTaskRows[task.taskKey] !==
                                              false
                                            : !!selectedTaskRows[task.taskKey]
                                        }
                                        disabled={!isEditMode && task.isPaid}
                                        onChange={(e) =>
                                          setSelectedTaskRows((prev) => ({
                                            ...prev,
                                            [task.taskKey]: e.target.checked,
                                          }))
                                        }
                                      />
                                    </td>
                                    <td className="p-2 font-medium text-blue-600">
                                      {task.bookingNumber}
                                    </td>
                                    <td className="p-2">{task.clientName}</td>
                                    <td className="p-2">
                                      <div>{task.service}</div>
                                      {task.serviceType &&
                                        task.serviceType.length > 0 && (
                                          <div className="text-xs text-gray-500">
                                            {task.serviceType.join(", ")}
                                          </div>
                                        )}
                                    </td>
                                    <td className="p-2">
                                      {task.taskDate
                                        ? new Date(
                                            task.taskDate,
                                          ).toLocaleDateString("en-GB")
                                        : "-"}
                                    </td>
                                    <td className="p-2 text-sm text-gray-600">
                                      {task.venue || "-"}
                                    </td>
                                    <td className="p-2 text-right font-medium">
                                      ₹{task.taskRate?.toLocaleString() || 0}
                                    </td>
                                    <td className="p-2 text-right font-semibold text-green-700">
                                      ₹{task.amount?.toLocaleString() || 0}
                                    </td>
                                    <td className="p-2">
                                      {isEditMode ? (
                                        selectedTaskRows[task.taskKey] ===
                                        false ? (
                                          <span className="px-2 py-1 bg-red-100 text-red-700 rounded text-xs font-medium">
                                            Will remove
                                          </span>
                                        ) : (
                                          <span className="px-2 py-1 bg-green-100 text-green-700 rounded text-xs font-medium">
                                            Paid
                                          </span>
                                        )
                                      ) : task.isPaid ? (
                                        <span className="px-2 py-1 bg-green-100 text-green-700 rounded text-xs font-medium">
                                          Paid
                                        </span>
                                      ) : (
                                        <span className="px-2 py-1 bg-yellow-100 text-yellow-700 rounded text-xs font-medium">
                                          Unpaid
                                        </span>
                                      )}
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                            <tfoot className="bg-gray-50 border-t-2 border-gray-300">
                              {(() => {
                                const taskSource = isEditMode
                                  ? editSalaryPaidTasks
                                  : unpaidTasks;
                                const selectedKeys = Object.keys(
                                  selectedTaskRows,
                                ).filter(
                                  (k) =>
                                    selectedTaskRows[k] !== false &&
                                    selectedTaskRows[k],
                                );
                                const selectedTotal = selectedKeys.reduce(
                                  (sum, key) => {
                                    const task = taskSource.find(
                                      (t: any) => t.taskKey === key,
                                    );
                                    return sum + (task?.amount || 0);
                                  },
                                  0,
                                );
                                const advanceApplied = Math.min(
                                  selectedAdvanceTotal || 0,
                                  selectedTotal,
                                );
                                const payableNow = Math.max(
                                  0,
                                  selectedTotal - advanceApplied,
                                );
                                const inr = (n: number) =>
                                  `₹${n.toLocaleString("en-IN")}`;
                                return (
                                  <>
                                    <tr className="font-semibold">
                                      <td
                                        colSpan={7}
                                        className="p-2 text-right"
                                      >
                                        Selected Tasks ({selectedKeys.length})
                                        Amount:
                                      </td>
                                      <td className="p-2 text-right text-gray-900">
                                        {inr(selectedTotal)}
                                      </td>
                                      <td></td>
                                    </tr>
                                    {advanceApplied > 0 && (
                                      <tr className="text-sm">
                                        <td
                                          colSpan={7}
                                          className="p-2 text-right text-gray-600"
                                        >
                                          Advance deducted:
                                        </td>
                                        <td className="p-2 text-right text-red-600">
                                          - {inr(advanceApplied)}
                                        </td>
                                        <td></td>
                                      </tr>
                                    )}
                                    <tr className="font-semibold">
                                      <td
                                        colSpan={7}
                                        className="p-2 text-right"
                                      >
                                        Payable Now:
                                      </td>
                                      <td className="p-2 text-right text-green-700 text-lg">
                                        {inr(payableNow)}
                                      </td>
                                      <td></td>
                                    </tr>
                                  </>
                                );
                              })()}
                            </tfoot>
                          </table>
                        </div>
                      </div>
                    );
                  }
                  return null;
                })()}

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="text-sm text-gray-600">
                      Payment Status
                    </label>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() =>
                          setIsPaymentStatusDropdownOpen(
                            !isPaymentStatusDropdownOpen,
                          )
                        }
                        className={`w-full flex items-center justify-between px-2 py-1.5 bg-white border ${isPaymentStatusDropdownOpen ? "border-green-500 ring-2 ring-green-500/20" : "border-gray-300"} rounded transition-all outline-none text-sm font-medium text-gray-700 shadow-sm hover:border-gray-400`}
                      >
                        <span className="truncate">
                          {paymentForm.paymentStatus.charAt(0).toUpperCase() +
                            paymentForm.paymentStatus.slice(1)}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isPaymentStatusDropdownOpen ? "rotate-180" : ""}`}
                        />
                      </button>

                      {isPaymentStatusDropdownOpen && (
                        <>
                          <div
                            className="fixed inset-0 z-[60]"
                            onClick={() =>
                              setIsPaymentStatusDropdownOpen(false)
                            }
                          />
                          <div className="absolute bottom-full left-0 right-0 mb-2 bg-white border border-gray-100 rounded-lg shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-bottom-2 duration-200 overflow-hidden">
                            {["pending", "partial", "paid"].map((status) => (
                              <button
                                key={status}
                                type="button"
                                onClick={() => {
                                  setPaymentForm({
                                    ...paymentForm,
                                    paymentStatus: status,
                                  });
                                  setIsPaymentStatusDropdownOpen(false);
                                }}
                                className={`w-full text-left px-3 py-2 text-xs transition-colors ${paymentForm.paymentStatus === status ? "bg-green-100 text-green-700 font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                              >
                                {status.charAt(0).toUpperCase() +
                                  status.slice(1)}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="text-sm text-gray-600">
                      Payment Date
                    </label>
                    <input
                      type="date"
                      value={paymentForm.paymentDate}
                      onChange={(e) =>
                        setPaymentForm({
                          ...paymentForm,
                          paymentDate: e.target.value,
                        })
                      }
                      className="w-full px-2 py-1 border rounded text-base"
                      style={{ WebkitAppearance: "none", appearance: "none" }}
                    />
                  </div>
                  <div>
                    <label className="text-sm text-gray-600">
                      Payment Method
                    </label>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() =>
                          setIsPaymentMethodDropdownOpen(
                            !isPaymentMethodDropdownOpen,
                          )
                        }
                        className={`w-full flex items-center justify-between px-2 py-1.5 bg-white border ${isPaymentMethodDropdownOpen ? "border-green-500 ring-2 ring-green-500/20" : "border-gray-300"} rounded transition-all outline-none text-sm font-medium text-gray-700 shadow-sm hover:border-gray-400`}
                      >
                        <span className="truncate">
                          {paymentForm.paymentMethod
                            .replace("_", " ")
                            .split(" ")
                            .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
                            .join(" ")}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isPaymentMethodDropdownOpen ? "rotate-180" : ""}`}
                        />
                      </button>

                      {isPaymentMethodDropdownOpen && (
                        <>
                          <div
                            className="fixed inset-0 z-[60]"
                            onClick={() =>
                              setIsPaymentMethodDropdownOpen(false)
                            }
                          />
                          <div className="absolute bottom-full left-0 right-0 mb-2 bg-white border border-gray-100 rounded-lg shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-bottom-2 duration-200 overflow-hidden">
                            {[
                              "upi",
                              "bank_transfer",
                              "cash",
                              "cheque",
                              "other",
                            ].map((method) => (
                              <button
                                key={method}
                                type="button"
                                onClick={() => {
                                  setPaymentForm({
                                    ...paymentForm,
                                    paymentMethod: method,
                                  });
                                  setIsPaymentMethodDropdownOpen(false);
                                }}
                                className={`w-full text-left px-3 py-2 text-xs transition-colors ${paymentForm.paymentMethod === method ? "bg-green-100 text-green-700 font-bold" : "text-gray-600 hover:bg-gray-50"}`}
                              >
                                {method
                                  .replace("_", " ")
                                  .split(" ")
                                  .map(
                                    (w) =>
                                      w.charAt(0).toUpperCase() + w.slice(1),
                                  )
                                  .join(" ")}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Conditional Transaction Fields */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
                  {paymentForm.paymentMethod === "upi" && (
                    <div className="col-span-2 grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-2">
                          Transaction ID <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={paymentForm.transactionId}
                          onChange={(e) =>
                            setPaymentForm({
                              ...paymentForm,
                              transactionId: e.target.value,
                            })
                          }
                          placeholder="Enter UPI Transaction ID"
                          className="w-full px-2 py-1 border rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-2">
                          Reference No
                        </label>
                        <input
                          type="text"
                          value={paymentForm.paymentReference}
                          onChange={(e) =>
                            setPaymentForm({
                              ...paymentForm,
                              paymentReference: e.target.value,
                            })
                          }
                          placeholder="Optional UPI Reference"
                          className="w-full px-2 py-1 border rounded"
                        />
                      </div>
                    </div>
                  )}

                  {paymentForm.paymentMethod === "bank_transfer" && (
                    <div className="col-span-2 grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-2">
                          Transaction ID / Ref{" "}
                          <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={paymentForm.transactionId}
                          onChange={(e) =>
                            setPaymentForm({
                              ...paymentForm,
                              transactionId: e.target.value,
                            })
                          }
                          placeholder="Enter Transaction ID or Reference"
                          className="w-full px-2 py-1 border rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-2">
                          Reference No
                        </label>
                        <input
                          type="text"
                          value={paymentForm.paymentReference}
                          onChange={(e) =>
                            setPaymentForm({
                              ...paymentForm,
                              paymentReference: e.target.value,
                            })
                          }
                          placeholder="Optional bank reference"
                          className="w-full px-2 py-1 border rounded"
                        />
                      </div>
                    </div>
                  )}

                  {paymentForm.paymentMethod === "cheque" && (
                    <div className="col-span-2">
                      <label className="block text-sm font-semibold text-gray-700 mb-2">
                        Cheque Number <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={paymentForm.chequeNumber}
                        onChange={(e) =>
                          setPaymentForm({
                            ...paymentForm,
                            chequeNumber: e.target.value,
                          })
                        }
                        placeholder="Enter Cheque Number"
                        className="w-full px-2 py-1 border rounded"
                      />
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end space-x-3 pt-4">
                  <button
                    type="button"
                    onClick={() => setShowPaymentModal(false)}
                    className="px-4 py-2 bg-gray-100 rounded"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-blue-600 text-white rounded"
                    disabled={!modalPaymentStaffId}
                  >
                    Save
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
      {/* Advance Modal */}
      {showAdvanceModal && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
          <div className="crm-form-dialog bg-white shadow-2xl rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="crm-form-heading px-6 py-4">
              <h3 className="text-lg font-medium">Record Advance</h3>
              <p className="text-sm mt-1">Record an advance for a crew member</p>
            </div>
            <div className="p-6">
              <div className="space-y-3">
                <div>
                  <label className="text-sm text-gray-600">Select crew</label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        setIsStaffAdvanceDropdownOpen(
                          !isStaffAdvanceDropdownOpen,
                        )
                      }
                      className={`w-full flex items-center justify-between px-3 py-2 bg-white border ${isStaffAdvanceDropdownOpen ? "border-amber-500 ring-2 ring-amber-500/20" : "border-gray-300"} rounded-lg transition-all outline-none text-sm font-medium text-gray-700 shadow-sm hover:border-gray-400`}
                    >
                      {advanceForm.staffId && staffList.find(s => s._id === advanceForm.staffId)
                        ? <CrewOptionDetails key={advanceForm.staffId} staff={staffList.find(s => s._id === advanceForm.staffId)} />
                        : <span>-- Select crew --</span>}
                      <ChevronDown
                        className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isStaffAdvanceDropdownOpen ? "rotate-180" : ""}`}
                      />
                    </button>

                    {isStaffAdvanceDropdownOpen && (
                      <>
                        <div
                          className="fixed inset-0 z-[60]"
                          onClick={() => setIsStaffAdvanceDropdownOpen(false)}
                        />
                        <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200 max-h-[250px] overflow-y-auto">
                          {staffList.map((s) => (
                            <button
                              key={s._id}
                              type="button"
                              onClick={() => {
                                setAdvanceForm({
                                  ...advanceForm,
                                  staffId: s._id,
                                });
                                setIsStaffAdvanceDropdownOpen(false);
                              }}
                              disabled={s.isActive === false}
                              className={`w-full text-left px-4 py-2 text-sm transition-colors ${advanceForm.staffId === s._id ? "bg-amber-100 text-amber-700 font-bold" : "text-gray-600 hover:bg-gray-50"} ${s.isActive === false ? "opacity-50 cursor-not-allowed" : ""}`}
                            >
                              <CrewOptionDetails staff={s} />
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>
                <div>
                  <label className="text-sm text-gray-600">
                    Reason / Notes
                  </label>
                  <input
                    type="text"
                    value={advanceForm.notes}
                    onChange={(e) =>
                      setAdvanceForm({ ...advanceForm, notes: e.target.value })
                    }
                    className="w-full px-3 py-2 border rounded"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm text-gray-600">Amount</label>
                    <input
                      type="number"
                      value={advanceForm.amount}
                      onChange={(e) =>
                        setAdvanceForm({
                          ...advanceForm,
                          amount: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full px-3 py-2 border rounded"
                    />
                  </div>
                  <div>
                    <label className="text-sm text-gray-600">Date</label>
                    <input
                      type="date"
                      value={advanceForm.date}
                      onChange={(e) =>
                        setAdvanceForm({ ...advanceForm, date: e.target.value })
                      }
                      className="w-full px-3 py-2 border rounded text-base"
                      style={{ WebkitAppearance: "none", appearance: "none" }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end space-x-3 pt-4">
                  <button
                    type="button"
                    onClick={() => setShowAdvanceModal(false)}
                    className="px-4 py-2 bg-gray-100 rounded"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={saveAdvance}
                    className="px-4 py-2 bg-amber-500 text-white rounded"
                  >
                    Save
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default SalaryManagement;

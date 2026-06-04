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
  Pencil,
  Trash2,
  Search,
  Filter,
  Plus,
  ChevronDown,
} from "lucide-react";
import StatCard from "../ui/StatCard";

const SalaryManagement = () => {
  const { addNotification } = useNotification();
  const { user } = useAuth();
  const [staffList, setStaffList] = useState<any[]>([]);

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
    const baseClasses =
      "inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium";
    switch (status?.toLowerCase()) {
      case "paid":
        return `${baseClasses} bg-primary text-white`;
      case "partial":
        return `${baseClasses} bg-amber-100 text-amber-700`;
      case "pending":
        return `${baseClasses} bg-secondary text-white`;
      default:
        return `${baseClasses} bg-gray-100 text-gray-700`;
    }
  };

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
    if (!salarySearchTerm.trim()) return salaryRecords;
    const term = salarySearchTerm.toLowerCase();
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
    if (!salarySearchTerm.trim()) return advances;
    const term = salarySearchTerm.toLowerCase();
    return advances.filter((a: any) => {
      const staffName = (
        a.staff?.name ||
        a.staffName ||
        staffList.find((st) => st._id === (a.staffId || a.staff))?.name ||
        ""
      ).toLowerCase();
      return (
        staffName.includes(term) || (a.notes || "").toLowerCase().includes(term)
      );
    });
  }, [advances, salarySearchTerm, staffList]);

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

  useEffect(() => {
    const load = async () => {
      try {
        if (user?.role === "staff") {
          const res = await staffAPI.getStaff();
          const list = Array.isArray(res.data) ? res.data : res.data || [];

          setStaffList(list);

          if (list.length > 0) {
            const myStaffId = list[0]._id;
            _setSelectedStaffId(myStaffId);
          }
        } else {
          const res = await staffAPI.getStaff();
          const list = Array.isArray(res.data) ? res.data : res.data || [];
          setStaffList(list);
        }
      } catch (err: any) {
        addNotification({
          type: "error",
          title: "Error",
          message: err?.message || "Failed to load staff",
        });
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [user?.role]);

  useEffect(() => {
    if (!staffList || staffList.length === 0) return;
    let mounted = true;
    (async () => {
      try {
        setLoading(true);

        const salaryPromises = staffList.map(async (s: any) => {
          try {
            const res: any = await staffAPI.getStaffSalary(s._id);
            let recs: any[] = [];
            if (Array.isArray(res)) recs = res;
            else if (Array.isArray(res.data)) recs = res.data;
            else if (Array.isArray(res.data?.data)) recs = res.data.data;
            else recs = res.data || res.data?.data || [];

            return recs.map((r: any) => ({ ...r, staff: r.staff || s }));
          } catch (e) {
            return [];
          }
        });
        const salaryResults = await Promise.all(salaryPromises);
        if (!mounted) return;
        const allSalaryRecords = sortSalaries(salaryResults.flat());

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
                const merged = {
                  month,
                  year,
                  basicSalary: Number(p.amount || fx.amount || 0),
                  deductions: {
                    ...(allSalaryRecords[existsIdx]?.deductions || {}),
                  },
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
                if (existsIdx >= 0) {
                  allSalaryRecords[existsIdx] = {
                    ...allSalaryRecords[existsIdx],
                    ...merged,
                  };
                } else {
                  allSalaryRecords.push(merged as any);
                }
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
        addNotification({
          type: "error",
          title: "Error",
          message: err?.message || "Failed to load salary records",
        });
      } finally {
        if (mounted) setLoading(false);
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
                    ? new Date(fd.date).toLocaleDateString()
                    : b.functionDetails?.date
                      ? new Date(b.functionDetails.date).toLocaleDateString()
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
                ? new Date(r.bookingDate).toLocaleDateString()
                : new Date().toLocaleDateString(),
            ];

      for (let i = 0; i < Math.max(taskCount, tasks.length || 0); i++) {
        const taskName = tasks[i] || tasks[0] || `Task ${i + 1}`;
        const dateRaw = dates[i] || dates[0];
        const dateKey = dateRaw
          ? new Date(dateRaw).toLocaleDateString()
          : new Date().toLocaleDateString();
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

    setShowPaymentModal(true);
  };

  const handleDeleteSalary = async (salaryId: string) => {
    if (!window.confirm("Are you sure you want to delete this salary record?"))
      return;
    try {
      setLoading(true);
      await staffAPI.deleteSalary(salaryId);
      addNotification({
        type: "success",
        title: "Deleted",
        message: "Salary record deleted successfully",
      });

      const refreshFor = selectedStaffId;
      if (refreshFor) {
        const refreshed: any = await staffAPI.getStaffSalary(refreshFor);
        let recs: any[] = [];
        if (Array.isArray(refreshed)) recs = refreshed;
        else if (Array.isArray(refreshed.data)) recs = refreshed.data;
        else if (Array.isArray(refreshed.data?.data))
          recs = refreshed.data.data;
        else recs = refreshed.data || refreshed.data?.data || [];
        setSalaryRecords(sortSalaries(recs));
      } else {
        const res = await staffAPI.getStaff();
        const list = Array.isArray(res.data) ? res.data : res.data || [];
        setStaffList(list);
      }
    } catch (err: any) {
      addNotification({
        type: "error",
        title: "Error",
        message: err?.message || "Failed to delete salary record",
      });
    } finally {
      setLoading(false);
    }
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
    if (paymentForm.paymentMethod === "cheque" && !paymentForm.chequeNumber) {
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
        const selectedTasks = unpaidTasks.filter((task: any) =>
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
          setSalaryRecords(sortSalaries(recs));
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
        <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
                {user?.role === "staff" ? "My Salary" : "Salary Management"}
              </h1>
              <p className="text-sm text-gray-500 mt-1">
                {user?.role === "staff"
                  ? "Track your earnings and advances"
                  : "Manage payroll and staff advances"}
              </p>
            </div>
            {user?.role !== "staff" && (
              <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                <button
                  onClick={openPaymentModal}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-2.5 bg-primary hover:bg-primary/90 text-white rounded-xl shadow-md shadow-primary/20 transition-all font-semibold text-sm"
                >
                  <Plus className="w-4 h-4" />
                  <span>Record Salary</span>
                </button>
                <button
                  onClick={() => openAdvanceModal()}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl shadow-md shadow-amber-500/20 transition-all font-semibold text-sm"
                >
                  <Plus className="w-4 h-4" />
                  <span>Advance</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Top stat cards */}
        {user?.role === "staff" ? (
          /* Staff View - Show personal salary stats */
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 gap-4">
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
            <div className="flex flex-col lg:flex-row items-center justify-between gap-4 mt-3">
              <div className="relative flex-1 w-full">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
                <input
                  type="text"
                  placeholder="Search by staff name..."
                  className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all shadow-sm"
                  value={salarySearchTerm}
                  onChange={(e) => setSalarySearchTerm(e.target.value)}
                />
              </div>

              <div className="flex items-center gap-3 w-full lg:w-auto">
                <div className="hidden sm:block p-2.5 bg-gray-50 rounded-xl border border-gray-100">
                  <Filter className="w-4 h-4 text-gray-500" />
                </div>

                <div className="relative flex-1 sm:min-w-[160px]">
                  <button
                    type="button"
                    onClick={() =>
                      setIsStatusDropdownOpen(!isStatusDropdownOpen)
                    }
                    className={`w-full flex items-center justify-between pl-4 pr-3 py-2.5 bg-white border ${isStatusDropdownOpen ? "border-primary ring-2 ring-primary/20" : "border-gray-200"} rounded-xl transition-all outline-none text-sm font-medium text-gray-700 shadow-sm hover:border-gray-300`}
                  >
                    <span className="truncate">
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
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="bg-white rounded-xl shadow-sm border border-gray-100">
                <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                  <h4 className="font-semibold text-gray-800">
                    Recent Advances
                  </h4>
                </div>
                {filteredAdvances.length === 0 ? (
                  <div className="text-sm text-gray-500 py-6 text-center">
                    No matching records found
                  </div>
                ) : (
                  <>
                    {/* Mobile */}
                    <div className="md:hidden divide-y divide-gray-100">
                      {filteredAdvances.slice(0, 6).map((a: any, i: number) => {
                        const staffName = a.staff
                          ? a.staff.name || a.staff
                          : staffList.find(
                              (st) => st._id === (a.staffId || selectedStaffId),
                            )?.name || "-";
                        const statusText =
                          a.applyToSalary || a.repaymentStatus === "paid"
                            ? "applied"
                            : "pending";
                        return (
                          <div
                            key={i}
                            className="p-4 flex items-center justify-between gap-3"
                          >
                            <div>
                              <p className="text-sm font-medium text-gray-900">
                                {staffName}
                              </p>
                              <p className="text-xs text-gray-500">
                                {a.createdAt
                                  ? new Date(a.createdAt).toLocaleDateString()
                                  : a.date
                                    ? new Date(a.date).toLocaleDateString()
                                    : "-"}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-sm font-medium text-gray-900">
                                ₹{(a.amount || 0).toLocaleString()}
                              </p>
                              <span
                                className={getStatusBadgeClasses(statusText)}
                              >
                                {statusText}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    {/* Desktop */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="min-w-full divide-y divide-gray-100">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                              Staff
                            </th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                              Date
                            </th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                              Amount
                            </th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                              Status
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {filteredAdvances
                            .slice(0, 6)
                            .map((a: any, i: number) => {
                              const staffName = a.staff
                                ? a.staff.name || a.staff
                                : staffList.find(
                                    (st) =>
                                      st._id === (a.staffId || selectedStaffId),
                                  )?.name || "-";
                              const statusText =
                                a.applyToSalary || a.repaymentStatus === "paid"
                                  ? "applied"
                                  : "pending";
                              return (
                                <tr
                                  key={i}
                                  className="hover:bg-gray-50 transition"
                                >
                                  <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                                    {staffName}
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                                    {a.createdAt
                                      ? new Date(
                                          a.createdAt,
                                        ).toLocaleDateString()
                                      : a.date
                                        ? new Date(a.date).toLocaleDateString()
                                        : "-"}
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">
                                    ₹{(a.amount || 0).toLocaleString()}
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap">
                                    <span
                                      className={getStatusBadgeClasses(
                                        statusText,
                                      )}
                                    >
                                      {statusText}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>

              <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="px-4 py-3 border-b border-gray-100">
                  <h3 className="font-semibold text-gray-800">
                    Advance History
                  </h3>
                </div>
                {/* Mobile */}
                <div className="md:hidden divide-y divide-gray-100">
                  {filteredAdvances.length === 0 ? (
                    <div className="py-6 text-center text-sm text-gray-500">
                      No matching records found
                    </div>
                  ) : (
                    filteredAdvances.map((a: any) => {
                      const staffObj = a.staff
                        ? typeof a.staff === "object"
                          ? a.staff
                          : staffList.find((st) => st._id === a.staff)
                        : staffList.find(
                            (st) => st._id === (a.staffId || selectedStaffId),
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
                          key={a._id}
                          className="p-4 hover:bg-gray-50 transition"
                        >
                          <div className="flex items-start justify-between mb-1">
                            <p className="text-sm font-semibold text-gray-900">
                              {staffName}
                            </p>
                            <span className={getStatusBadgeClasses(statusText)}>
                              {statusText}
                            </span>
                          </div>
                          <div className="flex justify-between text-xs text-gray-500 mb-2">
                            <span>
                              {new Date(
                                a.date || a.createdAt,
                              ).toLocaleDateString()}
                            </span>
                            <span className="font-medium text-gray-900">
                              ₹{(a.amount || 0).toLocaleString()}
                            </span>
                          </div>
                          {a.notes && (
                            <p className="text-xs text-gray-400 italic">
                              {a.notes}
                            </p>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
                {/* Desktop */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-100">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                          Staff Name
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                          Date
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                          Amount
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                          Notes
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
                      {filteredAdvances.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="py-4 text-center text-gray-500 text-sm"
                          >
                            No matching records found
                          </td>
                        </tr>
                      ) : (
                        filteredAdvances.map((a: any) => {
                          const staffObj = a.staff
                            ? typeof a.staff === "object"
                              ? a.staff
                              : staffList.find((st) => st._id === a.staff)
                            : staffList.find(
                                (st) =>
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
                            <tr
                              key={a._id}
                              className="hover:bg-gray-50 transition"
                            >
                              <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">
                                {staffName}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                                {new Date(
                                  a.date || a.createdAt,
                                ).toLocaleDateString()}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">
                                ₹{(a.amount || 0).toLocaleString()}
                              </td>
                              <td className="px-4 py-3 text-sm text-gray-500">
                                {a.notes || "-"}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap">
                                <span
                                  className={getStatusBadgeClasses(statusText)}
                                >
                                  {statusText}
                                </span>
                              </td>

                              {user?.role !== "staff" && (
                                <td className="px-4 py-3 whitespace-nowrap text-right text-sm font-medium">
                                  <div className="flex items-center justify-end space-x-2">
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

                                                    // refresh all advances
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

                                    {/* Edit button */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        // open advance modal in edit mode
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

                                    {/* WhatsApp advance notification */}
                                    {(() => {
                                      const staffObj = staffList.find(
                                        (s: any) =>
                                          s._id === (a.staff?._id || a.staff),
                                      );
                                      const phone =
                                        staffObj?.whatsapp ||
                                        staffObj?.phone ||
                                        a.staff?.whatsapp ||
                                        a.staff?.phone ||
                                        "";
                                      const name =
                                        staffObj?.name ||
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

                                    {/* Delete button */}
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        if (!confirm("Delete this advance?"))
                                          return;
                                        try {
                                          setLoading(true);
                                          await advanceAPI.deleteAdvance(a._id);
                                          // refresh all advances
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
                                          const allAdvances = advanceResults
                                            .flat()
                                            .filter(Boolean);
                                          setAdvances(allAdvances);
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
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
            <div className="space-y-4 mt-4">
              {/* Monthly Staff Salaries */}
              {(() => {
                const currentStaff =
                  user?.role === "staff" && staffList.length > 0
                    ? staffList[0]
                    : null;
                const isMonthly =
                  !currentStaff ||
                  (currentStaff.staffType || "").toString().toLowerCase() ===
                    "monthly";

                if (user?.role === "staff" && !isMonthly) return null;

                return (
                  <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                    <div className="px-4 py-3 border-b border-gray-100">
                      <h4 className="font-semibold text-gray-800">
                        Monthly Salary Records
                      </h4>
                    </div>
                    {/* Mobile */}
                    <div className="md:hidden divide-y divide-gray-100">
                      {filteredSalaryRecords.filter((s: any) => {
                        const st = s.staff;
                        const staffId =
                          st &&
                          (st._id || (typeof st === "string" ? st : null));
                        const lookup = staffId
                          ? staffList.find((x) => x._id === staffId)
                          : null;
                        const staffType = (lookup?.staffType || "")
                          .toString()
                          .toLowerCase();
                        return (
                          staffType === "monthly" ||
                          (!staffType.includes("task") &&
                            !staffType.includes("day"))
                        );
                      }).length === 0 ? (
                        <div className="py-6 text-center text-sm text-gray-500">
                          No monthly salary records found
                        </div>
                      ) : (
                        filteredSalaryRecords
                          .filter((s: any) => {
                            const st = s.staff;
                            const staffId =
                              st &&
                              (st._id || (typeof st === "string" ? st : null));
                            const lookup = staffId
                              ? staffList.find((x) => x._id === staffId)
                              : null;
                            const staffType = (lookup?.staffType || "")
                              .toString()
                              .toLowerCase();
                            return (
                              staffType === "monthly" ||
                              (!staffType.includes("task") &&
                                !staffType.includes("day"))
                            );
                          })
                          .slice(0, 6)
                          .map((s: any, i: number) => {
                            const st = s.staff;
                            const nameFromObj =
                              st && (st.name || st.staffName || st.staff_name);
                            const idFromObj =
                              st &&
                              (st._id || (typeof st === "string" ? st : null));
                            const lookup = idFromObj
                              ? staffList.find((x) => x._id === idFromObj)
                              : null;
                            const name =
                              nameFromObj ||
                              lookup?.name ||
                              (typeof st === "string" ? st : "-");
                            const m = Number(s.month);
                            const y = Number(s.year);
                            const monthStr =
                              m && y && !Number.isNaN(m) && !Number.isNaN(y)
                                ? new Date(y, m - 1, 1).toLocaleDateString(
                                    "en-US",
                                    { month: "short", year: "numeric" },
                                  )
                                : `${s.month || "-"}/${s.year || ""}`;
                            return (
                              <div
                                key={i}
                                className="p-4 hover:bg-gray-50 transition"
                              >
                                <div className="flex items-start justify-between mb-1">
                                  <p className="text-sm font-semibold text-gray-900">
                                    {name}
                                  </p>
                                  <span
                                    className={getStatusBadgeClasses(
                                      s.paymentStatus || "paid",
                                    )}
                                  >
                                    {s.paymentStatus || "paid"}
                                  </span>
                                </div>
                                <div className="flex justify-between text-xs text-gray-500">
                                  <span>{monthStr}</span>
                                  <span className="font-medium text-gray-900">
                                    ₹
                                    {(
                                      s.netSalary ||
                                      s.basicSalary ||
                                      0
                                    ).toLocaleString()}
                                  </span>
                                </div>
                                {s.paymentDate && (
                                  <p className="text-xs text-gray-400 mt-1">
                                    Paid:{" "}
                                    {new Date(
                                      s.paymentDate,
                                    ).toLocaleDateString()}
                                  </p>
                                )}
                              </div>
                            );
                          })
                      )}
                    </div>
                    {/* Desktop */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="bg-gray-50 border-b border-gray-100 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                            <th className="px-4 py-3 text-left">Staff Name</th>
                            <th className="px-4 py-3 text-left">
                              Month / Year
                            </th>
                            <th className="px-4 py-3 text-right">Amount</th>
                            <th className="px-4 py-3 text-left">
                              Payment Date
                            </th>
                            <th className="px-4 py-3 text-center">Status</th>
                            {user?.role !== "staff" && (
                              <th className="px-4 py-3 text-right">Actions</th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {filteredSalaryRecords
                            .filter((s: any) => {
                              const st = s.staff;
                              const staffId =
                                st &&
                                (st._id ||
                                  (typeof st === "string" ? st : null));
                              const lookup = staffId
                                ? staffList.find((x) => x._id === staffId)
                                : null;
                              const staffType = (lookup?.staffType || "")
                                .toString()
                                .toLowerCase();
                              return (
                                staffType === "monthly" ||
                                (!staffType.includes("task") &&
                                  !staffType.includes("day"))
                              );
                            })
                            .slice(0, 6)
                            .map((s: any, i: number) => (
                              <tr key={i} className="hover:bg-gray-50">
                                <td className="py-2">
                                  {(() => {
                                    const st = s.staff;
                                    const nameFromObj =
                                      st &&
                                      (st.name ||
                                        st.staffName ||
                                        st.staff_name);
                                    const idFromObj =
                                      st &&
                                      (st._id ||
                                        (typeof st === "string" ? st : null));
                                    const lookup = idFromObj
                                      ? staffList.find(
                                          (x) => x._id === idFromObj,
                                        )
                                      : null;
                                    return (
                                      nameFromObj ||
                                      lookup?.name ||
                                      lookup?.staffName ||
                                      (typeof st === "string" ? st : null) ||
                                      "-"
                                    );
                                  })()}
                                </td>
                                <td className="py-2">
                                  {(() => {
                                    const m = Number(s.month);
                                    const y = Number(s.year);
                                    if (
                                      m &&
                                      y &&
                                      !Number.isNaN(m) &&
                                      !Number.isNaN(y)
                                    ) {
                                      return new Date(
                                        y,
                                        m - 1,
                                        1,
                                      ).toLocaleDateString("en-US", {
                                        month: "short",
                                        year: "numeric",
                                      });
                                    }
                                    if (s.month || s.year)
                                      return `${s.month || "-"}/${s.year || ""}`;
                                    return "-";
                                  })()}
                                </td>
                                <td className="py-2 font-medium">
                                  ₹
                                  {(
                                    s.netSalary ||
                                    s.basicSalary ||
                                    0
                                  ).toLocaleString()}
                                </td>
                                <td className="py-2">
                                  {s.paymentDate
                                    ? new Date(
                                        s.paymentDate,
                                      ).toLocaleDateString()
                                    : "-"}
                                </td>
                                <td className="py-2">
                                  <span
                                    className={getStatusBadgeClasses(
                                      s.paymentStatus || "paid",
                                    )}
                                  >
                                    {s.paymentStatus || "paid"}
                                  </span>
                                </td>
                                {user?.role !== "staff" && (
                                  <td className="py-2 text-right">
                                    <div className="flex justify-end gap-2 flex-wrap">
                                      {/* WhatsApp salary paid notification */}
                                      {(() => {
                                        const st = s.staff;
                                        const staffId =
                                          st &&
                                          (st._id ||
                                            (typeof st === "string"
                                              ? st
                                              : null));
                                        const staffObj = staffId
                                          ? staffList.find(
                                              (x: any) => x._id === staffId,
                                            )
                                          : null;
                                        const phone =
                                          staffObj?.whatsapp ||
                                          staffObj?.phone ||
                                          st?.phone ||
                                          "";
                                        const staffName =
                                          st?.name || staffObj?.name || "";
                                        const sType = (
                                          staffObj?.staffType ||
                                          st?.staffType ||
                                          "monthly"
                                        )
                                          .toString()
                                          .toLowerCase();
                                        const m = Number(s.month);
                                        const y = Number(s.year);
                                        let period =
                                          s.period ||
                                          (m &&
                                          y &&
                                          !Number.isNaN(m) &&
                                          !Number.isNaN(y)
                                            ? new Date(
                                                y,
                                                m - 1,
                                                1,
                                              ).toLocaleDateString("en-US", {
                                                month: "long",
                                                year: "numeric",
                                              })
                                            : `${s.month || ""}/${s.year || ""}`);
                                        if (
                                          sType === "per_task" ||
                                          sType.includes("task")
                                        ) {
                                          const taskCount = (
                                            s.paidTasks || []
                                          ).reduce(
                                            (acc: number, t: any) =>
                                              acc + (Number(t.taskCount) || 1),
                                            0,
                                          );
                                          if (taskCount > 0)
                                            period = `${period} (${taskCount} Tasks)`;
                                        } else if (
                                          /daily|per_day|per-day|day/.test(sType)
                                        ) {
                                          const days =
                                            s.attendance?.presentDays || 0;
                                          if (days > 0)
                                            period = `${period} (${days} Days)`;
                                        }
                                        const netSalary =
                                          s.netSalary || s.basicSalary || 0;
                                        return phone ? (
                                          <WhatsAppButton
                                            entityType="salary"
                                            entityId={s._id}
                                            templateName="salary_paid"
                                            templateDisplayName="Salary Paid"
                                            recipientPhone={phone}
                                            recipientName={staffName}
                                            recipientType="staff"
                                            size="sm"
                                            label=""
                                            variablePreview={[
                                              {
                                                label: "Staff",
                                                value: staffName,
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
                                              {
                                                label: "Period",
                                                value: period,
                                              },
                                            ]}
                                            sendFn={() =>
                                              staffAPI.sendWhatsAppSalary(s._id)
                                            }
                                          />
                                        ) : null;
                                      })()}
                                      <button
                                        onClick={() => openEditSalaryModal(s)}
                                        className="p-1 text-blue-600 hover:bg-blue-50 rounded"
                                        title="Edit"
                                      >
                                        <Pencil className="w-4 h-4" />
                                      </button>
                                      <button
                                        onClick={() =>
                                          handleDeleteSalary(s._id)
                                        }
                                        className="p-1 text-red-600 hover:bg-red-50 rounded"
                                        title="Delete"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </div>
                                  </td>
                                )}
                              </tr>
                            ))}
                          {salaryRecords.filter((s: any) => {
                            const st = s.staff;
                            const staffId =
                              st &&
                              (st._id || (typeof st === "string" ? st : null));
                            const lookup = staffId
                              ? staffList.find((x) => x._id === staffId)
                              : null;
                            const staffType = (lookup?.staffType || "")
                              .toString()
                              .toLowerCase();
                            return (
                              staffType === "monthly" ||
                              (!staffType.includes("task") &&
                                !staffType.includes("day"))
                            );
                          }).length === 0 && (
                            <tr>
                              <td
                                colSpan={5}
                                className="py-4 text-center text-gray-500 text-sm"
                              >
                                No monthly salary records found
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}

              {/* Per Task Staff Payments */}
              {(() => {
                const currentStaff =
                  user?.role === "staff" && staffList.length > 0
                    ? staffList[0]
                    : null;
                const isPerTask =
                  !currentStaff ||
                  (currentStaff.staffType || "")
                    .toString()
                    .toLowerCase()
                    .includes("task");

                if (user?.role === "staff" && !isPerTask) return null;

                return (
                  <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                    <div className="px-4 py-3 border-b border-gray-100">
                      <h4 className="font-semibold text-gray-800">
                        Recent Salary Given (Per Task)
                      </h4>
                    </div>

                    {/* Mobile card view */}
                    <div className="md:hidden divide-y divide-gray-100">
                      {(() => {
                        const taskCards: any[] = [];
                        filteredSalaryRecords
                          .filter((s: any) => {
                            const st = s.staff;
                            const staffId =
                              st &&
                              (st._id || (typeof st === "string" ? st : null));
                            const lookup = staffId
                              ? staffList.find((x) => x._id === staffId)
                              : null;
                            const staffType = (lookup?.staffType || "")
                              .toString()
                              .toLowerCase();
                            return (
                              staffType === "per_task" ||
                              staffType.includes("task")
                            );
                          })
                          .forEach((s: any) => {
                            const st = s.staff;
                            const nameFromObj =
                              st && (st.name || st.staffName || st.staff_name);
                            const idFromObj =
                              st &&
                              (st._id || (typeof st === "string" ? st : null));
                            const lookup = idFromObj
                              ? staffList.find((x) => x._id === idFromObj)
                              : null;
                            const staffName =
                              nameFromObj ||
                              lookup?.name ||
                              lookup?.staffName ||
                              (typeof st === "string" ? st : null) ||
                              "-";
                            if (
                              s.paidTasks &&
                              Array.isArray(s.paidTasks) &&
                              s.paidTasks.length > 0
                            ) {
                              s.paidTasks.forEach((task: any) => {
                                taskCards.push({
                                  staffName,
                                  bookingNumber: task.bookingNumber || "-",
                                  service: task.service || "-",
                                  amount: task.amount || 0,
                                  paymentDate:
                                    task.paymentDate || s.paymentDate,
                                  paymentStatus: s.paymentStatus || "paid",
                                  paymentMethod:
                                    task.paymentMethod ||
                                    s.paymentMethod ||
                                    "-",
                                  paymentReference:
                                    task.paymentReference ||
                                    task.transactionId ||
                                    s.paymentReference ||
                                    s.transactionId ||
                                    "-",
                                  originalRecord: s,
                                });
                              });
                            } else {
                              taskCards.push({
                                staffName,
                                bookingNumber: "-",
                                service: "-",
                                amount: s.netSalary || s.basicSalary || 0,
                                paymentDate: s.paymentDate,
                                paymentStatus: s.paymentStatus || "paid",
                                paymentMethod: s.paymentMethod || "-",
                                paymentReference:
                                  s.paymentReference || s.transactionId || "-",
                                originalRecord: s,
                              });
                            }
                          });
                        if (taskCards.length === 0)
                          return (
                            <div className="py-6 text-center text-sm text-gray-500">
                              No per-task payment records found
                            </div>
                          );
                        return taskCards
                          .slice(0, 10)
                          .map((row: any, idx: number) => (
                            <div
                              key={idx}
                              className="p-4 hover:bg-gray-50 transition"
                            >
                              <div className="flex items-center justify-between mb-2">
                                <span className="font-medium text-gray-900">
                                  {row.staffName}
                                </span>
                                <span
                                  className={getStatusBadgeClasses(
                                    row.paymentStatus,
                                  )}
                                >
                                  {row.paymentStatus}
                                </span>
                              </div>
                              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm text-gray-600 mb-2">
                                <div>
                                  <span className="text-gray-400">
                                    Booking:
                                  </span>{" "}
                                  {row.bookingNumber}
                                </div>
                                <div>
                                  <span className="text-gray-400">
                                    Service:
                                  </span>{" "}
                                  {row.service}
                                </div>
                                <div>
                                  <span className="text-gray-400">Amount:</span>{" "}
                                  <span className="font-semibold text-gray-900">
                                    ₹{row.amount.toLocaleString()}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-gray-400">Date:</span>{" "}
                                  {row.paymentDate
                                    ? new Date(
                                        row.paymentDate,
                                      ).toLocaleDateString()
                                    : "-"}
                                </div>
                                <div>
                                  <span className="text-gray-400">Method:</span>{" "}
                                  {row.paymentMethod || "-"}
                                </div>
                                <div className="col-span-2">
                                  <span className="text-gray-400">Ref:</span>{" "}
                                  {row.paymentReference || "-"}
                                </div>
                              </div>
                              {user?.role !== "staff" && (
                                <div className="flex gap-2 mt-2">
                                  <button
                                    onClick={() =>
                                      openEditSalaryModal(row.originalRecord)
                                    }
                                    className="p-1 text-blue-600 hover:bg-blue-50 rounded"
                                    title="Edit"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() =>
                                      handleDeleteSalary(
                                        row.originalRecord?._id,
                                      )
                                    }
                                    className="p-1 text-red-600 hover:bg-red-50 rounded"
                                    title="Delete"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              )}
                            </div>
                          ));
                      })()}
                    </div>

                    {/* Desktop table */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-sm divide-y divide-gray-100">
                        <thead className="bg-gray-50">
                          <tr className="text-left">
                            <th className="px-4 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                              Staff
                            </th>
                            <th className="px-4 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                              Booking ID
                            </th>
                            <th className="px-4 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                              Service
                            </th>
                            <th className="px-4 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                              Method
                            </th>
                            <th className="px-4 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                              Task Amount
                            </th>
                            <th className="px-4 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                              Payment Date
                            </th>
                            <th className="px-4 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                              Status
                            </th>
                            {user?.role !== "staff" && (
                              <th className="px-4 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider text-right">
                                Actions
                              </th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-100">
                          {(() => {
                            // Flatten all per_task salary records into individual task rows
                            const taskRows: any[] = [];
                            filteredSalaryRecords
                              .filter((s: any) => {
                                const st = s.staff;
                                const staffId =
                                  st &&
                                  (st._id ||
                                    (typeof st === "string" ? st : null));
                                const lookup = staffId
                                  ? staffList.find((x) => x._id === staffId)
                                  : null;
                                const staffType = (lookup?.staffType || "")
                                  .toString()
                                  .toLowerCase();
                                return (
                                  staffType === "per_task" ||
                                  staffType.includes("task")
                                );
                              })
                              .forEach((s: any) => {
                                const st = s.staff;
                                const nameFromObj =
                                  st &&
                                  (st.name || st.staffName || st.staff_name);
                                const idFromObj =
                                  st &&
                                  (st._id ||
                                    (typeof st === "string" ? st : null));
                                const lookup = idFromObj
                                  ? staffList.find((x) => x._id === idFromObj)
                                  : null;
                                const staffName =
                                  nameFromObj ||
                                  lookup?.name ||
                                  lookup?.staffName ||
                                  (typeof st === "string" ? st : null) ||
                                  "-";

                                if (
                                  s.paidTasks &&
                                  Array.isArray(s.paidTasks) &&
                                  s.paidTasks.length > 0
                                ) {
                                  // Create a row for each task
                                  s.paidTasks.forEach((task: any) => {
                                    taskRows.push({
                                      staffName,
                                      bookingNumber: task.bookingNumber || "-",
                                      service: task.service || "-",
                                      amount: task.amount || 0,
                                      paymentDate:
                                        task.paymentDate || s.paymentDate,
                                      paymentMethod:
                                        task.paymentMethod ||
                                        s.paymentMethod ||
                                        "-",
                                      paymentReference:
                                        task.paymentReference ||
                                        task.transactionId ||
                                        s.paymentReference ||
                                        s.transactionId ||
                                        "-",
                                      paymentStatus: s.paymentStatus || "paid",
                                      originalRecord: s,
                                    });
                                  });
                                } else {
                                  // No paidTasks array, show as single row with total
                                  taskRows.push({
                                    staffName,
                                    bookingNumber: "-",
                                    service: "-",
                                    amount: s.netSalary || s.basicSalary || 0,
                                    paymentDate: s.paymentDate,
                                    paymentMethod: s.paymentMethod || "-",
                                    paymentReference:
                                      s.paymentReference ||
                                      s.transactionId ||
                                      "-",
                                    paymentStatus: s.paymentStatus || "paid",
                                    originalRecord: s,
                                  });
                                }
                              });

                            // Group task rows by staffName + paymentDate + bookingNumber
                            const grouped: Record<
                              string,
                              {
                                staffName: string;
                                bookingNumbers: string[];
                                services: string[];
                                paymentMethods: string[];
                                paymentReferences: string[];
                                taskDates: string[];
                                amount: number;
                                paymentDate: string | null;
                                paymentStatuses: Set<string>;
                                originalRecords: any[];
                              }
                            > = {};

                            taskRows.forEach((row) => {
                              const dateKey = row.paymentDate
                                ? new Date(row.paymentDate).toLocaleDateString()
                                : "-";
                              const key = `${row.staffName}||${dateKey}||${row.paymentMethod}||${row.paymentReference}`;
                              if (!grouped[key]) {
                                grouped[key] = {
                                  staffName: row.staffName,
                                  bookingNumbers: row.bookingNumber
                                    ? [row.bookingNumber]
                                    : [],
                                  services: row.service ? [row.service] : [],
                                  paymentMethods: row.paymentMethod
                                    ? [row.paymentMethod]
                                    : [],
                                  paymentReferences: row.paymentReference
                                    ? [row.paymentReference]
                                    : [],
                                  taskDates: row.taskDate
                                    ? [
                                        new Date(
                                          row.taskDate,
                                        ).toLocaleDateString(),
                                      ]
                                    : [],
                                  amount: Number(row.amount || 0),
                                  paymentDate: row.paymentDate || null,
                                  paymentStatuses: new Set([
                                    (row.paymentStatus || "paid").toString(),
                                  ]),
                                  originalRecords: [row.originalRecord],
                                };
                              } else {
                                const g = grouped[key];
                                if (
                                  row.bookingNumber &&
                                  row.bookingNumber !== "-" &&
                                  !g.bookingNumbers.includes(row.bookingNumber)
                                )
                                  g.bookingNumbers.push(row.bookingNumber);
                                if (
                                  row.service &&
                                  row.service !== "-" &&
                                  !g.services.includes(row.service)
                                )
                                  g.services.push(row.service);
                                if (
                                  row.paymentMethod &&
                                  row.paymentMethod !== "-" &&
                                  !g.paymentMethods.includes(row.paymentMethod)
                                )
                                  g.paymentMethods.push(row.paymentMethod);
                                if (
                                  row.paymentReference &&
                                  row.paymentReference !== "-" &&
                                  !g.paymentReferences.includes(
                                    row.paymentReference,
                                  )
                                )
                                  g.paymentReferences.push(
                                    row.paymentReference,
                                  );
                                if (row.taskDate) {
                                  const tdKey = new Date(
                                    row.taskDate,
                                  ).toLocaleDateString();
                                  if (!g.taskDates.includes(tdKey))
                                    g.taskDates.push(tdKey);
                                }
                                g.amount += Number(row.amount || 0);
                                g.paymentStatuses.add(
                                  (row.paymentStatus || "paid").toString(),
                                );
                                g.originalRecords.push(row.originalRecord);
                              }
                            });

                            const groupedRows = Object.values(grouped)
                              .sort((a, b) => {
                                const da = a.paymentDate
                                  ? new Date(a.paymentDate).getTime()
                                  : 0;
                                const db = b.paymentDate
                                  ? new Date(b.paymentDate).getTime()
                                  : 0;
                                return db - da;
                              })
                              .slice(0, 10);

                            return groupedRows.map((g, idx) => {
                              // derive a single status: if any pending/partial present, show that, else paid
                              const statusPriorities = [
                                "pending",
                                "partial",
                                "paid",
                              ];
                              let status = "paid";
                              for (const p of statusPriorities) {
                                if (
                                  Array.from(g.paymentStatuses).some(
                                    (s) => s.toLowerCase() === p,
                                  )
                                ) {
                                  status = p;
                                  break;
                                }
                              }
                              return (
                                <tr key={idx} className="hover:bg-gray-50">
                                  <td className="py-2">{g.staffName}</td>
                                  <td className="py-2">
                                    <div
                                      className="max-w-[150px] truncate"
                                      title={g.bookingNumbers.join(", ")}
                                    >
                                      {g.bookingNumbers.length > 0
                                        ? g.bookingNumbers.join(", ")
                                        : "-"}
                                    </div>
                                  </td>
                                  <td className="py-2">
                                    <div
                                      className="max-w-[200px] truncate"
                                      title={g.services.join(", ")}
                                    >
                                      {g.services.length > 0
                                        ? g.services.join(", ")
                                        : "-"}
                                    </div>
                                  </td>
                                  <td className="py-2 text-xs text-gray-600">
                                    {g.paymentMethods.join(", ") || "-"}
                                  </td>
                                  <td className="py-2 font-medium">
                                    ₹{Number(g.amount || 0).toLocaleString()}
                                    <div
                                      className="text-[11px] text-gray-500 font-normal truncate max-w-[200px]"
                                      title={g.paymentReferences.join(", ")}
                                    >
                                      Ref:{" "}
                                      {g.paymentReferences.join(", ") || "-"}
                                    </div>
                                  </td>
                                  <td className="py-2 text-xs">
                                    <div className="text-gray-500">
                                      Pmt:{" "}
                                      {g.paymentDate
                                        ? new Date(
                                            g.paymentDate,
                                          ).toLocaleDateString()
                                        : "-"}
                                    </div>
                                    <div className="text-blue-600 font-medium">
                                      Task: {g.taskDates.join(", ") || "-"}
                                    </div>
                                  </td>
                                  <td className="py-2">
                                    <span
                                      className={getStatusBadgeClasses(status)}
                                    >
                                      {status}
                                    </span>
                                  </td>
                                  {user?.role !== "staff" && (
                                    <td className="py-2 text-right">
                                      <div className="flex justify-end gap-2">
                                        <button
                                          onClick={() =>
                                            openEditSalaryModal(
                                              g.originalRecords[0],
                                            )
                                          }
                                          className="p-1 text-blue-600 hover:bg-blue-50 rounded"
                                          title="Edit"
                                        >
                                          <Pencil className="w-4 h-4" />
                                        </button>
                                        <button
                                          onClick={() =>
                                            handleDeleteSalary(
                                              g.originalRecords[0]?._id,
                                            )
                                          }
                                          className="p-1 text-red-600 hover:bg-red-50 rounded"
                                          title="Delete"
                                        >
                                          <Trash2 className="w-4 h-4" />
                                        </button>
                                      </div>
                                    </td>
                                  )}
                                </tr>
                              );
                            });
                          })()}
                          {salaryRecords.filter((s: any) => {
                            const st = s.staff;
                            const staffId =
                              st &&
                              (st._id || (typeof st === "string" ? st : null));
                            const lookup = staffId
                              ? staffList.find((x) => x._id === staffId)
                              : null;
                            const staffType = (lookup?.staffType || "")
                              .toString()
                              .toLowerCase();
                            return (
                              staffType === "per_task" ||
                              staffType.includes("task")
                            );
                          }).length === 0 && (
                            <tr>
                              <td
                                colSpan={6}
                                className="py-4 text-center text-gray-500 text-sm"
                              >
                                No per-task payment records found
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}

              {/* Per Day Staff Payments */}
              {(() => {
                const currentStaff =
                  user?.role === "staff" && staffList.length > 0
                    ? staffList[0]
                    : null;
                const isPerDay =
                  !currentStaff ||
                  (currentStaff.staffType || "")
                    .toString()
                    .toLowerCase()
                    .includes("day");
                if (user?.role === "staff" && !isPerDay) return null;
                return (
                  <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                    <div className="px-4 py-3 border-b border-gray-100">
                      <h4 className="font-semibold text-gray-800">
                        Recent Salary Given (Per Day)
                      </h4>
                    </div>

                    {/* Mobile card view */}
                    <div className="md:hidden divide-y divide-gray-100">
                      {filteredSalaryRecords
                        .filter((s: any) => {
                          const st = s.staff;
                          const staffId =
                            st &&
                            (st._id || (typeof st === "string" ? st : null));
                          const lookup = staffId
                            ? staffList.find((x) => x._id === staffId)
                            : null;
                          const staffType = (lookup?.staffType || "")
                            .toString()
                            .toLowerCase();
                          return (
                            staffType === "per_day" || staffType.includes("day")
                          );
                        })
                        .slice(0, 6)
                        .map((s: any, i: number) => {
                          const st = s.staff;
                          const nameFromObj =
                            st && (st.name || st.staffName || st.staff_name);
                          const idFromObj =
                            st &&
                            (st._id || (typeof st === "string" ? st : null));
                          const lookup = idFromObj
                            ? staffList.find((x) => x._id === idFromObj)
                            : null;
                          const staffName =
                            nameFromObj ||
                            lookup?.name ||
                            lookup?.staffName ||
                            (typeof st === "string" ? st : null) ||
                            "-";
                          return (
                            <div
                              key={i}
                              className="p-4 hover:bg-gray-50 transition"
                            >
                              <div className="flex items-center justify-between mb-2">
                                <span className="font-medium text-gray-900">
                                  {staffName}
                                </span>
                                <span
                                  className={getStatusBadgeClasses(
                                    s.paymentStatus || "paid",
                                  )}
                                >
                                  {s.paymentStatus || "paid"}
                                </span>
                              </div>
                              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm text-gray-600 mb-2">
                                <div>
                                  <span className="text-gray-400">Date:</span>{" "}
                                  {s.date
                                    ? new Date(s.date).toLocaleDateString()
                                    : "-"}
                                </div>
                                <div>
                                  <span className="text-gray-400">Amount:</span>{" "}
                                  <span className="font-semibold text-gray-900">
                                    ₹
                                    {(
                                      s.netSalary ||
                                      s.basicSalary ||
                                      0
                                    ).toLocaleString()}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-gray-400">
                                    Payment Date:
                                  </span>{" "}
                                  {s.paymentDate
                                    ? new Date(
                                        s.paymentDate,
                                      ).toLocaleDateString()
                                    : "-"}
                                </div>
                              </div>
                              {user?.role !== "staff" && (
                                <div className="flex gap-2 mt-2">
                                  <button
                                    onClick={() => openEditSalaryModal(s)}
                                    className="p-1 text-blue-600 hover:bg-blue-50 rounded"
                                    title="Edit"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteSalary(s._id)}
                                    className="p-1 text-red-600 hover:bg-red-50 rounded"
                                    title="Delete"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      {filteredSalaryRecords.filter((s: any) => {
                        const st = s.staff;
                        const staffId =
                          st &&
                          (st._id || (typeof st === "string" ? st : null));
                        const lookup = staffId
                          ? staffList.find((x) => x._id === staffId)
                          : null;
                        const staffType = (lookup?.staffType || "")
                          .toString()
                          .toLowerCase();
                        return (
                          staffType === "per_day" || staffType.includes("day")
                        );
                      }).length === 0 && (
                        <div className="py-6 text-center text-sm text-gray-500">
                          No per-day payment records found
                        </div>
                      )}
                    </div>

                    {/* Desktop table */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-sm divide-y divide-gray-100">
                        <thead className="bg-gray-50">
                          <tr className="text-left">
                            <th className="px-4 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                              Staff
                            </th>
                            <th className="px-4 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                              Date
                            </th>
                            <th className="px-4 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                              Amount
                            </th>
                            <th className="px-4 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                              Payment Date
                            </th>
                            <th className="px-4 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                              Status
                            </th>
                            {user?.role !== "staff" && (
                              <th className="px-4 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider text-right">
                                Actions
                              </th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-100">
                          {filteredSalaryRecords
                            .filter((s: any) => {
                              const st = s.staff;
                              const staffId =
                                st &&
                                (st._id ||
                                  (typeof st === "string" ? st : null));
                              const lookup = staffId
                                ? staffList.find((x) => x._id === staffId)
                                : null;
                              const staffType = (lookup?.staffType || "")
                                .toString()
                                .toLowerCase();
                              return (
                                staffType === "per_day" ||
                                staffType.includes("day")
                              );
                            })
                            .slice(0, 6)
                            .map((s: any, i: number) => (
                              <tr key={i} className="hover:bg-gray-50">
                                <td className="px-4 py-3">
                                  {(() => {
                                    const st = s.staff;
                                    const nameFromObj =
                                      st &&
                                      (st.name ||
                                        st.staffName ||
                                        st.staff_name);
                                    const idFromObj =
                                      st &&
                                      (st._id ||
                                        (typeof st === "string" ? st : null));
                                    const lookup = idFromObj
                                      ? staffList.find(
                                          (x) => x._id === idFromObj,
                                        )
                                      : null;
                                    return (
                                      nameFromObj ||
                                      lookup?.name ||
                                      lookup?.staffName ||
                                      (typeof st === "string" ? st : null) ||
                                      "-"
                                    );
                                  })()}
                                </td>
                                <td className="px-4 py-3">
                                  {s.date
                                    ? new Date(s.date).toLocaleDateString()
                                    : "-"}
                                </td>
                                <td className="px-4 py-3 font-medium">
                                  ₹
                                  {(
                                    s.netSalary ||
                                    s.basicSalary ||
                                    0
                                  ).toLocaleString()}
                                </td>
                                <td className="px-4 py-3">
                                  {s.paymentDate
                                    ? new Date(
                                        s.paymentDate,
                                      ).toLocaleDateString()
                                    : "-"}
                                </td>
                                <td className="px-4 py-3">
                                  <span
                                    className={getStatusBadgeClasses(
                                      s.paymentStatus || "paid",
                                    )}
                                  >
                                    {s.paymentStatus || "paid"}
                                  </span>
                                </td>
                                {user?.role !== "staff" && (
                                  <td className="px-4 py-3 text-right">
                                    <div className="flex justify-end gap-2">
                                      <button
                                        onClick={() => openEditSalaryModal(s)}
                                        className="p-1 text-blue-600 hover:bg-blue-50 rounded"
                                        title="Edit"
                                      >
                                        <Pencil className="w-4 h-4" />
                                      </button>
                                      <button
                                        onClick={() =>
                                          handleDeleteSalary(s._id)
                                        }
                                        className="p-1 text-red-600 hover:bg-red-50 rounded"
                                        title="Delete"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </div>
                                  </td>
                                )}
                              </tr>
                            ))}
                          {salaryRecords.filter((s: any) => {
                            const st = s.staff;
                            const staffId =
                              st &&
                              (st._id || (typeof st === "string" ? st : null));
                            const lookup = staffId
                              ? staffList.find((x) => x._id === staffId)
                              : null;
                            const staffType = (lookup?.staffType || "")
                              .toString()
                              .toLowerCase();
                            return (
                              staffType === "per_day" ||
                              staffType.includes("day")
                            );
                          }).length === 0 && (
                            <tr>
                              <td
                                colSpan={5}
                                className="py-4 text-center text-gray-500 text-sm"
                              >
                                No per-day payment records found
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Recent Advances */}
          </div>
        )}
      </div>

      {/* Payment Modal */}
      {showPaymentModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-start justify-center z-50 p-4 pt-8 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white shadow-2xl rounded-2xl w-full max-w-4xl my-auto">
            <div className="sticky top-0 bg-gradient-to-r from-green-600 to-emerald-600 px-6 py-4 border-b-2 border-green-700">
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
                      <span className="truncate">
                        {modalPaymentStaffId
                          ? staffList.find((s) => s._id === modalPaymentStaffId)
                              ?.name +
                            ` (${staffList.find((s) => s._id === modalPaymentStaffId)?.designation})`
                          : "-- Select crew --"}
                      </span>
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
                              <div className="font-medium">
                                {s.name}{" "}
                                {s.isActive === false && (
                                  <span className="text-red-500 text-[10px] ml-1">
                                    (Inactive)
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] opacity-70 font-normal">
                                {s.designation}
                              </div>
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
                        <label className="text-sm text-gray-600">Year</label>
                        <input
                          type="text"
                          value={paymentForm.year}
                          onChange={(e) =>
                            setPaymentForm({
                              ...paymentForm,
                              year: Number(e.target.value),
                            })
                          }
                          className="w-full px-2 py-1 border rounded"
                        />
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
                                              ).toLocaleDateString()}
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
                  console.log("💰 Payment Modal - Staff:", staff);
                  console.log(
                    "💰 Payment Modal - Staff Type:",
                    staff?.staffType,
                  );
                  console.log("💰 Payment Modal - Unpaid Tasks:", unpaidTasks);
                  console.log(
                    "💰 Payment Modal - Unpaid Tasks Length:",
                    unpaidTasks.length,
                  );
                  if (
                    staff &&
                    (staff.staffType || "").toString() === "per_task"
                  ) {
                    // Sort tasks: unpaid first, then by date (newest first)
                    const sortedTasks = [...unpaidTasks].sort((a, b) => {
                      // Priority 1: Currently selected tasks for this edit record first
                      const aSelected = !!selectedTaskRows[a.taskKey];
                      const bSelected = !!selectedTaskRows[b.taskKey];
                      if (aSelected && !bSelected) return -1;
                      if (!aSelected && bSelected) return 1;

                      // Priority 2: Unpaid tasks first
                      if (!a.isPaid && b.isPaid) return -1;
                      if (a.isPaid && !b.isPaid) return 1;

                      // Priority 3: Sort by task date (newest first)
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
                            Select Tasks to Pay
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
                                      sortedTasks
                                        .filter((t) => !t.isPaid)
                                        .every(
                                          (t) => !!selectedTaskRows[t.taskKey],
                                        ) &&
                                      sortedTasks.filter((t) => !t.isPaid)
                                        .length > 0
                                    }
                                    onChange={(e) => {
                                      const checked = e.target.checked;
                                      const newSel: Record<string, boolean> =
                                        {};
                                      sortedTasks
                                        .filter((t) => !t.isPaid)
                                        .forEach((t) => {
                                          newSel[t.taskKey] = checked;
                                        });
                                      setSelectedTaskRows(newSel);
                                    }}
                                    title="Select/deselect all unpaid tasks"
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
                                      task.isPaid ? "bg-green-50" : ""
                                    }`}
                                  >
                                    <td className="p-2">
                                      <input
                                        type="checkbox"
                                        checked={
                                          !!selectedTaskRows[task.taskKey]
                                        }
                                        disabled={
                                          editSalaryId
                                            ? !selectedTaskRows[task.taskKey]
                                            : task.isPaid
                                        }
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
                                          ).toLocaleDateString()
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
                                      {task.isPaid ? (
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
                              <tr className="font-semibold">
                                <td colSpan={7} className="p-2 text-right">
                                  Selected Total:
                                </td>
                                <td className="p-2 text-right text-green-700 text-lg">
                                  {(() => {
                                    const selectedTotal = Object.keys(
                                      selectedTaskRows,
                                    )
                                      .filter((k) => selectedTaskRows[k])
                                      .reduce((sum, key) => {
                                        const task = unpaidTasks.find(
                                          (t) => t.taskKey === key,
                                        );
                                        return sum + (task?.amount || 0);
                                      }, 0);
                                    const advanceApplied = Math.min(
                                      selectedAdvanceTotal || 0,
                                      selectedTotal,
                                    );
                                    const payableNow = Math.max(
                                      0,
                                      selectedTotal - advanceApplied,
                                    );
                                    return `₹${payableNow.toLocaleString()}`;
                                  })()}
                                </td>
                                <td></td>
                              </tr>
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
          <div className="bg-white shadow-2xl shadow-black/50 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto scrollbar-hide">
            <div className="p-6">
              <h3 className="text-lg font-medium mb-4">Record Advance</h3>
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
                      <span className="truncate">
                        {advanceForm.staffId
                          ? staffList.find((s) => s._id === advanceForm.staffId)
                              ?.name +
                            ` (${staffList.find((s) => s._id === advanceForm.staffId)?.designation})`
                          : "-- Select crew --"}
                      </span>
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
                              <div className="font-medium">
                                {s.name}{" "}
                                {s.isActive === false && (
                                  <span className="text-red-500 text-[10px] ml-1">
                                    (Inactive)
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] opacity-70 font-normal">
                                {s.designation}
                              </div>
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

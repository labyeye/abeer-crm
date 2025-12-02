import { useState, useEffect, useMemo } from "react";
import {
  Users,
  Calendar,
  IndianRupee,
  Camera,
  TrendingUp,
  Clock,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Package,
  Loader2,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { useAuth } from "../../contexts/AuthContext";
import {
  inventoryAPI,
  bookingAPI,
  staffAPI,
  paymentAPI,
  expenseAPI,
  dailyExpensesAPI,
  fixedExpenseAPI,
  attendanceAPI,
  reimbursementAPI,
  loanAPI,
} from "../../services/api";
import StatCard from "../ui/StatCard";
import AnimatedNumber from "../ui/AnimatedNumber";

interface BookingStat {
  _id: string;
  bookingNumber?: string;
  createdAt: string;
  status: string;
  pricing?: {
    totalAmount: number;
  };
  assignedStaff?: any[];
  inventorySelection?: any[];
  items?: any[];
  client?: any;
  functionDetails?: any;
}

interface StaffStat {
  _id: string;
  name: string;
  status?: string;
}

const Dashboard = () => {
  const { user } = useAuth();
  const [inventoryStats, setInventoryStats] = useState<any>(null);
  const [bookingStats, setBookingStats] = useState<BookingStat[]>([]);
  const [staffStats, setStaffStats] = useState<StaffStat[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [, setExpensesAnalytics] = useState<any>(null);
  const [dailyExpenses, setDailyExpenses] = useState<any[]>([]);
  const [reimbursements, setReimbursements] = useState<any[]>([]);
  const [fixedExpenseTotal, setFixedExpenseTotal] = useState<number>(0);
  const [fixedPaidTotal, setFixedPaidTotal] = useState<number>(0);
  const [, setFixedExpenseStatus] = useState<{
    paid: number;
    unpaid: number;
  }>({ paid: 0, unpaid: 0 });
  const [loanMonthlyDueTotal, setLoanMonthlyDueTotal] = useState<number>(0);
  const [loanRepaymentsThisMonth, setLoanRepaymentsThisMonth] =
    useState<number>(0);
  const [myAttendanceHistory, setMyAttendanceHistory] = useState<any[]>([]);
  const [myAssignedBookingsCount, setMyAssignedBookingsCount] =
    useState<number>(0);
  const [myAssignedBookings, setMyAssignedBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  // Top performers & revenue chart UI state
  const [topPerformers, setTopPerformers] = useState<any[]>([]);
  const [revenueTrend, setRevenueTrend] = useState<
    Array<{ month: string; value: number }>
  >([]);
  const [timePeriod, setTimePeriod] = useState<"7d" | "30d" | "6m">("6m");

  // Generate randomized colors for stat cards

  // today's date helpers: declare early so functions that run on mount can use them
  const today = new Date();
  const startOfToday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  ).getTime();

  useEffect(() => {
    fetchDashboardStats();
  }, []);

  // Listen for booking updates elsewhere in the app (create/update) and refresh dashboard
  useEffect(() => {
    const handler = () => {
      try {
        console.debug(
          "[Dashboard] booking:updated event received, refreshing stats"
        );
      } catch (err) {
        /* ignore */
      }
      fetchDashboardStats();
    };
    window.addEventListener("booking:updated", handler as EventListener);
    // also refresh when loans change (repayments / updates)
    const loanHandler = () => {
      try {
        console.debug(
          "[Dashboard] loan:updated/loan:repay event received, refreshing stats"
        );
      } catch (err) {
        /* ignore */
      }
      fetchDashboardStats();
    };
    window.addEventListener("loan:updated", loanHandler as EventListener);
    window.addEventListener("loan:repay", loanHandler as EventListener);
    return () => {
      window.removeEventListener("booking:updated", handler as EventListener);
      window.removeEventListener("loan:updated", loanHandler as EventListener);
      window.removeEventListener("loan:repay", loanHandler as EventListener);
    };
  }, []);

  // derive top performers & revenue after data loads
  useEffect(() => {
    if (!bookingStats || !staffStats) return;

    // compute assigned counts per staff from bookingStats
    const assignCounts: Record<string, number> = {};
    bookingStats.forEach((b: any) => {
      // booking may contain assignedStaff array or functionDetailsList with assignedStaff
      if (Array.isArray(b.assignedStaff)) {
        b.assignedStaff.forEach((s: any) => {
          assignCounts[String(s)] = (assignCounts[String(s)] || 0) + 1;
        });
      }
      if (Array.isArray(b.functionDetailsList)) {
        b.functionDetailsList.forEach((fd: any) => {
          if (Array.isArray(fd.assignedStaff))
            fd.assignedStaff.forEach((s: any) => {
              assignCounts[String(s)] = (assignCounts[String(s)] || 0) + 1;
            });
          if (Array.isArray(fd.staffAssignment))
            fd.staffAssignment.forEach((s: any) => {
              assignCounts[String(s)] = (assignCounts[String(s)] || 0) + 1;
            });
        });
      }
    });

    // enrich staff stats with count
    const performers = staffStats
      .map((s: any) => ({
        ...s,
        assignedCount: assignCounts[s._id] || 0,
      }))
      .sort((a: any, b: any) => b.assignedCount - a.assignedCount)
      .slice(0, 6);
    setTopPerformers(performers);

    // revenue trend: compute based on selected time period
    const now = new Date();
    let dataPoints: Array<{ month: string; value: number }> = [];

    if (timePeriod === "7d") {
      // Last 7 days
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        dataPoints.push({
          month: d.toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
          }),
          value: 0,
        });
      }
      payments.forEach((p: any) => {
        const date = new Date(
          p.createdAt || p.date || p.receivedAt || p.paymentDate || Date.now()
        );
        const daysAgo = Math.floor(
          (now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24)
        );
        if (daysAgo >= 0 && daysAgo < 7) {
          const idx = 6 - daysAgo;
          if (idx >= 0 && idx < dataPoints.length) {
            dataPoints[idx].value += Number(
              p.amount || p.totalAmount || p.value || 0
            );
          }
        }
      });
    } else if (timePeriod === "30d") {
      // Last 30 days (group by weeks)
      for (let i = 3; i >= 0; i--) {
        const weekStart = new Date(now);
        weekStart.setDate(weekStart.getDate() - (i + 1) * 7);
        dataPoints.push({
          month: `Week ${4 - i}`,
          value: 0,
        });
      }
      payments.forEach((p: any) => {
        const date = new Date(
          p.createdAt || p.date || p.receivedAt || p.paymentDate || Date.now()
        );
        const daysAgo = Math.floor(
          (now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24)
        );
        if (daysAgo >= 0 && daysAgo < 30) {
          const weekIdx = 3 - Math.floor(daysAgo / 7);
          if (weekIdx >= 0 && weekIdx < dataPoints.length) {
            dataPoints[weekIdx].value += Number(
              p.amount || p.totalAmount || p.value || 0
            );
          }
        }
      });
    } else {
      // Last 6 months
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const label = d.toLocaleString(undefined, { month: "short" });
        dataPoints.push({ month: label, value: 0 });
      }
      payments.forEach((p: any) => {
        const date = new Date(
          p.createdAt || p.date || p.receivedAt || p.paymentDate || Date.now()
        );
        const idx = dataPoints.findIndex((m) => {
          const mDate = new Date(
            now.getFullYear(),
            now.getMonth() - (5 - dataPoints.indexOf(m)),
            1
          );
          return (
            mDate.getMonth() === date.getMonth() &&
            mDate.getFullYear() === date.getFullYear()
          );
        });
        if (idx >= 0)
          dataPoints[idx].value += Number(
            p.amount || p.totalAmount || p.value || 0
          );
      });
    }

    setRevenueTrend(dataPoints);
  }, [bookingStats, staffStats, payments, timePeriod]);

  // helper to format currency
  const fmtCurrency = (v: number) => `₹${v.toLocaleString()}`;

  const fetchDashboardStats = async () => {
    try {
      setLoading(true);
      const monthStart = new Date(
        today.getFullYear(),
        today.getMonth(),
        1
      ).toISOString();
      const monthEnd = new Date(
        today.getFullYear(),
        today.getMonth() + 1,
        0,
        23,
        59,
        59
      ).toISOString();

      // Staff users have limited access - only fetch what they're authorized to see
      if (user?.role === "staff") {
        const [inventoryRes, bookingRes] = await Promise.all([
          inventoryAPI.getInventoryStats(),
          bookingAPI.getBookings({ limit: 100 }),
        ]);

        setInventoryStats(inventoryRes.data);
        setBookingStats(bookingRes.data);
        // Set empty arrays for data staff can't access
        setStaffStats([]);
        setPayments([]);
        setExpenses([]);
        setExpensesAnalytics(null);
        setDailyExpenses([]);
        setFixedExpenseTotal(0);
        setFixedExpenseStatus({ paid: 0, unpaid: 0 });
        setReimbursements([]);
      } else {
        // Non-staff users (chairman, admin, manager) fetch all data
        const [
          inventoryRes,
          bookingRes,
          staffRes,
          paymentsRes,
          expensesRes,
          expensesAnalyticsRes,
          dailyExpensesRes,
          fixedExpenseRes,
          fixedExpenseStatusRes,
          reimbursementsRes,
          loansRes,
        ] = await Promise.all([
          inventoryAPI.getInventoryStats(),
          bookingAPI.getBookings({ limit: 100 }),
          staffAPI.getStaff(),
          paymentAPI.getPayments({ limit: 50 }),
          // fetch expenses for current month
          expenseAPI.getExpenses({ startDate: monthStart, endDate: monthEnd }),
          // analytics aggregated by branch for current month (useful for chairman)
          expenseAPI.getFinanceAnalytics({
            startDate: monthStart,
            endDate: monthEnd,
          }),
          // fetch daily expenses for current month
          dailyExpensesAPI.getExpenses({
            startDate: monthStart,
            endDate: monthEnd,
          }),
          // fetch this month's fixed expense total
          fixedExpenseAPI.getMonthlyTotal(),
          // fetch this month's paid/unpaid status totals
          fixedExpenseAPI.getMonthlyStatus(),
          // fetch approved reimbursements for current month
          reimbursementAPI.getReimbursements(),
          // fetch loans for monthly due & repayments calculation
          loanAPI.listLoans({ limit: 100 }),
        ]);

        setInventoryStats(inventoryRes.data);
        setBookingStats(bookingRes.data);
        setStaffStats(staffRes.data);
        // normalize payments response (some APIs return { data: [...] }, some return [...] )
        const paymentsData = paymentsRes?.data ?? paymentsRes ?? [];
        setPayments(Array.isArray(paymentsData) ? paymentsData : []);
        const expensesData = expensesRes?.data ?? expensesRes ?? [];
        setExpenses(Array.isArray(expensesData) ? expensesData : []);
        const analyticsData =
          expensesAnalyticsRes?.data ?? expensesAnalyticsRes ?? null;
        setExpensesAnalytics(analyticsData);
        const dailyData = dailyExpensesRes?.data ?? dailyExpensesRes ?? [];
        setDailyExpenses(Array.isArray(dailyData) ? dailyData : []);
        setFixedExpenseTotal(fixedExpenseRes?.data?.total ?? 0);
        const statusData = fixedExpenseStatusRes?.data ?? {
          paid: 0,
          unpaid: 0,
        };
        setFixedExpenseStatus(statusData);
        // ensure we store the actual paid fixed expense total for the month
        setFixedPaidTotal(Number(statusData.paid || 0));
        const reimbursementsData =
          reimbursementsRes?.data ?? reimbursementsRes ?? [];
        setReimbursements(
          Array.isArray(reimbursementsData) ? reimbursementsData : []
        );
        // compute loan monthly due and repayments for current month
        try {
          const loansData = loansRes?.data ?? loansRes ?? [];
          const loansArr = Array.isArray(loansData)
            ? loansData
            : loansData.data ?? [];
          const now = new Date();
          const month = now.getMonth();
          const year = now.getFullYear();
          let dueTotal = 0;
          let repaymentsThisMonth = 0;

          (loansArr || []).forEach((ln: any,) => {
            if (!ln) return;

            const amount = Number(ln.amount || 0);
            const remaining = Number(ln.remainingAmount || 0);
            const tenure = Number(ln.tenure || 0);
            const tenureUnit = (ln.tenureUnit || "months").toString();

            let monthly = 0;
            if (tenure > 0) {
              const months = tenureUnit === "years" ? tenure * 12 : tenure;
              monthly = months > 0 ? amount / months : remaining;
            } else {
              monthly = remaining || amount;
            }
            if (remaining > 0) dueTotal += monthly;

            const reps = Array.isArray(ln.repayments) ? ln.repayments : [];

            reps.forEach((r: any,) => {
              // Try multiple date field possibilities
              const d = r.date
                ? new Date(r.date)
                : r.createdAt
                ? new Date(r.createdAt)
                : r.paymentDate
                ? new Date(r.paymentDate)
                : r.repaymentDate
                ? new Date(r.repaymentDate)
                : null;

              

              if (!d) return;
              if (d.getMonth() === month && d.getFullYear() === year) {
                const repAmount = Number(r.amount || 0);
                repaymentsThisMonth += repAmount;
                
              }
            });
          });

          setLoanMonthlyDueTotal(Math.round(dueTotal));
          setLoanRepaymentsThisMonth(Math.round(repaymentsThisMonth));
          
        } catch (e) {
          console.error("[Dashboard] loan computation failed:", e);
          setLoanMonthlyDueTotal(0);
          setLoanRepaymentsThisMonth(0);
        }

        // (moved) debug effect removed from here to avoid invalid hook call
      }

      // Fetch staff-specific data if user is staff
      // If current user is staff, fetch their attendance records so we can display working hours
      if (user?.role === "staff") {
        try {
          const attRes: any = await attendanceAPI.getMyAttendance({
            limit: 100,
          });
          const attData = attRes?.data ?? attRes ?? [];
          setMyAttendanceHistory(Array.isArray(attData) ? attData : []);
        } catch (e) {
          console.debug("[Dashboard] failed to fetch my attendance", e);
          setMyAttendanceHistory([]);
        }
        // fetch assigned bookings count for staff
        try {
          const bRes: any = await bookingAPI.getBookingsForStaff(user.id, {
            limit: 100,
          });
          const bData = bRes?.data ?? bRes ?? [];
          const arr = Array.isArray(bData) ? bData : bData.data || [];
          
          setMyAssignedBookingsCount(Array.isArray(arr) ? arr.length : 0);
          setMyAssignedBookings(Array.isArray(arr) ? arr : []);
        } catch (e) {
          console.debug("[Dashboard] failed to fetch assigned bookings", e);
          setMyAssignedBookingsCount(0);
          setMyAssignedBookings([]);
        }
      }
    } catch (error) {
      console.error("Failed to fetch dashboard stats:", error);
    } finally {
      setLoading(false);
    }
  };

  const getStatsByRole = () => {
    if (user?.role === "staff") {
      // compute today's working hours and status from attendance records
      const todayStr = new Date().toISOString().split("T")[0];
      const todaysRecords = myAttendanceHistory.filter((r: any) => {
        const d = r.date
          ? typeof r.date === "string"
            ? r.date.split("T")[0]
            : new Date(r.date).toISOString().split("T")[0]
          : null;
        return d === todayStr;
      });

      const todaysHours = todaysRecords.reduce(
        (sum: number, r: any) => sum + (parseFloat(r.workingHours || "0") || 0),
        0
      );
      // derive today's attendance status: prefer explicit status, else absent when no record
      const todaysStatusRaw =
        todaysRecords.length > 0
          ? todaysRecords[0].status || "present"
          : "absent";
      const todaysStatus = (() => {
        switch ((todaysStatusRaw || "").toString()) {
          case "present":
            return "Present";
          case "late":
            return "Late";
          case "leave":
            return "On Leave";
          case "absent":
          default:
            return "Absent";
        }
      })();

      return [
        {
          title: "Assigned Bookings",
          value: myAssignedBookingsCount
            ? myAssignedBookingsCount.toString()
            : "0",
          change: "Bookings assigned to you",
          changeType: "neutral" as const,
          icon: Calendar,
          iconColor: "text-white",
          color: "bg-primary",
        },
        {
          title: "Attendance",
          value: todaysStatus,
          change: "Today's status",
          changeType: "increase" as const,
          icon: Clock,
          iconColor: "text-white",
          color: "bg-secondary",
        },
        {
          title: "Working Hours",
          value: `${todaysHours.toFixed(1)}h`,
          change: "Today's hours",
          changeType: "neutral" as const,
          icon: TrendingUp,
          iconColor: "text-white",
          color: "bg-primary",
        },
      ];
    }

    return [
      {
        title: "Total Bookings",
        value: bookingStats ? bookingStats.length.toString() : "0",
        icon: Calendar,
        iconColor: "text-white",
        color: "bg-primary",
      },
      {
        title: "Active Projects",
        value: bookingStats
          ? bookingStats
              .filter(
                (b: BookingStat) =>
                  b.status === "in_progress" || b.status === "confirmed"
              )
              .length.toString()
          : "0",
        icon: Camera,
        iconColor: "text-white",
        color: "bg-secondary",
      },
      {
        title: "Monthly Revenue",
        value: bookingStats
          ? `₹${bookingStats
              .reduce(
                (sum: number, b: BookingStat) =>
                  sum + (b.pricing?.totalAmount || 0),
                0
              )
              .toLocaleString()}`
          : "₹0",
        changeType: "increase" as const,
        icon: IndianRupee,
        iconColor: "text-white",
        color: "bg-secondary",
      },
      {
        title: "Team Members",
        value: staffStats ? staffStats.length.toString() : "0",
        changeType: "increase" as const,
        icon: Users,
        iconColor: "text-white",
        color: "bg-primary",
      },
    ];
  };

  const stats = getStatsByRole();

  // compute monthly income (current month) from received payments
  const monthlyIncome = useMemo(() => {
    if (!payments || payments.length === 0) return 0;
    const now = new Date();
    const month = now.getMonth();
    const year = now.getFullYear();
    return payments.reduce((sum: number, p: any) => {
      const d = p.date ? new Date(p.date) : null;
      if (!d) return sum;
      if (d.getMonth() === month && d.getFullYear() === year)
        return sum + (Number(p.amount) || 0);
      return sum;
    }, 0);
  }, [payments]);

  // if user is management, show monthly income card
  const statsWithPayments = useMemo(() => {
    const base = stats.slice();
    if (
      ["chairman", "company_admin", "branch_head"].includes(user?.role || "")
    ) {
      base.splice(2, 0, {
        title: "Monthly Income",
        value: `₹${monthlyIncome.toLocaleString()}`,
        icon: IndianRupee,
        iconColor: "text-white",
        color: "bg-primary",
      });
    }
    return base;
  }, [stats, monthlyIncome, user?.role]);

  // Expense computations
  const monthlyExpenseTotal = useMemo(() => {
    const expSum = (Array.isArray(expenses) ? expenses : []).reduce(
      (sum: number, e: any) => sum + (Number(e.amount) || 0),
      0
    );
    const dailySum = (Array.isArray(dailyExpenses) ? dailyExpenses : []).reduce(
      (sum: number, d: any) => sum + (Number(d.amount) || 0),
      0
    );
    // include only paid fixed expenses for the month (unpaid obligations shouldn't count as realized expense)
    const fixedTotal = Number(fixedPaidTotal || 0) || 0;

    // include approved reimbursements
    const reimbursementSum = (
      Array.isArray(reimbursements) ? reimbursements : []
    ).reduce((sum: number, reimb: any) => {
      const approvedItems = (reimb.items || []).filter(
        (item: any) => item.status === "approved"
      );
      return (
        sum +
        approvedItems.reduce(
          (itemSum: number, item: any) => itemSum + (Number(item.amount) || 0),
          0
        )
      );
    }, 0);

    return (
      expSum +
      dailySum +
      fixedTotal +
      reimbursementSum +
      Number(loanRepaymentsThisMonth || 0)
    );
  }, [
    expenses,
    dailyExpenses,
    fixedPaidTotal,
    reimbursements,
    loanRepaymentsThisMonth,
  ]);

  // debug: log when monthly expense changes (helps verify loan repayments inclusion)
  useEffect(() => {
    try {
      console.debug("[Dashboard] monthlyExpenseTotal changed", {
        monthlyExpenseTotal,
        loanRepaymentsThisMonth,
        fixedExpenseTotal,
      });
    } catch (e) {}
  }, [monthlyExpenseTotal, loanRepaymentsThisMonth, fixedExpenseTotal]);

  const inventoryPurchasesThisMonth = useMemo(() => {
    if (!expenses || expenses.length === 0) return 0;
    const categories = ["equipment", "office_supplies"];
    return expenses
      .filter((e: any) => categories.includes((e.category || "").toLowerCase()))
      .reduce((sum: number, e: any) => sum + (Number(e.amount) || 0), 0);
  }, [expenses]);

  // todaysExpenses memo removed (unused)

  

  const inventoryStatsCards = inventoryStats
    ? [
        {
          title: "Total Inventory Items",
          value: inventoryStats.overview.totalItems.toString(),
          icon: Package,
          iconColor: "text-white",
          color: "bg-secondary",
        },
        {
          title: "Total Quantity",
          value: inventoryStats.overview.totalQuantity.toString(),
          icon: Package,
          iconColor: "text-white",
          color: "bg-primary",
        },
        {
          title: "Inventory Value",
          value: `₹${
            inventoryStats.overview.totalValue
              ? inventoryStats.overview.totalValue.toLocaleString()
              : "0"
          }`,
          icon: IndianRupee,
          iconColor: "text-white",
          color: "bg-secondary",
        },
        {
          title: "Low Stock Alert",
          value: inventoryStats.overview.lowStockItems.toString(),
          icon: AlertTriangle,
          iconColor: "text-white",
          color: "bg-primary",
        },
      ]
    : [];

  // Build a fast lookup map from inventory id -> friendly name using the already-fetched inventoryStats
  const inventoryIdToName = useMemo(() => {
    if (!inventoryStats) return new Map<string, string>();
    const arr: any[] =
      inventoryStats.items || inventoryStats.list || inventoryStats.data || [];
    const map = new Map<string, string>();
    arr.forEach((it: any) => {
      if (!it) return;
      const id = it._id || it.id || it.inventoryId || it.itemId;
      const name = it.name || it.itemName || it.inventoryName || it.title;
      if (id && name) map.set(String(id), name);
    });
    return map;
  }, [inventoryStats]);
  const getStatusBadgeColor = (status: string) => {
    switch (status) {
      case "completed":
        return "px-2 py-1 text-xs font-medium rounded-md bg-green-50 text-green-700";
      case "in_progress":
        return "px-2 py-1 text-xs font-medium rounded-md bg-blue-50 text-blue-700";
      case "confirmed":
        return "px-2 py-1 text-xs font-medium rounded-md bg-purple-50 text-purple-700";
      case "scheduled":
        return "px-2 py-1 text-xs font-medium rounded-md bg-amber-50 text-amber-700";
      default:
        return "px-2 py-1 text-xs font-medium rounded-md bg-gray-50 text-gray-700";
    }
  };

  // Helpers to determine assignment completeness
  const hasStaffAssigned = (b: any) => {
    if (!b) return false;
    if (Array.isArray(b.assignedStaff) && b.assignedStaff.length > 0)
      return true;
    if (Array.isArray(b.staffAssignment) && b.staffAssignment.length > 0)
      return true;
    // prefer functionDetailsList (per-service entries), then servicesSchedule, then services/items
    const svcArr =
      Array.isArray(b.functionDetailsList) && b.functionDetailsList.length
        ? b.functionDetailsList
        : b.servicesSchedule?.length
        ? b.servicesSchedule
        : b.services?.length
        ? b.services
        : b.items?.length
        ? b.items
        : [];
    if (
      Array.isArray(svcArr) &&
      svcArr.some(
        (s: any) => Array.isArray(s.assignedStaff) && s.assignedStaff.length > 0
      )
    )
      return true;
    if (
      Array.isArray(svcArr) &&
      svcArr.some(
        (s: any) =>
          Array.isArray(s.staffAssignment) && s.staffAssignment.length > 0
      )
    )
      return true;
    return false;
  };

  const hasInventoryAssigned = (b: any) => {
    if (!b) return false;
    if (
      Array.isArray(b.equipmentAssignment) &&
      b.equipmentAssignment.length > 0
    )
      return true;
    if (Array.isArray(b.inventorySelection) && b.inventorySelection.length > 0)
      return true;
    // check per-service inventory selection (functionDetailsList or servicesSchedule)
    const svcArrInv =
      Array.isArray(b.functionDetailsList) && b.functionDetailsList.length
        ? b.functionDetailsList
        : b.servicesSchedule?.length
        ? b.servicesSchedule
        : b.services?.length
        ? b.services
        : b.items?.length
        ? b.items
        : [];
    if (
      Array.isArray(svcArrInv) &&
      svcArrInv.some(
        (s: any) =>
          Array.isArray(s.inventorySelection) && s.inventorySelection.length > 0
      )
    )
      return true;
    return false;
  };

  const extractServiceNames = (b: any) => {
    const rawServices =
      Array.isArray(b.functionDetailsList) && b.functionDetailsList.length
        ? b.functionDetailsList
        : b.servicesSchedule?.length
        ? b.servicesSchedule
        : b.services?.length
        ? b.services
        : b.items?.length
        ? b.items
        : [];
    if (!rawServices || rawServices.length === 0) {
      const fallback = b.functionDetails?.type || b.serviceName;
      return [fallback];
    }
    return rawServices.map((s: any) => {
      const name =
        s.service ||
        s.serviceName ||
        s.name ||
        s.title ||
        (s.type ? `${s.type}` : "Service");
      const type = Array.isArray(s.serviceType)
        ? s.serviceType.join(", ")
        : s.serviceType || s.type || "";
      return type ? `${name} (${type})` : name;
    });
  };

  // Top performers card and revenue chart components
  const TopPerformersCard = () => (
    <div className="bg-white rounded-2xl p-6 shadow-md border border-gray-100 transform transition-all duration-200 hover:shadow-xl h-[420px] flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-gray-800">Top Performers</h3>
        <select className="text-sm text-gray-600 bg-gray-50 border border-gray-200 rounded-lg px-3 py-1.5 outline-none focus:border-primary-400 transition-colors">
          <option>This Month</option>
          <option>Last Month</option>
        </select>
      </div>

      <div className="overflow-x-auto -mx-2">
        <div className="flex w-max space-x-4 h-[320px] items-stretch gap-4 px-2 pb-2">
          {topPerformers.map((s) => (
            <div
              key={s._id}
              className="w-[200px] h-full flex-shrink-0 bg-gradient-to-br from-gray-50 to-white rounded-xl p-4 shadow-sm hover:shadow-md transform hover:-translate-y-1 transition-all border border-gray-100"
            >
              <div className="flex flex-col items-center h-full justify-between">
                <div className="flex flex-col items-center w-full">
                  <div className="w-16 h-16 rounded-full overflow-hidden bg-gradient-to-br from-primary-100 to-primary-200 flex items-center justify-center shadow-md ring-2 ring-white">
                    {s.avatarUrl ? (
                      <img
                        src={s.avatarUrl}
                        alt={s.name}
                        className="w-full h-full object-cover rounded-full"
                      />
                    ) : (
                      <Users className="w-8 h-8 text-primary-600" />
                    )}
                  </div>
                  <div className="mt-3 text-center w-full">
                    <div className="text-sm font-semibold text-gray-900 truncate px-1">
                      {s.name}
                    </div>
                    <div className="text-xs text-gray-500 mt-0.5 truncate px-1">
                      {s.designation || s.role || "Staff"}
                    </div>
                  </div>

                  <div className="mt-3 w-full px-2 gap-3">
                    <div className="text-sm text-gray-600 truncate">
                      {s.phone || s.mobile || s.contact || "-"}
                    </div>
                    <div className="text-sm text-gray-600 truncate">
                      {s.department || "-"}
                    </div>
                    <div className="text-sm text-gray-600 truncate">
                      ₹ {s.salary || "-"} /{" "}
                      {s.staffType.replace("_", " ") || "-"}
                    </div>
                  </div>
                </div>

                <div className="mt-3 w-full">
                  <div className="bg-primary rounded-lg py-2 px-3 text-center">
                    <div className="text-lg font-bold text-white">
                      <AnimatedNumber
                        value={Number(s.assignedCount || 0)}
                        duration={700}
                      />
                    </div>
                    <div className="text-xs text-primary-50 mt-0.5">
                      tasks completed
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  const RevenueChart = () => {
    const CustomTooltip = ({ active, payload }: any) => {
      if (active && payload && payload.length) {
        return (
          <div className="bg-white px-4 py-2 rounded-lg shadow-lg border border-gray-200">
            <p className="text-sm font-semibold text-gray-800">
              {payload[0].payload.month}
            </p>
            <p className="text-sm text-gray-600">
              Revenue:{" "}
              <span className="font-semibold text-secondary-600">
                {fmtCurrency(payload[0].value)}
              </span>
            </p>
          </div>
        );
      }
      return null;
    };

    return (
      <div className="bg-white rounded-2xl p-6 shadow-md border border-gray-100 transform transition-all duration-200 hover:shadow-xl h-[420px] flex flex-col">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="text-lg font-semibold text-gray-800">
              Revenue Analytics
            </h3>
            <p className="text-sm text-gray-500 mt-0.5">
              Track your revenue over time
            </p>
          </div>
          <div className="flex items-center gap-2 bg-gray-50 rounded-lg p-1 border border-gray-200">
            <button
              onClick={() => setTimePeriod("7d")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                timePeriod === "7d"
                  ? "bg-white text-primary-600 shadow-sm"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              7D
            </button>
            <button
              onClick={() => setTimePeriod("30d")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                timePeriod === "30d"
                  ? "bg-white text-primary-600 shadow-sm"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              30D
            </button>
            <button
              onClick={() => setTimePeriod("6m")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                timePeriod === "6m"
                  ? "bg-white text-primary-600 shadow-sm"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              6M
            </button>
          </div>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={revenueTrend}
              margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
            >
              <defs>
                <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#F98125" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#F98125" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#e5e7eb"
                vertical={false}
              />
              <XAxis
                dataKey="month"
                stroke="#9ca3af"
                tick={{ fill: "#6b7280", fontSize: 12 }}
                tickLine={false}
                axisLine={{ stroke: "#e5e7eb" }}
              />
              <YAxis
                stroke="#9ca3af"
                tick={{ fill: "#6b7280", fontSize: 12 }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(value) => `₹${(value / 1000).toFixed(0)}k`}
              />
              <Tooltip
                content={<CustomTooltip />}
                cursor={{ stroke: "#F98125", strokeWidth: 2 }}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke="#F98125"
                strokeWidth={3}
                fill="url(#colorRevenue)"
                animationDuration={1000}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-8 h-8 animate-spin text-white" />
      </div>
    );
  }

  return (
    <div className="space-y-6 page-animate">
      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        {statsWithPayments.map((stat, index) => (
          <StatCard key={index} {...stat} />
        ))}
        {/* Combined Expense + Inventory card for management */}
        {["chairman", "company_admin", "branch_head"].includes(
          user?.role || ""
        ) && (
          <StatCard
            title={
              user?.role === "chairman"
                ? "Monthly Expenses"
                : "Monthly Expenses"
            }
            value={`₹${(
              monthlyExpenseTotal + Number(fixedPaidTotal || 0)
            ).toLocaleString()}`}
            icon={TrendingUp}
            color={"bg-secondary"}
            iconColor="text-white"
            change={
              inventoryPurchasesThisMonth > 0
                ? `Inventory: ₹${inventoryPurchasesThisMonth.toLocaleString()}`
                : undefined
            }
            changeType="neutral"
          />
        )}
        {/* This Month Fixed Expenses */}
        {["chairman", "company_admin", "branch_head"].includes(
          user?.role || ""
        ) && (
          <StatCard
            title={"This Month Fixed"}
            value={`₹${(
              fixedExpenseTotal + Number(loanMonthlyDueTotal || 0)
            ).toLocaleString()}`}
            icon={IndianRupee}
            color={"bg-primary"}
            iconColor="text-white"
          />
        )}
      </div>

      {/* Graphs & Analytics Section - Management only */}
      {["chairman", "company_admin", "branch_head"].includes(
        user?.role || ""
      ) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div>
            <RevenueChart />
          </div>
          <div>
            <TopPerformersCard />
          </div>
        </div>
      )}

      {/* Inventory Overview - Only show for management roles */}
      {inventoryStats &&
        ["chairman", "company_admin", "branch_head"].includes(
          user?.role || ""
        ) && (
          <>
            <div className="mt-8">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">
                Inventory Overview
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {inventoryStatsCards.map((stat, index) => (
                <StatCard key={index} {...stat} />
              ))}
            </div>
          </>
        )}

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
        <div className="mb-6">
          <h2 className="text-lg font-semibold text-gray-900">
            Incomplete Assignments
          </h2>
          <p className="text-sm text-gray-500 mt-1">
            Bookings missing staff and/or inventory assignment
          </p>
        </div>
        <div className="overflow-x-auto rounded-xl border border-gray-200 shadow-sm">
          <table className="min-w-[1000px] w-full">
            <thead>
              <tr className="bg-gradient-to-r from-gray-100 to-gray-50 border-b-2 border-gray-300">
                <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider border-r border-gray-200">
                  📅 Date
                </th>
                <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider border-r border-gray-200">
                  🎫 Booking
                </th>
                <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider border-r border-gray-200">
                  👤 Client
                </th>
                <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider min-w-[360px] border-r border-gray-200">
                  📸 Services
                </th>
                <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider border-r border-gray-200">
                  👥 Staff
                </th>
                <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider min-w-[220px] border-r border-gray-200">
                  📦 Inventory
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {bookingStats && bookingStats.length > 0 ? (
                bookingStats
                  .filter((b: any) => {
                    const servicesArr =
                      Array.isArray(b.services) && b.services.length
                        ? b.services
                        : b.servicesSchedule?.length
                        ? b.servicesSchedule
                        : b.items?.length
                        ? b.items
                        : [];

                    const fdList = Array.isArray(b.functionDetailsList)
                      ? b.functionDetailsList
                      : [];

                    if (servicesArr.length) {
                      return servicesArr.some((svc: any, idx: number) => {
                        const fd = fdList[idx] || {};
                        const hasStaff =
                          (Array.isArray(fd.assignedStaff) &&
                            fd.assignedStaff.length > 0) ||
                          (Array.isArray(fd.staffAssignment) &&
                            fd.staffAssignment.length > 0) ||
                          (Array.isArray(fd.outsourceStaff) &&
                            fd.outsourceStaff.length > 0) ||
                          (Array.isArray(svc.assignedStaff) &&
                            svc.assignedStaff.length > 0) ||
                          (Array.isArray(svc.staffAssignment) &&
                            svc.staffAssignment.length > 0) ||
                          (Array.isArray(svc.outsourceStaff) &&
                            svc.outsourceStaff.length > 0);
                        const hasInv =
                          (Array.isArray(fd.inventorySelection) &&
                            fd.inventorySelection.length > 0) ||
                          (Array.isArray(fd.inventory) &&
                            fd.inventory.length > 0) ||
                          (Array.isArray(fd.outsourceEquipment) &&
                            fd.outsourceEquipment.length > 0) ||
                          (Array.isArray(svc.inventorySelection) &&
                            svc.inventorySelection.length > 0) ||
                          (Array.isArray(svc.inventory) &&
                            svc.inventory.length > 0) ||
                          (Array.isArray(svc.outsourceEquipment) &&
                            svc.outsourceEquipment.length > 0);
                        return !hasStaff || !hasInv;
                      });
                    }

                    const staffOk = hasStaffAssigned(b);
                    const invOk = hasInventoryAssigned(b);
                    return !staffOk || !invOk;
                  })
                  .map((b: any) => {
                    // Compute a safe date for display. Bookings may use multiple date fields
                    // depending on how they were created; pick the most specific available.
                    const rawDate =
                      b?.functionDetails?.date ||
                      b?.date ||
                      b?.scheduledDate ||
                      b?.scheduledDateTime ||
                      b?.startDate ||
                      b?.eventDate ||
                      b?.createdAt ||
                      null;
                    const safeDateObj = rawDate ? new Date(rawDate) : null;
                    // Determine per-service source: prefer functionDetailsList, then servicesSchedule, then services, then items
                    const perServiceSource =
                      Array.isArray(b.functionDetailsList) &&
                      b.functionDetailsList.length
                        ? b.functionDetailsList
                        : b.servicesSchedule?.length
                        ? b.servicesSchedule
                        : b.services?.length
                        ? b.services
                        : b.items?.length
                        ? b.items
                        : [];

                    // If we have any per-service entries, use them to compute per-service names and flags.
                    // Only when no per-service source exists do we fallback to booking-level name list and flags.
                    const services = perServiceSource.length
                      ? perServiceSource.map((s: any) => {
                          const name =
                            s.service ||
                            s.serviceName ||
                            s.name ||
                            s.title ||
                            "Service";
                          const type = Array.isArray(s.serviceType)
                            ? s.serviceType.join(", ")
                            : s.serviceType || s.type || "";
                          return type ? `${name} (${type})` : name;
                        })
                      : extractServiceNames(b);

                    const perServiceFlags = perServiceSource.length
                      ? perServiceSource.map((svc: any) => {
                          const hasStaff =
                            (Array.isArray(svc.assignedStaff) &&
                              svc.assignedStaff.length > 0) ||
                            (Array.isArray(svc.staffAssignment) &&
                              svc.staffAssignment.length > 0) ||
                            (Array.isArray(svc.outsourceStaff) &&
                              svc.outsourceStaff.length > 0);
                          const hasInv =
                            (Array.isArray(svc.inventorySelection) &&
                              svc.inventorySelection.length > 0) ||
                            (Array.isArray(svc.inventory) &&
                              svc.inventory.length > 0) ||
                            (Array.isArray(svc.outsourceEquipment) &&
                              svc.outsourceEquipment.length > 0);
                          return { hasStaff: !!hasStaff, hasInv: !!hasInv };
                        })
                      : [];

                    // booking-level flags (used only when perServiceSource is empty)
                    const bookingStaffOk = hasStaffAssigned(b);
                    const bookingInvOk = hasInventoryAssigned(b);
                    return (
                      <tr key={b._id}>
                        <td className="px-5 py-4 whitespace-nowrap text-sm font-medium text-gray-900 border-r border-gray-200">
                          <div className="flex flex-col">
                            <span className="font-bold">
                              {safeDateObj
                                ? safeDateObj.toLocaleDateString("en-IN", {
                                    month: "short",
                                    day: "numeric",
                                  })
                                : "—"}
                            </span>
                            <span className="text-xs text-gray-500">
                              {safeDateObj
                                ? safeDateObj.toLocaleDateString("en-IN", {
                                    weekday: "short",
                                  })
                                : ""}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm">
                          {b.bookingNumber || b._id}
                        </td>
                        <td className="px-4 py-3 text-sm ">
                          {b.client?.name || "Unknown"}
                        </td>
                        <td className="px-4 py-3 text-sm  min-w-[360px]">
                          {services.map((s: string, i: number) => (
                            <div key={i} className="leading-snug">
                              {s}
                            </div>
                          ))}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {perServiceFlags.length > 0 ? (
                            perServiceFlags.map((flag: any, i: number) => (
                              <div
                                key={i}
                                className="flex justify-center items-center py-1"
                              >
                                {flag.hasStaff ? (
                                  <CheckCircle className="w-4 h-4 text-green-500" />
                                ) : (
                                  <XCircle className="w-4 h-4 text-red-500" />
                                )}
                              </div>
                            ))
                          ) : bookingStaffOk ? (
                            <CheckCircle className="w-4 h-4 text-green-500" />
                          ) : (
                            <XCircle className="w-4 h-4 text-red-500" />
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {perServiceFlags.length > 0 ? (
                            perServiceFlags.map((flag: any, i: number) => (
                              <div
                                key={i}
                                className="flex justify-center items-center py-1"
                              >
                                {flag.hasInv ? (
                                  <CheckCircle className="w-4 h-4 text-green-500" />
                                ) : (
                                  <XCircle className="w-4 h-4 text-red-500" />
                                )}
                              </div>
                            ))
                          ) : bookingInvOk ? (
                            <CheckCircle className="w-4 h-4 text-green-500" />
                          ) : (
                            <XCircle className="w-4 h-4 text-red-500" />
                          )}
                        </td>
                      </tr>
                    );
                  })
              ) : (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-4 text-center text-sm text-gray-500"
                  >
                    No bookings to show
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      {/* Schedule Table */}
      <div className="bg-gradient-to-br from-white to-gray-50 rounded-2xl shadow-lg border border-gray-200 p-6 transform transition-all duration-300 hover:shadow-xl">
        <div className="mb-6 pb-4 border-b-2 border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                <Calendar className="w-7 h-7 text-primary" />
                Schedule
              </h2>
              <p className="text-sm text-gray-600 mt-2">
                {user?.role === "staff"
                  ? "Bookings assigned to you"
                  : "Upcoming bookings and assignments"}
              </p>
            </div>
            <div className="flex items-center gap-2 px-4 py-2 bg-primary/10 rounded-lg">
              <Clock className="w-5 h-5 text-primary" />
              <span className="text-sm font-semibold text-primary">
                Live Updates
              </span>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-gray-200 shadow-sm">
          <table className="min-w-[1400px] w-full">
            <thead>
              <tr className="bg-gradient-to-r from-gray-100 to-gray-50 border-b-2 border-gray-300">
                <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider border-r border-gray-200">
                  📅 Date
                </th>
                <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider border-r border-gray-200">
                  🎫 Booking
                </th>
                <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider border-r border-gray-200">
                  👤 Client
                </th>
                <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider min-w-[360px] border-r border-gray-200">
                  📸 Services
                </th>
                <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider border-r border-gray-200">
                  👥 Staff
                </th>
                <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider min-w-[220px] border-r border-gray-200">
                  📦 Inventory
                </th>
                <th className="px-5 py-4 text-center text-xs font-bold text-gray-700 uppercase tracking-wider">
                  ⚡ Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {(() => {
                // Determine which data to show based on user role
                let scheduleData =
                  user?.role === "staff" ? myAssignedBookings : bookingStats;

                // For branch admin, filter bookings to only show their branch
                if (user?.role === "admin" && user?.branchId && scheduleData) {
                  scheduleData = scheduleData.filter((booking: any) => {
                    const bookingBranch =
                      booking.branch?._id ||
                      booking.branch ||
                      booking.bookingBranch;
                    return String(bookingBranch) === String(user.branchId);
                  });
                }

                
                return scheduleData && scheduleData.length > 0 ? (
                  // expand bookings into per-service rows - each service gets its own row with its specific date
                  [...scheduleData]
                    .flatMap((b: any) => {
                      // Get per-service entries (functionDetailsList is authoritative)
                      const perServiceEntries =
                        Array.isArray(b.functionDetailsList) &&
                        b.functionDetailsList.length
                          ? b.functionDetailsList
                          : b.servicesSchedule?.length
                          ? b.servicesSchedule
                          : b.services?.length
                          ? b.services.map((svc: any) => ({
                              // fallback: use functionDetails date for services without individual dates
                              date:
                                b.functionDetails?.date ||
                                b.date ||
                                b.scheduledDate,
                              time: b.functionDetails?.time || {},
                              venue: b.functionDetails?.venue || {},
                              service:
                                svc.service || svc.serviceName || "Service",
                              serviceType: svc.serviceType || svc.type || [],
                              event: svc.event || b.event || "",
                              assignedStaff: [],
                              inventorySelection: [],
                            }))
                          : [
                              {
                                date:
                                  b.functionDetails?.date ||
                                  b.date ||
                                  b.scheduledDate,
                                time: b.functionDetails?.time || {},
                                venue: b.functionDetails?.venue || {},
                                service:
                                  b.functionDetails?.type ||
                                  b.serviceName ||
                                  "Service",
                                serviceType: [],
                                event: b.event || "",
                                assignedStaff: [],
                                inventorySelection: [],
                              },
                            ];

                      // Create one row per service entry
                      return perServiceEntries.map((serviceEntry: any) => {
                        const rawDate = serviceEntry.date;
                        const d = rawDate ? new Date(rawDate) : null;

                        // Service name for this specific entry
                        const serviceName =
                          serviceEntry.service ||
                          serviceEntry.serviceName ||
                          serviceEntry.name ||
                          serviceEntry.title ||
                          "Service";
                        const serviceType = Array.isArray(
                          serviceEntry.serviceType
                        )
                          ? serviceEntry.serviceType.join(", ")
                          : serviceEntry.serviceType || serviceEntry.type || "";
                        const displayService = serviceType
                          ? `${serviceName} (${serviceType})`
                          : serviceName;

                        // Staff for this specific service entry (include outsourced names)
                        const serviceStaffNames: string[] = [];
                        if (Array.isArray(serviceEntry.assignedStaff)) {
                          serviceEntry.assignedStaff.forEach((staffId: any) => {
                            const staff = staffStats.find(
                              (s: any) => s._id === (staffId._id || staffId)
                            );
                            if (staff) serviceStaffNames.push(staff.name);
                            else if (
                              typeof staffId === "object" &&
                              staffId.name
                            )
                              serviceStaffNames.push(staffId.name);
                            else if (typeof staffId === "string") {
                              // try to resolve name from staffStats by id string
                              const s2 = staffStats.find(
                                (s: any) => s._id === staffId
                              );
                              if (s2) serviceStaffNames.push(s2.name);
                            }
                          });
                        }
                        // include outsource staff entries (may be objects with name)
                        if (
                          Array.isArray(serviceEntry.outsourceStaff) &&
                          serviceEntry.outsourceStaff.length > 0
                        ) {
                          serviceEntry.outsourceStaff.forEach((os: any) => {
                            if (!os) return;
                            if (typeof os === "string")
                              serviceStaffNames.push(os);
                            else if (os.name)
                              serviceStaffNames.push(
                                os.name ||
                                  `${os.firstName || ""} ${
                                    os.lastName || ""
                                  }`.trim()
                              );
                            else if (os.clientId && os.name)
                              serviceStaffNames.push(os.name);
                          });
                        }

                        // Equipment names for this specific service entry (include outsourced equipment)
                        const equipmentNames: string[] = [];
                        if (Array.isArray(serviceEntry.inventorySelection)) {
                          serviceEntry.inventorySelection.forEach(
                            (inv: any) => {
                              if (!inv) return;
                              if (typeof inv === "object" && inv.name) {
                                equipmentNames.push(inv.name);
                              } else if (typeof inv === "string") {
                                const resolved = inventoryIdToName.get(inv);
                                if (resolved) equipmentNames.push(resolved);
                                else equipmentNames.push(inv);
                              }
                            }
                          );
                        }
                        // include outsourced equipment entries (may be objects with name)
                        if (
                          Array.isArray(serviceEntry.outsourceEquipment) &&
                          serviceEntry.outsourceEquipment.length > 0
                        ) {
                          serviceEntry.outsourceEquipment.forEach((oe: any) => {
                            if (!oe) return;
                            if (typeof oe === "string") equipmentNames.push(oe);
                            else if (oe.name) equipmentNames.push(oe.name);
                            else if (oe.itemName)
                              equipmentNames.push(oe.itemName);
                          });
                        }

                        return {
                          booking: b,
                          dateObj: d,
                          service: displayService,
                          serviceStaffNames,
                          equipmentNames,
                        };
                      });
                    })
                    .filter((row) => {
                      if (!row.dateObj) {
                        
                        return false;
                      }
                      // exclude bookings dated before today (past bookings) from the Schedule
                      const dOnly = new Date(
                        row.dateObj.getFullYear(),
                        row.dateObj.getMonth(),
                        row.dateObj.getDate()
                      ).getTime();
                      if (dOnly < startOfToday) {
                        
                        return false;
                      }
                      // exclude enquiry bookings from schedule display
                      if (
                        (row.booking?.status || "").toLowerCase() === "enquiry"
                      ) {
                        
                        return false;
                      }
                      
                      return true;
                    })
                    .sort((a, b) => {
                      // put today's bookings first
                      const aIsToday =
                        new Date(
                          a.dateObj!.getFullYear(),
                          a.dateObj!.getMonth(),
                          a.dateObj!.getDate()
                        ).getTime() ===
                        new Date(
                          today.getFullYear(),
                          today.getMonth(),
                          today.getDate()
                        ).getTime();
                      const bIsToday =
                        new Date(
                          b.dateObj!.getFullYear(),
                          b.dateObj!.getMonth(),
                          b.dateObj!.getDate()
                        ).getTime() ===
                        new Date(
                          today.getFullYear(),
                          today.getMonth(),
                          today.getDate()
                        ).getTime();
                      if (aIsToday !== bIsToday) return aIsToday ? -1 : 1;
                      return a.dateObj!.getTime() - b.dateObj!.getTime();
                    })
                    .map((row: any) => {
                      const isToday =
                        new Date(
                          row.dateObj.getFullYear(),
                          row.dateObj.getMonth(),
                          row.dateObj.getDate()
                        ).getTime() ===
                        new Date(
                          today.getFullYear(),
                          today.getMonth(),
                          today.getDate()
                        ).getTime();
                      return (
                        <tr
                          key={`${row.booking._id}-${row.service}`}
                          className={`${
                            isToday
                              ? "bg-gradient-to-r from-amber-50 to-yellow-50 border-l-4 border-l-amber-400 font-medium"
                              : "bg-white hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50"
                          } transition-all duration-200 border-b border-gray-200`}
                        >
                          <td className="px-5 py-4 whitespace-nowrap text-sm font-medium text-gray-900 border-r border-gray-200">
                            <div className="flex flex-col">
                              <span className="font-bold">
                                {new Date(row.dateObj).toLocaleDateString(
                                  "en-IN",
                                  { month: "short", day: "numeric" }
                                )}
                              </span>
                              <span className="text-xs text-gray-500">
                                {new Date(row.dateObj).toLocaleDateString(
                                  "en-IN",
                                  { weekday: "short" }
                                )}
                              </span>
                            </div>
                          </td>
                          <td className="px-5 py-4 whitespace-nowrap text-sm border-r border-gray-200">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-primary/10 text-primary font-semibold">
                              {row.booking.bookingNumber || row.booking._id}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-sm text-gray-900 font-medium max-w-[220px] break-words border-r border-gray-200">
                            {row.booking.client?.name || "Unknown"}
                          </td>
                          <td className="px-5 py-4 text-sm text-gray-800 min-w-[360px] border-r border-gray-200 bg-blue-50/30">
                            <div className="flex items-start gap-2">
                              <Camera className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                              <span className="leading-snug font-medium">
                                {row.service || "—"}
                              </span>
                            </div>
                          </td>
                          <td className="px-5 py-4 text-sm text-gray-700 max-w-[200px] border-r border-gray-200 bg-green-50/30">
                            {row.serviceStaffNames &&
                            row.serviceStaffNames.length > 0 ? (
                              <div className="space-y-1.5">
                                {row.serviceStaffNames.map(
                                  (name: string, i: number) => (
                                    <div
                                      key={i}
                                      className="flex items-center gap-1.5"
                                    >
                                      <div className="w-1.5 h-1.5 rounded-full bg-green-500"></div>
                                      <span className="leading-snug font-medium">
                                        {name}
                                      </span>
                                    </div>
                                  )
                                )}
                              </div>
                            ) : (
                              <div className="text-gray-400 italic flex items-center gap-1">
                                <XCircle className="w-3 h-3" />
                                Not assigned
                              </div>
                            )}
                          </td>
                          <td className="px-5 py-4 text-sm text-gray-700 max-w-[220px] border-r border-gray-200 bg-purple-50/30">
                            {row.equipmentNames &&
                            row.equipmentNames.length > 0 ? (
                              <div className="space-y-1.5">
                                {row.equipmentNames.map(
                                  (e: string, i: number) => (
                                    <div
                                      key={i}
                                      className="flex items-center gap-1.5"
                                    >
                                      <Package className="w-3 h-3 text-purple-600" />
                                      <span className="leading-snug font-medium">
                                        {e}
                                      </span>
                                    </div>
                                  )
                                )}
                              </div>
                            ) : (
                              <div className="text-gray-400 italic flex items-center gap-1">
                                <XCircle className="w-3 h-3" />
                                Not assigned
                              </div>
                            )}
                          </td>
                          <td className="px-5 py-4 whitespace-nowrap text-sm text-center">
                            <span
                              className={`inline-flex items-center px-3 py-1.5 rounded-full text-xs font-bold shadow-sm ${getStatusBadgeColor(
                                row.booking.status
                              )}`}
                            >
                              {(row.booking.status || "")
                                .replace("_", " ")
                                .toUpperCase()}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                ) : (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-6 py-4 text-center text-sm text-gray-500"
                    >
                      No bookings available
                    </td>
                  </tr>
                );
              })()}
            </tbody>
          </table>
        </div>
      </div>

      {/* Non-staff only sections */}
      {user?.role !== "staff" && (
        <>
          {/* Payments Section */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <div className="mb-6">
              <h2 className="text-lg font-semibold text-gray-900">
                Recent Payments
              </h2>
              <p className="text-sm text-gray-500 mt-1">
                Payments received (latest {payments ? payments.length : 0})
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-[1000px] w-full">
                <thead>
                  <tr className="border-b border-gray-100">
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Booking
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Client
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider min-w-[360px]">
                      Services
                    </th>
                    <th className="px-4 py-3 text-center text-xs font-medium  uppercase tracking-wider">
                      Staff
                    </th>
                    <th className="px-4 py-3 text-center text-xs font-medium  uppercase tracking-wider">
                      Inventory
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {payments && payments.length > 0 ? (
                    payments
                      .slice()
                      .sort(
                        (a: any, b: any) =>
                          new Date(b.date).getTime() -
                          new Date(a.date).getTime()
                      )
                      .map((p: any) => (
                        <tr key={p._id || `${p.date}-${p.amount}`}>
                          <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">
                            {p.date ? new Date(p.date).toDateString() : "—"}
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-700">
                            {p.client?.name || p.clientName || "Unknown"}
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-700">
                            {p.booking?.bookingNumber ||
                              p.booking ||
                              (p.bookings && p.bookings.length === 1
                                ? p.bookings[0]
                                : p.bookings
                                ? `${p.bookings.length} bookings`
                                : "—")}
                          </td>
                          <td className="px-4 py-3 text-sm text-right text-gray-900">
                            ₹{(Number(p.amount) || 0).toLocaleString()}
                          </td>
                        </tr>
                      ))
                  ) : (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-6 py-4 text-center text-sm text-gray-500"
                      >
                        No payments recorded
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default Dashboard;

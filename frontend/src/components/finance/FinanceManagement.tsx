import { useState, useEffect } from "react";
import {
  branchAPI,
  expenseAPI,
  bookingAPI,
  dailyExpensesAPI,
  inventoryAPI,
  reimbursementAPI,
  staffAPI,
  fixedExpenseAPI,
} from "../../services/api";
import {
  IndianRupee,
  TrendingUp,
  TrendingDown,
  CreditCard,
  Wallet,
  PieChart,
  Download,
  Receipt,
  Calendar,
  ArrowUpRight,
  ArrowDownRight,
  Filter,
  Users,
  DollarSign,
  FileText,
} from "lucide-react";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart as RechartsPieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import FixedExpenses from "./FixedExpenses";
import { useNotification } from "../../contexts/NotificationContext";
import StatCard from "../ui/StatCard";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

const FinanceManagement = () => {
  const [filterPeriod, setFilterPeriod] = useState("month");
  const { addNotification } = useNotification();

  const [branches, setBranches] = useState<any[]>([]);

  const [branchCache, setBranchCache] = useState<Record<string, any>>({});
  const [selectedBranch, setSelectedBranch] = useState<string>("");

  const [bookings, setBookings] = useState<any[]>([]);
  const [revenueByBranch, setRevenueByBranch] = useState<any[]>([]);
  const [expensesByBranch, setExpensesByBranch] = useState<any[]>([]);
  const [totals, setTotals] = useState({ revenue: 0, expenses: 0, net: 0 });
  const [loadingFinance, setLoadingFinance] = useState(false);
  const [monthlyData, setMonthlyData] = useState<
    Array<{ month: string; income: number; expenses: number }>
  >([]);
  const [expenseCategories, setExpenseCategories] = useState<any[]>([]);
  const [pendingInvoices, setPendingInvoices] = useState<any[]>([]);
  const [mergedTransactions, setMergedTransactions] = useState<any[]>([]);
  const [dailyByBranchState, setDailyByBranchState] = useState<
    Record<string, number>
  >({});
  const [inventoryByBranch, setInventoryByBranch] = useState<
    Record<string, number>
  >({});
  const [reimbursementsByBranch, setReimbursementsByBranch] = useState<
    Record<string, number>
  >({});
  const [showFixedExpenses, setShowFixedExpenses] = useState(false);

  // New state for salary and staff tracking
  const [salaries, setSalaries] = useState<any[]>([]);
  const [staff, setStaff] = useState<any[]>([]);
  const [fixedExpenses, setFixedExpenses] = useState<any[]>([]);

  // Enhanced filter states
  const [dateRange, setDateRange] = useState({ start: "", end: "" });
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [expenseTypeFilter, setExpenseTypeFilter] = useState<string>("all");
  const [showFilters, setShowFilters] = useState(false);

  const financialStats = {
    totalRevenue: totals.revenue || 0,
    totalExpenses: totals.expenses || 0,
    netProfit: totals.net || 0,
    pendingPayments: pendingInvoices.reduce((s, p) => s + (p.amount || 0), 0),
    monthlyGrowth: 0,
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "completed":
        return "bg-emerald-50 text-emerald-700";
      case "pending":
        return "bg-amber-50 text-amber-700";
      case "failed":
        return "bg-red-50 text-red-700";
      default:
        return "bg-gray-50 text-gray-700";
    }
  };

  useEffect(() => {
    const load = async () => {
      try {
        setLoadingFinance(true);
        const branchesRes = await branchAPI.getBranches();
        setBranches(branchesRes.data || branchesRes || []);

        const analyticsRes = await expenseAPI.getFinanceAnalytics();
        const { data } = analyticsRes;
        setRevenueByBranch(data.revenue || []);
        setExpensesByBranch(data.expenses || []);

        const totalRevenue = (data.revenue || []).reduce(
          (s: number, r: any) => s + (r.totalRevenue || 0),
          0,
        );

        const expList = await expenseAPI.getExpenses();
        let expData = expList.data || expList || [];

        try {
          const dailyList = await dailyExpensesAPI.getExpenses();
          const dailyData = dailyList.data || dailyList || [];

          const taggedDaily = (dailyData || []).map((d: any) => ({
            ...d,
            isDailyExpense: true,
          }));
          expData = [...(expData || []), ...taggedDaily];
        } catch (err) {
          console.warn("Failed to fetch daily expenses for finance view", err);
        }

        // Fetch approved reimbursements and add to expense data
        const reimbursementsByBranch: Record<string, number> = {};
        try {
          const reimbursementsRes = await reimbursementAPI.getReimbursements();
          const reimbursementsData =
            reimbursementsRes.data || reimbursementsRes || [];
          reimbursementsData.forEach((reimb: any) => {
            const branchId =
              typeof reimb.branch === "string"
                ? reimb.branch
                : reimb.branch?._id;
            if (branchId && reimb.items) {
              reimb.items.forEach((item: any) => {
                if (item.status === "approved") {
                  reimbursementsByBranch[branchId] =
                    (reimbursementsByBranch[branchId] || 0) +
                    (item.amount || 0);
                }
              });
            }
          });
          setReimbursementsByBranch(reimbursementsByBranch);
        } catch (err) {
          console.warn("Failed to fetch reimbursements for finance view", err);
        }

        // Fetch salaries data
        try {
          const salariesRes = await staffAPI.getAllSalaries();
          const salariesData = salariesRes.data || salariesRes || [];
          setSalaries(salariesData);
        } catch (err) {
          console.warn("Failed to fetch salaries", err);
        }

        // Fetch staff data
        try {
          const staffRes = await staffAPI.getStaff();
          const staffData = staffRes.data || staffRes || [];
          setStaff(staffData);
        } catch (err) {
          console.warn("Failed to fetch staff", err);
        }

        // Fetch fixed expenses
        try {
          const fixedExpRes = await fixedExpenseAPI.getFixedExpenses();
          const fixedExpData = fixedExpRes.data || fixedExpRes || [];
          setFixedExpenses(fixedExpData);
        } catch (err) {
          console.warn("Failed to fetch fixed expenses", err);
        }

        const ensureBranchCached = async (branchId: string) => {
          if (!branchId) return;
          if (branchCache[branchId]) return;
          try {
            const res = await branchAPI.getBranch(branchId);
            const b = res.data || res;
            setBranchCache((prev) => ({ ...prev, [branchId]: b }));
            setBranches((prev) =>
              prev.find((x: any) => x._id === branchId) ? prev : [...prev, b],
            );
          } catch (err) {
            console.warn("Failed to fetch branch", branchId, err);
          }
        };

        const resolveBranchName = (branch: any) => {
          if (!branch) return "";
          if (typeof branch === "string") {
            const b =
              branchCache[branch] ||
              (branches || []).find((br) => br._id === branch);
            return b?.name || branch;
          }
          if (typeof branch === "object")
            return branch.name || branch._id || "";
          return String(branch);
        };

        await Promise.all(
          (expData || []).map(async (ex: any) => {
            const bid =
              typeof ex.branch === "string" ? ex.branch : ex.branch?._id;
            if (
              bid &&
              !((branches || []).find((b) => b._id === bid) || branchCache[bid])
            ) {
              await ensureBranchCached(bid);
            }
          }),
        );
        expData = (expData || []).map((ex: any) => ({
          ...ex,
          branchName: resolveBranchName(ex.branch),
        }));

        const bookingsRes = await bookingAPI.getBookings();
        const bookingsData = bookingsRes.data || bookingsRes || [];
        setBookings(bookingsData);

        const now = new Date();
        const months = [];
        for (let i = 5; i >= 0; i--) {
          const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
          months.push({
            date: d,
            label: d.toLocaleString("default", { month: "short" }),
          });
        }
        const md = months.map((m) => {
          const income = bookingsData.reduce((sum: number, b: any) => {
            // Only count income for bookings that are completed
            if (b.status !== "completed") return sum;
            const bd = b.functionDetails?.date
              ? new Date(b.functionDetails.date)
              : new Date(b.createdAt || b.pricing?.createdAt);
            return bd.getFullYear() === m.date.getFullYear() &&
              bd.getMonth() === m.date.getMonth()
              ? sum + (b.pricing?.totalAmount || 0)
              : sum;
          }, 0);
          const exp = expData.reduce((sum: number, ex: any) => {
            const ed = ex.expenseDate
              ? new Date(ex.expenseDate)
              : new Date(ex.createdAt);
            return ed.getFullYear() === m.date.getFullYear() &&
              ed.getMonth() === m.date.getMonth()
              ? sum + (ex.amount || 0)
              : sum;
          }, 0);
          return { month: m.label, income, expenses: exp };
        });
        setMonthlyData(md);

        const catMap: Record<string, number> = {};
        expData
          .filter((ex: any) => !ex.isDailyExpense)
          .forEach((ex: any) => {
            const c = ex.category || ex.purpose || "other";
            catMap[c] = (catMap[c] || 0) + (ex.amount || 0);
          });

        const dailyByBranch: Record<string, number> = {};
        expData
          .filter((ex: any) => ex.isDailyExpense)
          .forEach((ex: any) => {
            const bid =
              typeof ex.branch === "string" ? ex.branch : ex.branch?._id;
            if (!bid) return;
            dailyByBranch[bid] = (dailyByBranch[bid] || 0) + (ex.amount || 0);
          });
        setDailyByBranchState(dailyByBranch);
        const totalExp =
          Object.values(catMap).reduce((s: number, v: any) => s + v, 0) || 1;
        const cats = Object.keys(catMap).map((k) => ({
          category: k,
          amount: catMap[k],
          percentage: Math.round((catMap[k] / totalExp) * 100),
        }));
        setExpenseCategories(cats);

        const pending = bookingsData
          .filter(
            (b: any) =>
              (b.pricing?.remainingAmount || 0) > 0 ||
              (b.paymentStatus && b.paymentStatus !== "completed"),
          )
          .map((b: any) => ({
            id: b._id,
            client: b.client?.name || "",
            amount:
              b.pricing?.remainingAmount ||
              b.pricing?.totalAmount - b.pricing?.advanceAmount ||
              0,
            dueDate: b.functionDetails?.date,
          }));
        setPendingInvoices(pending);

        const txs = [
          ...expData.map((ex: any) => ({
            _id: ex._id,
            type: "expense",
            title: ex.title || ex.purpose || ex.category,
            amount: ex.amount,
            date: ex.expenseDate || ex.createdAt,
            status: ex.status,
            vendor: ex.vendor,
            branchName: ex.branchName,
          })),
          ...bookingsData.map((b: any) => ({
            _id: b._id,
            type: "income",
            title: b.serviceNeeded || b.bookingNumber,
            amount: b.pricing?.totalAmount || 0,
            date: b.functionDetails?.date || b.createdAt,
            status: b.status,
            client: b.client?.name,
          })),
        ].sort(
          (a: any, b: any) =>
            new Date(b.date).getTime() - new Date(a.date).getTime(),
        );
        setMergedTransactions(txs);

        // Fetch inventory once and compute totals per-branch and overall inventory value
        let inventoryValue = 0;
        const invByBranch: Record<string, number> = {};
        try {
          const invRes = await inventoryAPI.getInventory();
          let invData = invRes?.data || invRes || [];
          if (invData?.docs) invData = invData.docs;
          if (!Array.isArray(invData)) invData = [];
          (invData || []).forEach((it: any) => {
            const price =
              Number(it.purchasePrice ?? it.price ?? it.sellingPrice ?? 0) || 0;
            const qty = Number(it.quantity ?? 1) || 0;
            const val = price * qty;
            inventoryValue += val;
            const bid = it.branch?._id || it.branch || "unassigned";
            invByBranch[bid] = (invByBranch[bid] || 0) + val;
          });
        } catch (err) {
          console.warn(
            "Failed to fetch inventory for finance calculation",
            err,
          );
        }
        setInventoryByBranch(invByBranch);

        const computedTotalExpenses = (expData || []).reduce(
          (s: number, ex: any) => s + (ex.amount || 0),
          0,
        );
        const totalReimbursements = Object.values(
          reimbursementsByBranch,
        ).reduce((sum: number, val: number) => sum + val, 0);
        setTotals({
          revenue: totalRevenue,
          expenses:
            computedTotalExpenses + inventoryValue + totalReimbursements,
          net:
            totalRevenue -
            (computedTotalExpenses + inventoryValue + totalReimbursements),
        });
      } catch (err) {
        console.error(err);
        addNotification({
          type: "error",
          title: "Error",
          message: "Failed to load finance data",
        });
      } finally {
        setLoadingFinance(false);
      }
    };
    load();
  }, []);

  const onBranchChange = async (branchId: string) => {
    setSelectedBranch(branchId);
    try {
      setLoadingFinance(true);
      const params = branchId ? { branch: branchId } : {};
      const analyticsRes = await expenseAPI.getFinanceAnalytics(params);
      const { data } = analyticsRes;
      setRevenueByBranch(data.revenue || []);
      setExpensesByBranch(data.expenses || []);
      const totalRevenue = (data.revenue || []).reduce(
        (s: number, r: any) => s + (r.totalRevenue || 0),
        0,
      );
      const expList = await expenseAPI.getExpenses(params);
      let expData = expList.data || expList || [];

      try {
        const dailyList = await dailyExpensesAPI.getExpenses(params);
        const dailyData = dailyList.data || dailyList || [];
        const taggedDaily = (dailyData || []).map((d: any) => ({
          ...d,
          isDailyExpense: true,
        }));
        expData = [...(expData || []), ...taggedDaily];
      } catch (err) {
        console.warn(
          "Failed to fetch daily expenses for filtered finance view",
          err,
        );
      }

      // Fetch approved reimbursements for the selected branch
      const reimbursementsByBranchFiltered: Record<string, number> = {};
      try {
        const reimbursementsRes =
          await reimbursementAPI.getReimbursements(params);
        const reimbursementsData =
          reimbursementsRes.data || reimbursementsRes || [];
        reimbursementsData.forEach((reimb: any) => {
          const branchId =
            typeof reimb.branch === "string" ? reimb.branch : reimb.branch?._id;
          if (branchId && reimb.items) {
            reimb.items.forEach((item: any) => {
              if (item.status === "approved") {
                reimbursementsByBranchFiltered[branchId] =
                  (reimbursementsByBranchFiltered[branchId] || 0) +
                  (item.amount || 0);
              }
            });
          }
        });
        setReimbursementsByBranch(reimbursementsByBranchFiltered);
      } catch (err) {
        console.warn(
          "Failed to fetch reimbursements for filtered finance view",
          err,
        );
      }

      const resolveBranchName = (branch: any) => {
        if (!branch) return "";
        if (typeof branch === "string") {
          const b = (branches || []).find((br) => br._id === branch);
          return b?.name || branch;
        }
        if (typeof branch === "object") return branch.name || branch._id || "";
        return String(branch);
      };
      expData = (expData || []).map((ex: any) => ({
        ...ex,
        branchName: resolveBranchName(ex.branch),
      }));

      const bookingsRes = await bookingAPI.getBookings(params);
      const bookingsData = bookingsRes.data || bookingsRes || [];
      setBookings(bookingsData);

      const now = new Date();
      const months = [];
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        months.push({
          date: d,
          label: d.toLocaleString("default", { month: "short" }),
        });
      }
      const md = months.map((m) => {
        const income = bookingsData.reduce((sum: number, b: any) => {
          // Only include completed bookings in income calculation
          if (b.status !== "completed") return sum;
          const bd = b.functionDetails?.date
            ? new Date(b.functionDetails.date)
            : new Date(b.createdAt || b.pricing?.createdAt);
          return bd.getFullYear() === m.date.getFullYear() &&
            bd.getMonth() === m.date.getMonth()
            ? sum + (b.pricing?.totalAmount || 0)
            : sum;
        }, 0);
        const exp = expData.reduce((sum: number, ex: any) => {
          const ed = ex.expenseDate
            ? new Date(ex.expenseDate)
            : new Date(ex.createdAt);
          return ed.getFullYear() === m.date.getFullYear() &&
            ed.getMonth() === m.date.getMonth()
            ? sum + (ex.amount || 0)
            : sum;
        }, 0);
        return { month: m.label, income, expenses: exp };
      });
      setMonthlyData(md);

      const catMap: Record<string, number> = {};
      expData.forEach((ex: any) => {
        const c = ex.category || ex.purpose || "other";
        catMap[c] = (catMap[c] || 0) + (ex.amount || 0);
      });
      const totalExp =
        Object.values(catMap).reduce((s: number, v: any) => s + v, 0) || 1;
      const cats = Object.keys(catMap).map((k) => ({
        category: k,
        amount: catMap[k],
        percentage: Math.round((catMap[k] / totalExp) * 100),
      }));
      setExpenseCategories(cats);

      const pending = bookingsData
        .filter(
          (b: any) =>
            (b.pricing?.remainingAmount || 0) > 0 ||
            (b.paymentStatus && b.paymentStatus !== "completed"),
        )
        .map((b: any) => ({
          id: b._id,
          client: b.client?.name || "",
          amount:
            b.pricing?.remainingAmount ||
            b.pricing?.totalAmount - b.pricing?.advanceAmount ||
            0,
          dueDate: b.functionDetails?.date,
        }));
      setPendingInvoices(pending);

      const txs = [
        ...expData.map((ex: any) => ({
          _id: ex._id,
          type: "expense",
          title: ex.title || ex.purpose || ex.category,
          amount: ex.amount,
          date: ex.expenseDate || ex.createdAt,
          status: ex.status,
          vendor: ex.vendor,
          branchName: ex.branchName,
        })),
        ...bookingsData.map((b: any) => ({
          _id: b._id,
          type: "income",
          title: b.serviceNeeded || b.bookingNumber,
          amount: b.pricing?.totalAmount || 0,
          date: b.functionDetails?.date || b.createdAt,
          status: b.status,
          client: b.client?.name,
        })),
      ].sort(
        (a: any, b: any) =>
          new Date(b.date).getTime() - new Date(a.date).getTime(),
      );
      setMergedTransactions(txs);
      const computedTotalExpenses = (expData || []).reduce(
        (s: number, ex: any) => s + (ex.amount || 0),
        0,
      );
      const totalReimbursementsFiltered = Object.values(
        reimbursementsByBranchFiltered,
      ).reduce((sum: number, val: number) => sum + val, 0);
      setTotals({
        revenue: totalRevenue,
        expenses: computedTotalExpenses + totalReimbursementsFiltered,
        net:
          totalRevenue - (computedTotalExpenses + totalReimbursementsFiltered),
      });
    } catch (err) {
      addNotification({
        type: "error",
        title: "Error",
        message: "Failed to filter by branch",
      });
    } finally {
      setLoadingFinance(false);
    }
  };

  const handleGenerateReport = () => {
    try {
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.getWidth();

      // Header
      doc.setFontSize(20);
      doc.setTextColor(44, 89, 157); // Primary color
      doc.text("Financial Report", pageWidth / 2, 20, { align: "center" });

      doc.setFontSize(10);
      doc.setTextColor(100);
      doc.text(
        `Generated on: ${new Date().toLocaleDateString()}`,
        pageWidth / 2,
        28,
        { align: "center" },
      );
      doc.text(
        `Period: ${filterPeriod.charAt(0).toUpperCase() + filterPeriod.slice(1)}`,
        pageWidth / 2,
        34,
        { align: "center" },
      );

      let yPos = 45;

      // Summary Section
      doc.setFontSize(14);
      doc.setTextColor(0);
      doc.text("Financial Summary", 14, yPos);
      yPos += 8;

      const summaryData = [
        ["Total Revenue", `₹${totals.revenue.toLocaleString()}`],
        ["Total Expenses", `₹${totals.expenses.toLocaleString()}`],
        ["Net Profit/Loss", `₹${totals.net.toLocaleString()}`],
        [
          "Profit Margin",
          `${totals.revenue > 0 ? ((totals.net / totals.revenue) * 100).toFixed(2) : 0}%`,
        ],
        [
          "Pending Payments",
          `₹${financialStats.pendingPayments.toLocaleString()}`,
        ],
        ["Total Bookings", bookings.length.toString()],
      ];

      autoTable(doc, {
        startY: yPos,
        head: [["Metric", "Value"]],
        body: summaryData,
        theme: "grid",
        headStyles: { fillColor: [44, 89, 157] },
        margin: { left: 14, right: 14 },
      });

      yPos = (doc as any).lastAutoTable.finalY + 10;

      // Expense Breakdown
      if (yPos > 250) {
        doc.addPage();
        yPos = 20;
      }

      doc.setFontSize(14);
      doc.text("Expense Breakdown by Category", 14, yPos);
      yPos += 8;

      const expenseData = expenseCategories.map((cat) => [
        cat.category.charAt(0).toUpperCase() + cat.category.slice(1),
        `₹${cat.amount.toLocaleString()}`,
        `${cat.percentage}%`,
      ]);

      autoTable(doc, {
        startY: yPos,
        head: [["Category", "Amount", "Percentage"]],
        body: expenseData,
        theme: "striped",
        headStyles: { fillColor: [248, 129, 37] },
        margin: { left: 14, right: 14 },
      });

      yPos = (doc as any).lastAutoTable.finalY + 10;

      // Salary Expenses
      if (salaries.length > 0) {
        if (yPos > 230) {
          doc.addPage();
          yPos = 20;
        }

        doc.setFontSize(14);
        doc.text("Salary Expenses", 14, yPos);
        yPos += 8;

        const totalSalaries = salaries.reduce(
          (sum, sal) => sum + (sal.netSalary || 0),
          0,
        );
        const paidSalaries = salaries
          .filter((s) => s.paymentStatus === "paid")
          .reduce((sum, sal) => sum + (sal.netSalary || 0), 0);
        const pendingSalaries = totalSalaries - paidSalaries;

        const salaryData = [
          ["Total Salary Expenses", `₹${totalSalaries.toLocaleString()}`],
          ["Paid Salaries", `₹${paidSalaries.toLocaleString()}`],
          ["Pending Salaries", `₹${pendingSalaries.toLocaleString()}`],
          ["Number of Staff", staff.length.toString()],
        ];

        autoTable(doc, {
          startY: yPos,
          head: [["Description", "Amount"]],
          body: salaryData,
          theme: "grid",
          headStyles: { fillColor: [91, 132, 196] },
          margin: { left: 14, right: 14 },
        });

        yPos = (doc as any).lastAutoTable.finalY + 10;
      }

      // Fixed Expenses
      if (fixedExpenses.length > 0) {
        if (yPos > 230) {
          doc.addPage();
          yPos = 20;
        }

        doc.setFontSize(14);
        doc.text("Fixed Expenses", 14, yPos);
        yPos += 8;

        const totalFixed = fixedExpenses.reduce(
          (sum, exp) => sum + (exp.amount || 0),
          0,
        );
        const activeFixed = fixedExpenses
          .filter((e) => e.isActive)
          .reduce((sum, exp) => sum + (exp.amount || 0), 0);

        const fixedData = [
          ["Total Fixed Expenses", `₹${totalFixed.toLocaleString()}`],
          ["Active Fixed Expenses", `₹${activeFixed.toLocaleString()}`],
          ["Number of Fixed Items", fixedExpenses.length.toString()],
        ];

        autoTable(doc, {
          startY: yPos,
          head: [["Description", "Amount"]],
          body: fixedData,
          theme: "grid",
          headStyles: { fillColor: [25, 58, 111] },
          margin: { left: 14, right: 14 },
        });

        yPos = (doc as any).lastAutoTable.finalY + 10;
      }

      // Branch Performance
      if (branchPerformanceData.length > 0) {
        doc.addPage();
        yPos = 20;

        doc.setFontSize(14);
        doc.text("Branch-wise Performance", 14, yPos);
        yPos += 8;

        const branchData = branchPerformanceData.map((branch) => [
          branch.name,
          `₹${branch.revenue.toLocaleString()}`,
          `₹${branch.expenses.toLocaleString()}`,
          `₹${branch.profit.toLocaleString()}`,
          branch.revenue > 0
            ? `${((branch.profit / branch.revenue) * 100).toFixed(1)}%`
            : "0%",
        ]);

        autoTable(doc, {
          startY: yPos,
          head: [["Branch", "Revenue", "Expenses", "Profit", "Margin"]],
          body: branchData,
          theme: "striped",
          headStyles: { fillColor: [44, 89, 157] },
          margin: { left: 14, right: 14 },
        });
      }

      // Save PDF
      doc.save(
        `Financial_Report_${new Date().toISOString().split("T")[0]}.pdf`,
      );

      addNotification({
        type: "success",
        title: "Report Generated",
        message:
          "Financial report has been generated and downloaded successfully",
      });
    } catch (error) {
      console.error("Error generating report:", error);
      addNotification({
        type: "error",
        title: "Error",
        message: "Failed to generate financial report",
      });
    }
  };

  // Ensure maxAmount is at least 1 to avoid division by zero and NaN widths
  // Removed as it's no longer used with Recharts

  const branchKeysSet = new Set<string>();
  (revenueByBranch || []).forEach((r: any) => {
    const id = r._id || r.branch;
    if (id) branchKeysSet.add(id);
  });
  (expensesByBranch || []).forEach((e: any) => {
    const id = e._id || e.branch;
    if (id) branchKeysSet.add(id);
  });
  Object.keys(dailyByBranchState || {}).forEach((k) => {
    if (k) branchKeysSet.add(k);
  });
  (branches || []).forEach((b: any) => {
    if (b._id) branchKeysSet.add(b._id);
  });
  const branchKeys = Array.from(branchKeysSet);

  // Prepare data for charts
  const COLORS = [
    "#2C599D",
    "#5B84C4",
    "#F98125",
    "#FB9B50",
    "#193A6F",
    "#1E224D",
  ];

  // Filter data based on selected period with actual date filtering
  const getFilteredData = () => {
    const now = new Date();

    switch (filterPeriod) {
      case "week": {
        // Last 7 days
        const weekData: Array<{
          month: string;
          income: number;
          expenses: number;
        }> = [];
        for (let i = 6; i >= 0; i--) {
          const date = new Date(now);
          date.setDate(date.getDate() - i);
          const dateStr = date.toDateString();

          const dayIncome = mergedTransactions
            .filter(
              (tx: any) =>
                tx.type === "income" &&
                new Date(tx.date).toDateString() === dateStr,
            )
            .reduce((sum: number, tx: any) => sum + (tx.amount || 0), 0);

          const dayExpenses = mergedTransactions
            .filter(
              (tx: any) =>
                tx.type === "expense" &&
                new Date(tx.date).toDateString() === dateStr,
            )
            .reduce((sum: number, tx: any) => sum + (tx.amount || 0), 0);

          weekData.push({
            month: date.toLocaleDateString("en-US", {
              weekday: "short",
              day: "numeric",
            }),
            income: dayIncome,
            expenses: dayExpenses,
          });
        }
        return weekData;
      }

      case "month": {
        // Current month - show weekly breakdown or just the current month
        const currentMonth = now.getMonth();
        const currentYear = now.getFullYear();
        const currentMonthData = monthlyData.filter((d) => {
          const monthNames = [
            "Jan",
            "Feb",
            "Mar",
            "Apr",
            "May",
            "Jun",
            "Jul",
            "Aug",
            "Sep",
            "Oct",
            "Nov",
            "Dec",
          ];
          const monthIndex = monthNames.indexOf(d.month);
          // Check if this month's data matches current month
          const dataDate = new Date(currentYear, monthIndex, 1);
          return (
            dataDate.getMonth() === currentMonth &&
            dataDate.getFullYear() === currentYear
          );
        });

        // If no data for current month, calculate it from transactions
        if (currentMonthData.length === 0) {
          const monthStart = new Date(currentYear, currentMonth, 1);
          const monthEnd = new Date(currentYear, currentMonth + 1, 0);

          const monthIncome = mergedTransactions
            .filter((tx: any) => {
              const txDate = new Date(tx.date);
              return (
                tx.type === "income" &&
                txDate >= monthStart &&
                txDate <= monthEnd
              );
            })
            .reduce((sum: number, tx: any) => sum + (tx.amount || 0), 0);

          const monthExpenses = mergedTransactions
            .filter((tx: any) => {
              const txDate = new Date(tx.date);
              return (
                tx.type === "expense" &&
                txDate >= monthStart &&
                txDate <= monthEnd
              );
            })
            .reduce((sum: number, tx: any) => sum + (tx.amount || 0), 0);

          return [
            {
              month: [
                "Jan",
                "Feb",
                "Mar",
                "Apr",
                "May",
                "Jun",
                "Jul",
                "Aug",
                "Sep",
                "Oct",
                "Nov",
                "Dec",
              ][currentMonth],
              income: monthIncome,
              expenses: monthExpenses,
            },
          ];
        }

        return currentMonthData;
      }

      case "quarter":
        // Last 3 months
        return monthlyData.slice(-3);

      case "year":
        // Last 12 months
        return monthlyData.slice(-12);

      default:
        // Default 6 months
        return monthlyData.slice(-6);
    }
  };

  const filteredMonthlyData = getFilteredData();

  // Expense categories data for pie chart
  const expensePieData = expenseCategories.map((cat, idx) => ({
    name: cat.category,
    value: cat.amount,
    percentage: cat.percentage,
    color: COLORS[idx % COLORS.length],
  }));

  // Income vs Expense pie data
  const incomeExpensePieData = [
    { name: "Revenue", value: totals.revenue, color: "#5B84C4" },
    { name: "Expenses", value: totals.expenses, color: "#fb923c" },
  ];

  // Branch performance data for bar chart
  const branchPerformanceData = branchKeys.map((key: any) => {
    const rb =
      (revenueByBranch || []).find((r: any) => (r._id || r.branch) === key) ||
      {};
    const expObj =
      (expensesByBranch || []).find((e: any) => (e._id || e.branch) === key) ||
      {};
    const expVal = expObj ? expObj.totalExpenses || expObj.expenses || 0 : 0;
    const dailyVal = dailyByBranchState[key] || 0;
    const inventoryValForBranch = inventoryByBranch[key] || 0;
    const reimbursementVal = reimbursementsByBranch[key] || 0;
    const totalExpForBranch =
      expVal + dailyVal + inventoryValForBranch + reimbursementVal;
    const revenue = rb.totalRevenue || rb.revenue || 0;
    const profit = revenue - totalExpForBranch;

    return {
      name:
        branches.find((b) => b._id === key)?.name ||
        rb.name ||
        (key ? key.substring(0, 8) : "Unknown"),
      revenue,
      expenses: totalExpForBranch,
      profit,
    };
  });

  return (
    <div className="space-y-6 page-animate">
      {/* Header */}
      <div className="bg-gradient-to-r from-primary-dark to-primary p-6 rounded-xl shadow-sm">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center space-y-4 sm:space-y-0">
          <div>
            <h1 className="text-3xl font-bold text-black">Finance Dashboard</h1>
            <p className="text-primary-lightest mt-1">
              Comprehensive financial overview and analytics
            </p>
          </div>
          <div className="flex space-x-3">
            <select
              value={selectedBranch}
              onChange={(e) => onBranchChange(e.target.value)}
              className="px-4 py-2 border border-white/20 bg-white/10 text-white rounded-lg backdrop-blur-sm focus:ring-2 focus:ring-white/50"
            >
              <option value="" className="text-gray-900">
                All Branches
              </option>
              {branches.map((b) => (
                <option key={b._id} value={b._id} className="text-gray-900">
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
            <button
              onClick={handleGenerateReport}
              className="bg-white text-primary px-4 py-2 rounded-lg hover:bg-gray-50 transition-all font-medium shadow-sm hover:shadow-md flex items-center"
            >
              <Download className="w-4 h-4 mr-2" />
              Export Report
            </button>
          </div>
        </div>
      </div>

      {/* Advanced Filters */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-2">
            <Filter className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-semibold text-gray-900">Filters</h2>
          </div>
          <button
            onClick={() => setShowFilters(!showFilters)}
            className="text-primary hover:text-primary-dark font-medium text-sm"
          >
            {showFilters ? "Hide Filters" : "Show Filters"}
          </button>
        </div>

        {showFilters && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Start Date
              </label>
              <input
                type="date"
                value={dateRange.start}
                onChange={(e) =>
                  setDateRange({ ...dateRange, start: e.target.value })
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                End Date
              </label>
              <input
                type="date"
                value={dateRange.end}
                onChange={(e) =>
                  setDateRange({ ...dateRange, end: e.target.value })
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Category
              </label>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
              >
                <option value="">All Categories</option>
                {expenseCategories.map((cat) => (
                  <option key={cat.category} value={cat.category}>
                    {cat.category.charAt(0).toUpperCase() +
                      cat.category.slice(1)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Expense Type
              </label>
              <select
                value={expenseTypeFilter}
                onChange={(e) => setExpenseTypeFilter(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
              >
                <option value="all">All Types</option>
                <option value="regular">Regular Expenses</option>
                <option value="daily">Daily Expenses</option>
                <option value="salary">Salary</option>
                <option value="fixed">Fixed Expenses</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Revenue"
          value={`₹${financialStats.totalRevenue.toLocaleString()}`}
          icon={TrendingUp}
          iconColor="text-white"
          color="bg-primary"
          change="Income"
          changeType="increase"
        />

        <StatCard
          title="Total Expenses"
          value={`₹${financialStats.totalExpenses.toLocaleString()}`}
          icon={TrendingDown}
          iconColor="text-white"
          color="bg-secondary"
          change="Outgoing"
          changeType="decrease"
        />

        <StatCard
          title="Net Profit"
          value={`₹${financialStats.netProfit.toLocaleString()}`}
          icon={IndianRupee}
          iconColor="text-white"
          color="bg-primary"
          change={`Margin: ${
            totals.revenue > 0
              ? ((totals.net / totals.revenue) * 100).toFixed(1)
              : 0
          }%`}
          changeType="neutral"
        />

        <StatCard
          title="Pending Payments"
          value={`₹${financialStats.pendingPayments.toLocaleString()}`}
          icon={Wallet}
          iconColor="text-white"
          color="bg-secondary"
          change={`${pendingInvoices.length} invoices`}
          changeType="neutral"
        />

        <StatCard
          title="Total Bookings"
          value={bookings.length}
          icon={Calendar}
          iconColor="text-white"
          color="bg-primary"
          change={`Completed: ${
            bookings.filter((b) => b.status === "completed").length
          }`}
          changeType="increase"
        />

        <StatCard
          title="Salary Expenses"
          value={`₹${salaries.reduce((sum, s) => sum + (s.netSalary || 0), 0).toLocaleString()}`}
          icon={Users}
          iconColor="text-white"
          color="bg-secondary"
          change={`${staff.length} staff members`}
          changeType="neutral"
        />

        <StatCard
          title="Fixed Expenses"
          value={`₹${fixedExpenses
            .filter((e) => e.isActive)
            .reduce((sum, e) => sum + (e.amount || 0), 0)
            .toLocaleString()}`}
          icon={FileText}
          iconColor="text-white"
          color="bg-primary"
          change={`${fixedExpenses.filter((e) => e.isActive).length} active items`}
          changeType="neutral"
        />

        <StatCard
          title="Daily Expenses"
          value={`₹${Object.values(dailyByBranchState)
            .reduce((sum, val) => sum + val, 0)
            .toLocaleString()}`}
          icon={DollarSign}
          iconColor="text-white"
          color="bg-secondary"
          change="Operational costs"
          changeType="neutral"
        />
      </div>

      {showFixedExpenses && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl p-6 max-w-6xl w-full max-h-[90vh] overflow-y-auto">
            <FixedExpenses onClose={() => setShowFixedExpenses(false)} />
          </div>
        </div>
      )}

      {loadingFinance && (
        <div className="bg-white rounded-xl p-12 text-center shadow-sm">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading financial data...</p>
        </div>
      )}

      {!loadingFinance && (
        <>
          {/* Financial Trends Chart */}
          <div className="grid grid-cols-2 gap-5">
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h2 className="text-xl font-semibold text-gray-900">
                    Revenue & Expense Trends
                  </h2>
                  <p className="text-sm text-gray-500 mt-1">
                    {filterPeriod === "week"
                      ? "This week"
                      : filterPeriod === "month"
                        ? "This month"
                        : filterPeriod === "quarter"
                          ? "Last 3 months"
                          : filterPeriod === "year"
                            ? "Last 12 months"
                            : "6-month"}{" "}
                    financial performance overview
                  </p>
                </div>
                <select
                  value={filterPeriod}
                  onChange={(e) => setFilterPeriod(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                >
                  <option value="week">This Week</option>
                  <option value="month">This Month</option>
                  <option value="quarter">This Quarter</option>
                  <option value="year">This Year</option>
                </select>
              </div>
              <ResponsiveContainer width="100%" height={350}>
                <AreaChart data={filteredMonthlyData}>
                  <defs>
                    <linearGradient
                      id="colorIncome"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="5%" stopColor="#5B84C4" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#5B84C4" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient
                      id="colorExpense"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="5%" stopColor="#F98125" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#F98125" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis
                    dataKey="month"
                    stroke="#6b7280"
                    style={{ fontSize: "12px" }}
                  />
                  <YAxis stroke="#6b7280" style={{ fontSize: "12px" }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "white",
                      border: "1px solid #e5e7eb",
                      borderRadius: "8px",
                      boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.1)",
                    }}
                    formatter={(value: any) => `₹${value.toLocaleString()}`}
                  />
                  <Legend
                    wrapperStyle={{ paddingTop: "20px" }}
                    iconType="circle"
                  />
                  <Area
                    type="monotone"
                    dataKey="income"
                    stroke="#5B84C4"
                    strokeWidth={3}
                    fillOpacity={1}
                    fill="url(#colorIncome)"
                    name="Revenue"
                  />
                  <Area
                    type="monotone"
                    dataKey="expenses"
                    stroke="#F98125"
                    strokeWidth={3}
                    fillOpacity={1}
                    fill="url(#colorExpense)"
                    name="Expenses"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-6">
                Branch Performance
              </h2>
              <ResponsiveContainer width="100%" height={350}>
                <BarChart data={branchPerformanceData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis
                    dataKey="name"
                    stroke="#6b7280"
                    style={{ fontSize: "11px" }}
                    angle={-45}
                    textAnchor="end"
                    height={80}
                  />
                  <YAxis stroke="#6b7280" style={{ fontSize: "12px" }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "white",
                      border: "1px solid #e5e7eb",
                      borderRadius: "8px",
                      boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.1)",
                    }}
                    formatter={(value: any) => `₹${value.toLocaleString()}`}
                  />
                  <Legend iconType="circle" />
                  <Bar
                    dataKey="revenue"
                    fill="#5B84C4"
                    radius={[8, 8, 0, 0]}
                    name="Revenue"
                  />
                  <Bar
                    dataKey="expenses"
                    fill="#fb923c"
                    radius={[8, 8, 0, 0]}
                    name="Expenses"
                  />
                  <Bar
                    dataKey="profit"
                    fill="#2C599D"
                    radius={[8, 8, 0, 0]}
                    name="Profit"
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Branch Performance & Expense Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Branch Performance Bar Chart */}

            {/* Expense Categories Pie Chart */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-6">
                Expense Distribution
              </h2>
              {expensePieData.length > 0 ? (
                <ResponsiveContainer width="100%" height={350}>
                  <RechartsPieChart>
                    <Pie
                      data={expensePieData}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ name, percentage }) => `${name} ${percentage}%`}
                      outerRadius={120}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {expensePieData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "white",
                        border: "1px solid #e5e7eb",
                        borderRadius: "8px",
                        boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.1)",
                      }}
                      formatter={(value: any) => `₹${value.toLocaleString()}`}
                    />
                    <Legend
                      verticalAlign="bottom"
                      height={36}
                      iconType="circle"
                    />
                  </RechartsPieChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-[350px] text-gray-400">
                  <div className="text-center">
                    <PieChart className="w-16 h-16 mx-auto mb-4 opacity-30" />
                    <p>No expense data available</p>
                  </div>
                </div>
              )}
            </div>
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-6">
                Income vs Expense
              </h2>
              <ResponsiveContainer width="100%" height={300}>
                <RechartsPieChart>
                  <Pie
                    data={incomeExpensePieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={100}
                    fill="#8884d8"
                    paddingAngle={5}
                    dataKey="value"
                    label={({ name, value }) =>
                      `${name}: ₹${(value / 1000).toFixed(0)}k`
                    }
                  >
                    {incomeExpensePieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "white",
                      border: "1px solid #e5e7eb",
                      borderRadius: "8px",
                      boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.1)",
                    }}
                    formatter={(value: any) => `₹${value.toLocaleString()}`}
                  />
                </RechartsPieChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Income vs Expense Overview */}
          <div>
            {/* Branch Statistics Detail */}
            <div className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-gray-100 p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-6">
                Detailed Branch Statistics
              </h2>
              <div className="space-y-3 max-h-[300px] overflow-y-auto">
                {branchKeys.map((key: any) => {
                  const rb =
                    (revenueByBranch || []).find(
                      (r: any) => (r._id || r.branch) === key,
                    ) || {};
                  const expObj =
                    (expensesByBranch || []).find(
                      (e: any) => (e._id || e.branch) === key,
                    ) || {};
                  const expVal = expObj
                    ? expObj.totalExpenses || expObj.expenses || 0
                    : 0;
                  const dailyVal = dailyByBranchState[key] || 0;
                  const inventoryValForBranch = inventoryByBranch[key] || 0;
                  const reimbursementVal = reimbursementsByBranch[key] || 0;
                  const totalExpForBranch =
                    expVal +
                    dailyVal +
                    inventoryValForBranch +
                    reimbursementVal;
                  const revenue = rb.totalRevenue || rb.revenue || 0;
                  const profit = revenue - totalExpForBranch;
                  const profitMargin =
                    revenue > 0 ? ((profit / revenue) * 100).toFixed(1) : 0;

                  return (
                    <div
                      key={key}
                      className="p-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
                    >
                      <div className="flex justify-between items-start mb-2">
                        <h3 className="font-semibold text-gray-900">
                          {branches.find((b) => b._id === key)?.name ||
                            rb.name ||
                            key}
                        </h3>
                        <span
                          className={`px-2 py-1 rounded text-xs font-medium ${
                            profit >= 0
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-red-100 text-red-700"
                          }`}
                        >
                          {profit >= 0 ? "+" : ""}
                          {profitMargin}% margin
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-3 text-sm">
                        <div>
                          <p className="text-gray-500 text-xs">Revenue</p>
                          <p className="font-semibold text-emerald-600">
                            ₹{revenue.toLocaleString()}
                          </p>
                        </div>
                        <div>
                          <p className="text-gray-500 text-xs">Expenses</p>
                          <p className="font-semibold text-red-600">
                            ₹{totalExpForBranch.toLocaleString()}
                          </p>
                        </div>
                        <div>
                          <p className="text-gray-500 text-xs">Profit</p>
                          <p
                            className={`font-semibold ${
                              profit >= 0 ? "text-primary" : "text-red-600"
                            }`}
                          >
                            ₹{profit.toLocaleString()}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Recent Transactions */}
          <div className="grid grid-cols-3 gap-5">
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-6">
                Recent Transactions
              </h2>
              <div className="space-y-3 max-h-[400px] overflow-y-auto">
                {mergedTransactions.length === 0 ? (
                  <div className="text-center py-12 text-gray-400">
                    <Receipt className="w-16 h-16 mx-auto mb-4 opacity-30" />
                    <p>No transactions found</p>
                  </div>
                ) : (
                  mergedTransactions.slice(0, 15).map((tx) => (
                    <div
                      key={tx._id}
                      className="flex items-center justify-between p-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
                    >
                      <div className="flex items-center space-x-4">
                        <div
                          className={`p-2 rounded-lg ${
                            tx.type === "income" ? "bg-emerald-50" : "bg-red-50"
                          }`}
                        >
                          {tx.type === "income" ? (
                            <ArrowUpRight className="w-5 h-5 text-emerald-600" />
                          ) : (
                            <ArrowDownRight className="w-5 h-5 text-red-600" />
                          )}
                        </div>
                        <div>
                          <p className="font-medium text-gray-900">
                            {tx.title}
                          </p>
                          <p className="text-sm text-gray-500">
                            {tx.client || tx.vendor || tx.branchName || "N/A"}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p
                          className={`font-bold ${
                            tx.type === "income"
                              ? "text-emerald-600"
                              : "text-red-600"
                          }`}
                        >
                          {tx.type === "income" ? "+" : "-"}₹
                          {tx.amount.toLocaleString()}
                        </p>
                        <div className="flex items-center space-x-2">
                          <p className="text-sm text-gray-500">
                            {new Date(tx.date).toLocaleDateString()}
                          </p>
                          <span
                            className={`px-2 py-0.5 rounded text-xs font-medium ${getStatusColor(
                              tx.status,
                            )}`}
                          >
                            {tx.status}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Pending Invoices */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-semibold text-gray-900">
                  Pending Invoices
                </h2>
              </div>
              <div className="space-y-3 max-h-[400px] overflow-y-auto">
                {pendingInvoices.length === 0 ? (
                  <div className="text-center py-12 text-gray-400">
                    <CreditCard className="w-16 h-16 mx-auto mb-4 opacity-30" />
                    <p>No pending invoices</p>
                  </div>
                ) : (
                  pendingInvoices.map((invoice) => (
                    <div
                      key={invoice.id}
                      className="flex items-center justify-between p-4 bg-amber-50 rounded-lg border border-amber-200"
                    >
                      <div className="flex items-center space-x-4">
                        <div className="bg-amber-100 p-2 rounded-lg">
                          <CreditCard className="w-5 h-5 text-amber-600" />
                        </div>
                        <div>
                          <p className="font-medium text-gray-900">
                            {invoice.client}
                          </p>
                          <p className="text-sm text-gray-500">
                            Due:{" "}
                            {invoice.dueDate
                              ? new Date(invoice.dueDate).toLocaleDateString()
                              : "N/A"}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-bold text-amber-600">
                          ₹{invoice.amount.toLocaleString()}
                        </p>
                        <span className="text-xs text-amber-600 font-medium">
                          Pending
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-6">
                Expense Category Breakdown
              </h2>
              <div className="space-y-4">
                {expenseCategories.length === 0 ? (
                  <div className="text-center py-12 text-gray-400">
                    <PieChart className="w-16 h-16 mx-auto mb-4 opacity-30" />
                    <p>No expense categories available</p>
                  </div>
                ) : (
                  expenseCategories.map((category, idx) => (
                    <div key={category.category} className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="font-medium text-gray-700 capitalize">
                          {category.category}
                        </span>
                        <div className="flex items-center space-x-3">
                          <span className="text-gray-600">
                            ₹{category.amount.toLocaleString()}
                          </span>
                          <span className="font-semibold text-primary">
                            {category.percentage}%
                          </span>
                        </div>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2.5">
                        <div
                          className="h-2.5 rounded-full transition-all duration-500"
                          style={{
                            width: `${category.percentage}%`,
                            backgroundColor: COLORS[idx % COLORS.length],
                          }}
                        ></div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Salary Breakdown Section */}
          {salaries.length > 0 && (
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 mt-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center space-x-2">
                  <Users className="w-5 h-5 text-primary" />
                  <h2 className="text-xl font-semibold text-gray-900">
                    Salary Breakdown (वेतन विवरण)
                  </h2>
                </div>
                <div className="text-right">
                  <p className="text-sm text-gray-500">Total Staff</p>
                  <p className="text-2xl font-bold text-primary">
                    {staff.length}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                <div className="bg-blue-50 p-4 rounded-lg">
                  <p className="text-sm text-gray-600 mb-1">
                    Total Salary (कुल वेतन)
                  </p>
                  <p className="text-2xl font-bold text-blue-600">
                    ₹
                    {salaries
                      .reduce((sum, s) => sum + (s.netSalary || 0), 0)
                      .toLocaleString()}
                  </p>
                </div>
                <div className="bg-green-50 p-4 rounded-lg">
                  <p className="text-sm text-gray-600 mb-1">
                    Paid (भुगतान किया गया)
                  </p>
                  <p className="text-2xl font-bold text-green-600">
                    ₹
                    {salaries
                      .filter((s) => s.paymentStatus === "paid")
                      .reduce((sum, s) => sum + (s.netSalary || 0), 0)
                      .toLocaleString()}
                  </p>
                </div>
                <div className="bg-amber-50 p-4 rounded-lg">
                  <p className="text-sm text-gray-600 mb-1">Pending (लंबित)</p>
                  <p className="text-2xl font-bold text-amber-600">
                    ₹
                    {salaries
                      .filter((s) => s.paymentStatus !== "paid")
                      .reduce((sum, s) => sum + (s.netSalary || 0), 0)
                      .toLocaleString()}
                  </p>
                </div>
              </div>

              <div className="space-y-3 max-h-[400px] overflow-y-auto">
                {salaries.slice(0, 10).map((salary: any) => {
                  const staffMember = staff.find(
                    (s: any) =>
                      s._id === salary.staff || s._id === salary.staff?._id,
                  );
                  return (
                    <div
                      key={salary._id}
                      className="flex items-center justify-between p-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
                    >
                      <div className="flex items-center space-x-4">
                        <div className="bg-primary/10 p-3 rounded-lg">
                          <Users className="w-5 h-5 text-primary" />
                        </div>
                        <div>
                          <p className="font-medium text-gray-900">
                            {staffMember?.name ||
                              salary.staff?.name ||
                              "Unknown Staff"}
                          </p>
                          <p className="text-sm text-gray-500">
                            {salary.period || `${salary.month}/${salary.year}`}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-bold text-gray-900">
                          ₹{(salary.netSalary || 0).toLocaleString()}
                        </p>
                        <span
                          className={`px-2 py-1 rounded text-xs font-medium ${
                            salary.paymentStatus === "paid"
                              ? "bg-green-100 text-green-700"
                              : salary.paymentStatus === "partial"
                                ? "bg-amber-100 text-amber-700"
                                : "bg-red-100 text-red-700"
                          }`}
                        >
                          {salary.paymentStatus || "pending"}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Fixed Expenses Section */}
          {fixedExpenses.length > 0 && (
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 mt-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center space-x-2">
                  <FileText className="w-5 h-5 text-primary" />
                  <h2 className="text-xl font-semibold text-gray-900">
                    Fixed Expenses
                  </h2>
                </div>
                <button
                  onClick={() => setShowFixedExpenses(true)}
                  className="text-primary hover:text-primary-dark font-medium text-sm"
                >
                  View All Details
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                <div className="bg-purple-50 p-4 rounded-lg">
                  <p className="text-sm text-gray-600 mb-1">Total Fixed</p>
                  <p className="text-2xl font-bold text-purple-600">
                    ₹
                    {fixedExpenses
                      .reduce((sum, e) => sum + (e.amount || 0), 0)
                      .toLocaleString()}
                  </p>
                </div>
                <div className="bg-green-50 p-4 rounded-lg">
                  <p className="text-sm text-gray-600 mb-1">Active</p>
                  <p className="text-2xl font-bold text-green-600">
                    ₹
                    {fixedExpenses
                      .filter((e) => e.isActive)
                      .reduce((sum, e) => sum + (e.amount || 0), 0)
                      .toLocaleString()}
                  </p>
                </div>
                <div className="bg-gray-50 p-4 rounded-lg">
                  <p className="text-sm text-gray-600 mb-1">Items</p>
                  <p className="text-2xl font-bold text-gray-700">
                    {fixedExpenses.filter((e) => e.isActive).length} /{" "}
                    {fixedExpenses.length}
                  </p>
                </div>
              </div>

              <div className="space-y-3 max-h-[400px] overflow-y-auto">
                {fixedExpenses
                  .filter((e) => e.isActive)
                  .slice(0, 10)
                  .map((expense: any) => (
                    <div
                      key={expense._id}
                      className="flex items-center justify-between p-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
                    >
                      <div className="flex items-center space-x-4">
                        <div className="bg-purple-100 p-3 rounded-lg">
                          <FileText className="w-5 h-5 text-purple-600" />
                        </div>
                        <div>
                          <p className="font-medium text-gray-900">
                            {expense.title}
                          </p>
                          <p className="text-sm text-gray-500 capitalize">
                            {expense.recurrence} • {expense.source}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-bold text-gray-900">
                          ₹{(expense.amount || 0).toLocaleString()}
                        </p>
                        <p className="text-xs text-gray-500">
                          {expense.recurrence === "monthly"
                            ? "per month"
                            : expense.recurrence}
                        </p>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* Expense Analysis */}

          {/* Quick Actions */}
        </>
      )}
    </div>
  );
};

export default FinanceManagement;

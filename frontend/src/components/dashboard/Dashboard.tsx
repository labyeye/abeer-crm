import { useState, useEffect, useMemo, useRef } from "react";
import ClientName from "./ClientName";
import { useClientPhotos } from "../../hooks/useClientPhotos";
import CrewNames from "./CrewNames";
import { useEmptyTableColumns } from "./useEmptyTableColumns";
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
  Ticket,
  User,
  Camera as CameraIcon,
  Phone,
  CalendarDays,
  MapPin,
  Map as MapIcon,
  Timer,
  Zap,
} from "lucide-react";
import {
  BarChart,
  Bar,
  AreaChart,
  Area,
  LineChart,
  Line,
  Legend,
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
import DashboardMetricCard from "../ui/DashboardMetricCard";
import AnimatedNumber from "../ui/AnimatedNumber";

import { SearchableSelect } from "../common/SearchableSelect";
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
  avatarUrl?: string;
}

// Single definition of revenue, shared by the Monthly Revenue card and both
// charts: booking value by creation date, excluding enquiries and cancellations.
const isRevenueBooking = (b: any) => {
  const s = String(b.status || "").toLowerCase();
  return s !== "enquiry" && s !== "cancelled";
};

// Revenue vs Expense vs Profit — last 6 months, fetched independently so the
// monthly buckets are complete (the dashboard cards only load the current month).
const ProfitChart = ({ bookings }: { bookings: BookingStat[] }) => {
  const [data, setData] = useState<
    Array<{
      month: string;
      revenue: number;
      expense: number;
      profit: number;
      fixed: number;
    }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const arr = (r: any) => {
      const d = r?.data ?? r ?? [];
      return Array.isArray(d) ? d : (d.data ?? []);
    };
    (async () => {
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth() - 5, 1);
      const end = new Date(
        now.getFullYear(),
        now.getMonth() + 1,
        0,
        23,
        59,
        59,
      );
      const keyOf = (d: Date) => d.getFullYear() * 12 + d.getMonth();
      const buckets = Array.from({ length: 6 }, (_, i) => {
        const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
        return {
          key: keyOf(d),
          month: d.toLocaleString(undefined, { month: "short" }),
          revenue: 0,
          expense: 0,
          fixed: 0,
        };
      });
      const add = (
        date: any,
        field: "revenue" | "expense" | "fixed",
        amount: any,
      ) => {
        if (!date) return;
        const d = new Date(date);
        if (isNaN(d.getTime())) return;
        const b = buckets.find((x) => x.key === keyOf(d));
        if (b) b[field] += Number(amount) || 0;
      };
      const load = async (fn: () => Promise<any>) => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          const result = await Promise.race([
            fn(),
            new Promise((_, reject) => {
              timer = setTimeout(
                () => reject(new Error("Chart loading timed out")),
                20000,
              );
            }),
          ]);
          return arr(result);
        } finally {
          if (timer) clearTimeout(timer);
        }
      };
      const range = {
        startDate: start.toISOString(),
        endDate: end.toISOString(),
      };
      const [expenses, daily, fixed, reimbs, loans, salaries] =
        await Promise.all([
          load(() => expenseAPI.getExpenses(range)),
          load(() => dailyExpensesAPI.getExpenses({ ...range, limit: 5000 })),
          load(() => dedupedGet("fixed-1000", () => fixedExpenseAPI.getFixedExpenses({ limit: 1000 }))),
          load(() => dedupedGet("reimbursements", () => reimbursementAPI.getReimbursements())),
          load(() => dedupedGet("loans-200", () => loanAPI.listLoans({ limit: 200 }))),
          load(() => dedupedGet("salaries-2000", () => staffAPI.getAllSalaries({ limit: 2000 }))),
        ]);

      bookings
        .filter(isRevenueBooking)
        .forEach((bk: any) =>
          add(bk.createdAt, "revenue", bk.pricing?.totalAmount),
        );
      expenses
        .filter(
          (e: any) =>
            ["approved", "paid"].includes(String(e.status)) &&
            e.subCategory !== "Reimbursement" &&
            e.category !== "salary",
        )
        .forEach((e: any) =>
          add(e.expenseDate || e.createdAt, "expense", e.amount),
        );
      daily.forEach((d: any) => add(d.date, "expense", d.amount));
      fixed.forEach((f: any) =>
        (f.payments || [])
          .filter((x: any) => x.paid)
          .forEach((x: any) => {
            add(x.paidAt || x.month, "expense", x.amount);
            add(x.paidAt || x.month, "fixed", x.amount);
          }),
      );
      reimbs.forEach((r: any) =>
        (r.items || [])
          .filter((i: any) => i.status === "approved")
          .forEach((i: any) => add(i.date, "expense", i.amount)),
      );
      loans.forEach((l: any) =>
        (l.repayments || []).forEach((r: any) =>
          add(r.date, "expense", r.amount),
        ),
      );
      salaries
        .filter((s: any) => s.paymentStatus !== "pending")
        .forEach((s: any) =>
          add(
            s.paymentDate || new Date(s.year, (s.month || 1) - 1, 1),
            "expense",
            s.netSalary,
          ),
        );

      if (!cancelled) {
        setData(
          buckets.map((b) => ({
            month: b.month,
            revenue: Math.round(b.revenue),
            expense: Math.round(b.expense),
            profit: Math.round(b.revenue - b.expense),
            fixed: Math.round(b.fixed),
          })),
        );
        setLoading(false);
      }
    })().catch(() => {
      if (!cancelled) {
        setFailed(true);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [attempt, bookings]);

  const money = (v: number) => `₹${Number(v).toLocaleString("en-IN")}`;

  return (
    <div className="bg-white rounded-2xl p-6 shadow-md border border-gray-100 h-[290px] flex flex-col mt-5">
      <div className="mb-4">
        <h3 className="text-lg font-semibold text-gray-800">
          Revenue, Expense &amp; Profit
        </h3>
        <p className="text-sm text-gray-500 mt-0.5">Last 6 months</p>
      </div>
      <div className="flex-1 min-h-0">
        {loading ? (
          <div
            className="crm-loading h-full"
            role="status"
            aria-label="Loading chart"
          >
            <div className="crm-skeleton-chart" />
          </div>
        ) : failed ? (
          <div className="crm-chart-error" role="status">
            <span>Unable to load chart data.</span>
            <button
              onClick={() => {
                setFailed(false);
                setLoading(true);
                setAttempt((n) => n + 1);
              }}
            >
              Retry
            </button>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={data}
              margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#e5e7eb"
                vertical={false}
              />
              <XAxis
                dataKey="month"
                tick={{ fill: "#6b7280", fontSize: 12 }}
                tickLine={false}
                axisLine={{ stroke: "#e5e7eb" }}
              />
              <YAxis
                tick={{ fill: "#6b7280", fontSize: 12 }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`}
              />
              <Tooltip
                content={({ active, payload, label }: any) => {
                  if (!active || !payload?.length) return null;
                  const row = payload[0].payload;
                  return (
                    <div className="bg-white px-4 py-3 rounded-lg shadow-lg border border-gray-200 text-sm">
                      <p className="font-semibold text-gray-800 mb-1">
                        {label}
                      </p>
                      <p style={{ color: "#F98125" }}>
                        Revenue: {money(row.revenue)}
                      </p>
                      <p style={{ color: "#000" }}>
                        Expense: {money(row.expense)}
                      </p>
                      <p className="text-gray-500 pl-3">
                        incl. Fixed paid: {money(row.fixed)}
                      </p>
                      <p style={{ color: "#2563EB" }}>
                        Profit: {money(row.profit)}
                      </p>
                    </div>
                  );
                }}
              />
              <Legend />
              <Line
                type="monotone"
                dataKey="revenue"
                name="Revenue"
                stroke="#F98125"
                strokeWidth={3}
                dot={{ r: 3 }}
                isAnimationActive={true}
                animationDuration={1500}
                animationBegin={0}
                animationEasing="ease-out"
              />
              <Line
                type="monotone"
                dataKey="expense"
                name="Expense"
                stroke="#000000"
                strokeWidth={3}
                dot={{ r: 3 }}
                isAnimationActive={true}
                animationDuration={1500}
                animationBegin={250}
                animationEasing="ease-out"
              />
              <Line
                type="monotone"
                dataKey="profit"
                name="Profit"
                stroke="#2563EB"
                strokeWidth={3}
                dot={{ r: 3 }}
                isAnimationActive={true}
                animationDuration={1500}
                animationBegin={500}
                animationEasing="ease-out"
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
};

// The month a booking belongs to is when the work happens. Many bookings are
// entered months later, so the entry date would put them in the wrong month.
const bookingWorkDate = (booking: BookingStat): Date | null => {
  const b = booking as any;
  const list = b.functionDetailsList?.length
    ? b.functionDetailsList
    : [b.functionDetails];
  const times = list
    .map((f: any) => new Date(f?.date || f?.startDate || "").getTime())
    .filter((t: number) => !Number.isNaN(t));
  if (times.length) return new Date(Math.min(...times));
  const created = new Date(booking.createdAt || "");
  return Number.isNaN(created.getTime()) ? null : created;
};

const MonthlyBookingChart = ({
  bookings,
  distribution,
}: {
  bookings: BookingStat[];
  distribution?: boolean;
}) => {
  const data = useMemo(() => {
    const now = new Date();
    const months = Array.from({ length: 6 }, (_, i) => {
      const date = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
      return {
        key: date.getFullYear() * 12 + date.getMonth(),
        month: date.toLocaleDateString(undefined, {
          month: "short",
          year: "2-digit",
        }),
        total: 0,
        confirmed: 0,
        completed: 0,
        cancelled: 0,
        other: 0,
      };
    });
    bookings.forEach((booking) => {
      if (!distribution && !isRevenueBooking(booking)) return;
      const date = bookingWorkDate(booking);
      if (!date) return;
      const month = months.find(
        (m) => m.key === date.getFullYear() * 12 + date.getMonth(),
      );
      if (!month) return;
      month.total++;
      const status = String(booking.status || "").toLowerCase();
      if (
        status === "confirmed" ||
        status === "completed" ||
        status === "cancelled"
      )
        month[status]++;
      else month.other++;
    });
    return months;
  }, [bookings, distribution]);

  return (
    <div className="crm-booking-chart bg-white rounded-2xl p-6 shadow-md border border-gray-100 flex flex-col mt-5">
      <h3 className="text-lg font-semibold text-gray-800">
        {distribution ? "Booking Status" : "Monthly Bookings"}
      </h3>
      <p className="text-sm text-gray-500 mt-0.5 mb-4">
        {distribution
          ? "Status of bookings by event month"
          : "By event date · Last 6 months"}
      </p>
      <div className="flex-1 min-h-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 12, right: 4, left: -22, bottom: 0 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="#d4e5df"
              vertical={false}
            />
            <XAxis
              dataKey="month"
              tick={{ fontSize: 11, fill: "#52716f" }}
              tickLine={false}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fontSize: 11, fill: "#52716f" }}
              tickLine={false}
            />
            <Tooltip cursor={{ fill: "rgba(22, 139, 135, 0.08)" }} />
            {distribution ? (
              <>
                <Bar
                  dataKey="confirmed"
                  name="Confirmed"
                  stackId="status"
                  fill="#168b87"
                  isAnimationActive={true}
                  animationDuration={1400}
                  animationBegin={0}
                  animationEasing="ease-out"
                />
                <Bar
                  dataKey="completed"
                  name="Completed"
                  stackId="status"
                  fill="#80b9a7"
                  isAnimationActive={true}
                  animationDuration={1400}
                  animationBegin={180}
                  animationEasing="ease-out"
                />
                <Bar
                  dataKey="cancelled"
                  name="Cancelled"
                  stackId="status"
                  fill="#d78978"
                  isAnimationActive={true}
                  animationDuration={1400}
                  animationBegin={360}
                  animationEasing="ease-out"
                />
                <Bar
                  dataKey="other"
                  name="Other"
                  stackId="status"
                  fill="#668e83"
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={true}
                  animationDuration={1400}
                  animationBegin={540}
                  animationEasing="ease-out"
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </>
            ) : (
              <Bar
                dataKey="total"
                name="Bookings"
                fill="#168b87"
                radius={[6, 6, 0, 0]}
                isAnimationActive={true}
                animationDuration={1400}
                animationEasing="ease-out"
              />
            )}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

// Compare two consecutive 30-day windows using the same dated records.
const rollingMetric = <T,>(
  rows: T[],
  dateOf: (row: T) => unknown,
  amountOf: (row: T) => number,
) => {
  const end = Date.now();
  const day = 86400000;
  const start = end - 30 * day;
  let current = 0;
  let previous = 0;
  const bars = Array<number>(10).fill(0);
  rows.forEach((row) => {
    const raw = dateOf(row);
    if (!raw) return;
    const time = new Date(String(raw)).getTime();
    const amount = amountOf(row);
    if (!Number.isFinite(time) || !Number.isFinite(amount)) return;
    if (time >= start && time <= end) {
      current += amount;
      bars[Math.min(9, Math.floor((time - start) / (3 * day)))] += amount;
    } else if (time >= start - 30 * day && time < start) previous += amount;
  });
  return {
    current,
    percent: previous ? ((current - previous) / previous) * 100 : null,
    bars,
  };
};

// In-flight request deduplication map so parallel Dashboard effects never fire
// identical API queries twice.
const inFlightRequests = new Map<string, Promise<any>>();
function dedupedGet<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  const existing = inFlightRequests.get(key);
  if (existing) return existing as Promise<T>;
  const promise = fetcher().finally(() => {
    inFlightRequests.delete(key);
  });
  inFlightRequests.set(key, promise);
  return promise;
}

const BookingActivityCards = ({ bookings }: { bookings: BookingStat[] }) => {
  const cards = useMemo(() => {
    const end = Date.now();
    const day = 86400000;
    const start = end - 30 * day;
    const previousStart = start - 30 * day;
    const bucketSize = 3 * day;

    const acc = [
      { title: "Bookings", icon: Calendar, current: 0, previous: 0, bars: Array<number>(10).fill(0) },
      { title: "Confirmed", icon: CheckCircle, current: 0, previous: 0, bars: Array<number>(10).fill(0) },
      { title: "Completed", icon: CheckCircle, current: 0, previous: 0, bars: Array<number>(10).fill(0) },
      { title: "Booking value", icon: IndianRupee, current: 0, previous: 0, bars: Array<number>(10).fill(0) },
    ];

    // Single O(N) pass: parse timestamp once and update all 4 metric buckets together
    for (let i = 0; i < bookings.length; i++) {
      const booking = bookings[i];
      const time = new Date(booking.createdAt).getTime();
      if (!Number.isFinite(time)) continue;

      const isCurr = time >= start && time <= end;
      const isPrev = !isCurr && time >= previousStart && time < start;
      if (!isCurr && !isPrev) continue;

      const status = String(booking.status).toLowerCase();
      const confirmedVal = status === "confirmed" ? 1 : 0;
      const completedVal = status === "completed" ? 1 : 0;
      const revenueVal = isRevenueBooking(booking)
        ? Number(booking.pricing?.totalAmount) || 0
        : 0;
      const vals = [1, confirmedVal, completedVal, revenueVal];

      if (isCurr) {
        const bucketIdx = Math.min(9, Math.floor((time - start) / bucketSize));
        for (let m = 0; m < 4; m++) {
          acc[m].current += vals[m];
          acc[m].bars[bucketIdx] += vals[m];
        }
      } else {
        for (let m = 0; m < 4; m++) {
          acc[m].previous += vals[m];
        }
      }
    }

    return acc;
  }, [bookings]);

  return (
    <div className="crm-activity-cards grid grid-cols-2 xl:grid-cols-4 gap-3">
      {cards.map(({ title, icon: Icon, current, previous, bars }) => {
        const percent = previous
          ? ((current - previous) / previous) * 100
          : null;
        return (
          <DashboardMetricCard
            key={title}
            title={title}
            icon={Icon}
            value={`${title === "Booking value" ? "₹" : ""}${Math.round(current).toLocaleString("en-IN")}`}
            percent={percent}
            bars={bars}
          />
        );
      })}
    </div>
  );
};

// Professional clients hired as crew: { name: photo }.
const outsourcePhotos = (service: any, photos: Record<string, string>) =>
  Object.fromEntries(
    (Array.isArray(service?.outsourceStaff) ? service.outsourceStaff : [])
      .map((os: any) => [os?.name, photos[os?.personId?._id || os?.personId]])
      .filter(([name, photo]: string[]) => name && photo),
  );

const Dashboard = () => {
  const clientPhotos = useClientPhotos();
  const { user } = useAuth();
  const dashboardRef = useRef<HTMLDivElement>(null);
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
    paidTotal: number;
    unpaidTotal: number;
  }>({ paidTotal: 0, unpaidTotal: 0 });
  const [loanMonthlyDueTotal, setLoanMonthlyDueTotal] = useState<number>(0);
  const [loanRepaymentsThisMonth, setLoanRepaymentsThisMonth] =
    useState<number>(0);
  const [salaryThisMonth, setSalaryThisMonth] = useState<number>(0);
  const [myAttendanceHistory, setMyAttendanceHistory] = useState<any[]>([]);
  const [myAssignedBookingsCount, setMyAssignedBookingsCount] =
    useState<number>(0);
  const [myAssignedBookings, setMyAssignedBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [topPerformers, setTopPerformers] = useState<any[]>([]);
  const [revenueBookings, setRevenueBookings] = useState<any[]>([]);
  const [bookingActivityReady, setBookingActivityReady] = useState(false);
  const [bookingActivityFailed, setBookingActivityFailed] = useState(false);
  const [comparisonPayments, setComparisonPayments] = useState<any[] | null>(
    null,
  );
  const [comparisonPaymentsReady, setComparisonPaymentsReady] =
    useState(false);
  const [comparisonCosts, setComparisonCosts] = useState<{
    expenses: any[];
    fixed: any[];
  } | null>(null);
  const [comparisonCostsReady, setComparisonCostsReady] = useState(false);
  const [revenueTrend, setRevenueTrend] = useState<
    Array<{ month: string; value: number }>
  >([]);
  const [timePeriod, setTimePeriod] = useState<"7d" | "30d" | "6m">("6m");

  const today = new Date();
  const startOfToday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  ).getTime();

  const hasRole = (role: string) =>
    user?.role === role ||
    (Array.isArray(user?.additionalRoles) &&
      user?.additionalRoles.includes(role));

  const hasAnyRole = (roles: string[]) => roles.some((r) => hasRole(r));

  useEffect(() => {
    fetchDashboardStats();
  }, []);

  useEffect(() => {
    const handler = () => {
      try {
        console.debug(
          "[Dashboard] booking:updated event received, refreshing stats",
        );
      } catch (err) {}
      fetchDashboardStats();
    };
    window.addEventListener("booking:updated", handler as EventListener);
    const loanHandler = () => {
      try {
        console.debug(
          "[Dashboard] loan:updated/loan:repay event received, refreshing stats",
        );
      } catch (err) {}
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

  useEffect(() => {
    if (!bookingStats || !staffStats) return;

    const assignCounts: Record<string, number> = {};
    const staffEarnings: Record<string, number> = {};
    const staffPaidTaskCount: Record<string, number> = {};

    const staffRateMap: Record<string, number> = {};
    (staffStats || []).forEach((st: any) => {
      const rate =
        Number(
          st.taskRate ||
            st.rate ||
            st.perTaskRate ||
            st.per_task_rate ||
            st.salary ||
            0,
        ) || 0;
      if (st._id) staffRateMap[String(st._id)] = rate;
    });

    bookingStats.forEach((b: any) => {
      if (Array.isArray(b.assignedStaff)) {
        b.assignedStaff.forEach((s: any) => {
          assignCounts[String(s)] = (assignCounts[String(s)] || 0) + 1;
        });
      }

      const perServiceEntries =
        Array.isArray(b.functionDetailsList) && b.functionDetailsList.length
          ? b.functionDetailsList
          : b.servicesSchedule?.length
            ? b.servicesSchedule
            : b.services?.length
              ? b.services
              : b.items?.length
                ? b.items
                : [];

      perServiceEntries.forEach((svc: any) => {
        const svcAssigned = svc.assignedStaff || svc.staffAssignment || [];
        if (Array.isArray(svcAssigned) && svcAssigned.length > 0) {
          svcAssigned.forEach((s: any) => {
            assignCounts[String(s)] = (assignCounts[String(s)] || 0) + 1;
          });
        }

        const qty = Number(svc.quantity || svc.qty || svc.count || 1) || 1;
        const amount =
          Number(
            svc.amount ||
              svc.totalAmount ||
              svc.rate ||
              svc.price ||
              svc.taskRate ||
              0,
          ) || 0;

        const isCompleted = !!(
          svc.status === "completed" ||
          svc.completed === true ||
          svc.isCompleted === true
        );
        const isPaid = !!(
          svc.paid === true ||
          svc.isPaid === true ||
          svc.paymentStatus === "paid"
        );
        const considerPaidTask = isPaid || isCompleted || amount > 0;

        if (Array.isArray(svcAssigned) && svcAssigned.length > 0) {
          svcAssigned.forEach((s: any) => {
            const id = String(s._id || s);
            const staffRate = staffRateMap[id] || 0;
            if (staffRate > 0) {
              staffEarnings[id] = (staffEarnings[id] || 0) + staffRate * qty;
            } else if (amount > 0) {
              const share = (amount * qty) / svcAssigned.length;
              staffEarnings[id] = (staffEarnings[id] || 0) + share;
            }
            if (considerPaidTask) {
              staffPaidTaskCount[id] = (staffPaidTaskCount[id] || 0) + qty;
            }
          });
        } else if (
          Array.isArray(b.assignedStaff) &&
          b.assignedStaff.length > 0
        ) {
          b.assignedStaff.forEach((s: any) => {
            const id = String(s._id || s);
            const staffRate = staffRateMap[id] || 0;
            if (staffRate > 0) {
              staffEarnings[id] = (staffEarnings[id] || 0) + staffRate * qty;
            } else if (amount > 0) {
              const share = (amount * qty) / b.assignedStaff.length;
              staffEarnings[id] = (staffEarnings[id] || 0) + share;
            }
            if (considerPaidTask) {
              staffPaidTaskCount[id] = (staffPaidTaskCount[id] || 0) + qty;
            }
          });
        }
      });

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

    const performers = staffStats
      .map((s: any) => ({
        ...s,
        assignedCount: assignCounts[s._id] || 0,
        paidTaskCount: staffPaidTaskCount[s._id] || 0,
        earned: Math.round(staffEarnings[s._id] || 0),
      }))
      .sort((a: any, b: any) => b.assignedCount - a.assignedCount)
      .slice(0, 6);
    setTopPerformers(performers);

    const now = new Date();
    let dataPoints: Array<{ month: string; value: number }> = [];
    const revenueItems = revenueBookings.filter(isRevenueBooking);

    if (timePeriod === "7d") {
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
      revenueItems.forEach((bk: any) => {
        const date = new Date(bk.createdAt);
        const daysAgo = Math.floor(
          (now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24),
        );
        if (daysAgo >= 0 && daysAgo < 7) {
          const idx = 6 - daysAgo;
          if (idx >= 0 && idx < dataPoints.length) {
            dataPoints[idx].value += Number(bk.pricing?.totalAmount || 0);
          }
        }
      });
    } else if (timePeriod === "30d") {
      for (let i = 3; i >= 0; i--) {
        const weekStart = new Date(now);
        weekStart.setDate(weekStart.getDate() - (i + 1) * 7);
        dataPoints.push({
          month: `Week ${4 - i}`,
          value: 0,
        });
      }
      revenueItems.forEach((bk: any) => {
        const date = new Date(bk.createdAt);
        const daysAgo = Math.floor(
          (now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24),
        );
        if (daysAgo >= 0 && daysAgo < 30) {
          const weekIdx = 3 - Math.floor(daysAgo / 7);
          if (weekIdx >= 0 && weekIdx < dataPoints.length) {
            dataPoints[weekIdx].value += Number(bk.pricing?.totalAmount || 0);
          }
        }
      });
    } else {
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const label = d.toLocaleString(undefined, { month: "short" });
        dataPoints.push({ month: label, value: 0 });
      }
      revenueItems.forEach((bk: any) => {
        const date = new Date(bk.createdAt);
        const idx = dataPoints.findIndex((m) => {
          const mDate = new Date(
            now.getFullYear(),
            now.getMonth() - (5 - dataPoints.indexOf(m)),
            1,
          );
          return (
            mDate.getMonth() === date.getMonth() &&
            mDate.getFullYear() === date.getFullYear()
          );
        });
        if (idx >= 0)
          dataPoints[idx].value += Number(bk.pricing?.totalAmount || 0);
      });
    }

    setRevenueTrend(dataPoints);
  }, [bookingStats, staffStats, revenueBookings, timePeriod]);

  // Load every page before calculating comparisons so both periods use the
  // same complete dataset. The booking endpoint sorts by event date.
  useEffect(() => {
    if (!hasAnyRole(["chairman", "company_admin", "branch_head"])) return;
    let cancelled = false;
    setBookingActivityReady(false);
    setBookingActivityFailed(false);
    const loadBookings = async () => {
      const limit = 1000;
      const firstResponse: any = await bookingAPI.getBookings({
        limit,
        page: 1,
      });
      if (cancelled) return;
      const firstRows = Array.isArray(firstResponse?.data)
        ? firstResponse.data
        : [];
      const total =
        typeof firstResponse?.total === "number"
          ? firstResponse.total
          : firstRows.length;

      let all: BookingStat[] = [...firstRows];
      if (firstRows.length === limit && total > limit) {
        const totalPages = Math.ceil(total / limit);
        const remainingPages = Array.from(
          { length: totalPages - 1 },
          (_, i) => i + 2,
        );
        const restResponses = await Promise.all(
          remainingPages.map((page) =>
            bookingAPI.getBookings({ limit, page }),
          ),
        );
        if (cancelled) return;
        for (const res of restResponses) {
          const rows = Array.isArray((res as any)?.data)
            ? (res as any).data
            : [];
          all = all.concat(rows);
        }
      }
      if (!cancelled) {
        setRevenueBookings(all);
        setBookingActivityReady(true);
      }
    };
    loadBookings().catch((error: unknown) => {
      if (!cancelled) {
        setBookingActivityReady(false);
        setBookingActivityFailed(true);
        console.debug("[Dashboard] Booking comparison unavailable", error);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.role, user?.additionalRoles]);

  useEffect(() => {
    if (!hasAnyRole(["chairman", "company_admin", "branch_head"])) return;
    let cancelled = false;
    setComparisonPayments(null);
    setComparisonPaymentsReady(false);
    const end = new Date();
    const start = new Date(end.getTime() - 60 * 86400000);
    paymentAPI
      .getPayments({
        startDate: start.toISOString(),
        endDate: end.toISOString(),
        limit: 100000,
      })
      .then((response: any) => {
        const rows = response?.data ?? response;
        if (!cancelled && Array.isArray(rows) && rows.length < 100000)
          setComparisonPayments(rows);
      })
      .catch(() => {
        /* Comparison remains unavailable. */
      })
      .finally(() => {
        if (!cancelled) setComparisonPaymentsReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.role, user?.additionalRoles]);

  useEffect(() => {
    if (!hasAnyRole(["chairman", "company_admin", "branch_head"])) return;
    let cancelled = false;
    setComparisonCosts(null);
    setComparisonCostsReady(false);
    const end = new Date();
    const start = new Date(end.getTime() - 60 * 86400000);
    const range = {
      startDate: start.toISOString(),
      endDate: end.toISOString(),
    };
    const rows = (response: any) => {
      const data = response?.data ?? response;
      if (!Array.isArray(data)) throw new Error("Incomplete comparison data");
      return data;
    };
    Promise.all([
      expenseAPI.getExpenses(range),
      dailyExpensesAPI.getExpenses({ ...range, limit: 5000 }),
      dedupedGet("fixed-1000", () => fixedExpenseAPI.getFixedExpenses({ limit: 1000 })),
      dedupedGet("reimbursements", () => reimbursementAPI.getReimbursements()),
      dedupedGet("loans-200", () => loanAPI.listLoans({ limit: 200 })),
      dedupedGet("salaries-2000", () => staffAPI.getAllSalaries({ limit: 2000 })),
    ])
      .then((responses) => {
        const [expenses, daily, fixed, reimbursements, loans, salaries] =
          responses.map(rows);
        if (
          daily.length >= 5000 ||
          fixed.length >= 1000 ||
          loans.length >= 200 ||
          salaries.length >= 2000
        )
          return;
        const fixedPayments = fixed.flatMap((f) =>
          (f.payments || [])
            .filter((p: any) => p.paid)
            .map((p: any) => ({ date: p.paidAt || p.month, amount: p.amount })),
        );
        const loanPayments = loans.flatMap((l) => l.repayments || []);
        const costs = [
          ...expenses
            .filter(
              (e) =>
                ["approved", "paid"].includes(String(e.status)) &&
                e.subCategory !== "Reimbursement" &&
                e.category !== "salary",
            )
            .map((e) => ({
              date: e.expenseDate || e.createdAt,
              amount: e.amount,
            })),
          ...daily,
          ...fixedPayments,
          ...reimbursements.flatMap((r) =>
            (r.items || []).filter((i: any) => i.status === "approved"),
          ),
          ...loanPayments,
          ...salaries
            .filter((s) => s.paymentStatus !== "pending")
            .map((s) => ({
              date: s.paymentDate || new Date(s.year, (s.month || 1) - 1, 1),
              amount: s.netSalary,
            })),
        ];
        if (!cancelled)
          setComparisonCosts({
            expenses: costs,
            fixed: [...fixedPayments, ...loanPayments],
          });
      })
      .catch(() => {
        /* Keep existing monthly totals if history is unavailable. */
      })
      .finally(() => {
        if (!cancelled) setComparisonCostsReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.role, user?.additionalRoles]);

  const fmtCurrency = (v: number) => `₹${v.toLocaleString("en-IN")}`;

  const fetchDashboardStats = async () => {
    try {
      setLoading(true);
      const monthStart = new Date(
        today.getFullYear(),
        today.getMonth(),
        1,
      ).toISOString();
      const monthEnd = new Date(
        today.getFullYear(),
        today.getMonth() + 1,
        0,
        23,
        59,
        59,
      ).toISOString();

      if (user?.role === "staff" && !hasRole("chairman")) {
        const [inventoryRes, bookingRes] = await Promise.all([
          inventoryAPI.getInventoryStats(),
          bookingAPI.getBookings({ limit: 100 }),
        ]);

        setInventoryStats(inventoryRes.data);
        setBookingStats(bookingRes.data);
        setStaffStats([]);
        setPayments([]);
        setExpenses([]);
        setExpensesAnalytics(null);
        setDailyExpenses([]);
        setFixedExpenseTotal(0);
        setFixedExpenseStatus({ paidTotal: 0, unpaidTotal: 0 });
        setReimbursements([]);
      } else if (user?.role === "client") {
        try {
          const [bookingRes, paymentsRes, dailyExpensesRes] = await Promise.all(
            [
              bookingAPI.getBookings({ limit: 1000 }),
              paymentAPI.getPayments({ limit: 1000 }),
              dailyExpensesAPI.getExpenses({ limit: 1000 }),
            ],
          );
          setBookingStats(bookingRes.data || bookingRes || []);
          const paymentsData = paymentsRes?.data ?? paymentsRes ?? [];
          setPayments(Array.isArray(paymentsData) ? paymentsData : []);
          const dailyData = dailyExpensesRes?.data ?? dailyExpensesRes ?? [];
          setDailyExpenses(Array.isArray(dailyData) ? dailyData : []);
        } catch (e) {
          console.debug("[Dashboard] failed to fetch client stats", e);
          setBookingStats([]);
          setPayments([]);
          setDailyExpenses([]);
        }
        setInventoryStats(null);
        setStaffStats([]);
        setExpenses([]);
        setExpensesAnalytics(null);
        setFixedExpenseTotal(0);
        setFixedExpenseStatus({ paidTotal: 0, unpaidTotal: 0 });
        setReimbursements([]);
      } else if (
        user &&
        hasAnyRole([
          "chairman",
          "admin",
          "manager",
          "branch_head",
          "company_admin",
          "branch_admin",
        ])
      ) {
        const fixedExpenseParams: Record<string, string> = {};
        const isAdminRole = hasAnyRole([
          "chairman",
          "company_admin",
          "branch_head",
        ]);

        if (!isAdminRole && user?.branchId) {
          fixedExpenseParams.branch = user.branchId;
        }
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
          salariesRes,
        ] = await Promise.all([
          inventoryAPI.getInventoryStats(),
          bookingAPI.getBookings({ limit: 100 }),
          staffAPI.getStaff(),
          paymentAPI.getPayments({ limit: 50 }),
          expenseAPI.getExpenses({ startDate: monthStart, endDate: monthEnd }),
          expenseAPI.getFinanceAnalytics({
            startDate: monthStart,
            endDate: monthEnd,
          }),
          dailyExpensesAPI.getExpenses({
            startDate: monthStart,
            endDate: monthEnd,
          }),
          fixedExpenseAPI.getMonthlyTotal(fixedExpenseParams),
          fixedExpenseAPI.getMonthlyStatus(fixedExpenseParams),
          dedupedGet("reimbursements", () => reimbursementAPI.getReimbursements()),
          loanAPI.listLoans({ limit: 100 }),
          staffAPI.getAllSalaries({
            month: today.getMonth() + 1,
            year: today.getFullYear(),
            limit: 200,
          }),
        ]);

        setInventoryStats(inventoryRes.data);
        setBookingStats(bookingRes.data);
        setStaffStats(staffRes.data);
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
          paidTotal: 0,
          unpaidTotal: 0,
        };
        setFixedExpenseStatus(statusData);
        setFixedPaidTotal(Number(statusData.paidTotal || 0));
        const reimbursementsData =
          reimbursementsRes?.data ?? reimbursementsRes ?? [];
        setReimbursements(
          Array.isArray(reimbursementsData) ? reimbursementsData : [],
        );
        try {
          const loansData = loansRes?.data ?? loansRes ?? [];
          const loansArr = Array.isArray(loansData)
            ? loansData
            : (loansData.data ?? []);

          const getNormalizedMonthlyRate = (loan: any) => {
            const rawRate = Number(loan?.interestRate || 0);
            if (!rawRate || rawRate <= 0) return 0;

            const unit = String(
              loan?.interestPeriodUnit || "yearly",
            ).toLowerCase();
            const looksAnnualButMarkedMonthly =
              unit === "monthly" && rawRate > 3;

            if (unit === "monthly" && !looksAnnualButMarkedMonthly) {
              return rawRate / 100;
            }
            return rawRate / 100 / 12;
          };

          const getLoanMonthlyDueWithInterest = (loan: any) => {
            const amount = Number(loan?.amount || 0);
            const remaining = Number(loan?.remainingAmount || 0);
            if (remaining <= 0) return 0;

            const monthlyRate = getNormalizedMonthlyRate(loan);
            let tenureMonths = Number(loan?.tenure || 0);
            if (String(loan?.tenureUnit || "months") === "years") {
              tenureMonths *= 12;
            }

            if (tenureMonths <= 0) {
              return monthlyRate > 0
                ? remaining * (1 + monthlyRate)
                : remaining;
            }

            let emi = 0;
            if (monthlyRate > 0) {
              const factor = Math.pow(1 + monthlyRate, tenureMonths);
              emi =
                factor > 1 ? (amount * monthlyRate * factor) / (factor - 1) : 0;
            } else {
              emi = amount / tenureMonths;
            }

            if (!Number.isFinite(emi) || emi <= 0) {
              emi = monthlyRate > 0 ? remaining * (1 + monthlyRate) : remaining;
            }

            const remainingWithOneMonthInterest =
              monthlyRate > 0 ? remaining * (1 + monthlyRate) : remaining;
            return Math.min(emi, remainingWithOneMonthInterest);
          };

          const now = new Date();
          const month = now.getMonth();
          const year = now.getFullYear();
          let dueTotal = 0;
          let repaymentsThisMonth = 0;

          (loansArr || []).forEach((ln: any) => {
            if (!ln) return;
            const remaining = Number(ln.remainingAmount || 0);

            if (remaining > 0) {
              dueTotal += getLoanMonthlyDueWithInterest(ln);
            }

            const reps = Array.isArray(ln.repayments) ? ln.repayments : [];

            reps.forEach((r: any) => {
              if (!r || !r.date) return;
              const d = new Date(r.date);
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

        try {
          const salariesData = salariesRes?.data ?? salariesRes ?? [];
          const salariesArr = Array.isArray(salariesData)
            ? salariesData
            : (salariesData.data ?? []);
          const salaryTotal = salariesArr
            .filter((s: any) => s.paymentStatus !== "pending")
            .reduce(
              (sum: number, s: any) => sum + (Number(s.netSalary) || 0),
              0,
            );
          setSalaryThisMonth(salaryTotal);
        } catch (e) {
          console.error("[Dashboard] salary computation failed:", e);
          setSalaryThisMonth(0);
        }
      }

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
      const todayStr = new Date().toISOString().split("T")[0];
      const todaysRecords = myAttendanceHistory.filter((r: any) => {
        const d = r.date
          ? typeof r.date === "string"
            ? r.date.split("T")[0]
            : new Date(r.date).toISOString().split("T")[0]
          : null;
        return d === todayStr;
      });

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
            ? myAssignedBookingsCount.toLocaleString("en-IN")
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
      ];
    }

    if (user?.role === "client") {
      const ownBookings = bookingStats.filter(
        (b: any) => (b.client?._id || b.client) === user?.id,
      );
      const ownBookingsTotal = ownBookings.reduce(
        (sum: number, b: any) => sum + (b.pricing?.totalAmount || 0),
        0,
      );

      let assignedBookingsTotal = 0;
      bookingStats.forEach((b: any) => {
        if (b.functionDetailsList) {
          b.functionDetailsList.forEach((fd: any) => {
            if (fd.outsourceStaff) {
              fd.outsourceStaff.forEach((os: any) => {
                const personId = os.personId?._id || os.personId;
                if (personId === user?.id) {
                  assignedBookingsTotal += os.rentingAmount || 0;
                }
              });
            }

            if (fd.outsourceEquipment) {
              fd.outsourceEquipment.forEach((oe: any) => {
                const vendorId =
                  oe.rentingFromPersonId?._id || oe.rentingFromPersonId;
                if (vendorId === user?.id) {
                  assignedBookingsTotal +=
                    (oe.rentingAmount || 0) * (oe.qty || 1);
                }
              });
            }
          });
        }
      });

      const paymentReceivedDailyExpenses = dailyExpenses.reduce(
        (sum: number, de: any) => sum + (de.amount || 0),
        0,
      );
      const paymentGivenReceivedPayment = payments.reduce(
        (sum: number, p: any) => sum + (p.amount || 0),
        0,
      );

      const remainingPaymentReceived =
        assignedBookingsTotal - paymentReceivedDailyExpenses;
      const remainingPaymentGiven =
        ownBookingsTotal - paymentGivenReceivedPayment;

      return [
        {
          title: "Your Bookings",
          value: fmtCurrency(ownBookingsTotal),
          change: "Total amount",
          changeType: "neutral" as const,
          icon: IndianRupee,
          iconColor: "text-white",
          color: "bg-indigo-600",
        },
        {
          title: "Bookings Assigned",
          value: fmtCurrency(assignedBookingsTotal),
          change: "Total amount",
          changeType: "neutral" as const,
          icon: IndianRupee,
          iconColor: "text-white",
          color: "bg-emerald-600",
        },
        {
          title: "Payment Received",
          value: fmtCurrency(paymentReceivedDailyExpenses),
          change: "Paid to you",
          changeType: "increase" as const,
          icon: IndianRupee,
          iconColor: "text-white",
          color: "bg-amber-600",
        },
        {
          title: "Payment Given",
          value: fmtCurrency(paymentGivenReceivedPayment),
          change: "Paid by you",
          changeType: "decrease" as const,
          icon: IndianRupee,
          iconColor: "text-white",
          color: "bg-rose-600",
        },
        {
          title: "Remaining to Receive",
          value: fmtCurrency(remainingPaymentReceived),
          change: "For assigned bookings",
          changeType: "neutral" as const,
          icon: IndianRupee,
          iconColor: "text-white",
          color: "bg-blue-600",
        },
        {
          title: "Remaining to Pay",
          value: fmtCurrency(remainingPaymentGiven),
          change: "For your bookings",
          changeType: "neutral" as const,
          icon: IndianRupee,
          iconColor: "text-white",
          color: "bg-violet-600",
        },
      ];
    }

    return [
      {
        title: "Total Bookings",
        value: bookingStats ? bookingStats.length.toLocaleString("en-IN") : "0",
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
                  b.status === "in_progress" || b.status === "confirmed",
              )
              .length.toLocaleString("en-IN")
          : "0",
        icon: Camera,
        iconColor: "text-white",
        color: "bg-secondary",
      },
      {
        title: "Monthly Revenue",
        value: bookingStats
          ? `₹${bookingStats
              .filter((b: BookingStat) => {
                if (!isRevenueBooking(b)) return false;
                const d = new Date(b.createdAt);
                const now = new Date();
                return (
                  d.getMonth() === now.getMonth() &&
                  d.getFullYear() === now.getFullYear()
                );
              })
              .reduce(
                (sum: number, b: BookingStat) =>
                  sum + (b.pricing?.totalAmount || 0),
                0,
              )
              .toLocaleString("en-IN")}`
          : "₹0",
        changeType: "increase" as const,
        icon: IndianRupee,
        iconColor: "text-white",
        color: "bg-secondary",
      },
      {
        title: "Team Members",
        value: staffStats ? staffStats.length.toLocaleString("en-IN") : "0",
        changeType: "increase" as const,
        icon: Users,
        iconColor: "text-white",
        color: "bg-primary",
      },
    ];
  };

  const stats = getStatsByRole();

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

  const statsWithPayments = useMemo(() => {
    const base = stats.slice();
    if (hasAnyRole(["chairman", "company_admin", "branch_head"])) {
      base.splice(2, 0, {
        title: "Monthly Income",
        value: `₹${monthlyIncome.toLocaleString("en-IN")}`,
        icon: IndianRupee,
        iconColor: "text-white",
        color: "bg-primary",
      });
    }
    return base;
  }, [stats, monthlyIncome, user?.role, user?.additionalRoles]);

  const dashboardStats = useMemo(() => {
    if (
      !hasAnyRole(["chairman", "company_admin", "branch_head"]) ||
      !bookingActivityReady
    )
      return null;

    // Single O(N) pass over revenueBookings for bookings, active, and revenue metrics
    const end = Date.now();
    const day = 86400000;
    const start = end - 30 * day;
    const previousStart = start - 30 * day;
    const bucketSize = 3 * day;

    let bCurr = 0, bPrev = 0;
    let aCurr = 0, aPrev = 0;
    let rCurr = 0, rPrev = 0;
    const bBars = Array<number>(10).fill(0);
    const aBars = Array<number>(10).fill(0);
    const rBars = Array<number>(10).fill(0);

    for (let i = 0; i < revenueBookings.length; i++) {
      const b = revenueBookings[i];
      if (!b.createdAt) continue;
      const time = new Date(String(b.createdAt)).getTime();
      if (!Number.isFinite(time)) continue;

      const isCurr = time >= start && time <= end;
      const isPrev = !isCurr && time >= previousStart && time < start;
      if (!isCurr && !isPrev) continue;

      const status = String(b.status).toLowerCase();
      const isActive = status === "in_progress" || status === "confirmed" ? 1 : 0;
      const rev = isRevenueBooking(b) ? Number(b.pricing?.totalAmount) || 0 : 0;

      if (isCurr) {
        const idx = Math.min(9, Math.floor((time - start) / bucketSize));
        bCurr += 1;
        bBars[idx] += 1;
        aCurr += isActive;
        aBars[idx] += isActive;
        rCurr += rev;
        rBars[idx] += rev;
      } else {
        bPrev += 1;
        aPrev += isActive;
        rPrev += rev;
      }
    }

    const metrics = {
      bookings: {
        current: bCurr,
        percent: bPrev ? ((bCurr - bPrev) / bPrev) * 100 : null,
        bars: bBars,
      },
      active: {
        current: aCurr,
        percent: aPrev ? ((aCurr - aPrev) / aPrev) * 100 : null,
        bars: aBars,
      },
      revenue: {
        current: rCurr,
        percent: rPrev ? ((rCurr - rPrev) / rPrev) * 100 : null,
        bars: rBars,
      },
      income:
        comparisonPayments &&
        rollingMetric(
          comparisonPayments,
          (p) => p.date,
          (p) => Number(p.amount) || 0,
        ),
      expenses:
        comparisonCosts &&
        rollingMetric(
          comparisonCosts.expenses,
          (r) => r.date,
          (r) => Number(r.amount) || 0,
        ),
      fixed:
        comparisonCosts &&
        rollingMetric(
          comparisonCosts.fixed,
          (r) => r.date,
          (r) => Number(r.amount) || 0,
        ),
      team: staffStats.every((s: any) => s.createdAt)
        ? rollingMetric(
            staffStats,
            (s: any) => s.createdAt,
            () => 1,
          )
        : null,
    };
    return metrics;
  }, [
    bookingActivityReady,
    revenueBookings,
    comparisonPayments,
    comparisonCosts,
    staffStats,
    user?.role,
    user?.additionalRoles,
  ]);

  const monthlyExpenseTotal = useMemo(() => {
    // Only real, paid-out expenses. Pending/rejected ones are not spent money,
    // reimbursement expenses are counted separately below, and salary
    // expenses are covered by the salary records.
    const expSum = (Array.isArray(expenses) ? expenses : [])
      .filter(
        (e: any) =>
          ["approved", "paid"].includes(String(e.status)) &&
          e.subCategory !== "Reimbursement" &&
          e.category !== "salary",
      )
      .reduce((sum: number, e: any) => sum + (Number(e.amount) || 0), 0);
    const dailySum = (Array.isArray(dailyExpenses) ? dailyExpenses : []).reduce(
      (sum: number, d: any) => sum + (Number(d.amount) || 0),
      0,
    );

    const fixedTotal = Number(fixedPaidTotal || 0) || 0;

    const now = new Date();
    const reimbursementSum = (
      Array.isArray(reimbursements) ? reimbursements : []
    ).reduce((sum: number, reimb: any) => {
      const approvedItems = (reimb.items || []).filter((item: any) => {
        if (item.status !== "approved") return false;
        if (!item.date) return false;
        const d = new Date(item.date);
        return (
          d.getMonth() === now.getMonth() &&
          d.getFullYear() === now.getFullYear()
        );
      });
      return (
        sum +
        approvedItems.reduce(
          (itemSum: number, item: any) => itemSum + (Number(item.amount) || 0),
          0,
        )
      );
    }, 0);

    const loanRepayments = Number(loanRepaymentsThisMonth || 0);
    const salaries = Number(salaryThisMonth || 0);

    const total =
      expSum +
      dailySum +
      fixedTotal +
      reimbursementSum +
      loanRepayments +
      salaries;

    console.log("[Monthly Expense Breakdown]", {
      expenses: expSum,
      dailyExpenses: dailySum,
      fixedExpensePaid: fixedTotal,
      reimbursements: reimbursementSum,
      loanRepayments: loanRepayments,
      salaries: salaries,
      total: total,
      calculation: `${expSum} + ${dailySum} + ${fixedTotal} + ${reimbursementSum} + ${loanRepayments} = ${total}`,
    });

    return total;
  }, [
    expenses,
    dailyExpenses,
    fixedPaidTotal,
    reimbursements,
    loanRepaymentsThisMonth,
    salaryThisMonth,
  ]);

  useEffect(() => {
    try {
      console.debug("[Dashboard] monthlyExpenseTotal changed", {
        monthlyExpenseTotal,
        loanRepaymentsThisMonth,
        fixedExpenseTotal,
        fixedPaidTotal,
      });
    } catch (e) {}
  }, [
    monthlyExpenseTotal,
    loanRepaymentsThisMonth,
    fixedExpenseTotal,
    fixedPaidTotal,
  ]);

  const inventoryPurchasesThisMonth = useMemo(() => {
    if (!expenses || expenses.length === 0) return 0;
    const categories = ["equipment", "office_supplies"];
    return expenses
      .filter((e: any) => categories.includes((e.category || "").toLowerCase()))
      .reduce((sum: number, e: any) => sum + (Number(e.amount) || 0), 0);
  }, [expenses]);

  const inventoryStatsCards = inventoryStats
    ? [
        {
          title: "Total Inventory Items",
          value: inventoryStats.overview.totalItems.toLocaleString("en-IN"),
          icon: Package,
          iconColor: "text-white",
          color: "bg-secondary",
        },
        {
          title: "Total Quantity",
          value: inventoryStats.overview.totalQuantity.toLocaleString("en-IN"),
          icon: Package,
          iconColor: "text-white",
          color: "bg-primary",
        },
        {
          title: "Inventory Value",
          value: `₹${
            inventoryStats.overview.totalValue
              ? inventoryStats.overview.totalValue.toLocaleString("en-IN")
              : "0"
          }`,
          icon: IndianRupee,
          iconColor: "text-white",
          color: "bg-secondary",
        },
        {
          title: "Low Stock Alert",
          value: inventoryStats.overview.lowStockItems.toLocaleString("en-IN"),
          icon: AlertTriangle,
          iconColor: "text-white",
          color: "bg-primary",
        },
      ]
    : [];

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
        return "px-2 py-1 text-xs font-medium rounded-md bg-teal-50 text-teal-700";
      case "scheduled":
        return "px-2 py-1 text-xs font-medium rounded-md bg-amber-50 text-amber-700";
      default:
        return "px-2 py-1 text-xs font-medium rounded-md bg-gray-50 text-gray-700";
    }
  };

  const TopPerformersCard = () => (
    <div className="bg-white rounded-2xl p-6 shadow-md border border-gray-100 transform transition-all duration-200 hover:shadow-xl h-[290px] flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-gray-800">Top Performers</h3>
        <SearchableSelect className="text-sm text-gray-600 bg-gray-50 border border-gray-200 rounded-lg px-3 py-1.5 outline-none focus:border-primary-400 transition-colors">
          <option>This Month</option>
          <option>Last Month</option>
        </SearchableSelect>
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
                      ₹{" "}
                      {s.salary
                        ? Number(s.salary).toLocaleString("en-IN")
                        : "-"}{" "}
                      / {s.staffType?.replace("_", " ") || "-"}
                    </div>
                    <div className="text-sm text-gray-600 mt-1">
                      Earned:{" "}
                      {s.earned
                        ? `₹${Number(s.earned).toLocaleString("en-IN")}`
                        : "₹0"}
                    </div>
                  </div>
                </div>

                <div className="mt-3 w-full">
                  <div className="bg-primary rounded-lg py-2 px-3 text-center">
                    <div className="text-lg font-bold text-white">
                      <AnimatedNumber
                        value={Number(s.paidTaskCount || s.assignedCount || 0)}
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
      <div className="bg-white rounded-2xl p-6 shadow-md border border-gray-100 transform transition-all duration-200 hover:shadow-xl h-[290px] flex flex-col mt-5">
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
                animationDuration={1500}
                animationEasing="ease-out"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    );
  };

  const isExecutive = hasAnyRole(["chairman", "company_admin", "branch_head"]);
  const dashboardReady =
    !loading &&
    (!isExecutive ||
      ((bookingActivityReady || bookingActivityFailed) &&
        comparisonPaymentsReady &&
        comparisonCostsReady));
  const hiddenColumnRules = useEmptyTableColumns(dashboardRef, dashboardReady);

  if (!dashboardReady) {
    return (
      <div
        className="crm-dashboard crm-loading space-y-6"
        role="status"
        aria-label="Loading dashboard"
        aria-busy="true"
      >
        <span className="sr-only">Loading dashboard</span>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="crm-skeleton-stat">
              <div className="crm-skeleton-line short" />
              <div className="crm-skeleton-line value" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {Array.from({ length: 2 }, (_, index) => (
            <div key={index} className="crm-skeleton-panel">
              <div className="crm-skeleton-line short" />
              <div className="crm-skeleton-chart" />
            </div>
          ))}
        </div>
        <div className="crm-skeleton-panel">
          <div className="crm-skeleton-line short" />
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="crm-skeleton-row" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div ref={dashboardRef} className="crm-dashboard space-y-6 page-animate">
      {hiddenColumnRules && <style>{hiddenColumnRules}</style>}
      {isExecutive && bookingActivityReady && (
        <BookingActivityCards bookings={revenueBookings} />
      )}
      {}
      <div className={`grid grid-cols-2 md:grid-cols-3 ${user?.role === "client" ? "" : "lg:grid-cols-4"} gap-3`}>
        {statsWithPayments.map((stat, index) => {
          const metric =
            dashboardStats &&
            (stat.title === "Total Bookings"
              ? dashboardStats.bookings
              : stat.title === "Active Projects"
                ? dashboardStats.active
                : stat.title === "Monthly Revenue"
                  ? dashboardStats.revenue
                  : stat.title === "Monthly Income"
                    ? dashboardStats.income
                    : stat.title === "Team Members"
                      ? dashboardStats.team
                      : null);
          if (!metric) return <StatCard key={index} {...stat} dashboard />;
          const title =
            stat.title === "Monthly Revenue"
              ? "Booking revenue"
              : stat.title === "Monthly Income"
                ? "Income"
                : stat.title === "Team Members"
                  ? "New team members"
                  : stat.title;
          const currency =
            stat.title === "Monthly Revenue" || stat.title === "Monthly Income";
          return (
            <StatCard
              key={index}
              dashboard
              title={title}
              value={`${currency ? "₹" : ""}${Math.round(metric.current).toLocaleString("en-IN")}`}
              icon={stat.icon}
              percent={metric.percent}
              bars={metric.bars}
            />
          );
        })}
        {}
        {hasAnyRole(["chairman", "company_admin", "branch_head"]) &&
        dashboardStats?.expenses ? (
          <StatCard
            dashboard
            title="Expenses"
            value={`₹${Math.round(dashboardStats.expenses.current).toLocaleString("en-IN")}`}
            icon={TrendingUp}
            percent={dashboardStats.expenses.percent}
            bars={dashboardStats.expenses.bars}
          />
        ) : (
          hasAnyRole(["chairman", "company_admin", "branch_head"]) && (
            <StatCard
              dashboard
              title="Monthly Expenses"
              value={`₹${monthlyExpenseTotal.toLocaleString("en-IN")}`}
              icon={TrendingUp}
              color={"bg-secondary"}
              iconColor="text-white"
            />
          )
        )}
        {}
        {hasAnyRole(["chairman", "company_admin", "branch_head"]) &&
        dashboardStats?.fixed ? (
          <StatCard
            dashboard
            title="Fixed & loan payments"
            value={`₹${Math.round(dashboardStats.fixed.current).toLocaleString("en-IN")}`}
            icon={IndianRupee}
            percent={dashboardStats.fixed.percent}
            bars={dashboardStats.fixed.bars}
          />
        ) : (
          hasAnyRole(["chairman", "company_admin", "branch_head"]) && (
            <StatCard
              dashboard
              title={"This Month Fixed"}
              value={`₹${(
                fixedExpenseTotal + Number(loanMonthlyDueTotal || 0)
              ).toLocaleString("en-IN")}`}
              icon={IndianRupee}
              color={"bg-primary"}
              iconColor="text-white"
            />
          )
        )}
      </div>

      {}
      {hasAnyRole(["chairman", "company_admin", "branch_head"]) && (
        <div className="crm-chart-grid grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="min-w-0">
            <RevenueChart />
          </div>
          <div className="min-w-0">
            <MonthlyBookingChart
              bookings={revenueBookings.length ? revenueBookings : bookingStats}
            />
          </div>
          <div className="min-w-0">
            <ProfitChart bookings={revenueBookings} />
          </div>
          {/* Top Performers hidden for now
          <div>
            <TopPerformersCard />
          </div>
          */}
        </div>
      )}

      {}
      {inventoryStats &&
        hasAnyRole(["chairman", "company_admin", "branch_head"]) && (
          <div className="mt-5">
            <div className="mt-8">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">
                Inventory Overview
              </h2>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-4 mt-2">
              {inventoryStatsCards.map((stat, index) => (
                <StatCard key={index} {...stat} dashboard />
              ))}
            </div>
          </div>
        )}

      {(hasAnyRole([
        "chairman",
        "admin",
        "manager",
        "branch_head",
        "company_admin",
        "branch_admin",
      ]) ||
        (user?.role === "staff" &&
          user?.additionalRoles &&
          user.additionalRoles.length > 0)) && (
        <section className="crm-table-section" data-no-toolbar>
          <div className="crm-table-heading mt-10">
            <h2 className="text-lg font-semibold text-gray-900">
              Incomplete Assignments
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              Bookings missing staff and/or inventory assignment
            </p>
          </div>

          {}
          <div className="overflow-x-auto rounded-xl border border-gray-200 shadow-sm hidden sm:block">
            <table
              data-crm-table="assignments"
              className="min-w-[1000px] w-full"
            >
              <thead>
                <tr className="bg-gradient-to-r from-gray-100 to-gray-50 border-b-2 border-gray-300">
                  <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider border-r border-gray-200">
                    <span className="crm-th-label">
                      <CalendarDays size={14} aria-hidden="true" />
                      Date
                    </span>
                  </th>
                  <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider border-r border-gray-200">
                    <span className="crm-th-label">
                      <Ticket size={14} aria-hidden="true" />
                      Booking
                    </span>
                  </th>
                  <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider border-r border-gray-200">
                    <span className="crm-th-label">
                      <User size={14} aria-hidden="true" />
                      Client
                    </span>
                  </th>
                  <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider border-r border-gray-200">
                    <span className="crm-th-label">
                      <CameraIcon size={14} aria-hidden="true" />
                      Services
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {bookingStats && bookingStats.length > 0 ? (
                  bookingStats
                    .flatMap((b: any) => {
                      const bStatus = String(b.status || "").toLowerCase();
                      if (bStatus === "enquiry" || bStatus === "cancelled") {
                        return [];
                      }

                      const rawPerServiceEntries =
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

                      const perServiceEntries = (
                        rawPerServiceEntries || []
                      ).filter((svc: any) => {
                        if (!svc) return false;

                        if (
                          svc.deleted ||
                          svc._deleted ||
                          svc.isDeleted ||
                          svc.removed
                        )
                          return false;

                        const svcStatus = String(
                          svc.status || "",
                        ).toLowerCase();
                        if (
                          [
                            "cancelled",
                            "removed",
                            "deleted",
                            "inactive",
                          ].includes(svcStatus)
                        )
                          return false;

                        const qtyVal =
                          Number(svc.quantity || svc.qty || svc.count || 1) ||
                          0;
                        if (qtyVal === 0) return false;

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
                        const hasTiming = !!(
                          svc.time ||
                          svc.startDate ||
                          svc.endDate ||
                          svc.venue ||
                          svc.event
                        );
                        const hasPrice =
                          svc.rate ||
                          svc.price ||
                          svc.amount ||
                          svc.serviceRate ||
                          svc.totalAmount;

                        return hasStaff || hasInv || hasTiming || !!hasPrice;
                      });

                      return perServiceEntries
                        .map((svc: any) => {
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

                          if (!hasStaff || !hasInv) {
                            const serviceName =
                              svc.service ||
                              svc.serviceName ||
                              svc.name ||
                              svc.title ||
                              "Service";
                            const serviceType = Array.isArray(svc.serviceType)
                              ? svc.serviceType.join(", ")
                              : svc.serviceType || svc.type || "";
                            const displayService = serviceType
                              ? `${serviceName} (${serviceType})`
                              : serviceName;

                            const rawDate =
                              svc.date ||
                              b?.functionDetails?.date ||
                              b?.date ||
                              b?.scheduledDate ||
                              b?.createdAt ||
                              null;

                            return {
                              booking: b,
                              service: displayService,
                              hasStaff,
                              hasInv,
                              dateObj: rawDate ? new Date(rawDate) : null,
                            };
                          }
                          return null;
                        })
                        .filter((row: any) => row !== null);
                    })
                    .map((row: any, index: number) => {
                      return (
                        <tr
                          key={`${row.booking._id}-${row.service}-${index}`}
                          className="border-b border-gray-200 hover:bg-gray-50"
                        >
                          <td className="px-5 py-4 whitespace-nowrap text-sm font-medium text-gray-900 border-r border-gray-200">
                            <div className="flex flex-col">
                              <span className="font-bold">
                                {row.dateObj
                                  ? row.dateObj.toLocaleDateString("en-IN", {
                                      month: "short",
                                      day: "numeric",
                                    })
                                  : "—"}
                              </span>
                              <span className="text-xs text-gray-500">
                                {row.dateObj
                                  ? row.dateObj.toLocaleDateString("en-IN", {
                                      weekday: "short",
                                    })
                                  : ""}
                              </span>
                            </div>
                          </td>
                          <td className="px-5 py-4 whitespace-nowrap text-sm border-r border-gray-200">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-gray-100 text-gray-800 font-semibold">
                              {row.booking.bookingNumber || row.booking._id}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-sm text-gray-900 font-medium border-r border-gray-200">
                            <ClientName name={row.booking.client?.name} id={row.booking.client?._id} />
                          </td>
                          <td className="px-5 py-4 border-r border-gray-200">
                            <div
                              className={`flex items-center justify-between p-2 rounded-lg ${
                                row.hasStaff && row.hasInv
                                  ? "bg-green-50"
                                  : "bg-red-50"
                              } border border-gray-200`}
                            >
                              <span className="text-sm font-medium text-gray-800">
                                {row.service}
                              </span>
                              <div className="flex items-center gap-4">
                                <div className="flex items-center gap-1">
                                  <span className="text-xs text-gray-600">
                                    Staff:
                                  </span>
                                  {row.hasStaff ? (
                                    <CheckCircle className="w-4 h-4 text-green-600" />
                                  ) : (
                                    <XCircle className="w-4 h-4 text-red-600" />
                                  )}
                                </div>
                                <div className="flex items-center gap-1">
                                  <span className="text-xs text-gray-600">
                                    Inventory:
                                  </span>
                                  {row.hasInv ? (
                                    <CheckCircle className="w-4 h-4 text-green-600" />
                                  ) : (
                                    <XCircle className="w-4 h-4 text-red-600" />
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                ) : (
                  <tr>
                    <td colSpan={6} className="px-6 py-8 text-center">
                      <div className="flex flex-col items-center justify-center text-gray-500">
                        <Package className="w-12 h-12 mb-2 opacity-30" />
                        <p className="text-sm">
                          No incomplete assignments found
                        </p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {}
          <div className="block sm:hidden space-y-3 mt-2">
            {(() => {
              const incompleteRows = (bookingStats || []).flatMap((b: any) => {
                const bStatus = String(b.status || "").toLowerCase();
                if (bStatus === "enquiry" || bStatus === "cancelled") return [];
                const rawEntries =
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
                return rawEntries
                  .map((svc: any) => {
                    if (!svc) return null;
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
                    if (hasStaff && hasInv) return null;
                    const serviceName =
                      svc.service ||
                      svc.serviceName ||
                      svc.name ||
                      svc.title ||
                      "Service";
                    const serviceType = Array.isArray(svc.serviceType)
                      ? svc.serviceType.join(", ")
                      : svc.serviceType || svc.type || "";
                    const rawDate =
                      svc.date ||
                      b?.functionDetails?.date ||
                      b?.date ||
                      b?.scheduledDate ||
                      null;
                    return {
                      booking: b,
                      service: serviceType
                        ? `${serviceName} (${serviceType})`
                        : serviceName,
                      hasStaff,
                      hasInv,
                      dateObj: rawDate ? new Date(rawDate) : null,
                    };
                  })
                  .filter(Boolean);
              });
              if (incompleteRows.length === 0) {
                return (
                  <div className="flex flex-col items-center justify-center py-8 text-gray-400">
                    <Package className="w-10 h-10 mb-2 opacity-30" />
                    <p className="text-sm">No incomplete assignments found</p>
                  </div>
                );
              }
              return incompleteRows.map((row: any, idx: number) => (
                <div
                  key={`inc-mob-${row.booking._id}-${idx}`}
                  className="crm-mobile-booking-card rounded-xl border border-gray-200 overflow-hidden shadow-sm"
                >
                  {}
                  <div className="crm-mobile-booking-header flex items-center justify-between px-4 py-3 bg-[#0f1f3d]">
                    <span className="text-white font-bold text-sm tracking-wide">
                      {row.dateObj.toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        weekday: "short",
                      })}
                    </span>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#FF2C2C] text-white">
                      Incomplete
                    </span>
                  </div>
                  {}
                  <div className="crm-mobile-booking-body bg-white px-4 py-3 space-y-2">
                    {row.dateObj && (
                      <p className="text-xs text-gray-400">
                        {row.booking.bookingNumber || row.booking._id}
                      </p>
                    )}
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">Client</span>
                      <span className="font-semibold text-gray-900 text-right">
                        <ClientName name={row.booking.client?.name} id={row.booking.client?._id} />
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">Service</span>
                      <span className="font-medium text-gray-800 text-right max-w-[60%]">
                        {row.service}
                      </span>
                    </div>
                    <div className="border-t border-gray-100 pt-2 flex gap-4">
                      <div className="flex items-center gap-1.5 text-sm">
                        {row.hasStaff ? (
                          <CheckCircle className="w-4 h-4 text-green-500" />
                        ) : (
                          <XCircle className="w-4 h-4 text-red-500" />
                        )}
                        <span
                          className={
                            row.hasStaff ? "text-green-700" : "text-red-600"
                          }
                        >
                          Crew
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-sm">
                        {row.hasInv ? (
                          <CheckCircle className="w-4 h-4 text-green-500" />
                        ) : (
                          <XCircle className="w-4 h-4 text-red-500" />
                        )}
                        <span
                          className={
                            row.hasInv ? "text-green-700" : "text-red-600"
                          }
                        >
                          Inventory
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ));
            })()}
          </div>
        </section>
      )}
      {}
      <section className="crm-table-section" data-no-toolbar>
        <div>
          <div className="crm-table-heading">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                Schedule
              </h2>
              <p className="text-sm text-gray-600 mt-2 mb-4">
                {user?.role === "staff" && !hasRole("chairman")
                  ? "Bookings assigned to you"
                  : user?.role === "client"
                    ? "Your upcoming schedule and tasks"
                    : "Upcoming bookings and assignments"}
              </p>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-gray-200 shadow-sm hidden sm:block">
          <table data-crm-table="schedule" className="min-w-[1800px] w-full">
            <thead>
              <tr className="bg-gradient-to-r from-gray-100 to-gray-50 border-b-2 border-gray-300">
                <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider border-r border-gray-200">
                  <span className="crm-th-label">
                    <CalendarDays size={14} aria-hidden="true" />
                    Date
                  </span>
                </th>
                <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider border-r border-gray-200">
                  <span className="crm-th-label">
                    <Ticket size={14} aria-hidden="true" />
                    Booking
                  </span>
                </th>
                <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider border-r border-gray-200">
                  <span className="crm-th-label">
                    <User size={14} aria-hidden="true" />
                    Client
                  </span>
                </th>
                {(user?.role === "staff" || hasRole("chairman")) && (
                  <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider border-r border-gray-200">
                    <span className="crm-th-label">
                      <Phone size={14} aria-hidden="true" />
                      Phone
                    </span>
                  </th>
                )}
                <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider min-w-[360px] border-r border-gray-200">
                  <span className="crm-th-label">
                    <CameraIcon size={14} aria-hidden="true" />
                    Services
                  </span>
                </th>
                <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider border-r border-gray-200">
                  <span className="crm-th-label">
                    <Calendar size={14} aria-hidden="true" />
                    Event
                  </span>
                </th>
                <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider border-r border-gray-200 min-w-[150px]">
                  <span className="crm-th-label">
                    <MapPin size={14} aria-hidden="true" />
                    Venue
                  </span>
                </th>
                <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider border-r border-gray-200 min-w-[180px]">
                  <span className="crm-th-label">
                    <MapIcon size={14} aria-hidden="true" />
                    Address
                  </span>
                </th>
                <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider border-r border-gray-200">
                  <span className="crm-th-label">
                    <Clock size={14} aria-hidden="true" />
                    Start Time
                  </span>
                </th>
                <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider border-r border-gray-200">
                  <span className="crm-th-label">
                    <Timer size={14} aria-hidden="true" />
                    End Time
                  </span>
                </th>
                <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider border-r border-gray-200">
                  <span className="crm-th-label">
                    <Users size={14} aria-hidden="true" />
                    Crew
                  </span>
                </th>
                <th className="px-5 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider min-w-[220px] border-r border-gray-200">
                  <span className="crm-th-label">
                    <Package size={14} aria-hidden="true" />
                    Inventory
                  </span>
                </th>
                <th className="px-5 py-4 text-center text-xs font-bold text-gray-700 uppercase tracking-wider">
                  <span className="crm-th-label">
                    <Zap size={14} aria-hidden="true" />
                    Status
                  </span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {(() => {
                let scheduleData =
                  user?.role === "staff" && !hasRole("chairman")
                    ? myAssignedBookings
                    : bookingStats;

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
                  [...scheduleData]
                    .flatMap((b: any) => {
                      const perServiceEntries =
                        Array.isArray(b.functionDetailsList) &&
                        b.functionDetailsList.length
                          ? b.functionDetailsList
                          : b.servicesSchedule?.length
                            ? b.servicesSchedule
                            : b.services?.length
                              ? b.services.map((svc: any) => ({
                                  date:
                                    b.functionDetails?.date ||
                                    b.date ||
                                    b.scheduledDate,
                                  time: b.functionDetails?.time || {},
                                  venue: b.functionDetails?.venue || {},
                                  service:
                                    svc.service || svc.serviceName || "Service",
                                  serviceType:
                                    svc.serviceType || svc.type || [],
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

                      let entriesToRender = perServiceEntries;
                      if (user?.role === "staff" && !hasRole("chairman")) {
                        entriesToRender = perServiceEntries.filter(
                          (svc: any) => {
                            const assigned =
                              svc.assignedStaff || svc.staffAssignment || [];
                            if (Array.isArray(assigned)) {
                              return assigned.some((s: any) => {
                                const staffIdToCheck = String(s._id || s);
                                return (
                                  (user.staffId &&
                                    staffIdToCheck === String(user.staffId)) ||
                                  staffIdToCheck === String(user.id)
                                );
                              });
                            }
                            return false;
                          },
                        );
                      } else if (user?.role === "client") {
                        const clientEmail = user.email;
                        const isMainClient =
                          (b.client &&
                            (b.client.email === clientEmail ||
                              String(b.client._id) === String(user.id))) ||
                          b.email === clientEmail ||
                          String(b.client) === String(user.id);

                        if (!isMainClient) {
                          entriesToRender = perServiceEntries.filter(
                            (svc: any) => {
                              const userAny = user as any;
                              const userPhone = userAny.phone || userAny.mobile;
                              const userId = String(user.id || "");

                              const outsourceStaffList =
                                svc.outsourceStaff || [];
                              const isStaffMatch =
                                Array.isArray(outsourceStaffList) &&
                                outsourceStaffList.some((os: any) => {
                                  const osId = String(
                                    os.personId?._id || os.personId || "",
                                  );
                                  const osEmail =
                                    os.personId?.email || os.email;
                                  const osPhone =
                                    os.personId?.phone || os.phone;

                                  if (userId && osId && userId === osId)
                                    return true;
                                  if (
                                    osEmail &&
                                    clientEmail &&
                                    osEmail === clientEmail
                                  )
                                    return true;
                                  if (
                                    userPhone &&
                                    osPhone &&
                                    String(userPhone).replace(/\D/g, "") ===
                                      String(osPhone).replace(/\D/g, "")
                                  )
                                    return true;
                                  return false;
                                });

                              if (isStaffMatch) return true;

                              const outsourceEquipmentList =
                                svc.outsourceEquipment || [];
                              const isEquipmentMatch =
                                Array.isArray(outsourceEquipmentList) &&
                                outsourceEquipmentList.some((oe: any) => {
                                  const providerId = String(
                                    oe.rentingFromPersonId?._id ||
                                      oe.rentingFromPersonId ||
                                      "",
                                  );
                                  const providerEmail =
                                    oe.rentingFromPersonId?.email || oe.email;
                                  const providerPhone =
                                    oe.rentingFromPersonId?.phone || oe.phone;

                                  if (
                                    userId &&
                                    providerId &&
                                    userId === providerId
                                  )
                                    return true;
                                  if (
                                    providerEmail &&
                                    clientEmail &&
                                    providerEmail === clientEmail
                                  )
                                    return true;
                                  if (
                                    userPhone &&
                                    providerPhone &&
                                    String(userPhone).replace(/\D/g, "") ===
                                      String(providerPhone).replace(/\D/g, "")
                                  )
                                    return true;
                                  return false;
                                });

                              return isEquipmentMatch;
                            },
                          );
                        }
                      }

                      return entriesToRender.map((serviceEntry: any) => {
                        const rawDate = serviceEntry.date;
                        const d = rawDate ? new Date(rawDate) : null;

                        const serviceName =
                          serviceEntry.service ||
                          serviceEntry.serviceName ||
                          serviceEntry.name ||
                          serviceEntry.title ||
                          "Service";
                        const serviceType = Array.isArray(
                          serviceEntry.serviceType,
                        )
                          ? serviceEntry.serviceType.join(", ")
                          : serviceEntry.serviceType || serviceEntry.type || "";
                        const displayService = serviceType
                          ? `${serviceName} (${serviceType})`
                          : serviceName;

                        const serviceStaffNames: string[] = [];
                        if (Array.isArray(serviceEntry.assignedStaff)) {
                          serviceEntry.assignedStaff.forEach((staffId: any) => {
                            const staff = staffStats.find(
                              (s: any) => s._id === (staffId._id || staffId),
                            );
                            if (staff) serviceStaffNames.push(staff.name);
                            else if (
                              typeof staffId === "object" &&
                              staffId.name
                            )
                              serviceStaffNames.push(staffId.name);
                            else if (typeof staffId === "string") {
                              const s2 = staffStats.find(
                                (s: any) => s._id === staffId,
                              );
                              if (s2) serviceStaffNames.push(s2.name);
                            }
                          });
                        }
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
                                  }`.trim(),
                              );
                            else if (os.clientId && os.name)
                              serviceStaffNames.push(os.name);
                          });
                        }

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
                            },
                          );
                        }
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
                          event: serviceEntry.event || "",
                          venue:
                            serviceEntry.venue ||
                            b.functionDetails?.venue ||
                            {},
                          time:
                            serviceEntry.time || b.functionDetails?.time || {},
                          serviceStaffNames,
                          crewPhotos: {
                            ...outsourcePhotos(serviceEntry, clientPhotos),
                            ...Object.fromEntries(
                              (serviceEntry.assignedStaff || [])
                                .filter(
                                  (person: any) =>
                                    person &&
                                    typeof person === "object" &&
                                    person.name &&
                                    person.avatarUrl,
                                )
                                .map((person: any) => [
                                  person.name,
                                  person.avatarUrl,
                                ]),
                            ),
                          },
                          equipmentNames,
                        };
                      });
                    })
                    .filter((row) => {
                      if (!row.dateObj) {
                        return false;
                      }
                      const dOnly = new Date(
                        row.dateObj.getFullYear(),
                        row.dateObj.getMonth(),
                        row.dateObj.getDate(),
                      ).getTime();
                      if (dOnly < startOfToday) {
                        return false;
                      }
                      const rowStatus = String(
                        row.booking?.status || "",
                      ).toLowerCase();
                      if (
                        rowStatus === "enquiry" ||
                        rowStatus === "cancelled"
                      ) {
                        return false;
                      }

                      return true;
                    })
                    .sort((a, b) => {
                      const aIsToday =
                        new Date(
                          a.dateObj!.getFullYear(),
                          a.dateObj!.getMonth(),
                          a.dateObj!.getDate(),
                        ).getTime() ===
                        new Date(
                          today.getFullYear(),
                          today.getMonth(),
                          today.getDate(),
                        ).getTime();
                      const bIsToday =
                        new Date(
                          b.dateObj!.getFullYear(),
                          b.dateObj!.getMonth(),
                          b.dateObj!.getDate(),
                        ).getTime() ===
                        new Date(
                          today.getFullYear(),
                          today.getMonth(),
                          today.getDate(),
                        ).getTime();
                      if (aIsToday !== bIsToday) return aIsToday ? -1 : 1;
                      return a.dateObj!.getTime() - b.dateObj!.getTime();
                    })
                    .map((row: any, idx: number) => {
                      const isToday =
                        new Date(
                          row.dateObj.getFullYear(),
                          row.dateObj.getMonth(),
                          row.dateObj.getDate(),
                        ).getTime() ===
                        new Date(
                          today.getFullYear(),
                          today.getMonth(),
                          today.getDate(),
                        ).getTime();
                      return (
                        <tr
                          key={`${row.booking._id}-${row.service}-${idx}`}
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
                                  { month: "short", day: "numeric" },
                                )}
                              </span>
                              <span className="text-xs text-gray-500">
                                {new Date(row.dateObj).toLocaleDateString(
                                  "en-IN",
                                  { weekday: "short" },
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
                            <ClientName name={row.booking.client?.name} id={row.booking.client?._id} />
                          </td>
                          {(user?.role === "staff" || hasRole("chairman")) && (
                            <td className="px-5 py-4 text-sm text-gray-900 font-medium border-r border-gray-200">
                              {row.booking.client?.phone || "—"}
                            </td>
                          )}
                          <td className="px-5 py-4 text-sm text-gray-800 min-w-[360px] border-r border-gray-200 bg-blue-50/30">
                            <div className="flex items-start gap-2">
                              <Camera className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                              <span className="leading-snug font-medium">
                                {row.service || "—"}
                              </span>
                            </div>
                          </td>
                          <td className="px-5 py-4 text-sm text-gray-800 border-r border-gray-200 bg-orange-50/30">
                            <span className="leading-snug font-medium">
                              {row.event || "—"}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-sm text-gray-800 border-r border-gray-200 bg-indigo-50/30 min-w-[150px]">
                            <span className="leading-snug font-medium">
                              {typeof row.venue === "object"
                                ? row.venue?.name || "—"
                                : row.venue || "—"}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-sm text-gray-700 border-r border-gray-200 bg-pink-50/30 min-w-[180px]">
                            <span className="leading-snug text-xs">
                              {typeof row.venue === "object"
                                ? row.venue?.address ||
                                  row.venue?.location ||
                                  "—"
                                : "—"}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-sm text-gray-800 border-r border-gray-200 bg-yellow-50/30">
                            <span className="leading-snug font-medium">
                              {row.time?.start
                                ? typeof row.time.start === "string"
                                  ? row.time.start
                                  : new Date(row.time.start).toLocaleTimeString(
                                      "en-US",
                                      {
                                        hour: "2-digit",
                                        minute: "2-digit",
                                        hour12: true,
                                      },
                                    )
                                : "—"}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-sm text-gray-800 border-r border-gray-200 bg-cyan-50/30">
                            <span className="leading-snug font-medium">
                              {row.time?.end
                                ? typeof row.time.end === "string"
                                  ? row.time.end
                                  : new Date(row.time.end).toLocaleTimeString(
                                      "en-US",
                                      {
                                        hour: "2-digit",
                                        minute: "2-digit",
                                        hour12: true,
                                      },
                                    )
                                : "—"}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-sm text-gray-700 max-w-[200px] border-r border-gray-200 bg-green-50/30">
                            {row.serviceStaffNames &&
                            row.serviceStaffNames.length > 0 ? (
                              <CrewNames
                                names={row.serviceStaffNames}
                                staff={staffStats}
                                photos={row.crewPhotos}
                              />
                            ) : (
                              <div className="text-gray-400 italic flex items-center gap-1">
                                <XCircle className="w-3 h-3" />
                                Not assigned
                              </div>
                            )}
                          </td>
                          <td className="px-5 py-4 text-sm text-gray-700 max-w-[220px] border-r border-gray-200 bg-teal-50/30">
                            {row.equipmentNames &&
                            row.equipmentNames.length > 0 ? (
                              <div className="space-y-1.5">
                                {row.equipmentNames.map(
                                  (e: string, i: number) => (
                                    <div
                                      key={i}
                                      className="flex items-center gap-1.5"
                                    >
                                      <Package className="w-3 h-3 text-teal-600" />
                                      <span className="leading-snug font-medium">
                                        {e}
                                      </span>
                                    </div>
                                  ),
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
                                row.booking.status,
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
                      colSpan={
                        user?.role === "staff" && !hasRole("chairman") ? 13 : 12
                      }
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

        {}
        <div className="block sm:hidden">
          {(() => {
            let scheduleData =
              user?.role === "staff" && !hasRole("chairman")
                ? myAssignedBookings
                : bookingStats;

            if (user?.role === "admin" && user?.branchId && scheduleData) {
              scheduleData = scheduleData.filter((booking: any) => {
                const bookingBranch =
                  booking.branch?._id ||
                  booking.branch ||
                  booking.bookingBranch;
                return String(bookingBranch) === String(user.branchId);
              });
            }

            if (!scheduleData || scheduleData.length === 0) {
              return (
                <div className="text-center py-8 text-gray-500">
                  No scheduled bookings
                </div>
              );
            }

            const cards = [...scheduleData]
              .flatMap((b: any) => {
                const perServiceEntries =
                  Array.isArray(b.functionDetailsList) &&
                  b.functionDetailsList.length
                    ? b.functionDetailsList
                    : b.servicesSchedule?.length
                      ? b.servicesSchedule
                      : b.services?.length
                        ? b.services.map((svc: any) => ({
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

                let entriesToRender = perServiceEntries;
                if (user?.role === "staff" && !hasRole("chairman")) {
                  entriesToRender = perServiceEntries.filter((svc: any) => {
                    const assigned =
                      svc.assignedStaff || svc.staffAssignment || [];
                    if (Array.isArray(assigned)) {
                      return assigned.some((s: any) => {
                        const staffIdToCheck = String(s._id || s);
                        return (
                          (user.staffId &&
                            staffIdToCheck === String(user.staffId)) ||
                          staffIdToCheck === String(user.id)
                        );
                      });
                    }
                    return false;
                  });
                } else if (user?.role === "client") {
                  const clientEmail = user.email;
                  const isMainClient =
                    (b.client &&
                      (b.client.email === clientEmail ||
                        String(b.client._id) === String(user.id))) ||
                    b.email === clientEmail ||
                    String(b.client) === String(user.id);

                  if (!isMainClient) {
                    entriesToRender = perServiceEntries.filter((svc: any) => {
                      const outsourceStaffList = svc.outsourceStaff || [];
                      const isStaffMatch =
                        Array.isArray(outsourceStaffList) &&
                        outsourceStaffList.some((os: any) => {
                          const osId = String(
                            os.personId?._id || os.personId || "",
                          );
                          const osEmail = os.personId?.email || os.email;
                          if (user.id && osId && String(user.id) === osId)
                            return true;
                          if (osEmail && clientEmail && osEmail === clientEmail)
                            return true;
                          return false;
                        });

                      if (isStaffMatch) return true;

                      const outsourceEquipmentList =
                        svc.outsourceEquipment || [];
                      const isEquipmentMatch =
                        Array.isArray(outsourceEquipmentList) &&
                        outsourceEquipmentList.some((oe: any) => {
                          const providerId = String(
                            oe.rentingFromPersonId?._id ||
                              oe.rentingFromPersonId ||
                              "",
                          );
                          const providerEmail =
                            oe.rentingFromPersonId?.email || oe.email;
                          if (
                            user.id &&
                            providerId &&
                            String(user.id) === providerId
                          )
                            return true;
                          if (
                            providerEmail &&
                            clientEmail &&
                            providerEmail === clientEmail
                          )
                            return true;
                          return false;
                        });

                      return isEquipmentMatch;
                    });
                  }
                }

                return entriesToRender.map((serviceEntry: any) => {
                  const rawDate = serviceEntry.date;
                  const d = rawDate ? new Date(rawDate) : null;

                  const serviceName =
                    serviceEntry.service ||
                    serviceEntry.serviceName ||
                    serviceEntry.name ||
                    serviceEntry.title ||
                    "Service";
                  const serviceType = Array.isArray(serviceEntry.serviceType)
                    ? serviceEntry.serviceType.join(", ")
                    : serviceEntry.serviceType || serviceEntry.type || "";
                  const displayService = serviceType
                    ? `${serviceName} (${serviceType})`
                    : serviceName;

                  const serviceStaffNames: string[] = [];
                  if (Array.isArray(serviceEntry.assignedStaff)) {
                    serviceEntry.assignedStaff.forEach((staffId: any) => {
                      const staff = staffStats.find(
                        (s: any) => s._id === (staffId._id || staffId),
                      );
                      if (staff) serviceStaffNames.push(staff.name);
                      else if (typeof staffId === "object" && staffId.name)
                        serviceStaffNames.push(staffId.name);
                      else if (typeof staffId === "string") {
                        const s2 = staffStats.find(
                          (s: any) => s._id === staffId,
                        );
                        if (s2) serviceStaffNames.push(s2.name);
                      }
                    });
                  }

                  if (
                    Array.isArray(serviceEntry.outsourceStaff) &&
                    serviceEntry.outsourceStaff.length > 0
                  ) {
                    serviceEntry.outsourceStaff.forEach((os: any) => {
                      if (!os) return;
                      if (typeof os === "string") serviceStaffNames.push(os);
                      else if (os.name)
                        serviceStaffNames.push(
                          os.name ||
                            `${os.firstName || ""} ${os.lastName || ""}`.trim(),
                        );
                      else if (os.clientId && os.name)
                        serviceStaffNames.push(os.name);
                    });
                  }

                  const equipmentNames: string[] = [];
                  if (Array.isArray(serviceEntry.inventorySelection)) {
                    serviceEntry.inventorySelection.forEach((inv: any) => {
                      if (!inv) return;
                      if (typeof inv === "object" && inv.name)
                        equipmentNames.push(inv.name);
                      else if (typeof inv === "string") {
                        const resolved = inventoryIdToName.get(inv);
                        if (resolved) equipmentNames.push(resolved);
                        else equipmentNames.push(inv);
                      }
                    });
                  }

                  if (
                    Array.isArray(serviceEntry.outsourceEquipment) &&
                    serviceEntry.outsourceEquipment.length > 0
                  ) {
                    serviceEntry.outsourceEquipment.forEach((oe: any) => {
                      if (!oe) return;
                      if (typeof oe === "string") equipmentNames.push(oe);
                      else if (oe.name) equipmentNames.push(oe.name);
                      else if (oe.itemName) equipmentNames.push(oe.itemName);
                    });
                  }

                  return {
                    booking: b,
                    dateObj: d,
                    service: displayService,
                    event: serviceEntry.event || "",
                    venue: serviceEntry.venue || b.functionDetails?.venue || {},
                    time: serviceEntry.time || b.functionDetails?.time || {},
                    serviceStaffNames,
                    crewPhotos: {
                      ...outsourcePhotos(serviceEntry, clientPhotos),
                      ...Object.fromEntries(
                        (serviceEntry.assignedStaff || [])
                          .filter(
                            (person: any) =>
                              person &&
                              typeof person === "object" &&
                              person.name &&
                              person.avatarUrl,
                          )
                          .map((person: any) => [person.name, person.avatarUrl]),
                      ),
                    },
                    equipmentNames,
                  };
                });
              })
              .filter((row: any) => {
                if (!row.dateObj) return false;
                const dOnly = new Date(
                  row.dateObj.getFullYear(),
                  row.dateObj.getMonth(),
                  row.dateObj.getDate(),
                ).getTime();
                if (dOnly < startOfToday) return false;
                const rowStatus = String(
                  row.booking?.status || "",
                ).toLowerCase();
                if (rowStatus === "enquiry" || rowStatus === "cancelled")
                  return false;
                return true;
              })
              .sort(
                (a: any, b: any) => a.dateObj.getTime() - b.dateObj.getTime(),
              );

            const formatMobileScheduleDate = (dateObj: Date) => {
              const weekday = dateObj.toLocaleDateString("en-IN", {
                weekday: "short",
              });
              const day = dateObj.getDate();
              const month = dateObj.toLocaleDateString("en-IN", {
                month: "long",
              });
              const year = dateObj.getFullYear();
              return `${weekday} ${day} ${month} ${year}`;
            };

            return cards.map((row: any, idx: number) => {
              return (
                <div
                  key={`${row.booking._id}-${idx}`}
                  className="crm-mobile-booking-card rounded-xl border border-gray-200 overflow-hidden shadow-sm mb-3"
                >
                  {}
                  <div className="crm-mobile-booking-header flex items-center justify-between px-4 py-3 bg-[#0f1f3d]">
                    <span className="text-white font-bold text-sm tracking-wide">
                      {row.dateObj
                        ? formatMobileScheduleDate(row.dateObj)
                        : "—"}
                    </span>
                    <span
                      className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                        row.booking.status === "confirmed" ||
                        row.booking.status === "completed"
                          ? "bg-green-400 text-green-900"
                          : row.booking.status === "cancelled"
                            ? "bg-red-400 text-red-900"
                            : "bg-amber-400 text-amber-900"
                      }`}
                    >
                      {(row.booking.status || "pending")
                        .charAt(0)
                        .toUpperCase() +
                        (row.booking.status || "pending").slice(1)}
                    </span>
                  </div>

                  {}
                  <div className="crm-mobile-booking-body bg-white px-4 py-3 space-y-2">
                    <p className="text-xs text-gray-400 uppercase tracking-wide font-medium">
                      {row.booking.bookingNumber || row.booking._id}
                    </p>

                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">Customer</span>
                      <span className="font-semibold text-gray-900 text-right">
                        <ClientName name={row.booking.client?.name} id={row.booking.client?._id} />
                      </span>
                    </div>
                    {(user?.role === "staff" || hasRole("chairman")) &&
                      row.booking.client?.phone && (
                        <div className="flex justify-between text-sm">
                          <span className="text-gray-500">Phone</span>
                          <span className="font-medium text-gray-800">
                            {row.booking.client.phone}
                          </span>
                        </div>
                      )}
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">Event</span>
                      <span className="font-medium text-gray-800">
                        {row.event && (
                          <span className="text-black font-medium">
                            {row.event}
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">Service</span>
                      <span className="font-medium text-gray-800 text-right max-w-[60%]">
                        {row.service || "—"}
                      </span>
                    </div>
                    {(row.venue?.name || row.venue?.address) && (
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-500">Venue</span>
                        <span className="font-medium text-gray-800 text-right max-w-[60%]">
                          {[row.venue?.name, row.venue?.address]
                            .filter(Boolean)
                            .join(", ")}
                        </span>
                      </div>
                    )}
                    {(row.time?.start || row.time?.end) && (
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-500">Time</span>
                        <span className="font-medium text-gray-800">
                          {[row.time?.start, row.time?.end]
                            .filter(Boolean)
                            .join(" – ")}
                        </span>
                      </div>
                    )}
                    {row.serviceStaffNames.length > 0 && (
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-500">Crew</span>
                        <span className="font-medium text-gray-800 text-right max-w-[60%]">
                          <CrewNames
                            names={row.serviceStaffNames}
                            staff={staffStats}
                            photos={row.crewPhotos}
                          />
                        </span>
                      </div>
                    )}
                    {row.equipmentNames.length > 0 && (
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-500">Equipment</span>
                        <span className="font-medium text-gray-800 text-right max-w-[60%]">
                          {row.equipmentNames.join(", ")}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            });
          })()}
        </div>
      </section>
    </div>
  );
};

export default Dashboard;

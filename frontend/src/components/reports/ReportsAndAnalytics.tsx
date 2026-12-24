import ClientName from "../dashboard/ClientName";
import { exportTabularData } from "../../utils/uiEnhancer";
import { notify } from "../ui/Feedback";
import { useEffect, useState } from "react";
import {
  BarChart3,
  Plus,
  TrendingUp,
  IndianRupee,
  Users,
  Calendar,
  Camera,
  Download,
  Filter,
  PieChart,
  Target,
  Award,
  MapPin,
  ChevronDown,
} from "lucide-react";
import { useNotification } from "../../contexts/NotificationContext";
import { useAuth } from "../../contexts/AuthContext";
import {
  clientAPI,
  branchAPI,
  staffAPI,
  bookingAPI,
  inventoryAPI,
} from "../../services/api";

const ReportsAndAnalytics = () => {
  const [activeTab, setActiveTab] = useState("overview");
  const [filterPeriod, setFilterPeriod] = useState("month");
  const [filterBranch, setFilterBranch] = useState("all");
  const { addNotification } = useNotification();

  const [isFilterPeriodDropdownOpen, setIsFilterPeriodDropdownOpen] =
    useState(false);
  const [isFilterBranchDropdownOpen, setIsFilterBranchDropdownOpen] =
    useState(false);
  const [isEntityTypeDropdownOpen, setIsEntityTypeDropdownOpen] =
    useState(false);
  const [isSelectedEntityDropdownOpen, setIsSelectedEntityDropdownOpen] =
    useState(false);

  const [entityType, setEntityType] = useState<"client" | "branch" | "staff">(
    "client",
  );
  const [options, setOptions] = useState<
    Array<{ value: string; label: string }>
  >([]);
  const [selectedEntityId, setSelectedEntityId] = useState("");
  const [entityDetails, setEntityDetails] = useState<any | null>(null);
  const [clientBookings, setClientBookings] = useState<any[] | null>(null);
  const [clientInvoices, setClientInvoices] = useState<any[] | null>(null);
  const [branchStaff, setBranchStaff] = useState<any[] | null>(null);
  const [branchInventory, setBranchInventory] = useState<any[] | null>(null);
  const [branchBookings, setBranchBookings] = useState<any[] | null>(null);
  const [staffBookings, setStaffBookings] = useState<any[] | null>(null);
  const [staffAttendance, setStaffAttendance] = useState<any[] | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const { user } = useAuth();

  const clientTotalSpent =
    clientInvoices?.reduce(
      (sum, inv) => sum + Number(inv.paid || inv.total || 0),
      0,
    ) ?? 0;
  const clientBookingsCount = clientBookings?.length ?? 0;

  const mergedClientHistory = (() => {
    if (!clientBookings && !clientInvoices) return [];
    const bookings = (clientBookings || []).map((b: any) => ({
      type: "booking",
      id: b._id,
      date: b.date || b.createdAt,
      title: b.serviceName || b.title || `Booking ${b._id}`,
      amount: b.amount || 0,
      status: b.status,
      raw: b,
    }));

    const invoices = (clientInvoices || []).map((inv: any) => ({
      type: "invoice",
      id: inv._id,
      date: inv.paidAt || inv.createdAt || inv.date,
      title: `Invoice ${inv._id}`,
      amount: inv.total || inv.paid || 0,
      status: inv.status || "invoice",
      raw: inv,
    }));

    return [...bookings, ...invoices].sort(
      (a, b) =>
        new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime(),
    );
  })();

  useEffect(() => {
    const loadOptions = async () => {
      try {
        if (entityType === "client") {
          const res = await clientAPI.getClients();
          const list = getArrayFromResponse(res);
          list.sort((a: any, b: any) =>
            (a.name || "").localeCompare(b.name || ""),
          );
          setOptions(
            list.map((c: any) => ({
              value: c._id,
              label: `${c.name || c.email} (${c.phone || ""})`,
            })),
          );
        } else if (entityType === "branch") {
          const res = await branchAPI.getBranches();
          const list = getArrayFromResponse(res);
          list.sort((a: any, b: any) =>
            (a.name || "").localeCompare(b.name || ""),
          );
          setOptions(
            list.map((b: any) => ({
              value: b._id,
              label: `${b.name || b.code}`,
            })),
          );
        } else if (entityType === "staff") {
          const res = await staffAPI.getStaff();
          const list = getArrayFromResponse(res);
          list.sort((a: any, b: any) =>
            (a.name || "").localeCompare(b.name || ""),
          );
          setOptions(
            list.map((s: any) => ({ value: s._id, label: `${s.name}` })),
          );
        }
      } catch (err: any) {
        addNotification({
          type: "error",
          title: "Load failed",
          message: err.message || "Could not load options",
        });
      }
    };

    loadOptions();
  }, [entityType]);

  const loadEntityDetails = async () => {
    if (!selectedEntityId) return;
    setLoadingDetails(true);
    setEntityDetails(null);
    setClientBookings(null);
    setClientInvoices(null);
    setBranchStaff(null);
    setBranchInventory(null);
    setBranchBookings(null);
    setStaffBookings(null);
    setStaffAttendance(null);

    try {
      if (entityType === "client") {
        const detailsRes = await clientAPI.getClient(selectedEntityId);
        const details = getSingleFromResponse(detailsRes);
        setEntityDetails(details);
        const bookingsRes = await clientAPI.getClientBookings(selectedEntityId);
        setClientBookings(getArrayFromResponse(bookingsRes));
        const invoicesRes = await clientAPI.getClientInvoices(selectedEntityId);
        setClientInvoices(getArrayFromResponse(invoicesRes));
      } else if (entityType === "branch") {
        const detailsRes = await branchAPI.getBranch(selectedEntityId);
        const details = getSingleFromResponse(detailsRes);
        setEntityDetails(details);
        const staffRes = await staffAPI.getStaff({ branch: selectedEntityId });
        setBranchStaff(getArrayFromResponse(staffRes));
        const inventoryRes = await inventoryAPI.getInventory({
          branch: selectedEntityId,
        });
        setBranchInventory(getArrayFromResponse(inventoryRes));
        const bookingsRes = await bookingAPI.getBookings({
          branch: selectedEntityId,
        });
        setBranchBookings(getArrayFromResponse(bookingsRes));
      } else if (entityType === "staff") {
        const detailsRes = await staffAPI.getStaffMember(selectedEntityId);
        const details = getSingleFromResponse(detailsRes);
        setEntityDetails(details);
        const bookingsRes =
          await bookingAPI.getBookingsForStaff(selectedEntityId);
        setStaffBookings(getArrayFromResponse(bookingsRes));
        const attendanceRes =
          await staffAPI.getStaffAttendance(selectedEntityId);
        setStaffAttendance(getArrayFromResponse(attendanceRes));
      }
    } catch (err: any) {
      addNotification({
        type: "error",
        title: "Failed",
        message: err.message || "Could not load details",
      });
    } finally {
      setLoadingDetails(false);
    }
  };

  function getArrayFromResponse(res: any) {
    if (!res) return [];
    if (Array.isArray(res)) return res;
    if (Array.isArray(res.data)) return res.data;
    if (Array.isArray(res.items)) return res.items;
    if (Array.isArray(res.docs)) return res.docs;

    const val = Object.values(res).find((v: any) => Array.isArray(v));
    return Array.isArray(val) ? val : [];
  }

  function getSingleFromResponse(res: any) {
    if (!res) return null;
    if (res.data && typeof res.data === "object" && !Array.isArray(res.data))
      return res.data;
    return res;
  }

  const overviewStats = {
    totalRevenue: 485750,
    totalBookings: 342,
    activeClients: 156,
    completionRate: 94.2,
    avgProjectValue: 1420,
    customerSatisfaction: 4.7,
    monthlyGrowth: 18.5,
    yearlyGrowth: 45.2,
  };

  const monthlyPerformance = [
    {
      month: "Jul 2023",
      revenue: 38000,
      bookings: 28,
      clients: 22,
      satisfaction: 4.5,
    },
    {
      month: "Aug 2023",
      revenue: 42000,
      bookings: 32,
      clients: 26,
      satisfaction: 4.6,
    },
    {
      month: "Sep 2023",
      revenue: 39000,
      bookings: 29,
      clients: 24,
      satisfaction: 4.4,
    },
    {
      month: "Oct 2023",
      revenue: 45000,
      bookings: 35,
      clients: 28,
      satisfaction: 4.7,
    },
    {
      month: "Nov 2023",
      revenue: 48000,
      bookings: 38,
      clients: 31,
      satisfaction: 4.6,
    },
    {
      month: "Dec 2023",
      revenue: 52000,
      bookings: 42,
      clients: 34,
      satisfaction: 4.8,
    },
    {
      month: "Jan 2024",
      revenue: 55000,
      bookings: 45,
      clients: 37,
      satisfaction: 4.7,
    },
  ];

  const branchPerformance = [
    {
      branch: "Manhattan",
      revenue: 125000,
      bookings: 89,
      staff: 8,
      satisfaction: 4.8,
      growth: 22.5,
      topService: "Wedding Photography",
    },
    {
      branch: "Brooklyn",
      revenue: 98000,
      bookings: 72,
      staff: 6,
      satisfaction: 4.6,
      growth: 18.2,
      topService: "Corporate Events",
    },
    {
      branch: "Queens",
      revenue: 87000,
      bookings: 65,
      staff: 7,
      satisfaction: 4.7,
      growth: 15.8,
      topService: "Family Portraits",
    },
    {
      branch: "Los Angeles",
      revenue: 112000,
      bookings: 78,
      staff: 10,
      satisfaction: 4.9,
      growth: 25.1,
      topService: "Fashion Photography",
    },
  ];

  const serviceAnalytics = [
    {
      service: "Wedding Photography",
      bookings: 89,
      revenue: 178000,
      avgPrice: 2000,
      satisfaction: 4.9,
      growth: 28.5,
      color: "bg-pink-500",
    },
    {
      service: "Corporate Events",
      bookings: 67,
      revenue: 134000,
      avgPrice: 2000,
      satisfaction: 4.6,
      growth: 15.2,
      color: "bg-blue-500",
    },
    {
      service: "Family Portraits",
      bookings: 124,
      revenue: 62000,
      avgPrice: 500,
      satisfaction: 4.8,
      growth: 22.1,
      color: "bg-emerald-500",
    },
    {
      service: "Product Photography",
      bookings: 45,
      revenue: 67500,
      avgPrice: 1500,
      satisfaction: 4.5,
      growth: 35.8,
      color: "bg-purple-500",
    },
    {
      service: "Fashion Photography",
      bookings: 17,
      revenue: 44200,
      avgPrice: 2600,
      satisfaction: 4.7,
      growth: 42.3,
      color: "bg-amber-500",
    },
  ];

  const staffPerformance = [
    {
      name: "Alex Rodriguez",
      role: "Senior Photographer",
      branch: "Manhattan",
      bookings: 45,
      revenue: 89000,
      satisfaction: 4.9,
      punctuality: 98,
      taskCompletion: 96,
      overallScore: 4.8,
    },
    {
      name: "Sarah Chen",
      role: "Video Editor",
      branch: "Brooklyn",
      bookings: 38,
      revenue: 76000,
      satisfaction: 4.7,
      punctuality: 95,
      taskCompletion: 98,
      overallScore: 4.7,
    },
    {
      name: "Mike Johnson",
      role: "Assistant Photographer",
      branch: "Queens",
      bookings: 52,
      revenue: 62400,
      satisfaction: 4.6,
      punctuality: 92,
      taskCompletion: 94,
      overallScore: 4.4,
    },
    {
      name: "David Kim",
      role: "Senior Photographer",
      branch: "Los Angeles",
      bookings: 41,
      revenue: 82000,
      satisfaction: 4.8,
      punctuality: 97,
      taskCompletion: 95,
      overallScore: 4.7,
    },
  ];

  const clientAnalytics = [
    {
      segment: "Wedding Clients",
      count: 89,
      avgSpend: 2000,
      retention: 85,
      satisfaction: 4.9,
      growth: 28.5,
    },
    {
      segment: "Corporate Clients",
      count: 34,
      avgSpend: 3940,
      retention: 92,
      satisfaction: 4.6,
      growth: 15.2,
    },
    {
      segment: "Individual Clients",
      count: 156,
      avgSpend: 650,
      retention: 78,
      satisfaction: 4.7,
      growth: 22.1,
    },
    {
      segment: "Commercial Clients",
      count: 23,
      avgSpend: 2935,
      retention: 88,
      satisfaction: 4.5,
      growth: 35.8,
    },
  ];

  const financialBreakdown = {
    revenue: {
      services: 425000,
      equipment: 35000,
      training: 15000,
      other: 10750,
    },
    expenses: {
      salaries: 185000,
      equipment: 95000,
      rent: 48000,
      marketing: 25000,
      utilities: 18000,
      other: 15000,
    },
  };

  const handleGenerateReport = () => {
    addNotification({
      type: "success",
      title: "Report Generated",
      message: "Custom report has been generated and is ready for download",
    });
  };

  const handleExportData = (origin: HTMLElement) => {
    void origin;
    exportTabularData("Monthly performance", ["Month", "Revenue", "Bookings", "Clients", "Satisfaction"],
      monthlyPerformance.map(r => [r.month, String(r.revenue), String(r.bookings), String(r.clients), String(r.satisfaction)]), "xls")
      .catch(error => notify.error(error.message || "Export failed"));
  };

  const maxRevenue = Math.max(...monthlyPerformance.map((m) => m.revenue));
  const maxBookings = Math.max(...monthlyPerformance.map((m) => m.bookings));

  return (
    <div className="space-y-6">
      {}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center space-y-4 sm:space-y-0">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Reports & Analytics
          </h1>
          <p className="text-gray-600 mt-1">
            Business intelligence and performance analytics
          </p>
        </div>
        <div className="flex space-x-3">
          <button
            onClick={e => handleExportData(e.currentTarget)}
            className="bg-emerald-600 text-white px-4 py-2 rounded-lg hover:bg-emerald-700 transition-all duration-200 flex items-center"
          >
            <Download className="w-4 h-4 mr-2" />
            Export Data
          </button>
          <button
            onClick={handleGenerateReport}
            className="btn-primary px-6 py-2 transition-all duration-200 flex items-center"
          >
            <Plus className="w-5 h-5 mr-2" />
            Generate Report
          </button>
        </div>
      </div>

      {}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="card">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Revenue</p>
              <p className="text-3xl font-bold text-gray-900">
                ₹{overviewStats.totalRevenue.toLocaleString()}
              </p>
              <div className="flex items-center mt-2">
                <TrendingUp className="w-4 h-4 text-emerald-600 mr-1" />
                <span className="text-sm text-emerald-600 font-medium">
                  +{overviewStats.monthlyGrowth}%
                </span>
              </div>
            </div>
            <div className="icon-circle icon-bg-5 p-3 rounded-lg">
              <IndianRupee className="w-6 h-6 text-white" />
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">
                Total Bookings
              </p>
              <p className="text-3xl font-bold text-gray-900">
                {overviewStats.totalBookings}
              </p>
              <div className="flex items-center mt-2">
                <TrendingUp className="w-4 h-4 text-primary mr-1" />
                <span className="text-sm text-primary font-medium">+12.3%</span>
              </div>
            </div>
            <div className="icon-circle icon-bg-1 p-3 rounded-lg">
              <Calendar className="w-6 h-6 text-white" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">
                Active Clients
              </p>
              <p className="text-3xl font-bold text-gray-900">
                {overviewStats.activeClients}
              </p>
              <div className="flex items-center mt-2">
                <TrendingUp className="w-4 h-4 text-purple-600 mr-1" />
                <span className="text-sm text-purple-600 font-medium">
                  +8.7%
                </span>
              </div>
            </div>
            <div className="bg-purple-500 p-3 rounded-lg">
              <Users className="w-6 h-6 text-white" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Satisfaction</p>
              <p className="text-3xl font-bold text-gray-900">
                {overviewStats.customerSatisfaction}
              </p>
              <div className="flex items-center mt-2">
                <Award className="w-4 h-4 text-amber-600 mr-1" />
                <span className="text-sm text-amber-600 font-medium">
                  Excellent
                </span>
              </div>
            </div>
            <div className="bg-amber-500 p-3 rounded-lg">
              <Award className="w-6 h-6 text-white" />
            </div>
          </div>
        </div>
      </div>

      {}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        <div className="border-b border-gray-200">
          <nav className="flex space-x-8 px-6">
            {[
              { id: "overview", name: "Overview", icon: BarChart3 },
              { id: "branches", name: "Branch Performance", icon: MapPin },
              { id: "services", name: "Service Analytics", icon: Camera },
              { id: "staff", name: "Staff Performance", icon: Users },
              { id: "clients", name: "Client Analytics", icon: Target },
              { id: "entity", name: "Entity Report", icon: Target },
              { id: "financial", name: "Financial Breakdown", icon: PieChart },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center py-4 px-1 border-b-2 font-medium text-sm ${
                    activeTab === tab.id
                      ? "border-blue-500 text-blue-600"
                      : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                  }`}
                >
                  <Icon className="w-4 h-4 mr-2" />
                  {tab.name}
                </button>
              );
            })}
          </nav>
        </div>

        {}
        <div className="p-6 border-b border-gray-200">
          <div className="flex flex-col sm:flex-row space-y-4 sm:space-y-0 sm:space-x-4">
            <div className="flex items-center space-x-4">
              <div className="flex items-center">
                <Filter className="w-4 h-4 text-gray-400 mr-2" />
                <div className="relative">
                  <button
                    type="button"
                    onClick={() =>
                      setIsFilterPeriodDropdownOpen(!isFilterPeriodDropdownOpen)
                    }
                    className={`flex items-center justify-between px-3 py-2 bg-white border ${
                      isFilterPeriodDropdownOpen
                        ? "border-blue-500 ring-2 ring-blue-500/20"
                        : "border-gray-300"
                    } rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-blue-400 min-w-[140px]`}
                  >
                    <span className="truncate capitalize">
                      {filterPeriod === "custom"
                        ? "Custom Range"
                        : `This ${
                            filterPeriod.charAt(0).toUpperCase() +
                            filterPeriod.slice(1)
                          }`}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-gray-400 ml-2 transition-transform duration-200 ${
                        isFilterPeriodDropdownOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isFilterPeriodDropdownOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-[60]"
                        onClick={() => setIsFilterPeriodDropdownOpen(false)}
                      />
                      <div className="absolute top-full left-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 min-w-[140px] animate-in fade-in slide-in-from-top-2 duration-200">
                        {[
                          { id: "week", label: "This Week" },
                          { id: "month", label: "This Month" },
                          { id: "quarter", label: "This Quarter" },
                          { id: "year", label: "This Year" },
                          { id: "custom", label: "Custom Range" },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setFilterPeriod(opt.id);
                              setIsFilterPeriodDropdownOpen(false);
                            }}
                            className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                              filterPeriod === opt.id
                                ? "bg-blue-50 text-blue-700 font-bold"
                                : "text-gray-700 hover:bg-blue-50/50"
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
              <div className="relative">
                <button
                  type="button"
                  onClick={() =>
                    setIsFilterBranchDropdownOpen(!isFilterBranchDropdownOpen)
                  }
                  className={`flex items-center justify-between px-3 py-2 bg-white border ${
                    isFilterBranchDropdownOpen
                      ? "border-blue-500 ring-2 ring-blue-500/20"
                      : "border-gray-300"
                  } rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-blue-400 min-w-[140px]`}
                >
                  <span className="truncate capitalize">
                    {filterBranch === "all"
                      ? "All Branches"
                      : filterBranch
                          .split("-")
                          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
                          .join(" ")}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-gray-400 ml-2 transition-transform duration-200 ${
                      isFilterBranchDropdownOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {isFilterBranchDropdownOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-[60]"
                      onClick={() => setIsFilterBranchDropdownOpen(false)}
                    />
                    <div className="absolute top-full left-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 min-w-[140px] animate-in fade-in slide-in-from-top-2 duration-200">
                      {[
                        { id: "all", label: "All Branches" },
                        { id: "manhattan", label: "Manhattan" },
                        { id: "brooklyn", label: "Brooklyn" },
                        { id: "queens", label: "Queens" },
                        { id: "los-angeles", label: "Los Angeles" },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setFilterBranch(opt.id);
                            setIsFilterBranchDropdownOpen(false);
                          }}
                          className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                            filterBranch === opt.id
                              ? "bg-blue-50 text-blue-700 font-bold"
                              : "text-gray-700 hover:bg-blue-50/50"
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
          </div>
        </div>

        <div className="p-6">
          {activeTab === "overview" && (
            <div className="space-y-6">
              {}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Revenue Trend (7 Months)
                  </h3>
                  <div className="space-y-3">
                    {monthlyPerformance.map((data) => (
                      <div key={data.month} className="space-y-2">
                        <div className="flex justify-between text-sm">
                          <span className="text-gray-600">{data.month}</span>
                          <span className="font-medium text-gray-900">
                            ${(data.revenue / 1000).toFixed(0)}k
                          </span>
                        </div>
                        <div className="bg-gray-200 rounded-full h-3">
                          <div
                            className="bg-gradient-to-r from-blue-500 to-purple-600 h-3 rounded-full transition-all duration-500"
                            style={{
                              width: `${(data.revenue / maxRevenue) * 100}%`,
                            }}
                          ></div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Booking Trend (7 Months)
                  </h3>
                  <div className="space-y-3">
                    {monthlyPerformance.map((data) => (
                      <div key={data.month} className="space-y-2">
                        <div className="flex justify-between text-sm">
                          <span className="text-gray-600">{data.month}</span>
                          <span className="font-medium text-gray-900">
                            {data.bookings} bookings
                          </span>
                        </div>
                        <div className="bg-gray-200 rounded-full h-3">
                          <div
                            className="bg-gradient-to-r from-emerald-500 to-blue-600 h-3 rounded-full transition-all duration-500"
                            style={{
                              width: `${(data.bookings / maxBookings) * 100}%`,
                            }}
                          ></div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {}
              <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">
                  Key Insights
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <div className="space-y-2">
                    <p className="text-gray-700">
                      • Revenue increased by 18.5% this month
                    </p>
                    <p className="text-gray-700">
                      • Wedding photography shows highest growth (28.5%)
                    </p>
                    <p className="text-gray-700">
                      • Customer satisfaction improved to 4.7/5
                    </p>
                    <p className="text-gray-700">
                      • Manhattan branch leads in performance
                    </p>
                  </div>
                  <div className="space-y-2">
                    <p className="text-gray-700">
                      • 94.2% project completion rate
                    </p>
                    <p className="text-gray-700">
                      • Average project value: $1,420
                    </p>
                    <p className="text-gray-700">
                      • 156 active clients this month
                    </p>
                    <p className="text-gray-700">
                      • Staff performance score: 4.6/5
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "branches" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {branchPerformance.map((branch) => (
                  <div
                    key={branch.branch}
                    className="bg-gray-50 rounded-xl border border-gray-200 p-6"
                  >
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-lg font-semibold text-gray-900">
                        {branch.branch} Branch
                      </h3>
                      <div className="flex items-center text-emerald-600">
                        <TrendingUp className="w-4 h-4 mr-1" />
                        <span className="text-sm font-medium">
                          +{branch.growth}%
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 mb-4">
                      <div>
                        <p className="text-sm text-gray-600">Revenue</p>
                        <p className="text-xl font-bold text-gray-900">
                          ${branch.revenue.toLocaleString()}
                        </p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-600">Bookings</p>
                        <p className="text-xl font-bold text-gray-900">
                          {branch.bookings}
                        </p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-600">Staff</p>
                        <p className="text-xl font-bold text-gray-900">
                          {branch.staff}
                        </p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-600">Satisfaction</p>
                        <p className="text-xl font-bold text-gray-900">
                          {branch.satisfaction}
                        </p>
                      </div>
                    </div>

                    <div className="bg-white rounded-lg p-3">
                      <p className="text-sm text-gray-600">Top Service:</p>
                      <p className="font-medium text-gray-900">
                        {branch.topService}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "services" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
                {serviceAnalytics.map((service) => (
                  <div
                    key={service.service}
                    className="bg-gray-50 rounded-xl border border-gray-200 p-6"
                  >
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center">
                        <div
                          className={`w-4 h-4 rounded-full ${service.color} mr-3`}
                        ></div>
                        <h3 className="text-lg font-semibold text-gray-900">
                          {service.service}
                        </h3>
                      </div>
                      <div className="flex items-center text-emerald-600">
                        <TrendingUp className="w-4 h-4 mr-1" />
                        <span className="text-sm font-medium">
                          +{service.growth}%
                        </span>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div className="flex justify-between">
                        <span className="text-sm text-gray-600">Bookings:</span>
                        <span className="font-medium text-gray-900">
                          {service.bookings}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-gray-600">Revenue:</span>
                        <span className="font-medium text-gray-900">
                          ${service.revenue.toLocaleString()}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-gray-600">
                          Avg Price:
                        </span>
                        <span className="font-medium text-gray-900">
                          ${service.avgPrice}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-gray-600">
                          Satisfaction:
                        </span>
                        <span className="font-medium text-gray-900">
                          {service.satisfaction}/5
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "staff" && (
            <div className="space-y-6">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Staff Member
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Branch
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Bookings
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Revenue
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Performance
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Overall Score
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {staffPerformance.map((staff) => (
                      <tr key={staff.name} className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div>
                            <div className="text-sm font-medium text-gray-900">
                              {staff.name}
                            </div>
                            <div className="text-sm text-gray-500">
                              {staff.role}
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {staff.branch}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {staff.bookings}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          ${staff.revenue.toLocaleString()}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="space-y-1">
                            <div className="flex justify-between text-xs">
                              <span>Punctuality:</span>
                              <span>{staff.punctuality}%</span>
                            </div>
                            <div className="flex justify-between text-xs">
                              <span>Completion:</span>
                              <span>{staff.taskCompletion}%</span>
                            </div>
                            <div className="flex justify-between text-xs">
                              <span>Satisfaction:</span>
                              <span>{staff.satisfaction}/5</span>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex items-center">
                            <Award className="w-4 h-4 text-yellow-400 mr-1" />
                            <span className="text-sm font-medium text-gray-900">
                              {staff.overallScore}
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "clients" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {clientAnalytics.map((segment) => (
                  <div
                    key={segment.segment}
                    className="bg-gray-50 rounded-xl border border-gray-200 p-6"
                  >
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">
                      {segment.segment}
                    </h3>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-sm text-gray-600">Client Count</p>
                        <p className="text-2xl font-bold text-gray-900">
                          {segment.count}
                        </p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-600">Avg Spend</p>
                        <p className="text-2xl font-bold text-gray-900">
                          ${segment.avgSpend}
                        </p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-600">Retention Rate</p>
                        <p className="text-2xl font-bold text-gray-900">
                          {segment.retention}%
                        </p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-600">Satisfaction</p>
                        <p className="text-2xl font-bold text-gray-900">
                          {segment.satisfaction}/5
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between">
                      <span className="text-sm text-gray-600">
                        Growth Rate:
                      </span>
                      <div className="flex items-center text-emerald-600">
                        <TrendingUp className="w-4 h-4 mr-1" />
                        <span className="font-medium">+{segment.growth}%</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "financial" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {}
                <div className="bg-gray-50 rounded-xl border border-gray-200 p-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Revenue Breakdown
                  </h3>
                  <div className="space-y-4">
                    {Object.entries(financialBreakdown.revenue).map(
                      ([category, amount]) => {
                        const total = Object.values(
                          financialBreakdown.revenue,
                        ).reduce((sum, val) => sum + val, 0);
                        const percentage = (amount / total) * 100;

                        return (
                          <div key={category} className="space-y-2">
                            <div className="flex justify-between">
                              <span className="text-sm text-gray-600 capitalize">
                                {category}:
                              </span>
                              <span className="font-medium text-gray-900">
                                ${amount.toLocaleString()}
                              </span>
                            </div>
                            <div className="bg-gray-200 rounded-full h-2">
                              <div
                                className="bg-emerald-500 h-2 rounded-full transition-all duration-500"
                                style={{ width: `${percentage}%` }}
                              ></div>
                            </div>
                            <div className="text-xs text-gray-500">
                              {percentage.toFixed(1)}% of total revenue
                            </div>
                          </div>
                        );
                      },
                    )}
                  </div>
                </div>

                {}
                <div className="bg-gray-50 rounded-xl border border-gray-200 p-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Expense Breakdown
                  </h3>
                  <div className="space-y-4">
                    {Object.entries(financialBreakdown.expenses).map(
                      ([category, amount]) => {
                        const total = Object.values(
                          financialBreakdown.expenses,
                        ).reduce((sum, val) => sum + val, 0);
                        const percentage = (amount / total) * 100;

                        return (
                          <div key={category} className="space-y-2">
                            <div className="flex justify-between">
                              <span className="text-sm text-gray-600 capitalize">
                                {category}:
                              </span>
                              <span className="font-medium text-gray-900">
                                ${amount.toLocaleString()}
                              </span>
                            </div>
                            <div className="bg-gray-200 rounded-full h-2">
                              <div
                                className="bg-red-500 h-2 rounded-full transition-all duration-500"
                                style={{ width: `${percentage}%` }}
                              ></div>
                            </div>
                            <div className="text-xs text-gray-500">
                              {percentage.toFixed(1)}% of total expenses
                            </div>
                          </div>
                        );
                      },
                    )}
                  </div>
                </div>
              </div>

              {}
              <div className="bg-gradient-to-r from-emerald-50 to-blue-50 rounded-xl p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">
                  Profit Analysis
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="text-center">
                    <p className="text-sm text-gray-600">Total Revenue</p>
                    <p className="text-2xl font-bold text-emerald-600">
                      $
                      {Object.values(financialBreakdown.revenue)
                        .reduce((sum, val) => sum + val, 0)
                        .toLocaleString()}
                    </p>
                  </div>
                  <div className="text-center">
                    <p className="text-sm text-gray-600">Total Expenses</p>
                    <p className="text-2xl font-bold text-red-600">
                      $
                      {Object.values(financialBreakdown.expenses)
                        .reduce((sum, val) => sum + val, 0)
                        .toLocaleString()}
                    </p>
                  </div>
                  <div className="text-center">
                    <p className="text-sm text-gray-600">Net Profit</p>
                    <p className="text-2xl font-bold text-blue-600">
                      $
                      {(
                        Object.values(financialBreakdown.revenue).reduce(
                          (sum, val) => sum + val,
                          0,
                        ) -
                        Object.values(financialBreakdown.expenses).reduce(
                          (sum, val) => sum + val,
                          0,
                        )
                      ).toLocaleString()}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "entity" && (
            <div className="space-y-6">
              <div className="bg-white rounded-xl border border-gray-200 p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">
                  Entity Report
                </h3>

                {}
                {user?.role === "chairman" ? (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                    <div>
                      <label className="text-sm text-gray-600">
                        Entity Type
                      </label>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() =>
                            setIsEntityTypeDropdownOpen(
                              !isEntityTypeDropdownOpen,
                            )
                          }
                          className={`w-full flex items-center justify-between px-3 py-2 bg-white border ${
                            isEntityTypeDropdownOpen
                              ? "border-blue-500 ring-2 ring-blue-500/20"
                              : "border-gray-300"
                          } rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-blue-400`}
                        >
                          <span className="truncate capitalize">
                            {entityType}
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                              isEntityTypeDropdownOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                        {isEntityTypeDropdownOpen && (
                          <>
                            <div
                              className="fixed inset-0 z-[60]"
                              onClick={() => setIsEntityTypeDropdownOpen(false)}
                            />
                            <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 animate-in fade-in slide-in-from-top-2 duration-200">
                              {[
                                { id: "client", label: "Client" },
                                { id: "branch", label: "Branch" },
                                { id: "staff", label: "Staff" },
                              ].map((opt) => (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => {
                                    setSelectedEntityId("");
                                    setEntityType(
                                      opt.id as "client" | "branch" | "staff",
                                    );
                                    setIsEntityTypeDropdownOpen(false);
                                  }}
                                  className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                                    entityType === opt.id
                                      ? "bg-blue-50 text-blue-700 font-bold"
                                      : "text-gray-700 hover:bg-blue-50/50"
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

                    <div className="md:col-span-2">
                      <label className="text-sm text-gray-600">
                        Select {entityType}
                      </label>
                      <div className="flex space-x-2">
                        <div className="relative w-full">
                          <button
                            type="button"
                            onClick={() =>
                              setIsSelectedEntityDropdownOpen(
                                !isSelectedEntityDropdownOpen,
                              )
                            }
                            className={`w-full flex items-center justify-between px-3 py-2 bg-white border ${
                              isSelectedEntityDropdownOpen
                                ? "border-blue-500 ring-2 ring-blue-500/20"
                                : "border-gray-300"
                            } rounded-lg transition-all outline-none text-sm text-gray-700 shadow-sm hover:border-blue-400`}
                          >
                            <span className="truncate">
                              {selectedEntityId
                                ? options.find(
                                    (opt) => opt.value === selectedEntityId,
                                  )?.label || selectedEntityId
                                : "-- Select --"}
                            </span>
                            <ChevronDown
                              className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                                isSelectedEntityDropdownOpen ? "rotate-180" : ""
                              }`}
                            />
                          </button>
                          {isSelectedEntityDropdownOpen && (
                            <>
                              <div
                                className="fixed inset-0 z-[60]"
                                onClick={() =>
                                  setIsSelectedEntityDropdownOpen(false)
                                }
                              />
                              <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-xl z-[70] py-1 max-h-60 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-200">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedEntityId("");
                                    setIsSelectedEntityDropdownOpen(false);
                                  }}
                                  className="w-full text-left px-4 py-2 text-sm text-gray-500 hover:bg-gray-50 border-b border-gray-50 italic"
                                >
                                  -- Select --
                                </button>
                                {options.map((opt) => (
                                  <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => {
                                      setSelectedEntityId(opt.value);
                                      setIsSelectedEntityDropdownOpen(false);
                                    }}
                                    className={`w-full text-left px-4 py-2 text-sm transition-colors border-b border-gray-50 last:border-0 ${
                                      selectedEntityId === opt.value
                                        ? "bg-blue-50 text-blue-700 font-bold"
                                        : "text-gray-700 hover:bg-blue-50/50"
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
                          className="btn-primary px-4"
                          onClick={async () => await loadEntityDetails()}
                          disabled={!selectedEntityId}
                        >
                          Load
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-sm text-gray-500 mb-4">
                    Only chairman can view full entity history.
                  </div>
                )}

                {loadingDetails && (
                  <div className="text-sm text-gray-500">
                    Loading details...
                  </div>
                )}

                {entityDetails && entityType === "client" && (
                  <div className="space-y-4">
                    {}
                    <div className="flex items-center space-x-6 bg-gradient-to-r from-white to-gray-50 p-4 rounded-lg border">
                      <div className="w-24 h-24 rounded-full bg-gray-200 flex items-center justify-center text-2xl font-bold text-gray-700">
                        {entityDetails.name
                          ?.split(" ")
                          .map((n: string) => n[0])
                          .join("")
                          .slice(0, 2)}
                      </div>
                      <div>
                        <h3 className="text-xl font-semibold">
                          {entityDetails.name}
                        </h3>
                        <div className="text-sm text-gray-600">
                          {entityDetails.email} • {entityDetails.phone}
                        </div>
                        <div className="mt-2 flex space-x-4 text-sm">
                          <div>
                            <span className="font-bold">
                              {clientBookingsCount}
                            </span>{" "}
                            bookings
                          </div>
                          <div>
                            <span className="font-bold">
                              ₹{clientTotalSpent?.toLocaleString()}
                            </span>{" "}
                            spent
                          </div>
                        </div>
                      </div>
                    </div>

                    {}
                    <div className="bg-white rounded-lg p-4 border">
                      <h4 className="font-semibold mb-3">Activity</h4>
                      {mergedClientHistory.length ? (
                        <ul className="space-y-2">
                          {mergedClientHistory.map((item: any) => (
                            <li
                              key={item.type + "-" + item.id}
                              className="p-3 border rounded-md"
                            >
                              <div className="flex justify-between items-center">
                                <div>
                                  <div className="font-medium">
                                    {item.title}
                                  </div>
                                  <div className="text-xs text-gray-500">
                                    {item.type.toUpperCase()} •{" "}
                                    {new Date(
                                      item.date || item.raw?.createdAt,
                                    ).toLocaleString()}
                                  </div>
                                </div>
                                <div className="text-sm text-gray-700">
                                  {item.amount ? `₹${item.amount}` : ""}
                                </div>
                              </div>
                              <div className="text-sm text-gray-600 mt-2">
                                Status: {item.status}
                              </div>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <div className="text-sm text-gray-500">
                          No activity to show for this client.
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {entityDetails && entityType === "branch" && (
                  <div className="space-y-4">
                    <div className="bg-gray-50 p-4 rounded-lg border">
                      <h4 className="font-semibold">Branch Details</h4>
                      <div className="text-sm text-gray-700">
                        Name: {entityDetails.name}
                      </div>
                      <div className="text-sm text-gray-700">
                        Code: {entityDetails.code}
                      </div>
                      <div className="text-sm text-gray-700">
                        Phone: {entityDetails.phone}
                      </div>
                      <div className="text-sm text-gray-700">
                        Email: {entityDetails.email}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="bg-white rounded-lg p-4 border">
                        <h5 className="font-medium mb-2">
                          Staff ({branchStaff?.length || 0})
                        </h5>
                        <ul className="text-sm text-gray-700 space-y-1">
                          {branchStaff?.map((s: any) => (
                            <li key={s._id}>{s.name}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="bg-white rounded-lg p-4 border">
                        <h5 className="font-medium mb-2">
                          Inventory ({branchInventory?.length || 0})
                        </h5>
                        <ul className="text-sm text-gray-700 space-y-1">
                          {branchInventory?.map((it: any) => (
                            <li key={it._id}>
                              {it.name} — Qty: {it.quantity}
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="bg-white rounded-lg p-4 border">
                        <h5 className="font-medium mb-2">
                          Bookings ({branchBookings?.length || 0})
                        </h5>
                        <ul className="text-sm text-gray-700 space-y-1">
                          {branchBookings?.map((b: any) => (
                            <li key={b._id}>
                              {b.client?.name ? <ClientName name={b.client.name} id={b.client._id} /> : b.client} — {b.status}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                )}

                {entityDetails && entityType === "staff" && (
                  <div className="space-y-4">
                    <div className="bg-gray-50 p-4 rounded-lg border">
                      <h4 className="font-semibold">Staff Details</h4>
                      <div className="text-sm text-gray-700">
                        Name: {entityDetails.name}
                      </div>
                      <div className="text-sm text-gray-700">
                        Email: {entityDetails.email}
                      </div>
                      {}
                      <div className="text-sm text-gray-700">
                        Branch:{" "}
                        {entityDetails.branch?.name || entityDetails.branch}
                      </div>
                    </div>

                    <div className="bg-white rounded-lg p-4 border">
                      <h5 className="font-medium mb-2">Bookings</h5>
                      {staffBookings?.length ? (
                        <ul className="space-y-2">
                          {staffBookings.map((b: any) => (
                            <li key={b._id} className="p-2 border rounded-md">
                              <div className="font-medium">
                                {b.serviceName || b.title || `Booking ${b._id}`}
                              </div>
                              <div className="text-sm text-gray-600">
                                Status: {b.status}
                              </div>
                              <div className="text-sm text-gray-600">
                                Date:{" "}
                                {new Date(
                                  b.date || b.createdAt,
                                ).toLocaleString()}
                              </div>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <div className="text-sm text-gray-500">
                          No bookings found for this staff member.
                        </div>
                      )}
                    </div>

                    <div className="bg-white rounded-lg p-4 border">
                      <h5 className="font-medium mb-2">Attendance</h5>
                      {staffAttendance?.length ? (
                        <ul className="text-sm text-gray-700 space-y-1">
                          {staffAttendance.map((a: any) => (
                            <li key={a._id}>
                              {new Date(a.date).toLocaleDateString("en-GB")} —{" "}
                              {a.status || a.type || "Present"}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <div className="text-sm text-gray-500">
                          No attendance records found.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ReportsAndAnalytics;

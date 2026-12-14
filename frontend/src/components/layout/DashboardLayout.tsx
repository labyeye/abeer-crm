import { useState, useEffect, lazy, Suspense } from "react";
import { useAuth } from "../../contexts/AuthContext";
import Sidebar from "./Sidebar";
import Header from "./Header";

const Dashboard = lazy(() => import("../dashboard/Dashboard"));
const StaffManagement = lazy(() => import("../staff/StaffManagement"));
const BookingManagement = lazy(() => import("../bookings/BookingManagement"));
const AssignedBookings = lazy(() => import("../bookings/AssignedBookings"));
const ClientManagement = lazy(() => import("../clients/ClientManagement"));
const FinanceManagement = lazy(() => import("../finance/FinanceManagement"));
const ReceivePayment = lazy(() => import("../finance/ReceivePayment"));
const InventoryManagement = lazy(() => import("../inventory/InventoryManagement"));
const AttendanceManagement = lazy(() => import("../attendance/AttendanceManagement"));
const BranchManagement = lazy(() => import("../branch/BranchManagement"));
const SpecialReports = lazy(() => import("../../pages/SpecialReports"));
const SalaryManagement = lazy(() => import("../staff/SalaryManagement"));
const AdvancedAnalytics = lazy(() => import("../analytics/AdvancedAnalytics"));
const CategoryManagement = lazy(() => import("../catalog/CategoryManagement"));
const AIInsights = lazy(() =>
  import("../ai/AIInsights").then((m) => ({ default: m.AIInsights })),
);
const EnhancedAutomation = lazy(() =>
  import("../automation/EnhancedAutomation").then((m) => ({ default: m.EnhancedAutomation })),
);
const SystemIntegration = lazy(() =>
  import("../integration/SystemIntegration").then((m) => ({ default: m.SystemIntegration })),
);
const DailyExpenses = lazy(() => import("../dailyExpenses/DailyExpenses"));
const LoanManagement = lazy(() => import("../loans/LoanManagement"));
const ReimbursementManagement = lazy(() => import("../reimbursement/ReimbursementManagement"));
const StaffLocationTracking = lazy(() => import("../../pages/StaffLocationTracking"));
const ProfilePage = lazy(() => import("../profile/ProfilePage"));
const WhatsAppLogs = lazy(() => import("../whatsapp/WhatsAppLogs"));
const ActivityLogs = lazy(() => import("../activity/ActivityLogs"));
const WhatsAppFeedbackPage = lazy(() => import("../whatsapp/WhatsAppFeedbackPage"));

const DashboardLayout = () => {
  const { user } = useAuth();

  const getInitialTab = () => {
    const path = (window.location.pathname || "").replace(/\/$/, "");
    const map: Record<string, string> = {
      "/": "dashboard",
      "/dashboard": "dashboard",
      "/company": "company",
      "/branch": "company",
      "/staff": "staff",
      "/salary-management": "salary",
      "/my-salary": "my-salary",
      "/bookings": "bookings",
      "/my-bookings": "my-bookings",
      "/clients": "clients",
      "/finance": "finance",
      "/receive-payments": "receive-payments",
      "/inventory": "inventory",
      "/attendance": "attendance",
      "/my-attendance": "my-attendance",
      "/daily-expenses": "daily-expenses",
      "/analytics": "analytics",
      "/loans": "loans",
      "/request-loan": "request-loan",
      "/reimbursements": "reimbursements",
      "/request-reimbursement": "request-reimbursement",
      "/categories": "categories",
      "/special-reports": "special-reports",
      "/location-tracking": "location-tracking",
      "/profile": "profile",
      "/whatsapp-logs": "whatsapp-logs",
      "/activity-logs": "activity-logs",
    };
    return map[path] || "dashboard";
  };

  const [activeTab, setActiveTab] = useState(getInitialTab());
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const hasAccess = (allowedRoles: string[]): boolean => {
    if (!user) return false;

    if (allowedRoles.includes(user.role)) return true;

    if (user.additionalRoles && user.additionalRoles.length > 0) {
      return user.additionalRoles.some((role) => allowedRoles.includes(role));
    }
    return false;
  };

  const renderContent = () => {
    switch (activeTab) {
      case "dashboard":
        return <Dashboard />;

      case "company":
        if (!hasAccess(["chairman"])) return <Dashboard />;
        return <BranchManagement />;

      case "staff":
        if (!hasAccess(["chairman", "admin"])) return <Dashboard />;
        return <StaffManagement />;

      case "salary":
        if (!hasAccess(["chairman", "admin"])) return <Dashboard />;
        return <SalaryManagement />;

      case "my-salary":
        if (!hasAccess(["staff"])) return <Dashboard />;
        return <SalaryManagement />;

      case "clients":
        if (!hasAccess(["chairman", "admin"])) return <Dashboard />;
        return <ClientManagement />;

      case "bookings":
        if (!hasAccess(["chairman", "admin"])) return <Dashboard />;
        return <BookingManagement />;

      case "my-bookings":
        if (!hasAccess(["staff", "client"])) return <Dashboard />;
        return <AssignedBookings />;

      case "finance":
        if (!hasAccess(["chairman", "admin"])) return <Dashboard />;
        return <FinanceManagement />;

      case "loans":
        if (!hasAccess(["chairman", "admin"])) return <Dashboard />;
        return <LoanManagement />;

      case "request-loan":
        if (!hasAccess(["client"])) return <Dashboard />;
        return <LoanManagement />;

      case "reimbursements":
        if (!hasAccess(["chairman", "admin"])) return <Dashboard />;
        return <ReimbursementManagement />;

      case "request-reimbursement":
        if (!hasAccess(["staff", "client"])) return <Dashboard />;
        return <ReimbursementManagement />;

      case "receive-payments":
        if (!hasAccess(["chairman", "admin", "client"])) return <Dashboard />;
        return <ReceivePayment />;

      case "inventory":
        if (!hasAccess(["chairman", "admin"])) return <Dashboard />;
        return <InventoryManagement />;

      case "attendance":
        if (!hasAccess(["chairman", "admin"])) return <Dashboard />;
        return <AttendanceManagement />;

      case "my-attendance":
        if (!hasAccess(["staff"])) return <Dashboard />;
        return <AttendanceManagement />;

      case "daily-expenses":
        if (!hasAccess(["chairman", "admin"])) return <Dashboard />;
        return <DailyExpenses />;

      case "categories":
        if (!hasAccess(["chairman", "admin"])) return <Dashboard />;
        return <CategoryManagement />;

      case "special-reports":
        if (!hasAccess(["chairman", "admin", "staff", "client"]))
          return <Dashboard />;
        return <SpecialReports />;

      case "analytics":
        if (!hasAccess(["chairman", "admin"])) return <Dashboard />;
        return <AdvancedAnalytics />;
      case "ai-insights":
        if (!hasAccess(["chairman", "admin"])) return <Dashboard />;
        return <AIInsights />;
      case "automation":
        if (!hasAccess(["chairman", "admin"])) return <Dashboard />;
        return <EnhancedAutomation />;
      case "integrations":
        if (!hasAccess(["chairman", "admin"])) return <Dashboard />;
        return <SystemIntegration />;

      case "location-tracking":
        if (!hasAccess(["chairman", "admin"])) return <Dashboard />;
        return <StaffLocationTracking />;

      case "profile":
        return <ProfilePage />;

      case "activity-logs":
        if (!hasAccess(["chairman", "admin"])) return <Dashboard />;
        return <ActivityLogs />;

      case "whatsapp-logs":
        if (!hasAccess(["chairman", "admin"])) return <Dashboard />;
        return <WhatsAppLogs />;

      case "whatsapp-feedback":
        if (!hasAccess(["chairman", "admin"])) return <Dashboard />;
        return <WhatsAppFeedbackPage />;

      default:
        return <Dashboard />;
    }
  };

  useEffect(() => {
    const path = (window.location.pathname || "").replace(/\/$/, "");
    const map: Record<string, string> = {
      "/": "dashboard",
      "/dashboard": "dashboard",
      "/company": "company",
      "/branch": "company",
      "/staff": "staff",
      "/salary-management": "salary",
      "/my-salary": "my-salary",
      "/bookings": "bookings",
      "/my-bookings": "my-bookings",
      "/clients": "clients",
      "/finance": "finance",
      "/receive-payments": "receive-payments",
      "/inventory": "inventory",
      "/attendance": "attendance",
      "/my-attendance": "my-attendance",
      "/daily-expenses": "daily-expenses",
      "/analytics": "analytics",
      "/loans": "loans",
      "/request-loan": "request-loan",
      "/reimbursements": "reimbursements",
      "/request-reimbursement": "request-reimbursement",
      "/categories": "categories",
      "/special-reports": "special-reports",
      "/location-tracking": "location-tracking",
      "/profile": "profile",
      "/whatsapp-logs": "whatsapp-logs",
      "/activity-logs": "activity-logs",
    };
    if (map[path]) setActiveTab(map[path]);
  }, []);

  useEffect(() => {
    const reverseMap: Record<string, string> = {
      dashboard: "/",
      company: "/company",
      staff: "/staff",
      salary: "/salary-management",
      "my-salary": "/my-salary",
      bookings: "/bookings",
      "my-bookings": "/my-bookings",
      clients: "/clients",
      finance: "/finance",
      "receive-payments": "/receive-payments",
      inventory: "/inventory",
      attendance: "/attendance",
      "my-attendance": "/my-attendance",
      "daily-expenses": "/daily-expenses",
      analytics: "/analytics",
      loans: "/loans",
      "request-loan": "/request-loan",
      reimbursements: "/reimbursements",
      "request-reimbursement": "/request-reimbursement",
      categories: "/categories",
      "special-reports": "/special-reports",
      "location-tracking": "/location-tracking",
      profile: "/profile",
      "whatsapp-logs": "/whatsapp-logs",
      "activity-logs": "/activity-logs",
    };
    const next = reverseMap[activeTab] || "/";
    try {
      window.history.replaceState({}, "", next);
    } catch (e) {}
  }, [activeTab]);

  return (
    <div className="flex h-screen bg-gray-50">
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        isOpen={sidebarOpen}
        setIsOpen={setSidebarOpen}
      />

      <div className="flex-1 flex flex-col overflow-hidden">
        <Header setSidebarOpen={setSidebarOpen} setActiveTab={setActiveTab} />

        <main className="flex-1 overflow-auto bg-gray-50 p-4">
          <div className="w-full max-w-full mx-auto px-0 sm:px-6 lg:px-8">
            <Suspense
              fallback={<div className="p-8 text-center text-gray-500">Loading…</div>}
            >
              {renderContent()}
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
};

export default DashboardLayout;

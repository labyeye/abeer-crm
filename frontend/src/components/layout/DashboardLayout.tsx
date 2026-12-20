import { useState, useEffect } from "react";
import { useAuth } from "../../contexts/AuthContext";
import Sidebar from "./Sidebar";
import Header from "./Header";
import Dashboard from "../dashboard/Dashboard";
import StaffManagement from "../staff/StaffManagement";
import IdCardDesigner from "../idCards/IdCardDesigner";
import BookingManagement from "../bookings/BookingManagement";
import AssignedBookings from "../bookings/AssignedBookings";
import ClientManagement from "../clients/ClientManagement";
import FinanceManagement from "../finance/FinanceManagement";
import ReceivePayment from "../finance/ReceivePayment";
import InventoryManagement from "../inventory/InventoryManagement";
import AttendanceManagement from "../attendance/AttendanceManagement";
import BranchManagement from "../branch/BranchManagement";
import SpecialReports from "../../pages/SpecialReports";
import SalaryManagement from "../staff/SalaryManagement";
import AdvancedAnalytics from "../analytics/AdvancedAnalytics";
import CategoryManagement from "../catalog/CategoryManagement";
import { AIInsights } from "../ai/AIInsights";
import { EnhancedAutomation } from "../automation/EnhancedAutomation";
import { SystemIntegration } from "../integration/SystemIntegration";
import DailyExpenses from "../dailyExpenses/DailyExpenses";
import LoanManagement from "../loans/LoanManagement";
import ReimbursementManagement from "../reimbursement/ReimbursementManagement";
import StaffLocationTracking from "../../pages/StaffLocationTracking";
import ProfilePage from "../profile/ProfilePage";
import WhatsAppInbox from "../whatsapp/WhatsAppInbox";
import WhatsAppLogs from "../whatsapp/WhatsAppLogs";
import ActivityLogs from "../activity/ActivityLogs";
import WhatsAppFeedbackPage from "../whatsapp/WhatsAppFeedbackPage";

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
      "/id-card-designer": "id-card-designer",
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
      "/whatsapp-inbox": "whatsapp-inbox",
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

      case "id-card-designer":
        if (!hasAccess(["chairman", "admin"])) {
          return <p className="p-4">You do not have access to ID Card Designer.</p>;
        }
        return <IdCardDesigner />;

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

      case "whatsapp-inbox":
        if (!hasAccess(["chairman", "admin"])) return <Dashboard />;
        return <WhatsAppInbox />;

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
      "/id-card-designer": "id-card-designer",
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
      "/whatsapp-inbox": "whatsapp-inbox",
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
      "id-card-designer": "/id-card-designer",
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
      "whatsapp-inbox": "/whatsapp-inbox",
      "whatsapp-logs": "/whatsapp-logs",
      "activity-logs": "/activity-logs",
    };
    const next = reverseMap[activeTab] || "/";
    try {
      window.history.replaceState({}, "", next);
    } catch (e) {}
  }, [activeTab]);

  const pageTitles: Record<string, string> = {
    dashboard: "Dashboard Overview",
    company: "Branches",
    staff: "Crew Management",
    "id-card-designer": "ID Card Designer",
    salary: "Salary Management",
    "my-salary": "My Salary",
    clients: "Clients",
    bookings: "All Bookings",
    "my-bookings": "My Bookings",
    finance: "Finances",
    loans: "Loans",
    "request-loan": "Request Loan",
    reimbursements: "Reimbursements",
    "request-reimbursement": "Request Reimbursement",
    "receive-payments": "Payments",
    inventory: "Inventory",
    attendance: "Attendance",
    "my-attendance": "My Attendance",
    "daily-expenses": "Expenses",
    categories: "Service Categories",
    "special-reports": "Reports",
    "location-tracking": "Observer",
    profile: "Profile",
    "activity-logs": "Activity Logs",
    "whatsapp-inbox": "WhatsApp Inbox",
    "whatsapp-logs": "WhatsApp Logs",
    "whatsapp-feedback": "Feedback",
    analytics: "Analytics",
    "ai-insights": "AI Insights",
    automation: "Automation",
    integrations: "Integrations",
  };

  const navigateToTab = (tab: string) => {
    if (tab === "id-card-designer") {
      window.history.replaceState({}, "", "/id-card-designer");
    }
    setActiveTab(tab);
  };

  return (
    <div className={`crm-layout flex h-screen ${activeTab === "dashboard" ? "crm-dashboard-view" : "crm-workspace-view"}`}>
      <Sidebar
        activeTab={activeTab}
        setActiveTab={navigateToTab}
        isOpen={sidebarOpen}
        setIsOpen={setSidebarOpen}
      />

      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <main className="crm-main flex-1 overflow-auto">
          <Header dashboard title={pageTitles[activeTab] || activeTab}
            setSidebarOpen={setSidebarOpen} setActiveTab={navigateToTab} />
          <div
            key={activeTab}
            className={`w-full max-w-full mx-auto ${activeTab === "dashboard" ? "" : "crm-workspace-content"}`}
          >
            {renderContent()}
          </div>
        </main>
      </div>
    </div>
  );
};

export default DashboardLayout;

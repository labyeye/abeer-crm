import { useState, useEffect } from "react";
import { useAuth } from "../../contexts/AuthContext";
import Sidebar from "./Sidebar";
import Header from "./Header";
import Dashboard from "../dashboard/Dashboard";
import StaffManagement from "../staff/StaffManagement";
import BookingManagement from "../bookings/BookingManagement";
import AssignedBookings from "../bookings/AssignedBookings";
import ClientManagement from "../clients/ClientManagement";
import FinanceManagement from "../finance/FinanceManagement";
import ReceivePayment from "../finance/ReceivePayment";
import InventoryManagement from "../inventory/InventoryManagement";
import AttendanceManagement from "../attendance/AttendanceManagement";
import BranchManagement from "../branch/BranchManagement";
import SpecialReports from "../../pages/SpecialReports";
import TaskManagement from "../tasks/TaskManagement";
import SalaryManagement from "../staff/SalaryManagement";
import AdvancedAnalytics from "../analytics/AdvancedAnalytics";
import CategoryManagement from "../catalog/CategoryManagement";
import { AIInsights } from "../ai/AIInsights";
import { EnhancedAutomation } from "../automation/EnhancedAutomation";
import { SystemIntegration } from "../integration/SystemIntegration";
import DailyExpenses from "../dailyExpenses/DailyExpenses";
import LoanManagement from "../loans/LoanManagement";
import ReimbursementManagement from "../reimbursement/ReimbursementManagement";

const DashboardLayout = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // RBAC: Check if user has access to a specific tab
  const hasAccess = (tabId: string, allowedRoles: string[]): boolean => {
    if (!user) return false;
    return allowedRoles.includes(user.role);
  };

  const renderContent = () => {
    switch (activeTab) {
      case "dashboard":
        return <Dashboard />;

      // Branch Management - Chairman only
      case "company":
        if (!hasAccess("company", ["chairman"])) return <Dashboard />;
        return <BranchManagement />;

      // Staff Management - Chairman & Branch Admin
      case "staff":
        if (!hasAccess("staff", ["chairman", "admin"])) return <Dashboard />;
        return <StaffManagement />;

      // Salary Management - Chairman & Branch Admin
      case "salary":
        if (!hasAccess("salary", ["chairman", "admin"])) return <Dashboard />;
        return <SalaryManagement />;

      // My Salary - Staff only
      case "my-salary":
        if (!hasAccess("my-salary", ["staff"])) return <Dashboard />;
        return <SalaryManagement />;

      // Client Management - Chairman & Branch Admin
      case "clients":
        if (!hasAccess("clients", ["chairman", "admin"])) return <Dashboard />;
        return <ClientManagement />;

      // All Bookings - Chairman & Branch Admin
      case "bookings":
        if (!hasAccess("bookings", ["chairman", "admin"])) return <Dashboard />;
        return <BookingManagement />;

      // My Bookings - Staff & Client
      case "my-bookings":
        if (!hasAccess("my-bookings", ["staff", "client"]))
          return <Dashboard />;
        return <AssignedBookings />;

      // Finance - Chairman & Branch Admin
      case "finance":
        if (!hasAccess("finance", ["chairman", "admin"])) return <Dashboard />;
        return <FinanceManagement />;

      // Loan Management - Chairman & Branch Admin
      case "loans":
        if (!hasAccess("loans", ["chairman", "admin"])) return <Dashboard />;
        return <LoanManagement />;

      // Request Loan - Professional Client
      case "request-loan":
        if (!hasAccess("request-loan", ["client"])) return <Dashboard />;
        return <LoanManagement />;

      // Reimbursement Management - Chairman & Branch Admin
      case "reimbursements":
        if (!hasAccess("reimbursements", ["chairman", "admin"]))
          return <Dashboard />;
        return <ReimbursementManagement />;

      // Request Reimbursement - Staff & Professional Client
      case "request-reimbursement":
        if (!hasAccess("request-reimbursement", ["staff"]))
          return <Dashboard />;
        return <ReimbursementManagement />;

      // Receive Payments - Chairman & Branch Admin
      case "receive-payments":
        if (!hasAccess("receive-payments", ["chairman", "admin"]))
          return <Dashboard />;
        return <ReceivePayment />;

      // Inventory - Chairman & Branch Admin
      case "inventory":
        if (!hasAccess("inventory", ["chairman", "admin"]))
          return <Dashboard />;
        return <InventoryManagement />;

      // Attendance Management - Chairman & Branch Admin
      case "attendance":
        if (!hasAccess("attendance", ["chairman", "admin"]))
          return <Dashboard />;
        return <AttendanceManagement />;

      // My Attendance - Staff only
      case "my-attendance":
        if (!hasAccess("my-attendance", ["staff"])) return <Dashboard />;
        return <AttendanceManagement />;

      // Tasks
      case "tasks":
        if (!hasAccess("tasks", ["chairman", "admin", "staff"]))
          return <Dashboard />;
        return <TaskManagement />;

      // Expenses - Chairman & Branch Admin
      case "daily-expenses":
        if (!hasAccess("daily-expenses", ["chairman", "admin"]))
          return <Dashboard />;
        return <DailyExpenses />;

      // Categories - Chairman & Branch Admin
      case "categories":
        if (!hasAccess("categories", ["chairman", "admin"]))
          return <Dashboard />;
        return <CategoryManagement />;

      // Reports - Chairman & Branch Admin
      case "special-reports":
        if (!hasAccess("special-reports", ["chairman", "admin"]))
          return <Dashboard />;
        return <SpecialReports />;

      // Legacy routes
      case "analytics":
        if (!hasAccess("analytics", ["chairman", "admin"]))
          return <Dashboard />;
        return <AdvancedAnalytics />;
      case "ai-insights":
        if (!hasAccess("ai-insights", ["chairman", "admin"]))
          return <Dashboard />;
        return <AIInsights />;
      case "automation":
        if (!hasAccess("automation", ["chairman", "admin"]))
          return <Dashboard />;
        return <EnhancedAutomation />;
      case "integrations":
        if (!hasAccess("integrations", ["chairman", "admin"]))
          return <Dashboard />;
        return <SystemIntegration />;

      default:
        return <Dashboard />;
    }
  };

  // Map URL paths to tabs so deep links work - RBAC updated
  useEffect(() => {
    const path = (window.location.pathname || "").replace(/\/$/, "");
    const map: Record<string, string> = {
      "/": "dashboard",
      "/dashboard": "dashboard",
      "/company": "company",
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
      "/tasks": "tasks",
      "/daily-expenses": "daily-expenses",
      "/analytics": "analytics",
      "/loans": "loans",
      "/request-loan": "request-loan",
      "/reimbursements": "reimbursements",
      "/request-reimbursement": "request-reimbursement",
      "/categories": "categories",
      "/special-reports": "special-reports",
    };
    if (map[path]) setActiveTab(map[path]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // On login or user change, set a sensible default tab per role:
  // - chairman: show the main dashboard
  // - staff: show 'my-bookings' (their personal view)
  // - client: show 'my-bookings'
  useEffect(() => {
    if (!user) return;
    if (user.role === 'chairman') setActiveTab('dashboard');
    else if (user.role === 'staff') setActiveTab('my-bookings');
    else if (user.role === 'client') setActiveTab('my-bookings');
    else setActiveTab('dashboard');
  }, [user]);

  // Keep the URL in sync with the active tab (so clicks update the path)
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
      tasks: "/tasks",
      "daily-expenses": "/daily-expenses",
      analytics: "/analytics",
      loans: "/loans",
      "request-loan": "/request-loan",
      reimbursements: "/reimbursements",
      "request-reimbursement": "/request-reimbursement",
      categories: "/categories",
      "special-reports": "/special-reports",
    };
    const next = reverseMap[activeTab] || "/";
    try {
      window.history.replaceState({}, "", next);
    } catch (e) {
      // ignore
    }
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
        <Header setSidebarOpen={setSidebarOpen} />

        <main className="flex-1 overflow-auto bg-gray-50 p-6">
          {/* Use full available width to reduce large left/right gaps */}
          <div className="w-full max-w-full mx-auto px-4 sm:px-6 lg:px-8">
            {renderContent()}
          </div>
        </main>
      </div>
    </div>
  );
};

export default DashboardLayout;

import { useState, useEffect } from 'react';
import Sidebar from './Sidebar';
import Header from './Header';
import Dashboard from '../dashboard/Dashboard';
import StaffManagement from '../staff/StaffManagement';
import BookingManagement from '../bookings/BookingManagement';
import AssignedBookings from '../bookings/AssignedBookings';
import ClientManagement from '../clients/ClientManagement';
import FinanceManagement from '../finance/FinanceManagement';
import ReceivePayment from '../finance/ReceivePayment';
import InventoryManagement from '../inventory/InventoryManagement';
import AttendanceManagement from '../attendance/AttendanceManagement';
import BranchManagement from '../branch/BranchManagement';
import SpecialReports from '../../pages/SpecialReports';
import ProfilePage from '../profile/ProfilePage';
import TaskManagement from '../tasks/TaskManagement';
import SalaryManagement from '../staff/SalaryManagement';
import AdvancedAnalytics from '../analytics/AdvancedAnalytics';
import CategoryManagement from '../catalog/CategoryManagement';
import { AIInsights } from '../ai/AIInsights';
import { EnhancedAutomation } from '../automation/EnhancedAutomation';
import { SystemIntegration } from '../integration/SystemIntegration';
import DailyExpenses from '../dailyExpenses/DailyExpenses';
import LoanManagement from '../loans/LoanManagement';
import ReimbursementManagement from '../reimbursement/ReimbursementManagement';

const DashboardLayout = () => {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const renderContent = () => {
    switch (activeTab) {
      case 'dashboard':
        return <Dashboard />;
      case 'staff':
        return <StaffManagement />;
      case 'bookings':
        return <BookingManagement />;
      case 'assigned-bookings':
        return <AssignedBookings />;
      case 'clients':
        return <ClientManagement />;
      case 'finance':
        return <FinanceManagement />;
      case 'receive-payments':
        return <ReceivePayment />;
      case 'inventory':
        return <InventoryManagement />;
      case 'attendance':
        return <AttendanceManagement />;
      case 'salary':
        return <SalaryManagement />;
      // quotations removed - functionality moved into bookings
      case 'tasks':
        return <TaskManagement />;
      case 'production':
        return <DailyExpenses />; 
      case 'analytics':
        return <AdvancedAnalytics />;
      case 'loans':
        return <LoanManagement />;
      case 'reimbursements':
        return <ReimbursementManagement />;
      case 'categories':
        return <CategoryManagement />;
      case 'ai-insights':
        return <AIInsights />;
      case 'automation':
        return <EnhancedAutomation />;
      case 'integrations':
        return <SystemIntegration />;
      case 'company':
        return <BranchManagement />;
      case 'special-reports':
        return <SpecialReports />;
      case 'profile':
        return <ProfilePage />;
      case 'daily-expenses':
        return <DailyExpenses />;
      default:
        return <Dashboard />;
    }
  };

  // Map URL paths to tabs so deep links work (e.g. /salary-management)
  useEffect(() => {
    const path = (window.location.pathname || '').replace(/\/$/, '');
    const map: Record<string, string> = {
      '/': 'dashboard',
      '/dashboard': 'dashboard',
      '/staff': 'staff',
      '/salary-management': 'salary',
      '/bookings': 'bookings',
      '/assigned-bookings': 'assigned-bookings',
      '/clients': 'clients',
      '/finance': 'finance',
      '/receive-payments': 'receive-payments',
      '/inventory': 'inventory',
      '/attendance': 'attendance',
      '/tasks': 'tasks',
      '/daily-expenses': 'daily-expenses',
      '/analytics': 'analytics',
      '/loans': 'loans',
      '/reimbursements': 'reimbursements',
      '/categories': 'categories',
      '/special-reports': 'special-reports',
      '/profile': 'profile',
    };
    if (map[path]) setActiveTab(map[path]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the URL in sync with the active tab (so clicks update the path)
  useEffect(() => {
    const reverseMap: Record<string, string> = {
      dashboard: '/',
      staff: '/staff',
      salary: '/salary-management',
      bookings: '/bookings',
      'assigned-bookings': '/assigned-bookings',
      clients: '/clients',
      finance: '/finance',
      'receive-payments': '/receive-payments',
      inventory: '/inventory',
      attendance: '/attendance',
      tasks: '/tasks',
      'daily-expenses': '/daily-expenses',
      analytics: '/analytics',
      loans: '/loans',
      reimbursements: '/reimbursements',
      categories: '/categories',
      'special-reports': '/special-reports',
      profile: '/profile',
    };
    const next = reverseMap[activeTab] || '/';
    try {
      window.history.replaceState({}, '', next);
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
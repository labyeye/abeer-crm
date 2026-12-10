import React from "react";
import {
  LayoutDashboard,
  Users,
  Calendar,
  UserCheck,
  IndianRupee,
  CreditCard,
  Package,
  Building2,
  X,
  Clock,
  FileText,
  Star,
  HandCoins,
  Wallet,
  MapPin,
  MessageCircle,
  Activity,
} from "lucide-react";
import WhatsAppIcon from "../ui/WhatsAppIcon";
import { useAuth } from "../../contexts/AuthContext";
import logo from "../../images/abeer-mobile.png";
interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
}

const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  isOpen,
  setIsOpen,
}) => {
  const { user } = useAuth();

  const menuItems = [
    {
      id: "dashboard",
      name: "Dashboard",
      icon: LayoutDashboard,
      permission: "dashboard",
      roles: ["chairman", "admin", "staff", "client"],
      color: "primary",
    },

    {
      id: "company",
      name: "Branches",
      icon: Building2,
      permission: "company_manage",
      roles: ["chairman"],
      color: "purple",
    },

    {
      id: "staff",
      name: "Crew Management",
      icon: Users,
      permission: "staff_manage",
      roles: ["chairman", "admin"],
      color: "teal",
    },

    {
      id: "salary",
      name: "Salary Management",
      icon: IndianRupee,
      permission: "salary_manage",
      roles: ["chairman", "admin"],
      color: "teal",
    },

    {
      id: "my-salary",
      name: "My Salary",
      icon: IndianRupee,
      permission: "own_salary",
      roles: ["staff"],
      color: "teal",
    },

    {
      id: "clients",
      name: "Clients",
      icon: UserCheck,
      permission: "clients",
      roles: ["chairman", "admin"],
      color: "success",
    },

    {
      id: "bookings",
      name: "All Bookings",
      icon: Calendar,
      permission: "bookings",
      roles: ["chairman", "admin"],
      color: "secondary",
    },

    {
      id: "my-bookings",
      name: "My Bookings",
      icon: Calendar,
      permission: "own_bookings",
      roles: ["staff", "client"],
      color: "secondary",
    },

    {
      id: "finance",
      name: "Finances",
      icon: IndianRupee,
      permission: "finance",
      roles: ["chairman", "admin"],
      color: "warning",
    },

    {
      id: "loans",
      name: "Loans",
      icon: HandCoins,
      permission: "loans",
      roles: ["chairman", "admin"],
      color: "indigo",
    },

    {
      id: "request-loan",
      name: "Request Loan",
      icon: HandCoins,
      permission: "request_loan",
      roles: [],
      color: "indigo",
    },

    {
      id: "reimbursements",
      name: "Reimbursements",
      icon: Wallet,
      permission: "reimbursements",
      roles: ["chairman", "admin"],
      color: "emerald",
    },

    {
      id: "request-reimbursement",
      name: "Request Reimbursement",
      icon: Wallet,
      permission: "request_reimbursement",
      roles: ["staff", "client"],
      color: "emerald",
    },

    {
      id: "receive-payments",
      name: "Payments",
      icon: CreditCard,
      permission: "payments",
      roles: ["chairman", "admin", "client"],
      color: "success",
    },

    {
      id: "inventory",
      name: "Inventory",
      icon: Package,
      permission: "inventory",
      roles: ["chairman", "admin"],
      color: "indigo",
    },

    {
      id: "attendance",
      name: "Attendance",
      icon: Clock,
      permission: "attendance",
      roles: ["chairman", "admin"],
      color: "pink",
    },

    {
      id: "my-attendance",
      name: "My Attendance",
      icon: Clock,
      permission: "own_attendance",
      roles: ["staff"],
      color: "pink",
    },

    {
      id: "location-tracking",
      name: "Observer",
      icon: MapPin,
      permission: "location_tracking",
      roles: ["chairman", "admin"],
      color: "blue",
    },

    {
      id: "daily-expenses",
      name: "Expenses",
      icon: IndianRupee,
      permission: "daily_expenses",
      roles: ["chairman", "admin"],
      color: "error",
    },

    {
      id: "categories",
      name: "Service Categories",
      icon: Star,
      permission: "categories",
      roles: ["chairman", "admin"],
      color: "purple",
    },

    {
      id: "special-reports",
      name: "Reports",
      icon: FileText,
      permission: "special_reports",
      roles: ["chairman", "admin", "staff", "client"],
      color: "purple",
    },

    {
      id: "activity-logs",
      name: "Activity Logs",
      icon: Activity,
      roles: ["chairman", "admin"],
      color: "primary",
    },
    {
      id: "whatsapp-logs",
      name: "WhatsApp Logs",
      icon: WhatsAppIcon,
      permission: "whatsapp_logs",
      roles: ["chairman", "admin"],
      color: "success",
    },
    {
      id: "whatsapp-feedback",
      name: "Feedback",
      icon: MessageCircle,
      roles: ["chairman", "admin"],
      color: "success",
    },
  ];

  const filteredMenuItems = menuItems.filter((item) => {
    if (!item.roles) return true;
    return item.roles.includes(user?.role || "");
  });

  return (
    <>
      {}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 z-20 lg:hidden"
          onClick={() => setIsOpen(false)}
        />
      )}

      {}
      <div
        className={`
        fixed inset-y-0 left-0 z-30 w-64 bg-white shadow-sm transform transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static lg:inset-0 flex flex-col
        ${isOpen ? "translate-x-0" : "-translate-x-full"}
      `}
      >
        {}
        <div className="px-6 py-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-auto h-16 rounded-xl flex items-center justify-center">
                <img src={logo} alt="Logo" className="w-auto h-10" />
              </div>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              className="p-1 rounded-lg hover:bg-gray-100 transition-colors lg:hidden"
            >
              <X className="w-5 h-5 text-gray-600" />
            </button>
          </div>
        </div>

        {}
        <nav className="flex-1 px-3 overflow-y-auto">
          <div className="space-y-0.5 pb-4">
            {filteredMenuItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id);
                    setIsOpen(false);
                  }}
                  className={`
                    w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-150
                    ${
                      isActive
                        ? "bg-[#243b81] text-white shadow-sm hover:bg-primary"
                        : "text-gray-600"
                    }
                  `}
                >
                  <div className="bg-[#E2EDF8] rounded-md w-8 h-8 flex items-center justify-center">
                    <Icon
                      className={`w-[18px] h-[18px] ${
                        isActive ? "text-primary" : "text-gray-500"
                      }`}
                    />
                  </div>
                  <span
                    className={`text-[13px] font-medium ${
                      isActive ? "text-white" : "text-gray-700"
                    }`}
                  >
                    {item.name}
                  </span>
                  {item.id === "notifications" && (
                    <span className="ml-auto w-5 h-5 bg-red-500 text-white text-[10px] font-semibold rounded-full flex items-center justify-center">
                      3
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </>
  );
};

export default Sidebar;

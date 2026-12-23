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
  ChevronDown,
  Contact,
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
      id: "id-card-designer",
      name: "ID Card Designer",
      icon: Contact,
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
      id: "whatsapp-inbox",
      name: "WhatsApp Inbox",
      icon: WhatsAppIcon,
      roles: ["chairman", "admin"],
      color: "success",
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

  const [collapsed, setCollapsed] = React.useState<string[]>([]);
  const groups = [
    { name: "Overview", ids: ["dashboard"] },
    { name: "Operations", ids: ["company", "bookings", "my-bookings", "clients", "categories", "inventory"] },
    { name: "People", ids: ["staff", "id-card-designer", "attendance", "my-attendance", "location-tracking", "salary", "my-salary"] },
    { name: "Finance", ids: ["finance", "receive-payments", "daily-expenses", "loans", "request-loan", "reimbursements", "request-reimbursement"] },
    { name: "Reports", ids: ["special-reports"] },
    { name: "WhatsApp", ids: ["whatsapp-inbox", "whatsapp-logs"] },
  ];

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
        crm-sidebar fixed inset-y-0 left-0 z-30 w-64 shrink-0 transform transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static lg:inset-0 flex flex-col
        ${isOpen ? "translate-x-0" : "-translate-x-full"}
      `}
      >
        {}
        <div className="crm-sidebar-brand px-5 py-5">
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
        <nav aria-label="Main navigation" className="flex-1 px-3 overflow-y-auto">
          <div className="crm-nav-groups">
            {(() => {
              let navIndex = 0;
              return groups.map((group) => {
                const items = filteredMenuItems.filter((item) => group.ids.includes(item.id));
                if (!items.length) return null;
                const isCollapsed = collapsed.includes(group.name);
                return (
                  <section key={group.name} className="crm-nav-group">
                    <button
                      className="crm-group-toggle"
                      aria-expanded={!isCollapsed}
                      onClick={() => setCollapsed((previous) =>
                        previous.includes(group.name)
                          ? previous.filter((name) => name !== group.name)
                          : [...previous, group.name]
                      )}
                    >
                      <span>{group.name}</span>
                      <ChevronDown size={13} className={isCollapsed ? "-rotate-90" : ""} />
                    </button>
                    <div className={`crm-group-content ${isCollapsed ? "is-collapsed" : ""}`} aria-hidden={isCollapsed}>
                      <div className="crm-group-inner">
                    {items.map((item) => {
                      const Icon = item.icon;
                      const isActive = activeTab === item.id;
                      const currentIndex = navIndex++;
                      return (
                        <button
                          key={item.id}
                          tabIndex={isCollapsed ? -1 : undefined}
                          aria-current={isActive ? "page" : undefined}
                          style={{ "--nav-i": currentIndex } as React.CSSProperties}
                          onClick={() => {
                            setActiveTab(item.id);
                            setIsOpen(false);
                          }}
                          className={`crm-nav-item ${isActive ? "is-active" : ""}`}
                        >
                          <span className="crm-nav-icon"><Icon size={16} /></span>
                          <span className="text-[13px] font-medium">{item.name}</span>
                        </button>
                      );
                    })}
                      </div>
                    </div>
                  </section>
                );
              });
            })()}
          </div>
        </nav>
      </div>
    </>
  );
};

export default Sidebar;

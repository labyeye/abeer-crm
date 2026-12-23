import React, { useState, useEffect } from "react";
import { Menu, LogOut, User, ChevronDown } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { useNotification } from "../../contexts/NotificationContext";
import { staffAPI, clientAPI } from "../../services/api";
import logo from "../../images/abeer-mobile.png";
interface HeaderProps {
  dashboard?: boolean;
  title?: string;
  setSidebarOpen: (open: boolean) => void;
  setActiveTab: (tab: string) => void;
}

const Header: React.FC<HeaderProps> = ({ dashboard = false, title = "Dashboard Overview", setSidebarOpen, setActiveTab }) => {
  const [showUserMenu, setShowUserMenu] = useState(false);
  const { user, logout } = useAuth();
  const { addNotification } = useNotification();
  const [profileImage, setProfileImage] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;

    if (user.avatar) {
      setProfileImage(user.avatar);
      return;
    }

    const fetchImage = async () => {
      try {
        if (
          user.role === "staff" ||
          user.role === "admin" ||
          user.role === "chairman"
        ) {
          if (user.staffId) {
            const res = await staffAPI.getStaffMember(user.staffId);
            const staff = res.data || res;
            if (staff?.avatarUrl) setProfileImage(staff.avatarUrl);
          } else {
            const res = await staffAPI.getStaff();
            const list = Array.isArray(res)
              ? res
              : res?.data || res?.staff || [];
            if (Array.isArray(list)) {
              const found = list.find(
                (s: any) =>
                  s.user === user.id ||
                  s.user?._id === user.id ||
                  s.email === user.email,
              );
              if (found?.avatarUrl) setProfileImage(found.avatarUrl);
            }
          }
        } else if (user.role === "client") {
          const res = await clientAPI.getClient(user.id);
          const client = res.data || res;

          if (client?.avatar || client?.logo || client?.image) {
            setProfileImage(client.avatar || client.logo || client.image);
          }
        }
      } catch (err) {
        console.error("Failed to fetch profile image", err);
      }
    };

    fetchImage();
  }, [user]);

  const handleLogout = () => {
    logout();
    addNotification({
      type: "success",
      title: "Logged Out",
      message: "You have been successfully logged out.",
    });
  };
  return (
    <header className={`header crm-header ${dashboard ? "crm-page-header" : ""}`}>
      <div className="flex items-center justify-between px-6 py-4">
        {}
        <div className="flex items-center">
          <button
            onClick={() => setSidebarOpen(true)}
            className="p-2 rounded-lg hover:bg-neutral-100 lg:hidden transition-colors"
          >
            <Menu className="w-5 h-5 text-neutral-600" />
          </button>
          {dashboard && (
            <div className="crm-dashboard-heading">
              <h1>{title}</h1>
            </div>
          )}
        </div>

        {}
        <div className="flex items-center space-x-4">
          {!dashboard && <div className="flex items-center space-x-2 lg:hidden">
            <img src={logo} alt="Logo" className="w-auto h-10" />
          </div>}

          {}
          <div className="relative">
            <button
              onClick={() => setShowUserMenu(!showUserMenu)}
              className="flex items-center space-x-3 p-2.5 rounded-lg hover:bg-neutral-100 transition-colors"
            >
              {profileImage || user?.avatar ? (
                <img
                  src={profileImage || user?.avatar}
                  alt={user?.name}
                  className="w-8 h-8 rounded-full object-cover ring-2 ring-primary-200"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-gradient-to-r from-primary-500 to-primary-600 flex items-center justify-center shadow-sm">
                  <span className="text-white font-semibold text-sm">
                    {user?.name
                      ?.split(/[^\p{L}\p{N}]+/u)
                      .map((n) => n[0] || "")
                      .join("")
                      .slice(0, 2)}
                  </span>
                </div>
              )}
              <span className="crm-user-name text-neutral-700 font-medium hidden sm:block">
                {user?.name}
              </span>
              <ChevronDown className="w-4 h-4 text-neutral-500" />
            </button>
            {showUserMenu && (
              <div className="crm-dropdown-panel absolute right-0 mt-2 w-44 bg-white rounded-xl shadow-xl border border-neutral-200 z-50">
                <div className="p-2">
                  <button
                    onClick={() => {
                      setActiveTab("profile");
                      setShowUserMenu(false);
                    }}
                    className="w-full flex items-center px-3 py-2.5 text-sm text-neutral-700 hover:bg-neutral-100 rounded-lg transition-colors"
                  >
                    <User className="w-4 h-4 mr-3 flex-shrink-0 text-neutral-500" />
                    <span className="font-medium">Profile</span>
                  </button>

                  <hr className="my-2 border-neutral-200" />
                  <button
                    onClick={handleLogout}
                    className="w-full flex items-center px-3 py-2.5 text-sm text-error-600 hover:bg-error-50 rounded-lg transition-colors"
                  >
                    <LogOut className="w-4 h-4 mr-3 flex-shrink-0" />
                    <span className="font-medium">Logout</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

export default Header;

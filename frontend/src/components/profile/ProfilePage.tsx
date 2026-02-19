import { useState } from "react";
import {
  User,
  MapPin,
  Calendar,
  Camera,
  Edit,
  Save,
  X,
  Building,
  Star,
  Clock,
  IndianRupee,
  Shield,
  Eye,
  EyeOff,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { useNotification } from "../../contexts/NotificationContext";
import { authAPI } from "../../services/api";

const ProfilePage = () => {
  const { user } = useAuth();
  const { addNotification } = useNotification();
  const [isEditing, setIsEditing] = useState(false);
  const [activeTab, setActiveTab] = useState("profile");
  const [showPassword, setShowPassword] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const [profileData, setProfileData] = useState({
    name: user?.name || "",
    email: user?.email || "",
    phone: "+1 (555) 0123",
    address: "123 Photography Street, New York, NY 10001",
    bio: "Passionate photographer with 8+ years of experience in wedding and corporate photography.",
    specializations: [
      "Wedding Photography",
      "Corporate Events",
      "Portrait Sessions",
    ],
    joinDate: "2020-01-15",
    emergencyContact: "+1 (555) 0124",
    emergencyContactName: "Jane Doe (Spouse)",
    bankAccount: "****-****-****-1234",
    taxId: "TX123456789",
  });

  const [securitySettings, setSecuritySettings] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
    twoFactorEnabled: true,
    emailNotifications: true,
    smsNotifications: false,
    loginAlerts: true,
  });

  const recentActivity = [
    {
      id: 1,
      type: "project",
      title: "Wedding Photography Completed",
      description: "Johnson Family Wedding - Central Park",
      date: "2024-01-15",
      status: "completed",
    },
    {
      id: 2,
      type: "payment",
      title: "Payment Received",
      description: "$2,500 from Corporate Event",
      date: "2024-01-14",
      status: "received",
    },
    {
      id: 3,
      type: "booking",
      title: "New Booking Assigned",
      description: "Family Portrait Session",
      date: "2024-01-13",
      status: "assigned",
    },
    {
      id: 4,
      type: "review",
      title: "Client Review Received",
      description: "5-star rating from Sarah Johnson",
      date: "2024-01-12",
      status: "positive",
    },
  ];

  const upcomingTasks = [
    {
      id: 1,
      title: "Corporate Headshots",
      client: "Tech Innovations Inc.",
      date: "2024-01-25",
      time: "10:00 AM",
      location: "Downtown Office",
      status: "confirmed",
    },
    {
      id: 2,
      title: "Wedding Photography",
      client: "Mike & Sarah Chen",
      date: "2024-01-28",
      time: "2:00 PM",
      location: "Sunset Gardens",
      status: "confirmed",
    },
    {
      id: 3,
      title: "Product Photography",
      client: "Fashion Brand LLC",
      date: "2024-02-02",
      time: "9:00 AM",
      location: "Studio A",
      status: "pending",
    },
  ];

  const handleSaveProfile = () => {
    addNotification({
      type: "success",
      title: "Profile Updated",
      message: "Your profile information has been successfully updated.",
    });
    setIsEditing(false);
  };

  const handleSecurityUpdate = async () => {
    const { currentPassword, newPassword, confirmPassword } = securitySettings;

    if (!currentPassword || !newPassword || !confirmPassword) {
      addNotification({ type: 'error', title: 'Validation Error', message: 'Please fill in all password fields.' });
      return;
    }
    if (newPassword.length < 6) {
      addNotification({ type: 'error', title: 'Validation Error', message: 'New password must be at least 6 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      addNotification({ type: 'error', title: 'Validation Error', message: 'New password and confirm password do not match.' });
      return;
    }

    setIsChangingPassword(true);
    try {
      await authAPI.changePassword(currentPassword, newPassword);
      addNotification({ type: 'success', title: 'Password Updated', message: 'Your password has been changed successfully.' });
      setSecuritySettings((prev) => ({ ...prev, currentPassword: '', newPassword: '', confirmPassword: '' }));
    } catch (err: any) {
      const message = err?.response?.data?.message || 'Failed to update password. Please try again.';
      addNotification({ type: 'error', title: 'Error', message });
    } finally {
      setIsChangingPassword(false);
    }
  };

  const getActivityIcon = (type: string) => {
    switch (type) {
      case "project":
        return Camera;
      case "payment":
        return IndianRupee;
      case "booking":
        return Calendar;
      case "review":
        return Star;
      default:
        return User;
    }
  };

  const getActivityColor = (type: string) => {
    switch (type) {
      case "project":
        return "bg-blue-50 text-blue-600";
      case "payment":
        return "bg-emerald-50 text-emerald-600";
      case "booking":
        return "bg-purple-50 text-purple-600";
      case "review":
        return "bg-amber-50 text-amber-600";
      default:
        return "bg-gray-50 text-gray-600";
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "confirmed":
        return "bg-emerald-50 text-emerald-700";
      case "pending":
        return "bg-amber-50 text-amber-700";
      case "completed":
        return "bg-blue-50 text-blue-700";
      default:
        return "bg-gray-50 text-gray-700";
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center space-y-4 sm:space-y-0">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">My Profile</h1>
          <p className="text-gray-600 mt-2">
            Manage your personal information, view performance, and update
            settings
          </p>
        </div>
        {!isEditing && activeTab === "profile" && (
          <button
            onClick={() => setIsEditing(true)}
            className="bg-primary text-white px-6 py-2.5 rounded-lg flex items-center hover:bg-primary-dark transition-all shadow-sm"
          >
            <Edit className="w-5 h-5 mr-2" />
            Edit Profile
          </button>
        )}
      </div>

      {/* Profile Header Card */}
      <div className="bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden">
        <div className="bg-primary h-36"></div>
        <div className="relative px-6 pb-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-end space-y-4 sm:space-y-0 sm:space-x-6 -mt-16">
            <div className="relative">
              {user?.avatar ? (
                <img
                  src={user.avatar}
                  alt={user.name}
                  className="w-24 h-24 rounded-full border-4 border-white object-cover"
                />
              ) : (
                <div className="w-24 h-24 rounded-full border-4 border-white bg-primary flex items-center justify-center">
                  <span className="text-white font-bold text-2xl">
                    {user?.name
                      ?.split(" ")
                      .map((n) => n[0])
                      .join("")}
                  </span>
                </div>
              )}
              <button className="absolute bottom-0 right-0 bg-white rounded-full p-2 shadow-lg border border-gray-200 hover:bg-gray-50 transition-colors">
                <Camera className="w-4 h-4 text-gray-600" />
              </button>
            </div>

            <div className="flex-1">
              <h2 className="text-3xl font-bold text-gray-900">{user?.name}</h2>
              <div className="flex items-center mt-1 space-x-2">
                <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-semibold bg-primary/10 text-primary capitalize">
                  {user?.role?.replace("_", " ") || "User"}
                </span>
                {user?.email && (
                  <span className="text-gray-600 text-sm">{user.email}</span>
                )}
              </div>
              <div className="flex items-center mt-3 space-x-6">
                <div className="flex items-center text-sm text-gray-600">
                  <Building className="w-4 h-4 mr-1.5" />
                  <span>{user?.companyId || "Abeer CRM"}</span>
                </div>
                <div className="flex items-center text-sm text-gray-600">
                  <Calendar className="w-4 h-4 mr-1.5" />
                  <span>Joined {profileData.joinDate}</span>
                </div>
              </div>
            </div>

            
          </div>
        </div>
      </div>

      {}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        <div className="border-b border-gray-200">
          <nav className="flex space-x-8 px-6">
            {[
              { id: "profile", name: "Profile Information", icon: User },
              { id: "activity", name: "Recent Activity", icon: Clock },
              { id: "security", name: "Security Settings", icon: Shield },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center py-4 px-1 border-b-2 font-medium text-sm ${
                    activeTab === tab.id
                      ? "border-primary text-primary"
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

        <div className="p-6">
          {activeTab === "profile" && (
            <div className="space-y-6">
              {isEditing && (
                <div className="flex justify-end space-x-3">
                  <button
                    onClick={() => setIsEditing(false)}
                    className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors flex items-center"
                  >
                    <X className="w-4 h-4 mr-2" />
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveProfile}
                    className="px-4 py-2 btn-primary rounded-lg transition-colors flex items-center"
                  >
                    <Save className="w-4 h-4 mr-2" />
                    Save Changes
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Full Name
                    </label>
                    {isEditing ? (
                      <input
                        type="text"
                        value={profileData.name}
                        onChange={(e) =>
                          setProfileData({
                            ...profileData,
                            name: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 neu-input"
                      />
                    ) : (
                      <p className="text-gray-900">{profileData.name}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Email Address
                    </label>
                    {isEditing ? (
                      <input
                        type="email"
                        value={profileData.email}
                        onChange={(e) =>
                          setProfileData({
                            ...profileData,
                            email: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 neu-input"
                      />
                    ) : (
                      <p className="text-gray-900">{profileData.email}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Phone Number
                    </label>
                    {isEditing ? (
                      <input
                        type="tel"
                        value={profileData.phone}
                        onChange={(e) =>
                          setProfileData({
                            ...profileData,
                            phone: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 neu-input"
                      />
                    ) : (
                      <p className="text-gray-900">{profileData.phone}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Address
                    </label>
                    {isEditing ? (
                      <textarea
                        value={profileData.address}
                        onChange={(e) =>
                          setProfileData({
                            ...profileData,
                            address: e.target.value,
                          })
                        }
                        rows={3}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                      />
                    ) : (
                      <p className="text-gray-900">{profileData.address}</p>
                    )}
                  </div>
                </div>

                <div className="space-y-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Bio
                    </label>
                    {isEditing ? (
                      <textarea
                        value={profileData.bio}
                        onChange={(e) =>
                          setProfileData({
                            ...profileData,
                            bio: e.target.value,
                          })
                        }
                        rows={4}
                        className="w-full px-3 py-2 neu-input"
                      />
                    ) : (
                      <p className="text-gray-900">{profileData.bio}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Specializations
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {profileData.specializations.map((spec, index) => (
                        <span
                          key={index}
                          className="inline-flex px-3 py-1 text-sm font-medium bg-primary/10 text-primary rounded-full"
                        >
                          {spec}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Emergency Contact
                    </label>
                    {isEditing ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          placeholder="Contact Name"
                          value={profileData.emergencyContactName}
                          onChange={(e) =>
                            setProfileData({
                              ...profileData,
                              emergencyContactName: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                        <input
                          type="tel"
                          placeholder="Contact Phone"
                          value={profileData.emergencyContact}
                          onChange={(e) =>
                            setProfileData({
                              ...profileData,
                              emergencyContact: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                      </div>
                    ) : (
                      <div>
                        <p className="text-gray-900">
                          {profileData.emergencyContactName}
                        </p>
                        <p className="text-gray-600">
                          {profileData.emergencyContact}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          

          {activeTab === "activity" && (
            <div className="space-y-4">
              {recentActivity.map((activity) => {
                const Icon = getActivityIcon(activity.type);

                return (
                  <div
                    key={activity.id}
                    className="flex items-start p-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
                  >
                    <div
                      className={`p-2 rounded-lg mr-4 ${getActivityColor(
                        activity.type
                      )}`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="flex-1">
                      <h4 className="font-medium text-gray-900">
                        {activity.title}
                      </h4>
                      <p className="text-gray-600 text-sm">
                        {activity.description}
                      </p>
                      <span className="text-xs text-gray-500">
                        {activity.date}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === "tasks" && (
            <div className="space-y-4">
              {upcomingTasks.map((task) => (
                <div
                  key={task.id}
                  className="bg-gray-50 rounded-xl border border-gray-200 p-6"
                >
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900">
                        {task.title}
                      </h3>
                      <p className="text-gray-600">{task.client}</p>
                    </div>
                    <span
                      className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(
                        task.status
                      )}`}
                    >
                      {task.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                    <div className="flex items-center text-gray-600">
                      <Calendar className="w-4 h-4 mr-2" />
                      {task.date} at {task.time}
                    </div>
                    <div className="flex items-center text-gray-600">
                      <MapPin className="w-4 h-4 mr-2" />
                      {task.location}
                    </div>
                    <div className="flex justify-end">
                      <button className="px-3 py-1 bg-primary/10 text-primary rounded-lg hover:bg-primary/20 transition-colors">
                        View Details
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === "security" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-6">
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">
                      Change Password
                    </h3>
                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Current Password
                        </label>
                        <div className="relative">
                          <input
                            type={showPassword ? "text" : "password"}
                            value={securitySettings.currentPassword}
                            onChange={(e) =>
                              setSecuritySettings({
                                ...securitySettings,
                                currentPassword: e.target.value,
                              })
                            }
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent pr-10"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                          >
                            {showPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          New Password
                        </label>
                        <input
                          type="password"
                          value={securitySettings.newPassword}
                          onChange={(e) =>
                            setSecuritySettings({
                              ...securitySettings,
                              newPassword: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Confirm New Password
                        </label>
                        <input
                          type="password"
                          value={securitySettings.confirmPassword}
                          onChange={(e) =>
                            setSecuritySettings({
                              ...securitySettings,
                              confirmPassword: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                      </div>

                      <button
                        onClick={handleSecurityUpdate}
                        disabled={isChangingPassword}
                        className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center"
                      >
                        {isChangingPassword ? (
                          <>
                            <svg className="animate-spin w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                            </svg>
                            Updating...
                          </>
                        ) : 'Update Password'}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="space-y-6">
                  

                  
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProfilePage;

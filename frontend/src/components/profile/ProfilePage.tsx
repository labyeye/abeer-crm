import { useState } from "react";
import { User, Building, Shield, Eye, EyeOff, Camera, Loader2 } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { useNotification } from "../../contexts/NotificationContext";
import { authAPI } from "../../services/api";
import { resizeImage } from "../../utils/resizeImage";
import PasswordInput from "../ui/PasswordInput";

const ProfilePage = () => {
  const { user, updatePhoto } = useAuth();
  const canChangePhoto = user?.role === "client" || !!user?.staffId;
  const [savingPhoto, setSavingPhoto] = useState(false);
  const { addNotification } = useNotification();
  const [activeTab, setActiveTab] = useState("profile");
  const [showPassword, setShowPassword] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const [securitySettings, setSecuritySettings] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  const savePhoto = async (file?: File) => {
    setSavingPhoto(true);
    try {
      const photo = file
        ? await resizeImage(file, 320).catch(() => {
            throw new Error("This image could not be read. Choose a JPG or PNG.");
          })
        : "";
      await updatePhoto(photo);
      addNotification({
        type: "success",
        title: "Photo",
        message: file ? "Your photo has been updated." : "Your photo has been removed.",
      });
    } catch (err: any) {
      addNotification({
        type: "error",
        title: "Photo not saved",
        message: err?.message || "Please try again.",
      });
    } finally {
      setSavingPhoto(false);
    }
  };

  const handleSecurityUpdate = async () => {
    const { currentPassword, newPassword, confirmPassword } = securitySettings;

    if (!currentPassword || !newPassword || !confirmPassword) {
      addNotification({
        type: "error",
        title: "Validation Error",
        message: "Please fill in all password fields.",
      });
      return;
    }
    if (newPassword.length < 6) {
      addNotification({
        type: "error",
        title: "Validation Error",
        message: "New password must be at least 6 characters.",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      addNotification({
        type: "error",
        title: "Validation Error",
        message: "New password and confirm password do not match.",
      });
      return;
    }

    setIsChangingPassword(true);
    try {
      await authAPI.changePassword(currentPassword, newPassword);
      addNotification({
        type: "success",
        title: "Password Updated",
        message: "Your password has been changed successfully.",
      });
      setSecuritySettings((prev) => ({
        ...prev,
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      }));
    } catch (err: any) {
      const message =
        err?.response?.data?.message ||
        "Failed to update password. Please try again.";
      addNotification({ type: "error", title: "Error", message });
    } finally {
      setIsChangingPassword(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {}
      <div className="flex justify-between items-center gap-x-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold text-gray-900">My Profile</h1>
          <p className="text-sm sm:text-base text-gray-600 mt-2">
            Your account details and password
          </p>
        </div>
      </div>

      {}
      <div className="bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden">
        <div className="bg-primary h-20 sm:h-36"></div>
        <div className="relative px-4 pb-4 sm:px-6 sm:pb-6">
          <div className="flex flex-col sm:flex-row items-start space-y-3 sm:space-y-0 sm:space-x-6 -mt-12">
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
              {canChangePhoto && (
                <label
                  title="Change photo"
                  className="absolute bottom-0 right-0 w-9 h-9 rounded-full border-2 border-white bg-primary text-white flex items-center justify-center cursor-pointer focus-within:ring-2 focus-within:ring-primary"
                >
                  {savingPhoto ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Camera className="w-4 h-4" />
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    aria-label="Change photo"
                    className="sr-only"
                    disabled={savingPhoto}
                    onChange={(e) => {
                      const input = e.target;
                      const file = input.files?.[0];
                      if (file) savePhoto(file).finally(() => (input.value = ""));
                    }}
                  />
                </label>
              )}
            </div>

            <div className="flex-1 min-w-0 w-full sm:pt-14">
              <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 break-words">{user?.name}</h2>
              <div className="flex flex-wrap items-center mt-1 gap-x-2 gap-y-1">
                <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-semibold bg-primary/10 text-primary capitalize">
                  {user?.role?.replace("_", " ") || "User"}
                </span>
                {user?.email && (
                  <span className="text-gray-600 text-sm min-w-0 break-all">
                    {user.email}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center mt-3 gap-x-6 gap-y-2">
                <div className="flex items-center text-sm text-gray-600">
                  <Building className="w-4 h-4 mr-1.5" />
                  <span>{user?.companyId || "Abeer CRM"}</span>
                </div>
                {canChangePhoto && user?.avatar && (
                  <button
                    type="button"
                    onClick={() => savePhoto()}
                    disabled={savingPhoto}
                    className="text-sm text-gray-600 underline hover:text-gray-900 disabled:opacity-60"
                  >
                    Remove photo
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        <div className="border-b border-gray-200">
          <nav className="flex px-2 sm:px-6 sm:space-x-8">
            {[
              { id: "profile", name: "Profile", icon: User },
              { id: "security", name: "Password", icon: Shield },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative flex flex-1 sm:flex-none items-center justify-center whitespace-nowrap py-3 sm:py-4 px-1 font-medium text-[13px] sm:text-sm ${
                    activeTab === tab.id
                      ? "text-primary"
                      : "text-gray-500 hover:text-gray-700"
                  }`}
                >
                  <Icon className="w-4 h-4 mr-1.5 sm:mr-2 shrink-0" />
                  {tab.name}
                  {activeTab === tab.id && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-2 sm:inset-x-0 -bottom-px h-0.5 bg-primary"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 sm:p-6">
          {activeTab === "profile" && (
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
              {[
                ["Full name", user?.name],
                ["Email", user?.email],
                ["Phone", user?.phone],
                ["Role", user?.role?.replace(/_/g, " ")],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm font-medium text-gray-500">{label}</dt>
                  <dd
                    className={`mt-1 text-gray-900 break-words ${label === "Role" ? "capitalize" : ""}`}
                  >
                    {value || "Not added"}
                  </dd>
                </div>
              ))}
            </dl>
          )}

          {activeTab === "security" && (
            <div className="space-y-4 sm:space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
                <div className="space-y-4 sm:space-y-6">
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">
                      Change Password
                    </h3>
                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1 sm:mb-2">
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
                        <label className="block text-sm font-medium text-gray-700 mb-1 sm:mb-2">
                          New Password
                        </label>
                        <PasswordInput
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
                        <label className="block text-sm font-medium text-gray-700 mb-1 sm:mb-2">
                          Confirm New Password
                        </label>
                        <PasswordInput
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
                        className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center w-full sm:w-auto"
                      >
                        {isChangingPassword ? (
                          <>
                            <svg
                              className="animate-spin w-4 h-4 mr-2"
                              fill="none"
                              viewBox="0 0 24 24"
                            >
                              <circle
                                className="opacity-25"
                                cx="12"
                                cy="12"
                                r="10"
                                stroke="currentColor"
                                strokeWidth="4"
                              />
                              <path
                                className="opacity-75"
                                fill="currentColor"
                                d="M4 12a8 8 0 018-8v8z"
                              />
                            </svg>
                            Updating...
                          </>
                        ) : (
                          "Update Password"
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="space-y-4 sm:space-y-6"></div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProfilePage;

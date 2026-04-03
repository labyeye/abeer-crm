/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useState, useEffect } from "react";
import { authAPI } from "../services/api";
import { mapBackendRoleToFrontend, extractErrorMessage } from "./authUtils";

interface User {
  id: string;
  name: string;
  email: string;
  role: "chairman" | "admin" | "staff" | "client";
  category?: "individual" | "professional";
  companyId?: string;
  branchId?: string;
  avatar?: string;
  availableRoles?: string[];
  additionalRoles?: string[];
  staffId?: string;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<any>;
  logout: () => void;
  acceptedLocationTerms: boolean;
  acceptLocationTerms: () => void;
  hasPermission: (permission: string) => boolean;
  switchRole: (newRole: string) => Promise<void>;
  shouldForceLocationPrompt: (user: User) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [acceptedLocationTerms, setAcceptedLocationTerms] =
    useState<boolean>(false);

  useEffect(() => {
    const initializeAuth = async () => {
      const token = localStorage.getItem("token");
      const savedUser = localStorage.getItem("user");

      if (token && savedUser) {
        try {
          let parsedSavedUser: Partial<User> | null = null;
          try {
            parsedSavedUser = JSON.parse(savedUser) as Partial<User>;
          } catch {
            parsedSavedUser = null;
          }

          const response = await authAPI.getMe();
          const backendUser = response.user || {};
          const mergedUser = {
            ...(parsedSavedUser || {}),
            ...backendUser,
            role: mapBackendRoleToFrontend(backendUser.role),
          } as User;
          const mappedUser = {
            ...mergedUser,
            availableRoles:
              (Array.isArray(backendUser.availableRoles) &&
                backendUser.availableRoles.length > 0 &&
                backendUser.availableRoles) ||
              (Array.isArray(parsedSavedUser?.availableRoles) &&
                parsedSavedUser?.availableRoles) ||
              [],
            additionalRoles:
              (Array.isArray(backendUser.additionalRoles) &&
                backendUser.additionalRoles.length > 0 &&
                backendUser.additionalRoles) ||
              (Array.isArray(parsedSavedUser?.additionalRoles) &&
                parsedSavedUser?.additionalRoles) ||
              [],
            staffId: backendUser.staffId || parsedSavedUser?.staffId,
          } as User;

          localStorage.setItem("user", JSON.stringify(mappedUser));
          setUser(mappedUser);
          // Require fresh acceptance for location T&C on new session
          setAcceptedLocationTerms(false);
        } catch (error) {
          console.error("Token verification failed:", error);
          localStorage.removeItem("token");
          localStorage.removeItem("user");
        }
      }
      setLoading(false);
    };

    initializeAuth();
  }, []);

  const normalizeRoleValues = (roles: unknown): string[] => {
    if (!Array.isArray(roles)) return [];
    return roles
      .map((role) => {
        if (typeof role === "string") return role;
        if (role && typeof role === "object") {
          const maybeRole = (role as any).role || (role as any).name;
          return typeof maybeRole === "string" ? maybeRole : "";
        }
        return "";
      })
      .map((role) =>
        String(role || "")
          .trim()
          .toLowerCase(),
      )
      .filter(Boolean);
  };

  const shouldForceLocationPrompt = (mappedUser: User) => {
    const role = String(mappedUser.role || "")
      .trim()
      .toLowerCase();
    const additionalRoles = normalizeRoleValues(mappedUser.additionalRoles);
    const availableRoles = normalizeRoleValues(mappedUser.availableRoles);
    const hasStaffId = Boolean(mappedUser.staffId);

    // Treat any account that is backed by a staff record as a staff account
    // (covers cases where effective role is 'chairman' but the user is still a staff member).
    const isStaffAccount =
      hasStaffId ||
      role === "staff" ||
      additionalRoles.includes("staff") ||
      availableRoles.includes("staff");

    // Also include users who have 'chairman' listed in their additional/available roles
    // when they are effectively staff members (covers staff who have chairman privileges).
    const hasChairmanAsAdditional =
      additionalRoles.includes("chairman") ||
      availableRoles.includes("chairman");

    if (isStaffAccount || hasChairmanAsAdditional) {
      return true;
    }

    if (role === "client") {
      return true;
    }

    return false;
  };

  const login = async (email: string, password: string) => {
    setLoading(true);

    try {
      const response = await authAPI.login(email, password);

      localStorage.setItem("token", response.token);
      const mappedUser = {
        ...response.user,
        role: mapBackendRoleToFrontend(response.user.role),
      };
      localStorage.setItem("user", JSON.stringify(mappedUser));

      if (shouldForceLocationPrompt(mappedUser as User)) {
        localStorage.setItem("forceLocationPromptForStaff", "true");
      } else {
        localStorage.removeItem("forceLocationPromptForStaff");
      }

      // Reset per-login acceptance
      setAcceptedLocationTerms(false);
      setUser(mappedUser);
      return mappedUser;
    } catch (error: unknown) {
      console.error("❌ AuthContext: Login failed:", error);
      const message = extractErrorMessage(error) || "Login failed";
      throw new Error(message);
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    localStorage.removeItem("forceLocationPromptForStaff");
    setAcceptedLocationTerms(false);
  };

  const hasPermission = (permission: string) => {
    if (!user) return false;

    const rolePermissions = {
      chairman: ["all"],
      admin: ["company_manage", "branch_manage", "staff_manage", "reports"],
      staff: ["own_tasks", "attendance"],
      client: ["own_bookings", "payments"],
    };

    const userPermissions = rolePermissions[user.role] || [];
    return (
      userPermissions.includes("all") || userPermissions.includes(permission)
    );
  };

  const switchRole = async (newRole: string) => {
    if (!user) {
      throw new Error("No user logged in");
    }

    try {
      setLoading(true);
      const response = await authAPI.switchRole(newRole);

      localStorage.setItem("token", response.token);
      const mappedUser = {
        ...response.user,
        role: mapBackendRoleToFrontend(response.user.role),
      };
      localStorage.setItem("user", JSON.stringify(mappedUser));

      if (shouldForceLocationPrompt(mappedUser as User)) {
        localStorage.setItem("forceLocationPromptForStaff", "true");
      } else {
        localStorage.removeItem("forceLocationPromptForStaff");
      }
      // Reset per-login acceptance when role changes
      setAcceptedLocationTerms(false);
      setUser(mappedUser);
    } catch (error: unknown) {
      console.error("❌ AuthContext: Role switch failed:", error);
      const message = extractErrorMessage(error) || "Role switch failed";
      throw new Error(message);
    } finally {
      setLoading(false);
    }
  };

  const acceptLocationTerms = () => {
    setAcceptedLocationTerms(true);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        logout,
        hasPermission,
        switchRole,
        acceptedLocationTerms,
        acceptLocationTerms,
        shouldForceLocationPrompt,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

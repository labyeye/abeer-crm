import React, { useEffect, useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { useLocation } from "../../contexts/LocationContext";
import LocationPermission from "./LocationPermission";

interface LocationGuardProps {
  children: React.ReactNode;
}

const LocationGuard: React.FC<LocationGuardProps> = ({ children }) => {
  const { user } = useAuth();
  const { permissionGranted, requestLocationPermission } = useLocation();
  const [showPermissionScreen, setShowPermissionScreen] = useState(false);
  const [checking, setChecking] = useState(true);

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

  const additionalRoles = normalizeRoleValues(user?.additionalRoles);
  const availableRoles = normalizeRoleValues(user?.availableRoles);
  const currentRole = String(user?.role || "")
    .trim()
    .toLowerCase();

  const isStaffUser =
    currentRole === "staff" ||
    additionalRoles.includes("staff") ||
    availableRoles.includes("staff") ||
    Boolean(user?.staffId);
  const isClientUser = user?.role === "client";
  const isProfessionalClient =
    user?.role === "client" && user?.category === "professional";
  const hasChairmanAsAdditional =
    additionalRoles.includes("chairman") || availableRoles.includes("chairman");
  const canShareLocation =
    Boolean(user?.staffId) ||
    isStaffUser ||
    hasChairmanAsAdditional ||
    isClientUser ||
    isProfessionalClient;

  useEffect(() => {
    const checkPermission = async () => {
      const forcePromptForLoginUserLocal =
        localStorage.getItem("forceLocationPromptForStaff") === "true";

      // Compute whether the currently logged-in user should be forced to accept
      // location T&C based on their account shape. This covers users who are
      // staff but have an effective role of `chairman` (they still have a
      // `staffId` or available/additional roles containing 'staff' or 'chairman').
      const role = String(user?.role || "")
        .trim()
        .toLowerCase();
      const additionalRolesNorm = normalizeRoleValues(user?.additionalRoles);
      const availableRolesNorm = normalizeRoleValues(user?.availableRoles);
      const hasStaffId = Boolean(user?.staffId);

      const isStaffAccount =
        hasStaffId ||
        role === "staff" ||
        additionalRolesNorm.includes("staff") ||
        availableRolesNorm.includes("staff");

      const hasChairmanAsAdditional =
        additionalRolesNorm.includes("chairman") ||
        availableRolesNorm.includes("chairman");

      const shouldForceForThisUser =
        isStaffAccount || hasChairmanAsAdditional || role === "client";

      const forcePromptForLoginUser =
        forcePromptForLoginUserLocal || shouldForceForThisUser;

      if (forcePromptForLoginUser) {
        setShowPermissionScreen(true);
        setChecking(false);
        return;
      }

      if (!canShareLocation) {
        setChecking(false);
        return;
      }

      const wasGranted =
        localStorage.getItem("locationPermissionGranted") === "true";
      const wasDenied =
        localStorage.getItem("locationPermissionDenied") === "true";

      if (wasGranted) {
        await requestLocationPermission();
        setShowPermissionScreen(false);
      } else if (!wasDenied && !permissionGranted) {
        setShowPermissionScreen(true);
      } else if (wasDenied) {
        setShowPermissionScreen(false);
      }

      setChecking(false);
    };

    checkPermission();
  }, [
    user,
    canShareLocation,
    isClientUser,
    isStaffUser,
    requestLocationPermission,
    permissionGranted,
  ]);

  const handlePermissionGranted = () => {
    setShowPermissionScreen(false);
    localStorage.removeItem("forceLocationPromptForStaff");
  };

  const handlePermissionDenied = () => {
    setShowPermissionScreen(false);
    localStorage.removeItem("forceLocationPromptForStaff");
  };
  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }
  if (showPermissionScreen && canShareLocation) {
    return (
      <LocationPermission
        onPermissionGranted={handlePermissionGranted}
        onPermissionDenied={handlePermissionDenied}
      />
    );
  }
  return <>{children}</>;
};

export default LocationGuard;

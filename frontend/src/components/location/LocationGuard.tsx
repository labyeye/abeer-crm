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
  const additionalRoles = Array.isArray(user?.additionalRoles)
    ? user.additionalRoles.map((role) => String(role || "").toLowerCase())
    : [];
  const isStaffUser =
    user?.role === "staff" || additionalRoles.includes("staff");
  const isClientUser = user?.role === "client";
  const isProfessionalClient =
    user?.role === "client" && user?.category === "professional";
  const canShareLocation =
    Boolean(user?.staffId) || isStaffUser || isClientUser || isProfessionalClient;

  useEffect(() => {
    const checkPermission = async () => {
      if (!canShareLocation) {
        setChecking(false);
        return;
      }

      const forcePromptForLoginUser =
        (isStaffUser || isClientUser) &&
        localStorage.getItem("forceLocationPromptForStaff") === "true";

      if (forcePromptForLoginUser) {
        setShowPermissionScreen(true);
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

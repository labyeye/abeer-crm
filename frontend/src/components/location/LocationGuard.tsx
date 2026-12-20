import AppLoading from "../ui/AppLoading";
import React, { useEffect, useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { useLocation } from "../../contexts/LocationContext";
import LocationPermission from "./LocationPermission";

interface LocationGuardProps {
  children: React.ReactNode;
}

const LocationGuard: React.FC<LocationGuardProps> = ({ children }) => {
  const { user, shouldForceLocationPrompt } = useAuth();
  const { permissionGranted, permissionDenied, requestLocationPermission } =
    useLocation();
  const [showPermissionScreen, setShowPermissionScreen] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const checkPermission = async () => {
      if (!user || !shouldForceLocationPrompt(user)) {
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
  }, [user, requestLocationPermission]);

  const handlePermissionGranted = () => {
    setShowPermissionScreen(false);
  };

  const handlePermissionDenied = () => {
    setShowPermissionScreen(false);
  };

  if (checking) return <AppLoading />;

  if (showPermissionScreen && user && shouldForceLocationPrompt(user)) {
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

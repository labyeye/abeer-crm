/**
 * Location Guard Component
 * 
 * Wrapper component for staff members that handles location permission flow.
 * Shows permission request on first login, then allows access to the app.
 */

import React, { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useLocation } from '../../contexts/LocationContext';
import LocationPermission from './LocationPermission';

interface LocationGuardProps {
  children: React.ReactNode;
}

const LocationGuard: React.FC<LocationGuardProps> = ({ children }) => {
  const { user } = useAuth();
  const { permissionGranted, permissionDenied, requestLocationPermission } = useLocation();
  const [showPermissionScreen, setShowPermissionScreen] = useState(false);
  const [checking, setChecking] = useState(true);
  const isProfessionalClient = user?.role === 'client' && user?.category === 'professional';
  const canShareLocation = Boolean(user?.staffId) || user?.role === 'staff' || isProfessionalClient;

  /**
   * Check permission status on mount
   */
  useEffect(() => {
    const checkPermission = async () => {
      if (!canShareLocation) {
        setChecking(false);
        return;
      }

      // Check localStorage for previous permission status
      const wasGranted = localStorage.getItem('locationPermissionGranted') === 'true';
      const wasDenied = localStorage.getItem('locationPermissionDenied') === 'true';

      if (wasGranted) {
        // Permission was previously granted, try to activate it
        await requestLocationPermission();
        setShowPermissionScreen(false);
      } else if (!wasDenied && !permissionGranted) {
        // No previous decision, show permission screen
        setShowPermissionScreen(true);
      } else if (wasDenied) {
        // User previously denied, don't show again
        setShowPermissionScreen(false);
      }

      setChecking(false);
    };

    checkPermission();
  }, [canShareLocation, requestLocationPermission, permissionGranted]);

  /**
   * Handle permission granted
   */
  const handlePermissionGranted = () => {
    setShowPermissionScreen(false);
  };

  /**
   * Handle permission denied
   */
  const handlePermissionDenied = () => {
    // Allow user to continue using the app even if they deny permission
    setShowPermissionScreen(false);
  };

  // Show loading while checking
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

  // Show permission screen if needed
  if (showPermissionScreen && canShareLocation) {
    return (
      <LocationPermission
        onPermissionGranted={handlePermissionGranted}
        onPermissionDenied={handlePermissionDenied}
      />
    );
  }

  // Render children
  return <>{children}</>;
};

export default LocationGuard;

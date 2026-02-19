/**
 * Location Permission Request Component
 * 
 * Displays a one-time permission request for staff members.
 * Features:
 * - Clear explanation of why location is needed
 * - One-time request (remembered via localStorage)
 * - Graceful handling of permission denial
 */

import React, { useState } from 'react';
import { MapPin, Check, X, AlertCircle } from 'lucide-react';

interface LocationPermissionProps {
  onPermissionGranted: () => void;
  onPermissionDenied: () => void;
}

const LocationPermission: React.FC<LocationPermissionProps> = ({
  onPermissionGranted,
  onPermissionDenied
}) => {
  const [requesting, setRequesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRequestPermission = async () => {
    setRequesting(true);
    setError(null);

    try {
      if (!navigator.geolocation) {
        throw new Error('Geolocation is not supported by your browser');
      }

      // Request permission
      navigator.geolocation.getCurrentPosition(
        (position) => {
          console.log('✅ Location permission granted');
          localStorage.setItem('locationPermissionGranted', 'true');
          localStorage.removeItem('locationPermissionDenied');
          onPermissionGranted();
        },
        (error) => {
          console.error('❌ Location permission denied:', error);
          localStorage.setItem('locationPermissionDenied', 'true');
          localStorage.removeItem('locationPermissionGranted');
          
          let errorMessage = 'Location permission was denied';
          
          switch (error.code) {
            case error.PERMISSION_DENIED:
              errorMessage = 'Location permission was denied. Please enable location access in your browser settings.';
              break;
            case error.POSITION_UNAVAILABLE:
              errorMessage = 'Location information is unavailable.';
              break;
            case error.TIMEOUT:
              errorMessage = 'Location request timed out.';
              break;
          }
          
          setError(errorMessage);
          onPermissionDenied();
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0
        }
      );
    } catch (err) {
      console.error('Error requesting permission:', err);
      setError(err instanceof Error ? err.message : 'Failed to request location permission');
      onPermissionDenied();
    } finally {
      setRequesting(false);
    }
  };

  const handleDenyPermission = () => {
    localStorage.setItem('locationPermissionDenied', 'true');
    localStorage.removeItem('locationPermissionGranted');
    onPermissionDenied();
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-600 to-indigo-600 p-6 text-white">
          <div className="flex items-center justify-center mb-4">
            <div className="w-20 h-20 bg-white/20 rounded-full flex items-center justify-center backdrop-blur-sm">
              <MapPin className="w-10 h-10" />
            </div>
          </div>
          <h2 className="text-2xl font-bold text-center">Enable Location Tracking</h2>
          <p className="text-blue-100 text-center mt-2 text-sm">
            One-time setup for continuous tracking
          </p>
        </div>

        {/* Content */}
        <div className="p-6">
          <div className="space-y-4 mb-6">
            <div className="flex items-start space-x-3">
              <div className="flex-shrink-0 w-6 h-6 bg-green-100 rounded-full flex items-center justify-center mt-0.5">
                <Check className="w-4 h-4 text-green-600" />
              </div>
              <div>
                <h3 className="font-semibold text-gray-800">Real-Time Location Sharing</h3>
                <p className="text-sm text-gray-600 mt-1">
                  Your location will be shared with management in real-time for better coordination and safety.
                </p>
              </div>
            </div>

            <div className="flex items-start space-x-3">
              <div className="flex-shrink-0 w-6 h-6 bg-blue-100 rounded-full flex items-center justify-center mt-0.5">
                <Check className="w-4 h-4 text-blue-600" />
              </div>
              <div>
                <h3 className="font-semibold text-gray-800">Automatic Tracking</h3>
                <p className="text-sm text-gray-600 mt-1">
                  Once enabled, location sharing happens automatically while you're logged in. No further action needed.
                </p>
              </div>
            </div>

            <div className="flex items-start space-x-3">
              <div className="flex-shrink-0 w-6 h-6 bg-purple-100 rounded-full flex items-center justify-center mt-0.5">
                <Check className="w-4 h-4 text-purple-600" />
              </div>
              <div>
                <h3 className="font-semibold text-gray-800">Secure & Private</h3>
                <p className="text-sm text-gray-600 mt-1">
                  Your location data is only visible to authorized management and is not stored permanently.
                </p>
              </div>
            </div>
          </div>

          {/* Error message */}
          {error && (
            <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start space-x-3">
              <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
              <div className="text-sm text-red-800">
                {error}
              </div>
            </div>
          )}

          {/* Info box */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
            <div className="flex items-start space-x-2">
              <AlertCircle className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
              <div className="text-sm text-blue-800">
                <p className="font-semibold mb-1">Important</p>
                <p>
                  This permission will only be requested once. You can change this later in your browser settings.
                </p>
              </div>
            </div>
          </div>

          {/* Buttons */}
          <div className="space-y-3">
            <button
              onClick={handleRequestPermission}
              disabled={requesting}
              className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white py-3 px-4 rounded-lg font-semibold hover:from-blue-700 hover:to-indigo-700 transition-all duration-200 shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
            >
              {requesting ? (
                <>
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Requesting Permission...</span>
                </>
              ) : (
                <>
                  <MapPin className="w-5 h-5" />
                  <span>Enable Location Tracking</span>
                </>
              )}
            </button>

            <button
              onClick={handleDenyPermission}
              disabled={requesting}
              className="w-full bg-gray-100 text-gray-700 py-3 px-4 rounded-lg font-semibold hover:bg-gray-200 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
            >
              <X className="w-5 h-5" />
              <span>Not Now</span>
            </button>
          </div>

          {/* Help text */}
          <p className="text-xs text-gray-500 text-center mt-4">
            By enabling location tracking, you agree to share your location during work hours for operational purposes.
          </p>
        </div>
      </div>
    </div>
  );
};

export default LocationPermission;

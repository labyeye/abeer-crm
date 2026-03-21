
import React, { useState } from "react";
import { MapPin, Check, X, AlertCircle, TicketCheck } from "lucide-react";

interface LocationPermissionProps {
  onPermissionGranted: () => void;
  onPermissionDenied: () => void;
}

const LocationPermission: React.FC<LocationPermissionProps> = ({
  onPermissionGranted,
  onPermissionDenied,
}) => {
  const [requesting, setRequesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRequestPermission = async () => {
    setRequesting(true);
    setError(null);

    try {
      if (!navigator.geolocation) {
        throw new Error("Geolocation is not supported by your browser");
      }

      // Request permission
      navigator.geolocation.getCurrentPosition(
        (position) => {
          console.log("✅ Location permission granted");
          localStorage.setItem("locationPermissionGranted", "true");
          localStorage.removeItem("locationPermissionDenied");
          onPermissionGranted();
        },
        (error) => {
          console.error("❌ Location permission denied:", error);
          localStorage.setItem("locationPermissionDenied", "true");
          localStorage.removeItem("locationPermissionGranted");

          let errorMessage = "Location permission was denied";

          switch (error.code) {
            case error.PERMISSION_DENIED:
              errorMessage =
                "Location permission was denied. Please enable location access in your browser settings.";
              break;
            case error.POSITION_UNAVAILABLE:
              errorMessage = "Location information is unavailable.";
              break;
            case error.TIMEOUT:
              errorMessage = "Location request timed out.";
              break;
          }

          setError(errorMessage);
          onPermissionDenied();
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0,
        },
      );
    } catch (err) {
      console.error("Error requesting permission:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Failed to request location permission",
      );
      onPermissionDenied();
    } finally {
      setRequesting(false);
    }
  };

  const handleDenyPermission = () => {
    localStorage.setItem("locationPermissionDenied", "true");
    localStorage.removeItem("locationPermissionGranted");
    onPermissionDenied();
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-primary p-6 text-white">
          
          <h2 className="text-2xl font-bold text-center">Terms & Conditions</h2>
          <p className="text-blue-100 text-center mt-2 text-sm">
            Please review and accept to continue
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
                <h3 className="font-semibold text-gray-800">Work App Access</h3>
                <p className="text-sm text-gray-600 mt-1">
                  This app may request certain permissions to support day-to-day
                  operations and assigned tasks.{" "}
                </p>
              </div>
            </div>

            <div className="flex items-start space-x-3">
              <div className="flex-shrink-0 w-6 h-6 bg-blue-100 rounded-full flex items-center justify-center mt-0.5">
                <Check className="w-4 h-4 text-blue-600" />
              </div>
              <div>
                <h3 className="font-semibold text-gray-800">
                  Usage During Login
                </h3>
                <p className="text-sm text-gray-600 mt-1">
                  Some features may function while you are logged in to ensure
                  smooth coordination and workflow management.{" "}
                </p>
              </div>
            </div>

            <div className="flex items-start space-x-3">
              <div className="flex-shrink-0 w-6 h-6 bg-purple-100 rounded-full flex items-center justify-center mt-0.5">
                <Check className="w-4 h-4 text-purple-600" />
              </div>
              <div>
                <h3 className="font-semibold text-gray-800">
                  Privacy & Access
                </h3>
                <p className="text-sm text-gray-600 mt-1">
                  Any shared data is accessible only to authorized management
                  and handled according to company usage policies.{" "}
                </p>
              </div>
            </div>
          </div>

          {/* Error message */}
          {error && (
            <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start space-x-3">
              <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
              <div className="text-sm text-red-800">{error}</div>
            </div>
          )}

          {/* Info box */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
            <div className="flex items-start space-x-2">
              <AlertCircle className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
              <div className="text-sm text-blue-800">
                <p className="font-semibold mb-1">Important</p>
                <p>
                  You may review or update these permissions later from your
                  browser or device settings.{" "}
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
                  <TicketCheck className="w-5 h-5" />
                  <span>Accept Terms & Conditions</span>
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
            By continuing, you agree to the company’s terms and conditions for
            using this platform during work-related activities.{" "}
          </p>
        </div>
      </div>
    </div>
  );
};

export default LocationPermission;

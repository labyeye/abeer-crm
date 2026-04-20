/**
 * Location Permission Request Component
 *
 * Displays a one-time permission request for staff members.
 * Features:
 * - Clear explanation of why location is needed
 * - One-time request (remembered via localStorage)
 * - Graceful handling of permission denial
 */

import React, { useState } from "react";
import { MapPin, X, AlertCircle, Notebook } from "lucide-react";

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
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-600 to-indigo-600 p-6 text-white">
          <div className="flex items-center justify-center mb-4">
            <div className="w-20 h-20 bg-white/20 rounded-full flex items-center justify-center backdrop-blur-sm">
              <Notebook className="w-10 h-10" />
            </div>
          </div>
          <h2 className="text-2xl font-bold text-center">
            Accept Terms & Conditions
          </h2>
        </div>

        {/* Content */}
        <div className="p-6">
          <div className="space-y-3 mb-6 max-h-96 overflow-y-auto">
            {/* Payment Terms */}
            <div className="border-l-4 border-green-500 pl-4">
              <h4 className="font-bold text-gray-800 mb-2">
                Payment & Booking Terms
              </h4>
              <ul className="space-y-1 text-sm text-gray-700">
                <li>
                  • Booking confirmed only after written agreement and advance
                  payment
                </li>
                <li>
                  • 70–80% of total project amount must be paid in advance
                </li>
                <li>
                  • Remaining   balance must be cleared before final delivery
                </li>
                <li>
                  • Client cancellation: Advance payment will NOT be refunded
                </li>
                <li>• Company cancellation: Full advance refund to client</li>
                <li>• Payments via Bank/UPI/authorized channels only</li>
                <li>• Cash accepted only within legal government limits</li>
                <li>
                  • Delayed payments may incur late fees, penalties, or
                  withholding of delivery
                </li>
              </ul>
            </div>

            {/* Client Responsibilities */}
            <div className="border-l-4 border-blue-500 pl-4">
              <h4 className="font-bold text-gray-800 mb-2">
                Client Responsibilities
              </h4>
              <ul className="space-y-1 text-sm text-gray-700">
                <li>
                  • Client bears all expenses: travel, food, accommodation
                  during work
                </li>
                <li>
                  • Must ensure proper electricity, backup power, and lighting
                  at venue
                </li>
                <li>
                  • Obtain all necessary permissions (venue, music, drone, etc.)
                </li>
                <li>• Provide meals/meal allowance for crew on long shoots</li>
                <li>• Arrange safe parking and equipment access</li>
                <li>• Ensure venue is safe, secure, and accessible</li>
                <li>
                  • Client responsible for crowd control, safety, and discipline
                </li>
                <li>
                  • Client liable for loss/damage to equipment/property caused
                  by them/guests
                </li>
                <li>
                  • False or incomplete information: Company not liable for
                  delays/losses
                </li>
              </ul>
            </div>

            {/* Intellectual Property & Data */}
            <div className="border-l-4 border-purple-500 pl-4">
              <h4 className="font-bold text-gray-800 mb-2">
                Intellectual Property & Data Rights
              </h4>
              <ul className="space-y-1 text-sm text-gray-700">
                <li>
                  • All raw footage, photos, project files are company's
                  exclusive property
                </li>
                <li>
                  • Company may use selected photos/videos for
                  promotional/portfolio purposes
                </li>
                <li>
                  • Content quality depends on venue, lighting, equipment, and
                  environment
                </li>
                <li>
                  • Data stored maximum 6 months; may be deleted after without
                  notice
                </li>
                <li>
                  • Company not liable for data theft, hacking, cyberattacks, or
                  technical issues
                </li>
              </ul>
            </div>

            {/* Jurisdiction & Legal */}
            <div className="border-l-4 border-red-500 pl-4">
              <h4 className="font-bold text-gray-800 mb-2">
                Jurisdiction & Legal Terms
              </h4>
              <ul className="space-y-1 text-sm text-gray-700">
                <li>
                  • All disputes subject to exclusive jurisdiction of
                  Muzaffarpur Court, Bihar (India)
                </li>
                <li>
                  • Governed by Indian Law (Contract Act, Arbitration Act, IT
                  Act, Copyright Act, etc.)
                </li>
                <li>
                  • Company reserves right to terminate on client misbehavior or
                  breach
                </li>
                <li>
                  • Disputes: First attempt mutual settlement, then refer to
                  Arbitration
                </li>
                <li>
                  • Company may refuse service for unlawful/unsafe/anti-social
                  activities
                </li>
                <li>
                  • Contract valid only with signatures of both parties
                  (witnesses may be required)
                </li>
                <li>
                  • Client must provide valid identity proof at agreement time
                </li>
                <li>• Once signed, all terms deemed accepted by client</li>
              </ul>
            </div>

            {/* General Terms & Conditions */}
            <div className="border-l-4 border-yellow-500 pl-4">
              <h4 className="font-bold text-gray-800 mb-2">
                General Terms & Conditions
              </h4>
              <ul className="space-y-1 text-sm text-gray-700">
                <li>
                  • Client delays in materials/permissions: Delivery timelines
                  extended
                </li>
                <li>• Extra services beyond agreed scope charged separately</li>
                <li>
                  • Company not responsible for event management or third-party
                  arrangements
                </li>
                <li>
                  • Force majeure (natural calamities, strikes, govt
                  restrictions) beyond company control
                </li>
                <li>
                  • Company may suspend/terminate if unsafe working conditions
                  arise
                </li>
                <li>• No refunds after final delivery of work</li>
                <li>
                  • Videos/photos cannot be published, altered, or sold without
                  company consent
                </li>
                <li>
                  • Client responsible for safety/health/behavior of guests and
                  staff
                </li>
                <li>
                  • Smoking, alcohol, or inappropriate behavior may lead to
                  service cancellation
                </li>
                <li>
                  • Estimated vs actual costs may differ based on additional
                  work or unforeseen expenses
                </li>
              </ul>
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
                  This permission will only be requested once. You can change
                  this later in your browser settings.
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
                  <span>Accept Terms</span>
                </>
              )}
            </button>
          </div>

          {/* Help text */}
          <p className="text-xs text-gray-500 text-center mt-4">
            By enabling location tracking, you agree to share your location
            during work hours for operational purposes.
          </p>
        </div>
      </div>
    </div>
  );
};

export default LocationPermission;

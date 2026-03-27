import React, { useEffect, useRef, useState } from "react";
import { Check, X, AlertCircle, TicketCheck } from "lucide-react";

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
  const [hasScrolledToEnd, setHasScrolledToEnd] = useState(false);
  const termsContainerRef = useRef<HTMLDivElement | null>(null);

  const termsList = [
    "Booking will be confirmed only after a written agreement and advance payment.",
    "At least 70-80% of the total project amount must be paid in advance.",
    "The remaining balance must be cleared before the final delivery of work.",
    "If the client cancels the order, the advance payment will not be refunded.",
    "If the company cancels the order, the client's advance will be refunded in full.",
    "Payments must be made only through Bank/UPI/authorized channels.",
    "Cash payments will be accepted only within the legal government limit.",
    "Delay in payments may result in late fees, penalties, or withholding of delivery.",
    "The client shall bear all expenses related to travel, food, and accommodation during the work period.",
    "The client must ensure proper electricity, backup power, and lighting arrangements at the venue.",
    "Proper permissions (venue, music, drone, etc.) must be obtained by the client.",
    "For long shoots, meals/meal allowance for the crew will be provided by the client.",
    "Safe parking and equipment access must be arranged by the client.",
    "The event location must be safe, secure, and accessible.",
    "Crowd control, safety, and overall discipline will be the client's responsibility.",
    "Any loss or damage to equipment/property caused by the client/guests shall be compensated by the client.",
    "If the client provides false or incomplete information, the company will not be responsible for delays or losses.",
    "All raw footage, photos, and project files will remain the exclusive property of the company.",
    "The company may use selected photographs and videos for promotional/portfolio purposes.",
    "Content quality depends on venue conditions, lighting, equipment, and environment.",
    "Data will be stored for a maximum of 6 months; beyond that, the company may delete it without notice.",
    "The company will not be liable for data theft, hacking, or other cyberattacks and technical issues.",
    "All disputes shall be subject to the exclusive jurisdiction of Muzaffarpur Court, Bihar (India) only.",
    "The contract shall be governed by Indian Law (Indian Contract Act, Arbitration Act, IT Act, Copyright Act, etc.).",
    "The company reserves the right to terminate the contract in case of client misbehavior, breach of terms, or illegal activities.",
    "In case of disputes, parties will first attempt mutual settlement. If unresolved, the matter will be referred to Arbitration.",
    "The company may refuse service in case of unlawful, unsafe, or anti-social activities at the venue.",
    "The contract is valid only upon signatures of both the client and the company. Witness signatures may also be required.",
    "The client must provide valid identity proof at the time of agreement.",
    "Once signed, all terms and conditions shall be deemed accepted by the client.",
    "If the client delays in providing required materials, permissions, or approvals, delivery timelines will be extended accordingly.",
    "Any extra services beyond the agreed scope will be charged separately.",
    "The company is not responsible for event management, stage setup, or third-party arrangements unless explicitly agreed.",
    "Natural calamities, strikes, government restrictions, or technical failures (force majeure) are beyond the company's control.",
    "If unsafe working conditions arise, the company reserves the right to suspend or terminate services immediately.",
    "Refunds will not be given after the final delivery of work.",
    "Video/photos cannot be published, altered, or sold to third parties without company consent.",
    "The client is responsible for the safety, health, and behavior of their guests and staff during the project.",
    "Smoking, alcohol consumption, or inappropriate behavior during shoots can lead to cancellation of services.",
    "Estimated costs and actual costs may differ based on additional work or unforeseen circumstances.",
  ];

  useEffect(() => {
    const element = termsContainerRef.current;
    if (!element) return;

    const isScrollable = element.scrollHeight > element.clientHeight;
    if (!isScrollable) {
      setHasScrolledToEnd(true);
    }
  }, []);

  const handleTermsScroll = () => {
    const element = termsContainerRef.current;
    if (!element || hasScrolledToEnd) return;

    const bottomThreshold = 8;
    const reachedEnd =
      element.scrollTop + element.clientHeight >=
      element.scrollHeight - bottomThreshold;

    if (reachedEnd) {
      setHasScrolledToEnd(true);
    }
  };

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
          <div className="mb-6">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-semibold text-gray-800">Agreement Terms</h3>
              <span className="text-xs text-gray-500">
                {hasScrolledToEnd
                  ? "Scroll completed"
                  : "Scroll to end to enable Agree"}
              </span>
            </div>

            <div
              ref={termsContainerRef}
              onScroll={handleTermsScroll}
              className="max-h-64 overflow-y-auto rounded-lg border border-gray-200 bg-gray-50 p-3"
            >
              <ul className="space-y-2 text-sm text-gray-700">
                {termsList.map((term, index) => (
                  <li key={index} className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-green-600 mt-0.5 flex-shrink-0" />
                    <span>{term}</span>
                  </li>
                ))}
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
              disabled={requesting || !hasScrolledToEnd}
              className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white py-3 px-4 rounded-lg font-semibold hover:from-blue-700 hover:to-indigo-700 transition-all duration-200 shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
            >
              {requesting ? (
                <>
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Requesting Permission...</span>
                </>
              ) : !hasScrolledToEnd ? (
                <>
                  <TicketCheck className="w-5 h-5" />
                  <span>Scroll to End to Agree</span>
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

import React, { useState, useEffect } from "react";
import {
  MapPin,
  Clock,
  Users,
  ChevronLeft,
  ChevronRight,
  Radio,
  AlertCircle,
  Loader2,
  Briefcase,
} from "lucide-react";
import { useLocation } from "../contexts/LocationContext";
import { staffAPI, clientAPI } from "../services/api";
import { useClientPhotos } from "../hooks/useClientPhotos";
import LiveLocationMap from "../components/location/LiveLocationMap";
import TimelineMap from "../components/location/TimelineMap";
import { format, subDays } from "date-fns";

interface Staff {
  _id: string;
  name: string;
  email: string;
  designation?: string;
  phone?: string;
  avatarUrl?: string;
}

interface ProfessionalClient {
  _id: string;
  name: string;
  email: string;
  category: string;
  avatarUrl?: string;
}

const MemberAvatar: React.FC<{ name: string; url?: string }> = ({ name, url }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);
  const initials = name.trim().split(/\s+/).filter(Boolean).slice(0, 2)
    .map(part => part.charAt(0).toUpperCase()).join("") || "?";
  return <span className="observer-avatar" aria-hidden="true">
    {url && !failed ? <img src={url} alt="" onError={() => setFailed(true)} /> : initials}
  </span>;
};

type ViewMode = "live" | "timeline";

const StaffLocationTracking: React.FC = () => {
  const clientPhotos = useClientPhotos();
  const { connected, allLocations, getTimeline } = useLocation();

  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [professionalClients, setProfessionalClients] = useState<
    ProfessionalClient[]
  >([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("live");
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [timeline, setTimeline] = useState<any[]>([]);
  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(true);
  const [loadingTimeline, setLoadingTimeline] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoadingStaff(true);
        const [staffResponse, clientResponse] = await Promise.all([
          staffAPI.getStaff(),
          clientAPI.getClients({ category: "professional" }),
        ]);

        const staffData: Staff[] = Array.isArray(staffResponse)
          ? staffResponse
          : staffResponse?.data || staffResponse?.staff || [];
        setStaffList(staffData);

        const clientData = Array.isArray(clientResponse)
          ? clientResponse
          : clientResponse?.data || clientResponse?.clients || [];
        const profClients: ProfessionalClient[] = clientData.filter(
          (c: any) => c.category === "professional",
        );
        setProfessionalClients(profClients);

        if (staffData.length > 0 && !selectedId) {
          setSelectedId(staffData[0]._id);
        }
      } catch (err) {
        console.error("Failed to fetch data:", err);
        setError("Failed to load list");
      } finally {
        setLoadingStaff(false);
      }
    };

    fetchData();
  }, []);

  useEffect(() => {
    if (viewMode === "timeline" && selectedId) {
      loadTimeline(selectedId, selectedDate);
    }
  }, [viewMode, selectedId, selectedDate]);

  const loadTimeline = async (id: string, date: Date) => {
    try {
      setLoadingTimeline(true);
      const result = await getTimeline(id, date);
      setTimeline(result.timeline);
      setAvailableDates(result.availableDates);
    } catch (err) {
      console.error("Failed to load timeline:", err);
      setTimeline([]);
    } finally {
      setLoadingTimeline(false);
    }
  };

  const selectedStaff = staffList.find((s) => s._id === selectedId);
  const selectedClient = professionalClients.find((c) => c._id === selectedId);
  const selectedName = selectedStaff?.name || selectedClient?.name || "Member";

  const currentLocation = allLocations.find(
    (loc) =>
      loc.staffId === selectedId ||
      (selectedStaff?.email && loc.staffEmail === selectedStaff.email) ||
      (selectedClient?.email && loc.staffEmail === selectedClient.email),
  );

  const handleSelect = (id: string) => {
    setSelectedId(id);
    setError(null);
  };

  const handleViewModeChange = (mode: ViewMode) => {
    setViewMode(mode);
    setError(null);
  };

  const handlePreviousDay = () => {
    setSelectedDate((prev) => subDays(prev, 1));
  };

  const handleNextDay = () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    if (selectedDate < tomorrow) {
      setSelectedDate((prev) => {
        const next = new Date(prev);
        next.setDate(next.getDate() + 1);
        return next;
      });
    }
  };

  const isToday =
    format(selectedDate, "yyyy-MM-dd") === format(new Date(), "yyyy-MM-dd");
  const isFutureDate = selectedDate > new Date();

  return (
    <div className="observer-workspace">
      {}
      <div className="observer-heading">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="observer-heading-icon">
              <MapPin className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="observer-heading-title">
                Location overview
              </h1>
              <p className="text-sm text-gray-500">
                Monitor staff & professional clients in real-time
              </p>
            </div>
          </div>

          {}
          <div className="flex items-center space-x-2">
            {connected ? (
              <>
                <div className="relative">
                  <div className="w-3 h-3 bg-green-500 rounded-full animate-pulse"></div>
                  <div className="absolute inset-0 w-3 h-3 bg-green-500 rounded-full animate-ping opacity-75"></div>
                </div>
                <span className="text-sm font-medium text-green-600">
                  Connected
                </span>
              </>
            ) : (
              <>
                <div className="w-3 h-3 bg-red-500 rounded-full"></div>
                <span className="text-sm font-medium text-red-600">
                  Disconnected
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="observer-body">
        {}
        <div className="observer-sidebar">
          {}
          <div className="p-4 border-b border-gray-200">
            <div className="observer-tabs">
              <button
                onClick={() => handleViewModeChange("live")}
                className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-all duration-200 flex items-center justify-center space-x-2 ${
                  viewMode === "live"
                    ? "bg-white text-blue-600 shadow-sm"
                    : "text-gray-600 hover:text-gray-800"
                }`}
              >
                <Radio className="w-4 h-4" />
                <span>Live View</span>
              </button>
              <button
                onClick={() => handleViewModeChange("timeline")}
                className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-all duration-200 flex items-center justify-center space-x-2 ${
                  viewMode === "timeline"
                    ? "bg-white text-blue-600 shadow-sm"
                    : "text-gray-600 hover:text-gray-800"
                }`}
              >
                <Clock className="w-4 h-4" />
                <span>Timeline</span>
              </button>
            </div>
          </div>

          {}
          {viewMode === "timeline" && (
            <div className="p-4 border-b border-gray-200 bg-gray-50">
              <label className="text-xs font-semibold text-gray-600 uppercase mb-2 block">
                Select Date
              </label>
              <div className="flex items-center space-x-2">
                <button
                  onClick={handlePreviousDay}
                  className="p-2 hover:bg-gray-200 rounded-lg transition-colors"
                >
                  <ChevronLeft className="w-5 h-5 text-gray-600" />
                </button>
                <div className="flex-1 bg-white border border-gray-300 rounded-lg px-3 py-2 text-center">
                  <div className="text-sm font-semibold text-gray-800">
                    {isToday ? "Today" : format(selectedDate, "MMM dd, yyyy")}
                  </div>
                  <div className="text-xs text-gray-500">
                    {format(selectedDate, "EEEE")}
                  </div>
                </div>
                <button
                  onClick={handleNextDay}
                  disabled={isFutureDate}
                  className="p-2 hover:bg-gray-200 rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <ChevronRight className="w-5 h-5 text-gray-600" />
                </button>
              </div>

              {}
              {availableDates.length > 0 && (
                <div className="mt-3 text-xs text-gray-500">
                  {availableDates.length} days with location data
                </div>
              )}
            </div>
          )}

          {}
          <div className="observer-members">
            {loadingStaff ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
              </div>
            ) : (
              <div className="p-4 space-y-4">
                {}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-semibold text-gray-600 uppercase flex items-center gap-1">
                      <Users className="w-3 h-3" /> Staff
                    </label>
                    <span className="text-xs text-gray-400">
                      {staffList.length}
                    </span>
                  </div>
                  {staffList.length === 0 ? (
                    <p className="text-xs text-gray-400 px-1">No staff found</p>
                  ) : (
                    <div className="space-y-2">
                      {staffList.map((staff) => {
                        const isActive = staff._id === selectedId;
                        const hasLocation = allLocations.some(
                          (loc) => loc.staffId === staff._id,
                        );
                        return (
                          <button
                            key={staff._id}
                            onClick={() => handleSelect(staff._id)}
                            className={`w-full text-left p-3 rounded-lg border-2 transition-all duration-200 ${
                              isActive
                                ? "border-blue-500 bg-blue-50 shadow-sm"
                                : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <MemberAvatar name={staff.name} url={staff.avatarUrl} />
                              <div className="flex-1 min-w-0">
                                <div className="observer-member-name">
                                  {staff.name}
                                </div>
                                {staff.designation && (
                                  <div className="text-xs text-gray-500 truncate mt-0.5">
                                    {staff.designation}
                                  </div>
                                )}
                              </div>
                              {viewMode === "live" && hasLocation && (
                                <div className="flex-shrink-0 ml-2 mt-1">
                                  <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                                </div>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-semibold text-gray-600 uppercase flex items-center gap-1">
                      <Briefcase className="w-3 h-3" /> Professional Clients
                    </label>
                    <span className="text-xs text-gray-400">
                      {professionalClients.length}
                    </span>
                  </div>
                  {professionalClients.length === 0 ? (
                    <p className="text-xs text-gray-400 px-1">
                      No professional clients found
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {professionalClients.map((client) => {
                        const isActive = client._id === selectedId;
                        const hasLocation = allLocations.some(
                          (loc) => loc.staffId === client._id,
                        );
                        return (
                          <button
                            key={client._id}
                            onClick={() => handleSelect(client._id)}
                            className={`w-full text-left p-3 rounded-lg border-2 transition-all duration-200 ${
                              isActive
                                ? "border-purple-500 bg-purple-50 shadow-sm"
                                : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <MemberAvatar name={client.name} url={clientPhotos[client._id]} />
                              <div className="flex-1 min-w-0">
                                <div className="observer-member-name">
                                  {client.name}
                                </div>
                                <div className="text-xs text-gray-400 truncate mt-0.5">
                                  {client.email}
                                </div>
                              </div>
                              {viewMode === "live" && hasLocation && (
                                <div className="flex-shrink-0 ml-2 mt-1">
                                  <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                                </div>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {}
          {viewMode === "live" && (
            <div className="observer-summary">
              <div className="text-xs text-gray-600">
                <div className="flex items-center justify-between mb-1">
                  <span>Active Locations:</span>
                  <span className="font-semibold text-green-600">
                    {allLocations.length}
                  </span>
                </div>
                <div className="flex items-center justify-between mb-1">
                  <span>Total Staff:</span>
                  <span className="font-semibold">{staffList.length}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Pro Clients:</span>
                  <span className="font-semibold">
                    {professionalClients.length}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {}
        <div className="observer-stage">
          {!connected ? (
            <div className="observer-empty">
              <div className="observer-empty-content">
                <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
                <h3 className="text-xl font-semibold text-gray-800 mb-2">
                  Connection Lost
                </h3>
                <p className="text-gray-600">
                  Unable to connect to location tracking server. Please check
                  your connection.
                </p>
              </div>
            </div>
          ) : !selectedId ? (
            <div className="observer-empty">
              <div className="observer-empty-content">
                <Users className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                <h3 className="text-xl font-semibold text-gray-800 mb-2">
                  Select a Member
                </h3>
                <p className="text-gray-600">
                  Choose a staff member or professional client from the list
                </p>
              </div>
            </div>
          ) : viewMode === "live" ? (
            currentLocation ? (
              <LiveLocationMap location={currentLocation} autoCenter={true} />
            ) : (
              <div className="observer-empty">
                <div className="observer-empty-content">
                  <MapPin className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-xl font-semibold text-gray-800 mb-2">
                    No Location Data
                  </h3>
                  <p className="text-gray-600 mb-1">
                    {selectedName} is not currently sharing location
                  </p>
                  <p className="text-sm text-gray-500">
                    Location will appear here once they log in and grant
                    permission
                  </p>
                </div>
              </div>
            )
          ) : loadingTimeline ? (
            <div className="observer-empty">
              <div className="observer-empty-content">
                <Loader2 className="w-12 h-12 text-blue-600 animate-spin mx-auto mb-4" />
                <p className="text-gray-600">Loading timeline...</p>
              </div>
            </div>
          ) : (
            <TimelineMap
              timeline={timeline}
              staffName={selectedName}
              selectedDate={selectedDate}
            />
          )}
        </div>
      </div>
    </div>
  );
};

export default StaffLocationTracking;

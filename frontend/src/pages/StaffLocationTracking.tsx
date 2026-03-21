/**
 * Crew Location Tracking Page
 * 
 * Main page for Chairman/Admin to track staff locations in real-time.
 * Features:
 * - Staff member selection
 * - Live location view with real-time updates
 * - Timeline view with date navigation
 * - Smooth view transitions
 * - Connection status indicator
 */

import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Clock,
  Users,
  ChevronLeft,
  ChevronRight,
  Radio,
  AlertCircle,
  Loader2
} from 'lucide-react';
import { useLocation } from '../contexts/LocationContext';
import { staffAPI, clientAPI } from '../services/api';
import LiveLocationMap from '../components/location/LiveLocationMap';
import TimelineMap from '../components/location/TimelineMap';
import { format, subDays } from 'date-fns';

interface Staff {
  _id: string;
  name: string;
  email: string;
  designation?: string;
  phone?: string;
  trackingType?: 'staff' | 'professional-client';
}

interface TimelinePoint {
  lat: number;
  lng: number;
  timestamp: string;
}

interface RawStaffMember {
  _id?: string;
  name?: string;
  email?: string;
  designation?: string;
  phone?: string;
  user?: {
    name?: string;
    email?: string;
    phone?: string;
  };
}

interface RawClientMember {
  _id?: string;
  name?: string;
  email?: string;
  phone?: string;
}

type ViewMode = 'live' | 'timeline';

const StaffLocationTracking: React.FC = () => {
  const { connected, allLocations, getTimeline } = useLocation();
  
  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('live');
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [timeline, setTimeline] = useState<TimelinePoint[]>([]);
  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(true);
  const [loadingTimeline, setLoadingTimeline] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Fetch staff list
   */
  useEffect(() => {
    const fetchStaff = async () => {
      try {
        setLoadingStaff(true);
        const [staffResponse, clientsResponse] = await Promise.all([
          staffAPI.getStaff(),
          clientAPI.getClients({ category: 'professional' })
        ]);

        const rawStaff = Array.isArray(staffResponse)
          ? staffResponse
          : staffResponse?.data || staffResponse?.staff || [];

        const rawProfessionalClients = Array.isArray(clientsResponse)
          ? clientsResponse
          : clientsResponse?.data || clientsResponse?.clients || [];

        const normalizedStaff: Staff[] = (rawStaff as RawStaffMember[]).map((staff) => ({
          _id: staff?._id,
          name: staff?.name || staff?.user?.name || 'Staff Member',
          email: staff?.email || staff?.user?.email || '',
          designation: staff?.designation,
          phone: staff?.phone || staff?.user?.phone,
          trackingType: 'staff'
        }));

        const professionalClients: Staff[] = (rawProfessionalClients as RawClientMember[]).map((client) => ({
          _id: client?._id,
          name: client?.name || 'Professional Client',
          email: client?.email || '',
          designation: 'Professional Client',
          phone: client?.phone,
          trackingType: 'professional-client'
        }));

        const combined = [...normalizedStaff, ...professionalClients].filter((item) => item?._id);
        const uniqueById = Array.from(new Map(combined.map((item) => [item._id, item])).values());
        setStaffList(uniqueById);
        
        // Auto-select first staff if available
        if (uniqueById.length > 0 && !selectedStaffId) {
          setSelectedStaffId(uniqueById[0]._id);
        }
      } catch (err) {
        console.error('Failed to fetch staff:', err);
        setError('Failed to load tracking members');
      } finally {
        setLoadingStaff(false);
      }
    };

    fetchStaff();
  }, []);

  /**
   * Load timeline when date or staff changes
   */
  useEffect(() => {
    if (viewMode === 'timeline' && selectedStaffId) {
      loadTimeline(selectedStaffId, selectedDate);
    }
  }, [viewMode, selectedStaffId, selectedDate]);

  /**
   * Load timeline data
   */
  const loadTimeline = async (staffId: string, date: Date) => {
    try {
      setLoadingTimeline(true);
      const result = await getTimeline(staffId, date);
      setTimeline(result.timeline);
      setAvailableDates(result.availableDates);
    } catch (err) {
      console.error('Failed to load timeline:', err);
      setTimeline([]);
    } finally {
      setLoadingTimeline(false);
    }
  };

  /**
   * Get selected staff details
   */
  const selectedStaff = staffList.find(s => s._id === selectedStaffId);

  /**
   * Get current location for selected staff
   */
  const currentLocation = allLocations.find(
    loc => loc.staffId === selectedStaffId
  );

  /**
   * Handle staff selection
   */
  const handleStaffSelect = (staffId: string) => {
    setSelectedStaffId(staffId);
    setError(null);
  };

  /**
   * Handle view mode change
   */
  const handleViewModeChange = (mode: ViewMode) => {
    setViewMode(mode);
    setError(null);
  };

  /**
   * Handle date navigation
   */
  const handlePreviousDay = () => {
    setSelectedDate(prev => subDays(prev, 1));
  };

  const handleNextDay = () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    if (selectedDate < tomorrow) {
      setSelectedDate(prev => {
        const next = new Date(prev);
        next.setDate(next.getDate() + 1);
        return next;
      });
    }
  };

  const isToday = format(selectedDate, 'yyyy-MM-dd') === format(new Date(), 'yyyy-MM-dd');
  const isFutureDate = selectedDate > new Date();

  return (
    <div className="h-full min-h-[70vh] flex flex-col bg-gray-50 rounded-xl overflow-hidden">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-4 sm:px-6 py-3 sm:py-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-lg flex items-center justify-center">
              <MapPin className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
            </div>
            <div>
              <h1 className="text-lg sm:text-2xl font-bold text-gray-800">Crew Location Tracking</h1>
              <p className="text-xs sm:text-sm text-gray-500">Monitor staff and professional clients in real-time</p>
            </div>
          </div>

          {/* Connection Status */}
          <div className="flex items-center space-x-2 self-start sm:self-auto">
            {connected ? (
              <>
                <div className="relative">
                  <div className="w-3 h-3 bg-green-500 rounded-full animate-pulse"></div>
                  <div className="absolute inset-0 w-3 h-3 bg-green-500 rounded-full animate-ping opacity-75"></div>
                </div>
                <span className="text-sm font-medium text-green-600">Connected</span>
              </>
            ) : (
              <>
                <div className="w-3 h-3 bg-red-500 rounded-full"></div>
                <span className="text-sm font-medium text-red-600">Disconnected</span>
              </>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="mx-4 sm:mx-6 mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Sidebar */}
        <div className="w-full lg:w-80 bg-white border-b lg:border-b-0 lg:border-r border-gray-200 flex flex-col max-h-[55vh] lg:max-h-none">
          {/* View Mode Selector */}
          <div className="p-4 border-b border-gray-200">
            <div className="bg-gray-100 rounded-lg p-1 flex">
              <button
                onClick={() => handleViewModeChange('live')}
                className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-all duration-200 flex items-center justify-center space-x-2 ${
                  viewMode === 'live'
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-gray-600 hover:text-gray-800'
                }`}
              >
                <Radio className="w-4 h-4" />
                <span>Live View</span>
              </button>
              <button
                onClick={() => handleViewModeChange('timeline')}
                className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-all duration-200 flex items-center justify-center space-x-2 ${
                  viewMode === 'timeline'
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-gray-600 hover:text-gray-800'
                }`}
              >
                <Clock className="w-4 h-4" />
                <span>Timeline</span>
              </button>
            </div>
          </div>

          {/* Date Picker (Timeline Mode) */}
          {viewMode === 'timeline' && (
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
                    {isToday ? 'Today' : format(selectedDate, 'MMM dd, yyyy')}
                  </div>
                  <div className="text-xs text-gray-500">
                    {format(selectedDate, 'EEEE')}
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

              {/* Available dates indicator */}
              {availableDates.length > 0 && (
                <div className="mt-3 text-xs text-gray-500">
                  {availableDates.length} days with location data
                </div>
              )}
            </div>
          )}

          {/* Staff List */}
          <div className="flex-1 overflow-y-auto">
            <div className="p-4">
              <div className="flex items-center justify-between mb-3">
                <label className="text-xs font-semibold text-gray-600 uppercase">
                  Select Crew Member
                </label>
                <div className="flex items-center space-x-1 text-xs text-gray-500">
                  <Users className="w-3 h-3" />
                  <span>{staffList.length}</span>
                </div>
              </div>

              {loadingStaff ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
                </div>
              ) : staffList.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <Users className="w-12 h-12 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">No tracking members found</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {staffList.map((staff) => {
                    const isActive = staff._id === selectedStaffId;
                    const hasLocation = allLocations.some(loc => loc.staffId === staff._id);

                    return (
                      <button
                        key={staff._id}
                        onClick={() => handleStaffSelect(staff._id)}
                        className={`w-full text-left p-3 rounded-lg border-2 transition-all duration-200 ${
                          isActive
                            ? 'border-blue-500 bg-blue-50 shadow-sm'
                            : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                        }`}
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex-1 min-w-0">
                            <div className="font-semibold text-gray-800 truncate">
                              {staff.name}
                            </div>
                            {staff.designation && (
                              <div className="text-xs text-gray-500 truncate mt-0.5">
                                {staff.designation}
                              </div>
                            )}
                            {staff.trackingType === 'professional-client' && (
                              <div className="text-[10px] mt-1 inline-flex px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 font-medium">
                                Client
                              </div>
                            )}
                            <div className="text-xs text-gray-400 truncate mt-0.5">
                              {staff.email}
                            </div>
                          </div>
                          {viewMode === 'live' && hasLocation && (
                            <div className="flex-shrink-0 ml-2">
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

          {/* Stats Footer */}
          {viewMode === 'live' && (
            <div className="p-4 border-t border-gray-200 bg-gray-50">
              <div className="text-xs text-gray-600">
                <div className="flex items-center justify-between mb-1">
                  <span>Active Locations:</span>
                  <span className="font-semibold text-green-600">{allLocations.length}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Total Members:</span>
                  <span className="font-semibold">{staffList.length}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Map Area */}
        <div className="flex-1 p-3 sm:p-4 lg:p-6 min-h-[50vh] lg:min-h-0">
          {!connected ? (
            <div className="h-full flex items-center justify-center bg-white rounded-lg shadow-lg">
              <div className="text-center">
                <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
                <h3 className="text-xl font-semibold text-gray-800 mb-2">
                  Connection Lost
                </h3>
                <p className="text-gray-600">
                  Unable to connect to location tracking server. Please check your connection.
                </p>
              </div>
            </div>
          ) : !selectedStaffId ? (
            <div className="h-full flex items-center justify-center bg-white rounded-lg shadow-lg">
              <div className="text-center">
                <Users className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                <h3 className="text-xl font-semibold text-gray-800 mb-2">
                  Select a Staff Member
                </h3>
                <p className="text-gray-600">
                  Choose a staff member from the list to view their location
                </p>
              </div>
            </div>
          ) : viewMode === 'live' ? (
            // Live View
            currentLocation ? (
              <LiveLocationMap location={currentLocation} autoCenter={true} />
            ) : (
              <div className="h-full flex items-center justify-center bg-white rounded-lg shadow-lg">
                <div className="text-center">
                  <MapPin className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-xl font-semibold text-gray-800 mb-2">
                    No Location Data
                  </h3>
                  <p className="text-gray-600 mb-1">
                    {selectedStaff?.name} is not currently sharing location
                  </p>
                  <p className="text-sm text-gray-500">
                    Location will appear here once they log in and grant permission
                  </p>
                </div>
              </div>
            )
          ) : (
            // Timeline View
            loadingTimeline ? (
              <div className="h-full flex items-center justify-center bg-white rounded-lg shadow-lg">
                <div className="text-center">
                  <Loader2 className="w-12 h-12 text-blue-600 animate-spin mx-auto mb-4" />
                  <p className="text-gray-600">Loading timeline...</p>
                </div>
              </div>
            ) : (
              <TimelineMap
                timeline={timeline}
                staffName={selectedStaff?.name || 'Staff Member'}
                selectedDate={selectedDate}
              />
            )
          )}
        </div>
      </div>
    </div>
  );
};

export default StaffLocationTracking;

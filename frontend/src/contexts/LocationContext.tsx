/**
 * Location Tracking Context
 * 
 * Provides real-time location tracking functionality throughout the app.
 * Handles:
 * - Socket.IO connection management
 * - Location permission requests
 * - Automatic location sharing for staff
 * - Real-time updates for chairman/admin
 */

/* eslint-disable react-refresh/only-export-components */

import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from './AuthContext';

interface LocationData {
  lat: number;
  lng: number;
  timestamp: string;
  staffId: string;
  staffName: string;
  staffEmail: string;
}

interface TimelinePoint {
  lat: number;
  lng: number;
  timestamp: string;
}

interface TimelineResponse {
  staffId: string;
  timeline?: TimelinePoint[];
  availableDates?: string[];
}

interface CurrentLocationResponse {
  staffId: string;
  location: LocationData | null;
}

interface LocationContextType {
  socket: Socket | null;
  connected: boolean;
  currentLocation: LocationData | null;
  allLocations: LocationData[];
  permissionGranted: boolean;
  permissionDenied: boolean;
  requestLocationPermission: () => Promise<boolean>;
  updateLocation: (lat: number, lng: number) => void;
  getTimeline: (staffId: string, date: Date) => Promise<{ timeline: TimelinePoint[], availableDates: string[] }>;
  getCurrentLocation: (staffId: string) => Promise<LocationData | null>;
}

const LocationContext = createContext<LocationContextType | undefined>(undefined);

const SOCKET_URL = "https://backend.abeerobserver.in";
const LOCATION_UPDATE_INTERVAL = 10000; 

const SOCKET_DISABLED = !SOCKET_URL || SOCKET_URL.includes('vercel.app');

export const useLocation = () => {
  const context = useContext(LocationContext);
  if (!context) {
    throw new Error('useLocation must be used within LocationProvider');
  }
  return context;
};

export const LocationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, acceptedLocationTerms } = useAuth();
  const isProfessionalClient = user?.role === 'client' && user?.category === 'professional';
  const canShareLocation = Boolean(user?.staffId) || user?.role === 'staff' || isProfessionalClient;
  const trackingEntityId = user?.staffId || user?.id || null;
  
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [currentLocation, setCurrentLocation] = useState<LocationData | null>(null);
  const [allLocations, setAllLocations] = useState<LocationData[]>([]);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  
  const watchIdRef = useRef<number | null>(null);
  const locationIntervalRef = useRef<number | null>(null);

  /**
   * Initialize Socket.IO connection
   */
  useEffect(() => {
    if (!user) return;

    // Skip socket connection when no dedicated WebSocket backend is available.
    // Vercel serverless functions do not support persistent WebSocket connections.
    if (SOCKET_DISABLED) {
      console.log('⚠️ Socket.IO skipped: no WebSocket-capable backend configured (set VITE_SOCKET_URL to a Railway/Render/etc. URL to enable).');
      setConnected(false);
      return;
    }

    console.log('🔌 Initializing socket connection to', SOCKET_URL);

    const newSocket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 2000,
      reconnectionAttempts: 3
    });

    newSocket.on('connect', () => {
      console.log('✅ Socket connected:', newSocket.id);
      setConnected(true);

      // If user can share location but hasn't accepted T&C yet, don't register immediately
      // Wait for the second useEffect to handle registration once acceptedLocationTerms changes
      if (canShareLocation && !acceptedLocationTerms) {
        console.log('⏳ Socket connected but waiting for T&C acceptance before registration...');
        return;
      }

      // If no tracking needed or terms already accepted, register immediately
      newSocket.emit('register', {
        userId: user.id,
        role: user.role,
        staffId: user.staffId || user.id,
        staffName: user.name,
        staffEmail: user.email,
        acceptedLocationTerms: !!acceptedLocationTerms
      });
    });

    newSocket.on('disconnect', () => {
      console.log('❌ Socket disconnected');
      setConnected(false);
    });

    newSocket.on('registered', (data) => {
      console.log('✅ Registered for location tracking:', data);
    });

    // For chairman/admin: receive all current locations
    newSocket.on('all-locations', (locations: LocationData[]) => {
      console.log('📍 Received all locations:', locations.length);
      setAllLocations(locations);
    });

    // For chairman/admin: receive real-time staff location updates
    newSocket.on('staff-location-update', (location: LocationData) => {
      console.log('📍 Staff location updated:', location.staffName);
      setAllLocations(prev => {
        const filtered = prev.filter(loc => loc.staffId !== location.staffId);
        return [...filtered, location];
      });
    });

    // For staff: confirmation of location update
    newSocket.on('location-updated', (data) => {
      console.log('✅ Location updated:', data.timestamp);
    });

    newSocket.on('error', (error) => {
      console.error('❌ Socket error:', error);
    });

    setSocket(newSocket);

    return () => {
      newSocket.close();
    };
  }, [user, canShareLocation, acceptedLocationTerms]);

  // When the user accepts location T&C for this session, register socket if connected
  useEffect(() => {
    if (!socket || !connected || !user) return;

    // If this user can share location but hasn't accepted terms yet, don't register
    if (canShareLocation && !acceptedLocationTerms) {
      console.log('⏳ Waiting for T&C acceptance before registering socket...');
      return;
    }

    // Register whenever accepted status changes to true OR on reconnection
    try {
      console.log(`📤 Emitting register with acceptedLocationTerms=${acceptedLocationTerms}`);
      socket.emit('register', {
        userId: user.id,
        role: user.role,
        staffId: user.staffId || user.id,
        staffName: user.name,
        staffEmail: user.email,
        acceptedLocationTerms: !!acceptedLocationTerms
      });
      console.log('✅ Emitted register after T&C acceptance');
    } catch (err) {
      console.error('Error emitting register after acceptance:', err);
    }
  }, [acceptedLocationTerms, socket, connected, user, canShareLocation]);

  /**
   * Request location permission from user
   */
  const requestLocationPermission = useCallback(async (): Promise<boolean> => {
    if (!navigator.geolocation) {
      console.error('Geolocation not supported');
      setPermissionDenied(true);
      return false;
    }

    try {
      // Check if permission was already granted
      const permissionStatus = await navigator.permissions.query({ name: 'geolocation' });
      
      if (permissionStatus.state === 'granted') {
        console.log('✅ Location permission already granted');
        setPermissionGranted(true);
        return true;
      }

      // Request permission
      return new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
          () => {
            console.log('✅ Location permission granted');
            setPermissionGranted(true);
            setPermissionDenied(false);
            
            // Save permission state to localStorage
            localStorage.setItem('locationPermissionGranted', 'true');
            
            resolve(true);
          },
          (error) => {
            console.error('❌ Location permission denied:', error);
            setPermissionDenied(true);
            setPermissionGranted(false);
            
            // Save denial state
            localStorage.setItem('locationPermissionDenied', 'true');
            
            resolve(false);
          },
          {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 0
          }
        );
      });
    } catch (error) {
      console.error('Error requesting location permission:', error);
      setPermissionDenied(true);
      return false;
    }
  }, []);

  /**
   * Start continuous location tracking (for staff)
   */
  const startLocationTracking = useCallback(() => {
    if (!navigator.geolocation || !user || !socket || !connected || !canShareLocation || !trackingEntityId || !acceptedLocationTerms) {
      return;
    }

    console.log('📍 Starting continuous location tracking...');

    // Use watchPosition for continuous tracking
    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        
        setCurrentLocation({
          lat: latitude,
          lng: longitude,
          timestamp: new Date().toISOString(),
          staffId: trackingEntityId,
          staffName: user.name,
          staffEmail: user.email
        });

        // Send to server
        socket.emit('location-update', {
          staffId: trackingEntityId,
          lat: latitude,
          lng: longitude,
          staffName: user.name,
          staffEmail: user.email
        });
      },
      (error) => {
        console.error('Location tracking error:', error);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 5000
      }
    );

    // Fallback: Also poll location every 10 seconds
    locationIntervalRef.current = window.setInterval(() => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude } = position.coords;
          
          socket.emit('location-update', {
            staffId: trackingEntityId,
            lat: latitude,
            lng: longitude,
            staffName: user.name,
            staffEmail: user.email
          });
        },
        (error) => {
          console.error('Location update error:', error);
        },
        {
          enableHighAccuracy: true,
          timeout: 5000,
          maximumAge: 0
        }
      );
    }, LOCATION_UPDATE_INTERVAL);
  }, [user, socket, connected, canShareLocation, trackingEntityId, acceptedLocationTerms]);

  /**
   * Stop location tracking
   */
  const stopLocationTracking = useCallback(() => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }

    if (locationIntervalRef.current) {
      window.clearInterval(locationIntervalRef.current);
      locationIntervalRef.current = null;
    }

    console.log('🛑 Location tracking stopped');
  }, []);

  /**
   * Auto-start tracking for staff when permission is granted
   */
  useEffect(() => {
    if (canShareLocation && permissionGranted && socket && connected && acceptedLocationTerms) {
      startLocationTracking();
    }

    return () => {
      stopLocationTracking();
    };
  }, [canShareLocation, permissionGranted, socket, connected, startLocationTracking, stopLocationTracking, acceptedLocationTerms]);

  /**
   * Check for previously granted permission on mount
   */
  useEffect(() => {
    const checkAndRequestPermission = async () => {
      if (!canShareLocation) return;

      const wasGranted = localStorage.getItem('locationPermissionGranted') === 'true';
      const wasDenied = localStorage.getItem('locationPermissionDenied') === 'true';

      // If previously denied, don't auto-request
      if (wasDenied) {
        setPermissionDenied(true);
        return;
      }

      // Check browser's permission state
      try {
        const permissionStatus = await navigator.permissions.query({ name: 'geolocation' });
        
        if (permissionStatus.state === 'granted') {
          console.log('✅ Permission already granted by browser');
          setPermissionGranted(true);
          localStorage.setItem('locationPermissionGranted', 'true');
          localStorage.removeItem('locationPermissionDenied');
        } else if (permissionStatus.state === 'prompt' && wasGranted) {
          // Was granted before but browser reset, request again
          await requestLocationPermission();
        }

        // Listen for permission changes
        permissionStatus.onchange = () => {
          if (permissionStatus.state === 'granted') {
            setPermissionGranted(true);
            localStorage.setItem('locationPermissionGranted', 'true');
            localStorage.removeItem('locationPermissionDenied');
          } else if (permissionStatus.state === 'denied') {
            setPermissionDenied(true);
            setPermissionGranted(false);
            localStorage.setItem('locationPermissionDenied', 'true');
            localStorage.removeItem('locationPermissionGranted');
          }
        };
      } catch (error) {
        console.error('Error checking permission:', error);
        // Fallback to requestLocationPermission if permissions API not available
        if (wasGranted) {
          await requestLocationPermission();
        }
      }
    };

    checkAndRequestPermission();
  }, [canShareLocation, requestLocationPermission]);

  /**
   * Manual location update (for testing)
   */
  const updateLocation = useCallback((lat: number, lng: number) => {
    if (!socket || !connected || !user || !trackingEntityId || !acceptedLocationTerms) return;

    socket.emit('location-update', {
      staffId: trackingEntityId,
      lat,
      lng,
      staffName: user.name,
      staffEmail: user.email
    });
  }, [socket, connected, user, trackingEntityId, acceptedLocationTerms]);

  /**
   * Get timeline for a staff member on a specific date
   */
  const getTimeline = useCallback((staffId: string, date: Date): Promise<{ timeline: TimelinePoint[], availableDates: string[] }> => {
    return new Promise((resolve, reject) => {
      if (!socket || !connected) {
        reject(new Error('Socket not connected'));
        return;
      }

      // Listen for response
      const handleTimelineData = (data: TimelineResponse) => {
        if (data.staffId === staffId) {
          socket.off('timeline-data', handleTimelineData);
          resolve({
            timeline: data.timeline || [],
            availableDates: data.availableDates || []
          });
        }
      };

      socket.on('timeline-data', handleTimelineData);

      // Request timeline
      socket.emit('request-timeline', { staffId, date: date.toISOString() });

      // Timeout after 10 seconds
      setTimeout(() => {
        socket.off('timeline-data', handleTimelineData);
        reject(new Error('Timeline request timeout'));
      }, 10000);
    });
  }, [socket, connected]);

  /**
   * Get current location for a specific staff member
   */
  const getCurrentLocation = useCallback((staffId: string): Promise<LocationData | null> => {
    return new Promise((resolve, reject) => {
      if (!socket || !connected) {
        reject(new Error('Socket not connected'));
        return;
      }

      const handleCurrentLocation = (data: CurrentLocationResponse) => {
        if (data.staffId === staffId) {
          socket.off('current-location', handleCurrentLocation);
          resolve(data.location);
        }
      };

      socket.on('current-location', handleCurrentLocation);

      socket.emit('request-current-location', { staffId });

      setTimeout(() => {
        socket.off('current-location', handleCurrentLocation);
        reject(new Error('Current location request timeout'));
      }, 5000);
    });
  }, [socket, connected]);

  return (
    <LocationContext.Provider
      value={{
        socket,
        connected,
        currentLocation,
        allLocations,
        permissionGranted,
        permissionDenied,
        requestLocationPermission,
        updateLocation,
        getTimeline,
        getCurrentLocation
      }}
    >
      {children}
    </LocationContext.Provider>
  );
};

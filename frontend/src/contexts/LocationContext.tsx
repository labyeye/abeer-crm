import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";
import { io, Socket } from "socket.io-client";
import { useAuth } from "./AuthContext";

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

interface LocationContextType {
  socket: Socket | null;
  connected: boolean;
  currentLocation: LocationData | null;
  allLocations: LocationData[];
  permissionGranted: boolean;
  permissionDenied: boolean;
  requestLocationPermission: () => Promise<boolean>;
  updateLocation: (lat: number, lng: number) => void;
  getTimeline: (
    staffId: string,
    date: Date,
  ) => Promise<{ timeline: TimelinePoint[]; availableDates: string[] }>;
  getCurrentLocation: (staffId: string) => Promise<LocationData | null>;
}

const LocationContext = createContext<LocationContextType | undefined>(
  undefined,
);

const SOCKET_URL = "https://abeer-crm-backend-render.onrender.com";
const LOCATION_UPDATE_INTERVAL = 10000;

export const useLocation = () => {
  const context = useContext(LocationContext);
  if (!context) {
    throw new Error("useLocation must be used within LocationProvider");
  }
  return context;
};

export const LocationProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { user, shouldForceLocationPrompt } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [currentLocation, setCurrentLocation] = useState<LocationData | null>(
    null,
  );
  const [allLocations, setAllLocations] = useState<LocationData[]>([]);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);

  const watchIdRef = useRef<number | null>(null);
  const locationIntervalRef = useRef<number | null>(null);

  useEffect(() => {
    if (!user) return;

    console.log("🔌 Initializing socket connection...");

    const newSocket = io(SOCKET_URL, {
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionAttempts: 5,
    });

    newSocket.on("connect", () => {
      console.log("✅ Socket connected:", newSocket.id);
      setConnected(true);

      newSocket.emit("register", {
        userId: user.id,
        role: user.role,
        staffId: user.staffId || user.id,
        staffName: user.name,
        staffEmail: user.email,
      });
    });

    newSocket.on("disconnect", () => {
      console.log("❌ Socket disconnected");
      setConnected(false);
    });

    newSocket.on("registered", (data) => {
      console.log("✅ Registered for location tracking:", data);
    });

    newSocket.on("all-locations", (locations: LocationData[]) => {
      console.log("📍 Received all locations:", locations.length);
      setAllLocations(locations);
    });

    newSocket.on("staff-location-update", (location: LocationData) => {
      console.log("📍 Staff location updated:", location.staffName);
      setAllLocations((prev) => {
        const filtered = prev.filter((loc) => loc.staffId !== location.staffId);
        return [...filtered, location];
      });
    });

    newSocket.on("location-updated", (data) => {
      console.log("✅ Location updated:", data.timestamp);
    });

    newSocket.on("error", (error) => {
      console.error("❌ Socket error:", error);
    });

    setSocket(newSocket);

    return () => {
      newSocket.close();
    };
  }, [user]);

  const requestLocationPermission = useCallback(async (): Promise<boolean> => {
    if (!navigator.geolocation) {
      console.error("Geolocation not supported");
      setPermissionDenied(true);
      return false;
    }

    try {
      const permissionStatus = await navigator.permissions.query({
        name: "geolocation",
      });

      if (permissionStatus.state === "granted") {
        console.log("✅ Location permission already granted");
        setPermissionGranted(true);
        return true;
      }

      return new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
          (_position) => {
            console.log("✅ Location permission granted");
            setPermissionGranted(true);
            setPermissionDenied(false);

            localStorage.setItem("locationPermissionGranted", "true");

            resolve(true);
          },
          (error) => {
            console.error("❌ Location permission denied:", error);
            setPermissionDenied(true);
            setPermissionGranted(false);

            localStorage.setItem("locationPermissionDenied", "true");

            resolve(false);
          },
          {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 0,
          },
        );
      });
    } catch (error) {
      console.error("Error requesting location permission:", error);
      setPermissionDenied(true);
      return false;
    }
  }, []);

  const startLocationTracking = useCallback(() => {
    if (!navigator.geolocation || !user || !socket || !connected) {
      return;
    }

    console.log("📍 Starting continuous location tracking...");

    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const { latitude, longitude } = position.coords;

        setCurrentLocation({
          lat: latitude,
          lng: longitude,
          timestamp: new Date().toISOString(),
          staffId: user.staffId || user.id,
          staffName: user.name,
          staffEmail: user.email,
        });

        socket.emit("location-update", {
          staffId: user.staffId || user.id,
          lat: latitude,
          lng: longitude,
          staffName: user.name,
          staffEmail: user.email,
        });
      },
      (error) => {
        console.error("Location tracking error:", error);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 5000,
      },
    );

    locationIntervalRef.current = window.setInterval(() => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude } = position.coords;

          socket.emit("location-update", {
            staffId: user.staffId || user.id,
            lat: latitude,
            lng: longitude,
            staffName: user.name,
            staffEmail: user.email,
          });
        },
        (error) => {
          console.error("Location update error:", error);
        },
        {
          enableHighAccuracy: true,
          timeout: 5000,
          maximumAge: 0,
        },
      );
    }, LOCATION_UPDATE_INTERVAL);
  }, [user, socket, connected]);

  const stopLocationTracking = useCallback(() => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }

    if (locationIntervalRef.current) {
      window.clearInterval(locationIntervalRef.current);
      locationIntervalRef.current = null;
    }

    console.log("🛑 Location tracking stopped");
  }, []);

  useEffect(() => {
    if (
      user &&
      shouldForceLocationPrompt(user) &&
      permissionGranted &&
      socket &&
      connected
    ) {
      startLocationTracking();
    }

    return () => {
      stopLocationTracking();
    };
  }, [
    user,
    permissionGranted,
    socket,
    connected,
    startLocationTracking,
    stopLocationTracking,
  ]);

  useEffect(() => {
    const checkAndRequestPermission = async () => {
      if (!user || !shouldForceLocationPrompt(user)) return;

      const wasGranted =
        localStorage.getItem("locationPermissionGranted") === "true";
      const wasDenied =
        localStorage.getItem("locationPermissionDenied") === "true";

      if (wasDenied) {
        setPermissionDenied(true);
        return;
      }

      try {
        const permissionStatus = await navigator.permissions.query({
          name: "geolocation",
        });

        if (permissionStatus.state === "granted") {
          console.log("✅ Permission already granted by browser");
          setPermissionGranted(true);
          localStorage.setItem("locationPermissionGranted", "true");
          localStorage.removeItem("locationPermissionDenied");
        } else if (permissionStatus.state === "prompt" && wasGranted) {
          await requestLocationPermission();
        }

        permissionStatus.onchange = () => {
          if (permissionStatus.state === "granted") {
            setPermissionGranted(true);
            localStorage.setItem("locationPermissionGranted", "true");
            localStorage.removeItem("locationPermissionDenied");
          } else if (permissionStatus.state === "denied") {
            setPermissionDenied(true);
            setPermissionGranted(false);
            localStorage.setItem("locationPermissionDenied", "true");
            localStorage.removeItem("locationPermissionGranted");
          }
        };
      } catch (error) {
        console.error("Error checking permission:", error);

        if (wasGranted) {
          await requestLocationPermission();
        }
      }
    };

    checkAndRequestPermission();
  }, [user, requestLocationPermission]);

  const updateLocation = useCallback(
    (lat: number, lng: number) => {
      if (!socket || !connected || !user) return;

      socket.emit("location-update", {
        staffId: user.staffId || user.id,
        lat,
        lng,
        staffName: user.name,
        staffEmail: user.email,
      });
    },
    [socket, connected, user],
  );

  const getTimeline = useCallback(
    (
      staffId: string,
      date: Date,
    ): Promise<{ timeline: TimelinePoint[]; availableDates: string[] }> => {
      return new Promise((resolve, reject) => {
        if (!socket || !connected) {
          reject(new Error("Socket not connected"));
          return;
        }

        const handleTimelineData = (data: any) => {
          if (data.staffId === staffId) {
            socket.off("timeline-data", handleTimelineData);
            resolve({
              timeline: data.timeline || [],
              availableDates: data.availableDates || [],
            });
          }
        };

        socket.on("timeline-data", handleTimelineData);

        socket.emit("request-timeline", { staffId, date: date.toISOString() });

        setTimeout(() => {
          socket.off("timeline-data", handleTimelineData);
          reject(new Error("Timeline request timeout"));
        }, 10000);
      });
    },
    [socket, connected],
  );

  const getCurrentLocation = useCallback(
    (staffId: string): Promise<LocationData | null> => {
      return new Promise((resolve, reject) => {
        if (!socket || !connected) {
          reject(new Error("Socket not connected"));
          return;
        }

        const handleCurrentLocation = (data: any) => {
          if (data.staffId === staffId) {
            socket.off("current-location", handleCurrentLocation);
            resolve(data.location);
          }
        };

        socket.on("current-location", handleCurrentLocation);

        socket.emit("request-current-location", { staffId });

        setTimeout(() => {
          socket.off("current-location", handleCurrentLocation);
          reject(new Error("Current location request timeout"));
        }, 5000);
      });
    },
    [socket, connected],
  );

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
        getCurrentLocation,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
};

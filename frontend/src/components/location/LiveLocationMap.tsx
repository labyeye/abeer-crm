/**
 * Live Location Map Component
 * 
 * Interactive map that displays staff location in real-time.
 * Features:
 * - Auto-centering on staff location
 * - Smooth marker updates
 * - Custom markers with staff info
 * - Zoom controls
 */

import React, { useEffect, useRef, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix for default marker icons in React-Leaflet
import icon from 'leaflet/dist/images/marker-icon.png';
import iconShadow from 'leaflet/dist/images/marker-shadow.png';

let DefaultIcon = L.icon({
  iconUrl: icon,
  shadowUrl: iconShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

L.Marker.prototype.options.icon = DefaultIcon;

interface LocationData {
  lat: number;
  lng: number;
  timestamp: string;
  staffId: string;
  staffName: string;
  staffEmail: string;
}

interface LiveLocationMapProps {
  location: LocationData;
  autoCenter?: boolean;
  showTrail?: boolean;
  trailPoints?: Array<{ lat: number; lng: number; timestamp: string }>;
}

/**
 * Component to handle map centering and updates
 */
const MapController: React.FC<{ center: [number, number]; zoom: number }> = ({ center, zoom }) => {
  const map = useMap();

  useEffect(() => {
    map.setView(center, zoom);
  }, [center, zoom, map]);

  return null;
};

/**
 * Custom marker with pulse animation
 */
const createPulseMarker = (color: string = '#3b82f6') => {
  return L.divIcon({
    className: 'custom-pulse-marker',
    html: `
      <div style="position: relative;">
        <div style="
          position: absolute;
          width: 20px;
          height: 20px;
          background: ${color};
          border-radius: 50%;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          z-index: 2;
          border: 3px solid white;
          box-shadow: 0 0 10px rgba(0,0,0,0.3);
        "></div>
        <div style="
          position: absolute;
          width: 20px;
          height: 20px;
          background: ${color};
          border-radius: 50%;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          opacity: 0.5;
          animation: pulse 2s ease-out infinite;
        "></div>
        <style>
          @keyframes pulse {
            0% {
              transform: translate(-50%, -50%) scale(1);
              opacity: 0.5;
            }
            100% {
              transform: translate(-50%, -50%) scale(3);
              opacity: 0;
            }
          }
        </style>
      </div>
    `,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
    popupAnchor: [0, -20]
  });
};

/**
 * Format timestamp to readable time
 */
const formatTime = (timestamp: string): string => {
  const date = new Date(timestamp);
  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
};

/**
 * Calculate time ago
 */
const getTimeAgo = (timestamp: string): string => {
  const now = new Date();
  const then = new Date(timestamp);
  const seconds = Math.floor((now.getTime() - then.getTime()) / 1000);

  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
};

const LiveLocationMap: React.FC<LiveLocationMapProps> = ({
  location,
  autoCenter = true,
  showTrail = false,
  trailPoints = []
}) => {
  const [mapCenter, setMapCenter] = useState<[number, number]>([location.lat, location.lng]);
  const mapZoom = 15;
  const markerRef = useRef<L.Marker>(null);

  useEffect(() => {
    if (autoCenter && location) {
      setMapCenter([location.lat, location.lng]);
    }
  }, [location, autoCenter]);

  const pulseMarker = createPulseMarker('#10b981');

  return (
    <div className="relative w-full h-full rounded-lg overflow-hidden shadow-lg">
      <MapContainer
        center={mapCenter}
        zoom={mapZoom}
        style={{ height: '100%', width: '100%' }}
        className="z-0"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapController center={mapCenter} zoom={mapZoom} />

        {/* Trail polyline */}
        {showTrail && trailPoints.length > 0 && (
          <>
            {/* You can add Polyline component here if needed */}
          </>
        )}

        {/* Live location marker */}
        {location && (
          <Marker
            position={[location.lat, location.lng]}
            icon={pulseMarker}
            ref={markerRef}
          >
            <Popup>
              <div className="text-sm">
                <div className="font-bold text-lg mb-2">{location.staffName}</div>
                <div className="text-gray-600 mb-1">{location.staffEmail}</div>
                <div className="border-t pt-2 mt-2">
                  <div className="text-xs text-gray-500">Last Updated:</div>
                  <div className="font-medium">{formatTime(location.timestamp)}</div>
                  <div className="text-xs text-gray-400">{getTimeAgo(location.timestamp)}</div>
                </div>
                <div className="border-t pt-2 mt-2 text-xs text-gray-500">
                  <div>Lat: {location.lat.toFixed(6)}</div>
                  <div>Lng: {location.lng.toFixed(6)}</div>
                </div>
              </div>
            </Popup>
          </Marker>
        )}
      </MapContainer>

      {/* Live indicator */}
      <div className="absolute top-2 right-2 sm:top-4 sm:right-4 z-[1000] bg-white rounded-lg shadow-lg px-2.5 sm:px-4 py-1.5 sm:py-2 flex items-center space-x-2">
        <div className="relative">
          <div className="w-2.5 h-2.5 sm:w-3 sm:h-3 bg-green-500 rounded-full animate-pulse"></div>
          <div className="absolute inset-0 w-2.5 h-2.5 sm:w-3 sm:h-3 bg-green-500 rounded-full animate-ping opacity-75"></div>
        </div>
        <span className="text-xs sm:text-sm font-semibold text-gray-700">LIVE</span>
      </div>

      {/* Info card */}
      <div className="absolute bottom-2 left-2 right-2 sm:bottom-4 sm:left-4 sm:right-4 z-[1000] bg-white rounded-lg shadow-lg p-3 sm:p-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <div className="font-bold text-base sm:text-lg">{location.staffName}</div>
            <div className="text-xs sm:text-sm text-gray-600 truncate max-w-[14rem] sm:max-w-none">{location.staffEmail}</div>
          </div>
          <div className="text-left sm:text-right">
            <div className="text-xs text-gray-500">Last Update</div>
            <div className="font-medium text-sm">{getTimeAgo(location.timestamp)}</div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LiveLocationMap;

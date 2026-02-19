/**
 * Timeline Location Map Component
 * 
 * Displays historical location data as a timeline with route visualization.
 * Features:
 * - Date-wise timeline display
 * - Route path visualization
 * - Timestamped markers
 * - Start/End point indicators
 */

import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

interface TimelinePoint {
  lat: number;
  lng: number;
  timestamp: string;
}

interface TimelineMapProps {
  timeline: TimelinePoint[];
  staffName: string;
  selectedDate: Date;
}

/**
 * Component to fit map bounds to timeline
 */
const MapBoundsFitter: React.FC<{ bounds: L.LatLngBounds | null }> = ({ bounds }) => {
  const map = useMap();

  useEffect(() => {
    if (bounds && bounds.isValid()) {
      map.fitBounds(bounds, { padding: [50, 50] });
    }
  }, [bounds, map]);

  return null;
};

/**
 * Create custom markers for start/end/waypoints
 */
const createTimelineMarker = (type: 'start' | 'end' | 'waypoint', index?: number) => {
  const colors = {
    start: '#10b981',
    end: '#ef4444',
    waypoint: '#3b82f6'
  };

  const labels = {
    start: 'S',
    end: 'E',
    waypoint: index?.toString() || ''
  };

  return L.divIcon({
    className: 'custom-timeline-marker',
    html: `
      <div style="
        background: ${colors[type]};
        color: white;
        width: 30px;
        height: 30px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: bold;
        font-size: 12px;
        border: 3px solid white;
        box-shadow: 0 2px 8px rgba(0,0,0,0.3);
      ">
        ${labels[type]}
      </div>
    `,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -15]
  });
};

/**
 * Format timestamp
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
 * Format date
 */
const formatDate = (date: Date): string => {
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
};

/**
 * Calculate distance between two points (in meters)
 */
const calculateDistance = (point1: TimelinePoint, point2: TimelinePoint): number => {
  const R = 6371e3; // Earth's radius in meters
  const φ1 = (point1.lat * Math.PI) / 180;
  const φ2 = (point2.lat * Math.PI) / 180;
  const Δφ = ((point2.lat - point1.lat) * Math.PI) / 180;
  const Δλ = ((point2.lng - point1.lng) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
};

/**
 * Calculate total distance traveled
 */
const calculateTotalDistance = (timeline: TimelinePoint[]): string => {
  if (timeline.length < 2) return '0 m';

  let total = 0;
  for (let i = 1; i < timeline.length; i++) {
    total += calculateDistance(timeline[i - 1], timeline[i]);
  }

  if (total < 1000) {
    return `${Math.round(total)} m`;
  }
  return `${(total / 1000).toFixed(2)} km`;
};

/**
 * Calculate duration
 */
const calculateDuration = (timeline: TimelinePoint[]): string => {
  if (timeline.length < 2) return '0 min';

  const start = new Date(timeline[0].timestamp);
  const end = new Date(timeline[timeline.length - 1].timestamp);
  const diff = end.getTime() - start.getTime();

  const hours = Math.floor(diff / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${minutes} min`;
};

const TimelineMap: React.FC<TimelineMapProps> = ({ timeline, staffName, selectedDate }) => {
  const [bounds, setBounds] = useState<L.LatLngBounds | null>(null);

  useEffect(() => {
    if (timeline.length > 0) {
      const latLngs = timeline.map(point => [point.lat, point.lng] as [number, number]);
      const newBounds = L.latLngBounds(latLngs);
      setBounds(newBounds);
    }
  }, [timeline]);

  if (timeline.length === 0) {
    return (
      <div className="flex items-center justify-center h-full bg-gray-50 rounded-lg">
        <div className="text-center">
          <div className="text-6xl mb-4">📍</div>
          <div className="text-xl font-semibold text-gray-700 mb-2">No Location Data</div>
          <div className="text-gray-500">
            No location history found for {formatDate(selectedDate)}
          </div>
        </div>
      </div>
    );
  }

  const pathCoordinates = timeline.map(point => [point.lat, point.lng] as [number, number]);
  const startPoint = timeline[0];
  const endPoint = timeline[timeline.length - 1];

  // Sample waypoints (show markers at intervals)
  const waypointInterval = Math.max(1, Math.floor(timeline.length / 10));
  const waypoints = timeline.filter((_, index) => 
    index > 0 && index < timeline.length - 1 && index % waypointInterval === 0
  );

  return (
    <div className="relative w-full h-full rounded-lg overflow-hidden shadow-lg">
      <MapContainer
        center={[startPoint.lat, startPoint.lng]}
        zoom={13}
        style={{ height: '100%', width: '100%' }}
        className="z-0"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapBoundsFitter bounds={bounds} />

        {/* Route path */}
        <Polyline
          positions={pathCoordinates}
          color="#3b82f6"
          weight={4}
          opacity={0.7}
        />

        {/* Start marker */}
        <Marker position={[startPoint.lat, startPoint.lng]} icon={createTimelineMarker('start')}>
          <Popup>
            <div className="text-sm">
              <div className="font-bold text-green-600 mb-1">START</div>
              <div className="text-xs text-gray-500">Time:</div>
              <div className="font-medium">{formatTime(startPoint.timestamp)}</div>
              <div className="text-xs text-gray-400 mt-1">
                {startPoint.lat.toFixed(6)}, {startPoint.lng.toFixed(6)}
              </div>
            </div>
          </Popup>
        </Marker>

        {/* End marker */}
        <Marker position={[endPoint.lat, endPoint.lng]} icon={createTimelineMarker('end')}>
          <Popup>
            <div className="text-sm">
              <div className="font-bold text-red-600 mb-1">END</div>
              <div className="text-xs text-gray-500">Time:</div>
              <div className="font-medium">{formatTime(endPoint.timestamp)}</div>
              <div className="text-xs text-gray-400 mt-1">
                {endPoint.lat.toFixed(6)}, {endPoint.lng.toFixed(6)}
              </div>
            </div>
          </Popup>
        </Marker>

        {/* Waypoint markers */}
        {waypoints.map((point, index) => (
          <Marker
            key={index}
            position={[point.lat, point.lng]}
            icon={createTimelineMarker('waypoint', index + 1)}
          >
            <Popup>
              <div className="text-sm">
                <div className="font-bold text-blue-600 mb-1">WAYPOINT {index + 1}</div>
                <div className="text-xs text-gray-500">Time:</div>
                <div className="font-medium">{formatTime(point.timestamp)}</div>
                <div className="text-xs text-gray-400 mt-1">
                  {point.lat.toFixed(6)}, {point.lng.toFixed(6)}
                </div>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>

      {/* Stats card */}
      <div className="absolute bottom-4 left-4 right-4 z-[1000] bg-white rounded-lg shadow-lg p-4">
        <div className="grid grid-cols-3 gap-4">
          <div>
            <div className="text-xs text-gray-500 mb-1">Staff Member</div>
            <div className="font-bold text-sm">{staffName}</div>
          </div>
          <div>
            <div className="text-xs text-gray-500 mb-1">Distance</div>
            <div className="font-bold text-sm text-blue-600">
              {calculateTotalDistance(timeline)}
            </div>
          </div>
          <div>
            <div className="text-xs text-gray-500 mb-1">Duration</div>
            <div className="font-bold text-sm text-green-600">
              {calculateDuration(timeline)}
            </div>
          </div>
        </div>
        <div className="mt-3 pt-3 border-t">
          <div className="flex items-center justify-between text-xs text-gray-600">
            <span>
              Start: {formatTime(startPoint.timestamp)}
            </span>
            <span>•</span>
            <span>
              End: {formatTime(endPoint.timestamp)}
            </span>
            <span>•</span>
            <span>
              {timeline.length} points
            </span>
          </div>
        </div>
      </div>

      {/* Date indicator */}
      <div className="absolute top-4 right-4 z-[1000] bg-white rounded-lg shadow-lg px-4 py-2">
        <div className="text-sm font-semibold text-gray-700">
          {formatDate(selectedDate)}
        </div>
      </div>
    </div>
  );
};

export default TimelineMap;

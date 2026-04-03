/**
 * Location Tracking Service
 * Manages real-time Crew Location Tracking using Socket.IO
 * 
 * Features:
 * - Real-time location updates from staff members
 * - Live location broadcasting to chairman/admin
 * - Daily timeline management (auto-reset at midnight)
 * - In-memory storage for current session locations
 */

class LocationTrackingService {
  constructor() {
    // Store current locations: { staffId: { lat, lng, timestamp, staffName, staffEmail } }
    this.currentLocations = new Map();
    
    // Store daily timelines: { staffId: { date: [{ lat, lng, timestamp }] } }
    this.locationTimelines = new Map();
    
    // Store connected clients: { socketId: { userId, role, staffId } }
    this.connectedClients = new Map();
    
    // Auto-cleanup old timeline data (older than 30 days)
    this.startCleanupScheduler();
  }

  /**
   * Register a new client connection
   */
  registerClient(socketId, userId, role, staffId, staffName, staffEmail) {
    this.connectedClients.set(socketId, {
      userId,
      role,
      staffId,
      staffName,
      staffEmail,
      connectedAt: new Date()
    });
    
    console.log(`✅ Client registered: ${role} (${staffEmail}) - Socket: ${socketId}`);
  }

  /**
   * Unregister a client on disconnect
   */
  unregisterClient(socketId) {
    const client = this.connectedClients.get(socketId);
    if (client) {
      console.log(`❌ Client disconnected: ${client.role} (${client.staffEmail})`);
      this.connectedClients.delete(socketId);
    }
  }

  /**
   * Check if a socket is registered
   * @param {string} socketId
   * @returns {boolean}
   */
  isRegistered(socketId) {
    return this.connectedClients.has(socketId);
  }

  /**
   * Update staff location
   */
  updateLocation(staffId, location, staffName, staffEmail) {
    const timestamp = new Date();
    const locationData = {
      lat: location.lat,
      lng: location.lng,
      timestamp: timestamp.toISOString(),
      staffId,
      staffName,
      staffEmail
    };

    // Update current location
    this.currentLocations.set(staffId, locationData);

    // Add to daily timeline
    this.addToTimeline(staffId, locationData);

    console.log(`📍 Location updated for ${staffName} (${staffId}): ${location.lat}, ${location.lng}`);

    return locationData;
  }

  /**
   * Add location to daily timeline
   */
  addToTimeline(staffId, locationData) {
    const today = this.getDateKey(new Date());
    
    if (!this.locationTimelines.has(staffId)) {
      this.locationTimelines.set(staffId, {});
    }

    const staffTimelines = this.locationTimelines.get(staffId);
    
    if (!staffTimelines[today]) {
      staffTimelines[today] = [];
    }

    // Add location point to today's timeline
    staffTimelines[today].push({
      lat: locationData.lat,
      lng: locationData.lng,
      timestamp: locationData.timestamp
    });

    // Keep only last 1000 points per day to prevent memory overflow
    if (staffTimelines[today].length > 1000) {
      staffTimelines[today].shift();
    }
  }

  /**
   * Get current location for a staff member
   */
  getCurrentLocation(staffId) {
    return this.currentLocations.get(staffId) || null;
  }

  /**
   * Get all current locations
   */
  getAllCurrentLocations() {
    return Array.from(this.currentLocations.values());
  }

  /**
   * Get timeline for a specific staff member and date
   */
  getTimeline(staffId, date) {
    const dateKey = this.getDateKey(date);
    const staffTimelines = this.locationTimelines.get(staffId);
    
    if (!staffTimelines || !staffTimelines[dateKey]) {
      return [];
    }

    return staffTimelines[dateKey];
  }

  /**
   * Get available dates for a staff member's timeline
   */
  getAvailableDates(staffId) {
    const staffTimelines = this.locationTimelines.get(staffId);
    
    if (!staffTimelines) {
      return [];
    }

    return Object.keys(staffTimelines).sort().reverse(); // Most recent first
  }

  /**
   * Get connected chairman/admin sockets
   */
  getAdminSockets() {
    const adminSockets = [];
    
    for (const [socketId, client] of this.connectedClients.entries()) {
      if (client.role === 'chairman' || client.role === 'admin') {
        adminSockets.push(socketId);
      }
    }

    return adminSockets;
  }

  /**
   * Get connected staff sockets
   */
  getStaffSockets() {
    const staffSockets = [];
    
    for (const [socketId, client] of this.connectedClients.entries()) {
      if (client.role === 'staff') {
        staffSockets.push(socketId);
      }
    }

    return staffSockets;
  }

  /**
   * Clear location data for a staff member
   */
  clearStaffLocation(staffId) {
    this.currentLocations.delete(staffId);
    console.log(`🗑️ Location cleared for staff: ${staffId}`);
  }

  /**
   * Get date key in YYYY-MM-DD format
   */
  getDateKey(date) {
    const d = new Date(date);
    return d.toISOString().split('T')[0];
  }

  /**
   * Start cleanup scheduler to remove old timeline data
   */
  startCleanupScheduler() {
    // Run cleanup every 24 hours
    setInterval(() => {
      this.cleanupOldTimelines();
    }, 24 * 60 * 60 * 1000);
  }

  /**
   * Remove timeline data older than 30 days
   */
  cleanupOldTimelines() {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const cutoffDate = this.getDateKey(thirtyDaysAgo);

    console.log(`🧹 Running timeline cleanup for dates before ${cutoffDate}`);

    for (const [staffId, timelines] of this.locationTimelines.entries()) {
      const dates = Object.keys(timelines);
      
      dates.forEach(date => {
        if (date < cutoffDate) {
          delete timelines[date];
          console.log(`   Removed timeline for ${staffId} on ${date}`);
        }
      });

      // If no timelines left, remove the staff entry
      if (Object.keys(timelines).length === 0) {
        this.locationTimelines.delete(staffId);
      }
    }
  }

  /**
   * Get statistics
   */
  getStats() {
    return {
      connectedClients: this.connectedClients.size,
      activeStaffLocations: this.currentLocations.size,
      totalTimelines: this.locationTimelines.size
    };
  }
}

module.exports = new LocationTrackingService();

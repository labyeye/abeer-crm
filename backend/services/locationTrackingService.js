class LocationTrackingService {
  constructor() {
    this.currentLocations = new Map();

    this.locationTimelines = new Map();

    this.connectedClients = new Map();

    this.startCleanupScheduler();
  }

  registerClient(socketId, userId, role, staffId, staffName, staffEmail) {
    this.connectedClients.set(socketId, {
      userId,
      role,
      staffId,
      staffName,
      staffEmail,
      connectedAt: new Date(),
    });

    console.log(
      `✅ Client registered: ${role} (${staffEmail}) - Socket: ${socketId}`,
    );
  }

  unregisterClient(socketId) {
    const client = this.connectedClients.get(socketId);
    if (client) {
      console.log(
        `❌ Client disconnected: ${client.role} (${client.staffEmail})`,
      );
      this.connectedClients.delete(socketId);
    }
  }

  updateLocation(staffId, location, staffName, staffEmail) {
    const timestamp = new Date();
    const locationData = {
      lat: location.lat,
      lng: location.lng,
      timestamp: timestamp.toISOString(),
      staffId,
      staffName,
      staffEmail,
    };

    this.currentLocations.set(staffId, locationData);

    this.addToTimeline(staffId, locationData);

    console.log(
      `📍 Location updated for ${staffName} (${staffId}): ${location.lat}, ${location.lng}`,
    );

    return locationData;
  }

  addToTimeline(staffId, locationData) {
    const today = this.getDateKey(new Date());

    if (!this.locationTimelines.has(staffId)) {
      this.locationTimelines.set(staffId, {});
    }

    const staffTimelines = this.locationTimelines.get(staffId);

    if (!staffTimelines[today]) {
      staffTimelines[today] = [];
    }

    staffTimelines[today].push({
      lat: locationData.lat,
      lng: locationData.lng,
      timestamp: locationData.timestamp,
    });

    if (staffTimelines[today].length > 1000) {
      staffTimelines[today].shift();
    }
  }

  getCurrentLocation(staffId) {
    return this.currentLocations.get(staffId) || null;
  }

  getAllCurrentLocations() {
    return Array.from(this.currentLocations.values());
  }

  getTimeline(staffId, date) {
    const dateKey = this.getDateKey(date);
    const staffTimelines = this.locationTimelines.get(staffId);

    if (!staffTimelines || !staffTimelines[dateKey]) {
      return [];
    }

    return staffTimelines[dateKey];
  }

  getAvailableDates(staffId) {
    const staffTimelines = this.locationTimelines.get(staffId);

    if (!staffTimelines) {
      return [];
    }

    return Object.keys(staffTimelines).sort().reverse();
  }

  getAdminSockets() {
    const adminSockets = [];

    for (const [socketId, client] of this.connectedClients.entries()) {
      if (client.role === "chairman" || client.role === "admin") {
        adminSockets.push(socketId);
      }
    }

    return adminSockets;
  }

  getStaffSockets() {
    const staffSockets = [];

    for (const [socketId, client] of this.connectedClients.entries()) {
      if (client.role === "staff") {
        staffSockets.push(socketId);
      }
    }

    return staffSockets;
  }

  clearStaffLocation(staffId) {
    this.currentLocations.delete(staffId);
    console.log(`🗑️ Location cleared for staff: ${staffId}`);
  }

  getDateKey(date) {
    const d = new Date(date);
    return d.toISOString().split("T")[0];
  }

  startCleanupScheduler() {
    setInterval(
      () => {
        this.cleanupOldTimelines();
      },
      24 * 60 * 60 * 1000,
    );
  }

  cleanupOldTimelines() {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const cutoffDate = this.getDateKey(thirtyDaysAgo);

    console.log(`🧹 Running timeline cleanup for dates before ${cutoffDate}`);

    for (const [staffId, timelines] of this.locationTimelines.entries()) {
      const dates = Object.keys(timelines);

      dates.forEach((date) => {
        if (date < cutoffDate) {
          delete timelines[date];
          console.log(`   Removed timeline for ${staffId} on ${date}`);
        }
      });

      if (Object.keys(timelines).length === 0) {
        this.locationTimelines.delete(staffId);
      }
    }
  }

  getStats() {
    return {
      connectedClients: this.connectedClients.size,
      activeStaffLocations: this.currentLocations.size,
      totalTimelines: this.locationTimelines.size,
    };
  }
}

module.exports = new LocationTrackingService();

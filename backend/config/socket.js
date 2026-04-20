/**
 * Socket.IO Configuration for Real-Time Location Tracking
 * 
 * This module sets up WebSocket connections for live Crew Location Tracking.
 * It handles:
 * - Client authentication
 * - Location updates from staff
 * - Real-time broadcasting to chairman/admin
 * - Timeline data retrieval
 */

const { Server } = require('socket.io');
const locationService = require('../services/locationTrackingService');

/**
 * Initialize Socket.IO server
 * @param {http.Server} httpServer - HTTP server instance
 */
function initializeSocketIO(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: [
        'http://localhost:3000',
        'http://localhost:5173',
        'https://abeer-crm.vercel.app',
        'http://abeerobserver.in',
        'https://www.abeerobserver.in',
        'https://backend.abeerobserver.in'
      ],
      methods: ['GET', 'POST'],
      credentials: true
    },
    pingTimeout: 60000,
    pingInterval: 25000
  });

  io.on('connection', (socket) => {
    console.log('🔌 New socket connection:', socket.id);

    /**
     * Client registration with authentication
     * Expected data: { userId, role, staffId, staffName, staffEmail }
     */
    socket.on('register', (data) => {
      try {
        const { userId, role, staffId, staffName, staffEmail, acceptedLocationTerms } = data;

        if (!userId || !role) {
          socket.emit('error', { message: 'Invalid registration data' });
          return;
        }

        // If this client is a potential location-tracking participant,
        // they must have accepted location T&C. If they haven't, log it and exit gracefully.
        const isTrackingParticipant = Boolean(staffId) || role === 'staff' || role === 'client';
        if (isTrackingParticipant && !acceptedLocationTerms) {
          console.log(`⚠️  Registration request from ${role} (${staffEmail}) - location terms not yet accepted. Waiting for user acceptance.`);
          socket.emit('error', { message: 'Location terms not accepted for this session' });
          return;
        }

        // Register client in location service
        locationService.registerClient(
          socket.id,
          userId,
          role,
          staffId,
          staffName,
          staffEmail
        );

        // Send confirmation
        socket.emit('registered', {
          success: true,
          message: 'Successfully registered for location tracking'
        });

        // If chairman/admin, send all current locations
        if (role === 'chairman' || role === 'admin') {
          const allLocations = locationService.getAllCurrentLocations();
          socket.emit('all-locations', allLocations);
        }

        // If staff, send their current location if exists
        if (role === 'staff' && staffId) {
          const currentLocation = locationService.getCurrentLocation(staffId);
          if (currentLocation) {
            socket.emit('location-update', currentLocation);
          }
        }

        console.log(`✅ Registered: ${role} - ${staffEmail || userId}`);
      } catch (error) {
        console.error('Error in register:', error);
        socket.emit('error', { message: 'Registration failed' });
      }
    });

    /**
     * Location update from staff
     * Expected data: { staffId, lat, lng, staffName, staffEmail }
     */
    socket.on('location-update', (data) => {
      try {

        // Ensure the socket is registered for tracking
        if (!locationService.isRegistered(socket.id)) {
          socket.emit('error', { message: 'Not registered for location tracking (accept T&C first)' });
          return;
        }

        const { staffId, lat, lng, staffName, staffEmail } = data;

        if (!staffId || lat === undefined || lng === undefined) {
          socket.emit('error', { message: 'Invalid location data' });
          return;
        }

        // Update location in service
        const locationData = locationService.updateLocation(
          staffId,
          { lat, lng },
          staffName,
          staffEmail
        );

        // Broadcast to all chairman/admin clients
        const adminSockets = locationService.getAdminSockets();
        adminSockets.forEach(adminSocketId => {
          io.to(adminSocketId).emit('staff-location-update', locationData);
        });

        // Confirm to the staff member
        socket.emit('location-updated', {
          success: true,
          timestamp: locationData.timestamp
        });

      } catch (error) {
        console.error('Error in location-update:', error);
        socket.emit('error', { message: 'Failed to update location' });
      }
    });

    /**
     * Request timeline for a specific staff and date
     * Expected data: { staffId, date }
     */
    socket.on('request-timeline', (data) => {
      try {
        const { staffId, date } = data;

        if (!staffId || !date) {
          socket.emit('error', { message: 'Invalid timeline request' });
          return;
        }

        const timeline = locationService.getTimeline(staffId, new Date(date));
        const availableDates = locationService.getAvailableDates(staffId);

        socket.emit('timeline-data', {
          staffId,
          date,
          timeline,
          availableDates
        });

      } catch (error) {
        console.error('Error in request-timeline:', error);
        socket.emit('error', { message: 'Failed to get timeline' });
      }
    });

    /**
     * Request current location for a specific staff
     * Expected data: { staffId }
     */
    socket.on('request-current-location', (data) => {
      try {
        const { staffId } = data;

        if (!staffId) {
          socket.emit('error', { message: 'Invalid request' });
          return;
        }

        const location = locationService.getCurrentLocation(staffId);
        
        socket.emit('current-location', {
          staffId,
          location
        });

      } catch (error) {
        console.error('Error in request-current-location:', error);
        socket.emit('error', { message: 'Failed to get current location' });
      }
    });

    /**
     * Request all available dates for a staff member
     * Expected data: { staffId }
     */
    socket.on('request-available-dates', (data) => {
      try {
        const { staffId } = data;

        if (!staffId) {
          socket.emit('error', { message: 'Invalid request' });
          return;
        }

        const availableDates = locationService.getAvailableDates(staffId);
        
        socket.emit('available-dates', {
          staffId,
          dates: availableDates
        });

      } catch (error) {
        console.error('Error in request-available-dates:', error);
        socket.emit('error', { message: 'Failed to get available dates' });
      }
    });

    /**
     * Get service statistics (for debugging)
     */
    socket.on('request-stats', () => {
      try {
        const stats = locationService.getStats();
        socket.emit('stats', stats);
      } catch (error) {
        console.error('Error in request-stats:', error);
      }
    });

    /**
     * Handle disconnection
     */
    socket.on('disconnect', () => {
      locationService.unregisterClient(socket.id);
      console.log('🔌 Socket disconnected:', socket.id);
    });

    /**
     * Handle errors
     */
    socket.on('error', (error) => {
      console.error('Socket error:', error);
    });
  });

  console.log('✅ Socket.IO server initialized');
  return io;
}

module.exports = { initializeSocketIO };

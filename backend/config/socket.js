










const { Server } = require('socket.io');
const locationService = require('../services/locationTrackingService');





function initializeSocketIO(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: [
        'http://localhost:3000',
        'http://localhost:5173',
        'https://abeer-crm.vercel.app',
        'http://abeerobserver.in',
        'https://www.abeerobserver.in',
        'https://abeer-crm-44fd.vercel.app'
      ],
      methods: ['GET', 'POST'],
      credentials: true
    },
    pingTimeout: 60000,
    pingInterval: 25000
  });

  io.on('connection', (socket) => {
    console.log('🔌 New socket connection:', socket.id);

    



    socket.on('register', (data) => {
      try {
        const { userId, role, staffId, staffName, staffEmail } = data;

        if (!userId || !role) {
          socket.emit('error', { message: 'Invalid registration data' });
          return;
        }

        
        locationService.registerClient(
          socket.id,
          userId,
          role,
          staffId,
          staffName,
          staffEmail
        );

        
        socket.emit('registered', {
          success: true,
          message: 'Successfully registered for location tracking'
        });

        
        if (role === 'chairman' || role === 'admin') {
          const allLocations = locationService.getAllCurrentLocations();
          socket.emit('all-locations', allLocations);
        }

        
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

    



    socket.on('location-update', (data) => {
      try {
        const { staffId, lat, lng, staffName, staffEmail } = data;

        if (!staffId || lat === undefined || lng === undefined) {
          socket.emit('error', { message: 'Invalid location data' });
          return;
        }

        
        const locationData = locationService.updateLocation(
          staffId,
          { lat, lng },
          staffName,
          staffEmail
        );

        
        const adminSockets = locationService.getAdminSockets();
        adminSockets.forEach(adminSocketId => {
          io.to(adminSocketId).emit('staff-location-update', locationData);
        });

        
        socket.emit('location-updated', {
          success: true,
          timestamp: locationData.timestamp
        });

      } catch (error) {
        console.error('Error in location-update:', error);
        socket.emit('error', { message: 'Failed to update location' });
      }
    });

    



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

    


    socket.on('request-stats', () => {
      try {
        const stats = locationService.getStats();
        socket.emit('stats', stats);
      } catch (error) {
        console.error('Error in request-stats:', error);
      }
    });

    


    socket.on('disconnect', () => {
      locationService.unregisterClient(socket.id);
      console.log('🔌 Socket disconnected:', socket.id);
    });

    


    socket.on('error', (error) => {
      console.error('Socket error:', error);
    });
  });

  console.log('✅ Socket.IO server initialized');
  return io;
}

module.exports = { initializeSocketIO };
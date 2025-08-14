const express = require('express');
const router = express.Router();
const { verifyToken } = require('./auth');

function initBookingRoutes(db) {
  // Get user's bookings (for customers)
  router.get('/user/:userId', verifyToken, (req, res) => {
    const { userId } = req.params;
    
    // FIX 1: Proper user ID comparison with parseInt
    if (parseInt(req.user.userId) !== parseInt(userId)) {
      return res.status(403).json({ error: 'Access denied' });
    }

    db.db.all(`
      SELECT 
        b.*,
        s.name as space_name,
        s.location as space_location,
        s.image_url as space_image
      FROM bookings b
      JOIN spaces s ON b.space_id = s.id
      WHERE b.user_id = ?
      ORDER BY b.created_at DESC
    `, [userId], (err, rows) => {
      if (err) {
        console.error('Database error in /user/:userId:', err);
        return res.status(500).json({ error: 'Failed to fetch bookings' });
      }
      res.json(rows);
    });
  });

  // Get bookings for owner's spaces (for cafe owners)
  router.get('/owner/:ownerId', verifyToken, (req, res) => {
    const { ownerId } = req.params;
    
    // FIX 1: Proper owner ID comparison with parseInt
    if (parseInt(req.user.userId) !== parseInt(ownerId) && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied' });
    }

    db.db.all(`
      SELECT 
        b.*,
        s.name as space_name,
        s.location as space_location,
        u.username as customer_name,
        u.email as customer_email
      FROM bookings b
      JOIN spaces s ON b.space_id = s.id
      JOIN users u ON b.user_id = u.id
      WHERE s.owner_id = ?
      ORDER BY b.created_at DESC
    `, [ownerId], (err, rows) => {
      if (err) {
        console.error('Database error in /owner/:ownerId:', err);
        return res.status(500).json({ error: 'Failed to fetch bookings' });
      }
      res.json(rows);
    });
  });

  // Create new booking (for customers)
  router.post('/', verifyToken, (req, res) => {
    const { space_id, start_time, end_time, total_hours, total_amount } = req.body;
    const user_id = req.user.userId;

    // Verify user is customer
    if (req.user.role !== 'customer') {
      return res.status(403).json({ error: 'Only customers can create bookings' });
    }

    // Check if space exists
    db.db.get(
      "SELECT * FROM spaces WHERE id = ?",
      [space_id],
      (err, space) => {
        if (err) {
          console.error('Database error checking space:', err);
          return res.status(500).json({ error: 'Failed to verify space' });
        }
        if (!space) {
          return res.status(404).json({ error: 'Space not found' });
        }

        // Check for conflicting bookings
        db.db.all(`
          SELECT * FROM bookings 
          WHERE space_id = ? 
          AND status IN ('pending', 'confirmed')
          AND (
            (start_time <= ? AND end_time > ?) OR
            (start_time < ? AND end_time >= ?) OR
            (start_time >= ? AND end_time <= ?)
          )
        `, [space_id, start_time, start_time, end_time, end_time, start_time, end_time], (err, conflicts) => {
          if (err) {
            console.error('Database error checking conflicts:', err);
            return res.status(500).json({ error: 'Failed to check booking conflicts' });
          }
          
          if (conflicts.length > 0) {
            return res.status(400).json({ error: 'This time slot is already booked' });
          }

          // Create the booking
          db.db.run(
            "INSERT INTO bookings (space_id, user_id, start_time, end_time, total_hours, total_amount) VALUES (?, ?, ?, ?, ?, ?)",
            [space_id, user_id, start_time, end_time, total_hours, total_amount],
            function(err) {
              if (err) {
                console.error('Database error creating booking:', err);
                return res.status(500).json({ error: 'Failed to create booking' });
              }
              
              // Return the created booking with space details
              db.db.get(`
                SELECT 
                  b.*,
                  s.name as space_name,
                  s.location as space_location,
                  s.image_url as space_image
                FROM bookings b
                JOIN spaces s ON b.space_id = s.id
                WHERE b.id = ?
              `, [this.lastID], (err, row) => {
                if (err) {
                  console.error('Database error fetching created booking:', err);
                  return res.status(500).json({ error: 'Booking created but failed to fetch details' });
                }
                res.status(201).json(row);
              });
            }
          );
        });
      }
    );
  });

  // Update booking status (for cafe owners)
  router.put('/:id/status', verifyToken, (req, res) => {
    const { id } = req.params;
    const { status } = req.body;

    // Validate status
    const validStatuses = ['pending', 'confirmed', 'cancelled', 'completed'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    // Get booking details to verify ownership
    db.db.get(`
      SELECT b.*, s.owner_id 
      FROM bookings b
      JOIN spaces s ON b.space_id = s.id
      WHERE b.id = ?
    `, [id], (err, booking) => {
      if (err) {
        console.error('Database error fetching booking for status update:', err);
        return res.status(500).json({ error: 'Failed to fetch booking' });
      }
      if (!booking) {
        return res.status(404).json({ error: 'Booking not found' });
      }

      // FIX 1: Proper owner ID comparison with parseInt
      if (parseInt(booking.owner_id) !== parseInt(req.user.userId) && req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Access denied. You can only manage bookings for your own spaces.' });
      }

      // Update booking status
      db.db.run(
        "UPDATE bookings SET status = ? WHERE id = ?",
        [status, id],
        function(err) {
          if (err) {
            console.error('Database error updating booking status:', err);
            return res.status(500).json({ error: 'Failed to update booking status' });
          }
          
          // Return updated booking
          db.db.get(`
            SELECT 
              b.*,
              s.name as space_name,
              s.location as space_location,
              u.username as customer_name,
              u.email as customer_email
            FROM bookings b
            JOIN spaces s ON b.space_id = s.id
            JOIN users u ON b.user_id = u.id
            WHERE b.id = ?
          `, [id], (err, row) => {
            if (err) {
              console.error('Database error fetching updated booking:', err);
              return res.status(500).json({ error: 'Status updated but failed to fetch details' });
            }
            res.json(row);
          });
        }
      );
    });
  });

  // Cancel booking (for customers)
  router.put('/:id/cancel', verifyToken, (req, res) => {
    const { id } = req.params;

    // Get booking to verify ownership
    db.db.get(
      "SELECT * FROM bookings WHERE id = ?",
      [id],
      (err, booking) => {
        if (err) {
          console.error('Database error fetching booking for cancellation:', err);
          return res.status(500).json({ error: 'Failed to fetch booking' });
        }
        if (!booking) {
          return res.status(404).json({ error: 'Booking not found' });
        }

        // FIX 3: Add debug logging
        console.log('User ID from token:', req.user.userId, 'Type:', typeof req.user.userId);
        console.log('Booking user ID:', booking.user_id, 'Type:', typeof booking.user_id);

        // FIX 1: Proper user ID comparison with parseInt
        if (parseInt(booking.user_id) !== parseInt(req.user.userId) && req.user.role !== 'admin') {
          return res.status(403).json({ error: 'Access denied. You can only cancel your own bookings.' });
        }

        // Check if booking can be cancelled
        if (booking.status === 'cancelled') {
          return res.status(400).json({ error: 'Booking is already cancelled' });
        }
        if (booking.status === 'completed') {
          return res.status(400).json({ error: 'Cannot cancel completed booking' });
        }

        // Cancel the booking
        db.db.run(
          "UPDATE bookings SET status = 'cancelled' WHERE id = ?",
          [id],
          function(err) {
            if (err) {
              console.error('Database error cancelling booking:', err);
              return res.status(500).json({ error: 'Failed to cancel booking' });
            }
            
            // Return updated booking with space details
            db.db.get(`
              SELECT 
                b.*,
                s.name as space_name,
                s.location as space_location,
                s.image_url as space_image
              FROM bookings b
              JOIN spaces s ON b.space_id = s.id
              WHERE b.id = ?
            `, [id], (err, row) => {
              if (err) {
                console.error('Database error fetching cancelled booking:', err);
                return res.status(500).json({ error: 'Booking cancelled but failed to fetch details' });
              }
              res.json(row);
            });
          }
        );
      }
    );
  });

  // Get single booking details
  router.get('/:id', verifyToken, (req, res) => {
    const { id } = req.params;

    db.db.get(`
      SELECT 
        b.*,
        s.name as space_name,
        s.location as space_location,
        s.image_url as space_image,
        s.owner_id,
        u.username as customer_name,
        u.email as customer_email
      FROM bookings b
      JOIN spaces s ON b.space_id = s.id
      JOIN users u ON b.user_id = u.id
      WHERE b.id = ?
    `, [id], (err, booking) => {
      if (err) {
        console.error('Database error fetching single booking:', err);
        return res.status(500).json({ error: 'Failed to fetch booking' });
      }
      if (!booking) {
        return res.status(404).json({ error: 'Booking not found' });
      }

      // FIX 3: Add debug logging
      console.log('User ID from token:', req.user.userId, 'Type:', typeof req.user.userId);
      console.log('Booking user ID:', booking.user_id, 'Type:', typeof booking.user_id);
      console.log('Booking owner ID:', booking.owner_id, 'Type:', typeof booking.owner_id);

      // FIX 2: Proper access verification with parseInt
      if (parseInt(booking.user_id) !== parseInt(req.user.userId) && 
          parseInt(booking.owner_id) !== parseInt(req.user.userId) && 
          req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Access denied' });
      }

      res.json(booking);
    });
  });

  return router;
}

module.exports = { initBookingRoutes };
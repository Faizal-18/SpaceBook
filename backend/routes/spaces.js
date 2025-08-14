const express = require('express');
const router = express.Router();
const { verifyToken } = require('./auth');

function initSpaceRoutes(db) {
  // Get all spaces (for customers)
  router.get('/', (req, res) => {
    db.db.all(
      "SELECT * FROM spaces ORDER BY created_at DESC",
      [],
      (err, rows) => {
        if (err) {
          return res.status(500).json({ error: 'Failed to fetch spaces' });
        }
        res.json(rows);
      }
    );
  });

  // Get spaces by owner (for cafe owners)
  router.get('/owner/:ownerId', verifyToken, (req, res) => {
    const { ownerId } = req.params;
    
    // Verify the user is requesting their own spaces or is admin
    if (req.user.userId != ownerId && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied' });
    }

    db.db.all(
      "SELECT * FROM spaces WHERE owner_id = ? ORDER BY created_at DESC",
      [ownerId],
      (err, rows) => {
        if (err) {
          return res.status(500).json({ error: 'Failed to fetch spaces' });
        }
        res.json(rows);
      }
    );
  });

  // Get single space
  router.get('/:id', (req, res) => {
    const { id } = req.params;
    
    db.db.get(
      "SELECT * FROM spaces WHERE id = ?",
      [id],
      (err, row) => {
        if (err) {
          return res.status(500).json({ error: 'Failed to fetch space' });
        }
        if (!row) {
          return res.status(404).json({ error: 'Space not found' });
        }
        res.json(row);
      }
    );
  });

  // Create new space (for cafe owners)
  router.post('/', verifyToken, (req, res) => {
    const { name, description, location, price_per_hour, capacity, amenities, image_url } = req.body;
    const owner_id = req.user.userId;

    // Verify user is owner or admin
    if (req.user.role !== 'owner' && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only cafe owners can create spaces' });
    }

    db.db.run(
      "INSERT INTO spaces (name, description, location, price_per_hour, capacity, amenities, image_url, owner_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [name, description, location, price_per_hour, capacity, amenities, image_url, owner_id],
      function(err) {
        if (err) {
          return res.status(500).json({ error: 'Failed to create space' });
        }
        
        // Return the created space
        db.db.get(
          "SELECT * FROM spaces WHERE id = ?",
          [this.lastID],
          (err, row) => {
            if (err) {
              return res.status(500).json({ error: 'Space created but failed to fetch details' });
            }
            res.status(201).json(row);
          }
        );
      }
    );
  });

  // Update space (for cafe owners)
  router.put('/:id', verifyToken, (req, res) => {
    const { id } = req.params;
    const { name, description, location, price_per_hour, capacity, amenities, image_url } = req.body;

    // First check if space exists and user owns it
    db.db.get(
      "SELECT * FROM spaces WHERE id = ?",
      [id],
      (err, space) => {
        if (err) {
          return res.status(500).json({ error: 'Failed to fetch space' });
        }
        if (!space) {
          return res.status(404).json({ error: 'Space not found' });
        }
        
        // Verify ownership or admin role
        if (space.owner_id !== req.user.userId && req.user.role !== 'admin') {
          return res.status(403).json({ error: 'Access denied. You can only edit your own spaces.' });
        }

        // Update the space
        db.db.run(
          "UPDATE spaces SET name = ?, description = ?, location = ?, price_per_hour = ?, capacity = ?, amenities = ?, image_url = ? WHERE id = ?",
          [name, description, location, price_per_hour, capacity, amenities, image_url, id],
          function(err) {
            if (err) {
              return res.status(500).json({ error: 'Failed to update space' });
            }
            
            // Return updated space
            db.db.get(
              "SELECT * FROM spaces WHERE id = ?",
              [id],
              (err, row) => {
                if (err) {
                  return res.status(500).json({ error: 'Space updated but failed to fetch details' });
                }
                res.json(row);
              }
            );
          }
        );
      }
    );
  });

  // Delete space (for cafe owners)
  router.delete('/:id', verifyToken, (req, res) => {
    const { id } = req.params;

    // First check if space exists and user owns it
    db.db.get(
      "SELECT * FROM spaces WHERE id = ?",
      [id],
      (err, space) => {
        if (err) {
          return res.status(500).json({ error: 'Failed to fetch space' });
        }
        if (!space) {
          return res.status(404).json({ error: 'Space not found' });
        }
        
        // Verify ownership or admin role
        if (space.owner_id !== req.user.userId && req.user.role !== 'admin') {
          return res.status(403).json({ error: 'Access denied. You can only delete your own spaces.' });
        }

        // Check if there are any active bookings
        db.db.get(
          "SELECT COUNT(*) as count FROM bookings WHERE space_id = ? AND status IN ('pending', 'confirmed')",
          [id],
          (err, result) => {
            if (err) {
              return res.status(500).json({ error: 'Failed to check active bookings' });
            }
            
            if (result.count > 0) {
              return res.status(400).json({ 
                error: 'Cannot delete space with active bookings. Please cancel or complete all bookings first.' 
              });
            }

            // Delete the space
            db.db.run(
              "DELETE FROM spaces WHERE id = ?",
              [id],
              function(err) {
                if (err) {
                  return res.status(500).json({ error: 'Failed to delete space' });
                }
                res.json({ message: 'Space deleted successfully' });
              }
            );
          }
        );
      }
    );
  });

  return router;
}

module.exports = { initSpaceRoutes };
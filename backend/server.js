const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const Database = require('./database');
const { initAuthRoutes, verifyToken } = require('./routes/auth');
const { initSpaceRoutes } = require('./routes/spaces');
const { initBookingRoutes } = require('./routes/bookings');

const app = express();
const PORT = process.env.PORT || 5000;

// Initialize database
const database = new Database();

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Routes
app.use('/api/auth', initAuthRoutes(database));
app.use('/api/spaces', initSpaceRoutes(database));
app.use('/api/bookings', initBookingRoutes(database));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'Server is running', timestamp: new Date().toISOString() });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Something went wrong!' });
});

// Start server
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('Shutting down server...');
  database.close();
  process.exit(0);
});
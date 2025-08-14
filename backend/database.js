const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcryptjs');

const DB_PATH = path.join(__dirname, 'database.sqlite');

class Database {
  constructor() {
    this.db = new sqlite3.Database(DB_PATH, (err) => {
      if (err) {
        console.error('Error opening database:', err);
      } else {
        console.log('Connected to SQLite database');
        this.initTables();
      }
    });
  }

  initTables() {
    // Users table
    this.db.run(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        role TEXT DEFAULT 'customer',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Spaces table
    this.db.run(`
      CREATE TABLE IF NOT EXISTS spaces (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT,
        location TEXT NOT NULL,
        price_per_hour REAL NOT NULL,
        capacity INTEGER NOT NULL,
        amenities TEXT,
        image_url TEXT,
        owner_id INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (owner_id) REFERENCES users (id)
      )
    `);

    // Bookings table
    this.db.run(`
      CREATE TABLE IF NOT EXISTS bookings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        space_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        start_time DATETIME NOT NULL,
        end_time DATETIME NOT NULL,
        total_hours INTEGER NOT NULL,
        total_amount REAL NOT NULL,
        status TEXT DEFAULT 'pending',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (space_id) REFERENCES spaces (id),
        FOREIGN KEY (user_id) REFERENCES users (id)
      )
    `, () => {
      this.seedData();
    });
  }

  async seedData() {
    // Check if data already exists
    this.db.get("SELECT COUNT(*) as count FROM users", async (err, row) => {
      if (err || row.count > 0) return;

      // Seed users
      const hashedPassword = await bcrypt.hash('password123', 10);
      const users = [
        ['admin', 'admin@spacebook.com', hashedPassword, 'admin'],
        ['owner1', 'owner1@spacebook.com', hashedPassword, 'owner'],
        ['customer1', 'customer1@spacebook.com', hashedPassword, 'customer']
      ];

      users.forEach(user => {
        this.db.run(
          "INSERT INTO users (username, email, password, role) VALUES (?, ?, ?, ?)",
          user
        );
      });

      // Seed spaces
      setTimeout(() => {
        const spaces = [
          ['Cozy Café Corner', 'Perfect quiet corner for studying and working', 'Madurai Central', 50, 4, 'WiFi, Coffee, AC', 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?w=400', 2],
          ['Tech Hub Hall', 'Modern co-working space with all amenities', 'Anna Nagar, Madurai', 75, 20, 'WiFi, Projector, Whiteboard, AC', 'https://images.unsplash.com/photo-1497366216548-37526070297c?w=400', 2],
          ['Student Study Zone', 'Quiet space perfect for exam preparation', 'Sellur, Madurai', 30, 8, 'WiFi, Study Tables, AC', 'https://images.unsplash.com/photo-1481627834876-b7833e8f5570?w=400', 2],
          ['Creative Workshop', 'Open space for creative projects and meetings', 'KK Nagar, Madurai', 60, 12, 'WiFi, Art Supplies, Natural Light', 'https://images.unsplash.com/photo-1556761175-b413da4baf72?w=400', 2],
          ['NetCafe Plus', 'Gaming and work setup with high-speed internet', 'Goripalayam, Madurai', 40, 15, 'Gaming PCs, High-speed WiFi, AC', 'https://images.unsplash.com/photo-1544717302-de2939b7ef71?w=400', 2]
        ];

        spaces.forEach(space => {
          this.db.run(
            "INSERT INTO spaces (name, description, location, price_per_hour, capacity, amenities, image_url, owner_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            space
          );
        });
      }, 100);
    });
  }

  close() {
    this.db.close((err) => {
      if (err) {
        console.error('Error closing database:', err);
      } else {
        console.log('Database connection closed');
      }
    });
  }
}

module.exports = Database;
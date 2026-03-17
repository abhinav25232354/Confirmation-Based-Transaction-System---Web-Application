const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const db = require("./connection");

const storageDir = path.join(__dirname, "..", "..", "storage");

function ensureStorage() {
  fs.mkdirSync(storageDir, { recursive: true });
}

function createTables() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      balance REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_id INTEGER NOT NULL,
      receiver_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('PENDING', 'COMPLETED', 'CANCELLED')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      completed_at TEXT,
      cancelled_at TEXT,
      FOREIGN KEY(sender_id) REFERENCES users(id),
      FOREIGN KEY(receiver_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS confirmation_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      transaction_id INTEGER NOT NULL UNIQUE,
      code TEXT NOT NULL,
      is_used INTEGER NOT NULL DEFAULT 0,
      generated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      used_at TEXT,
      FOREIGN KEY(transaction_id) REFERENCES transactions(id)
    );
  `);
}

function seedUsers() {
  const existingCount = db.prepare("SELECT COUNT(*) AS count FROM users").get().count;
  if (existingCount > 0) {
    return;
  }
  const insert = db.prepare(`
    INSERT INTO users (name, email, password_hash, balance)
    VALUES (@name, @email, @passwordHash, @balance)
  `);
  const defaults = [
    { name: "Swarnim Singh", email: "swarnim@example.com", password: "password123", balance: 15000 },
    { name: "Aarav Mehta", email: "aarav@example.com", password: "password123", balance: 12000 },
    { name: "Priya Sharma", email: "priya@example.com", password: "password123", balance: 9800 }
  ];
  const insertMany = db.transaction((rows) => {
    for (const row of rows) {
      insert.run({
        name: row.name,
        email: row.email,
        passwordHash: bcrypt.hashSync(row.password, 10),
        balance: row.balance
      });
    }
  });
  insertMany(defaults);
}

function ensureDatabase() {
  ensureStorage();
  createTables();
  seedUsers();
}

module.exports = { ensureDatabase };

const db = require("../database/connection");

function sanitizeUser(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    balance: row.balance,
    created_at: row.created_at
  };
}

function findById(id) {
  const row = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
  return sanitizeUser(row);
}

function findByEmail(email) {
  return db.prepare("SELECT * FROM users WHERE LOWER(email) = LOWER(?)").get(email);
}

function create({ name, email, passwordHash, balance }) {
  const result = db
    .prepare(
      "INSERT INTO users (name, email, password_hash, balance) VALUES (?, ?, ?, ?)"
    )
    .run(name, email, passwordHash, balance);
  return result.lastInsertRowid;
}

function listOtherUsers(currentUserId) {
  return db
    .prepare("SELECT id, name, email, balance FROM users WHERE id != ? ORDER BY name")
    .all(currentUserId);
}

module.exports = { findById, findByEmail, create, listOtherUsers };

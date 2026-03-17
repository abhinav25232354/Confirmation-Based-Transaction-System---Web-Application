const crypto = require("crypto");
const db = require("../database/connection");
const userService = require("./userService");
const { formatAmount, parseAmount } = require("../utils/number");

function generateCode() {
  return crypto.randomInt(100000, 999999).toString();
}

function getReservedBalance(userId) {
  const row = db
    .prepare(
      "SELECT COALESCE(SUM(amount), 0) AS reserved FROM transactions WHERE sender_id = ? AND status = 'PENDING'"
    )
    .get(userId);
  return Number(row.reserved || 0);
}

function getUserWithAvailability(userId) {
  const user = userService.findById(userId);
  if (!user) {
    throw new Error("User not found.");
  }
  const reserved = getReservedBalance(userId);
  return {
    ...user,
    reservedBalance: reserved,
    availableBalance: Number(user.balance) - reserved
  };
}

function createTransaction({ senderId, receiverId, amount }) {
  if (!receiverId) {
    throw new Error("Please select a receiver.");
  }
  if (senderId === receiverId) {
    throw new Error("You cannot transfer money to your own account.");
  }
  const sender = getUserWithAvailability(senderId);
  const receiver = userService.findById(receiverId);
  if (!receiver) {
    throw new Error("Receiver not found.");
  }
  const parsedAmount = parseAmount(amount, "Amount must be a valid number.");
  if (parsedAmount <= 0) {
    throw new Error("Amount must be greater than zero.");
  }
  if (parsedAmount > sender.availableBalance) {
    throw new Error(
      `Insufficient available balance. You can send up to ${formatAmount(sender.availableBalance)}.`
    );
  }
  const create = db.transaction(() => {
    const transactionResult = db
      .prepare(
        "INSERT INTO transactions (sender_id, receiver_id, amount, status) VALUES (?, ?, ?, 'PENDING')"
      )
      .run(senderId, receiverId, parsedAmount);
    const transactionId = Number(transactionResult.lastInsertRowid);
    db.prepare("INSERT INTO confirmation_codes (transaction_id, code) VALUES (?, ?)")
      .run(transactionId, generateCode());
    return transactionId;
  });
  return create();
}

function cancelTransaction({ transactionId, senderId }) {
  const transaction = db
    .prepare("SELECT * FROM transactions WHERE id = ? AND sender_id = ?")
    .get(transactionId, senderId);
  if (!transaction) {
    throw new Error("Transaction not found.");
  }
  if (transaction.status !== "PENDING") {
    throw new Error("Only pending transactions can be cancelled.");
  }
  db.prepare("UPDATE transactions SET status = 'CANCELLED', cancelled_at = CURRENT_TIMESTAMP WHERE id = ?")
    .run(transactionId);
}

function confirmTransaction({ transactionId, receiverId, code }) {
  if (!code) {
    throw new Error("Confirmation code is required.");
  }
  const transaction = db
    .prepare("SELECT * FROM transactions WHERE id = ? AND receiver_id = ?")
    .get(transactionId, receiverId);
  if (!transaction) {
    throw new Error("Transaction not found.");
  }
  if (transaction.status !== "PENDING") {
    throw new Error("This transaction is no longer pending.");
  }
  const confirmation = db
    .prepare("SELECT * FROM confirmation_codes WHERE transaction_id = ?")
    .get(transactionId);
  if (!confirmation || confirmation.is_used) {
    throw new Error("Confirmation code has already been used.");
  }
  if (confirmation.code !== code) {
    throw new Error("Invalid confirmation code.");
  }
  const sender = getUserWithAvailability(transaction.sender_id);
  if (transaction.amount > sender.availableBalance + transaction.amount) {
    throw new Error("Sender balance is no longer sufficient for this transaction.");
  }
  const complete = db.transaction(() => {
    db.prepare("UPDATE users SET balance = balance - ? WHERE id = ?").run(transaction.amount, transaction.sender_id);
    db.prepare("UPDATE users SET balance = balance + ? WHERE id = ?").run(transaction.amount, transaction.receiver_id);
    db.prepare(
      "UPDATE transactions SET status = 'COMPLETED', completed_at = CURRENT_TIMESTAMP WHERE id = ?"
    ).run(transactionId);
    db.prepare(
      "UPDATE confirmation_codes SET is_used = 1, used_at = CURRENT_TIMESTAMP WHERE transaction_id = ?"
    ).run(transactionId);
  });
  complete();
}

function getHistory(userId) {
  return db
    .prepare(`
      SELECT
        t.id,
        t.amount,
        t.status,
        t.created_at,
        t.completed_at,
        t.cancelled_at,
        sender.id AS sender_id,
        sender.name AS sender_name,
        sender.email AS sender_email,
        receiver.id AS receiver_id,
        receiver.name AS receiver_name,
        receiver.email AS receiver_email,
        c.code AS confirmation_code,
        c.is_used AS code_used
      FROM transactions t
      JOIN users sender ON sender.id = t.sender_id
      JOIN users receiver ON receiver.id = t.receiver_id
      LEFT JOIN confirmation_codes c ON c.transaction_id = t.id
      WHERE t.sender_id = ? OR t.receiver_id = ?
      ORDER BY t.created_at DESC, t.id DESC
    `)
    .all(userId, userId);
}

function getDashboardData(userId) {
  const currentUser = getUserWithAvailability(userId);
  const otherUsers = userService.listOtherUsers(userId);
  const history = getHistory(userId).map((item) => ({
    ...item,
    isSender: item.sender_id === currentUser.id,
    canCancel: item.sender_id === currentUser.id && item.status === "PENDING",
    canConfirm: item.receiver_id === currentUser.id && item.status === "PENDING",
    formattedAmount: formatAmount(item.amount)
  }));
  const stats = {
    completedSent: history
      .filter((item) => item.isSender && item.status === "COMPLETED")
      .reduce((sum, item) => sum + item.amount, 0),
    completedReceived: history
      .filter((item) => !item.isSender && item.status === "COMPLETED")
      .reduce((sum, item) => sum + item.amount, 0),
    pendingCount: history.filter((item) => item.status === "PENDING").length
  };
  return {
    currentUser: {
      ...currentUser,
      balance: formatAmount(currentUser.balance),
      reservedBalance: formatAmount(currentUser.reservedBalance),
      availableBalance: formatAmount(currentUser.availableBalance)
    },
    otherUsers,
    history,
    stats: {
      completedSent: formatAmount(stats.completedSent),
      completedReceived: formatAmount(stats.completedReceived),
      pendingCount: stats.pendingCount
    }
  };
}

module.exports = {
  createTransaction,
  cancelTransaction,
  confirmTransaction,
  getDashboardData
};

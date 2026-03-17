const bcrypt = require("bcryptjs");
const userService = require("./userService");
const { parseAmount } = require("../utils/number");

function register({ name, email, password, confirmPassword, balance }) {
  if (!name || !email || !password || !confirmPassword || !balance) {
    throw new Error("All registration fields are required.");
  }
  if (password.length < 6) {
    throw new Error("Password must be at least 6 characters.");
  }
  if (password !== confirmPassword) {
    throw new Error("Passwords do not match.");
  }
  if (userService.findByEmail(email)) {
    throw new Error("An account with that email already exists.");
  }
  const openingBalance = parseAmount(balance, "Opening balance must be a valid amount.");
  if (openingBalance < 500) {
    throw new Error("Opening balance must be at least 500.");
  }
  const userId = userService.create({
    name,
    email,
    passwordHash: bcrypt.hashSync(password, 10),
    balance: openingBalance
  });
  return userService.findById(userId);
}

function login({ email, password }) {
  if (!email || !password) {
    throw new Error("Email and password are required.");
  }
  const user = userService.findByEmail(email);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    throw new Error("Invalid email or password.");
  }
  return user;
}

module.exports = { register, login };

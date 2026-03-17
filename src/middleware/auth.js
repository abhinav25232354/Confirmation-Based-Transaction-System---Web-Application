const userService = require("../services/userService");

function attachSessionUser(req, res, next) {
  const userId = req.session?.userId;
  req.currentUser = userId ? userService.findById(userId) : null;
  next();
}

function requireAuth(req, res, next) {
  if (!req.currentUser) {
    return res.redirect("/login");
  }
  return next();
}

function requireGuest(req, res, next) {
  if (req.currentUser) {
    return res.redirect("/dashboard");
  }
  return next();
}

module.exports = { attachSessionUser, requireAuth, requireGuest };

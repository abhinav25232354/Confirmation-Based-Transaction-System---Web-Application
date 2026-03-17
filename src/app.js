const express = require("express");
const path = require("path");
const session = require("express-session");
const { ensureDatabase } = require("./database/init");
const { attachSessionUser, requireGuest, requireAuth } = require("./middleware/auth");
const { addFlash, consumeFlash } = require("./utils/flash");
const authService = require("./services/authService");
const transactionService = require("./services/transactionService");

ensureDatabase();

const app = express();
const port = process.env.PORT || 3000;

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "..", "views"));

app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "..", "public")));
app.use(
  session({
    secret: process.env.SESSION_SECRET || "confirmation-based-transaction-system",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      maxAge: 1000 * 60 * 60 * 8
    }
  })
);
app.use(attachSessionUser);
app.use((req, res, next) => {
  res.locals.currentUser = req.currentUser || null;
  res.locals.flash = consumeFlash(req);
  next();
});

app.get("/", (req, res) => {
  if (req.currentUser) {
    return res.redirect("/dashboard");
  }
  return res.redirect("/login");
});

app.get("/login", requireGuest, (req, res) => {
  res.render("pages/login", { form: { email: "", password: "" } });
});

app.post("/login", requireGuest, (req, res) => {
  const form = {
    email: String(req.body.email || "").trim(),
    password: String(req.body.password || "")
  };
  try {
    const user = authService.login(form);
    req.session.userId = user.id;
    addFlash(req, "success", `Welcome back, ${user.name}.`);
    return res.redirect("/dashboard");
  } catch (error) {
    addFlash(req, "error", error.message);
    return res.status(422).render("pages/login", { form });
  }
});

app.get("/register", requireGuest, (req, res) => {
  res.render("pages/register", {
    form: { name: "", email: "", password: "", confirmPassword: "", balance: "1000" }
  });
});

app.post("/register", requireGuest, (req, res) => {
  const form = {
    name: String(req.body.name || "").trim(),
    email: String(req.body.email || "").trim(),
    password: String(req.body.password || ""),
    confirmPassword: String(req.body.confirmPassword || ""),
    balance: String(req.body.balance || "").trim()
  };
  try {
    const user = authService.register(form);
    req.session.userId = user.id;
    addFlash(req, "success", "Your account has been created.");
    return res.redirect("/dashboard");
  } catch (error) {
    addFlash(req, "error", error.message);
    return res.status(422).render("pages/register", { form });
  }
});

app.post("/logout", requireAuth, (req, res) => {
  req.session.destroy(() => {
    res.redirect("/login");
  });
});

app.get("/dashboard", requireAuth, (req, res) => {
  const pageData = transactionService.getDashboardData(req.currentUser.id);
  res.render("pages/dashboard", pageData);
});

app.post("/transactions/create", requireAuth, (req, res) => {
  try {
    transactionService.createTransaction({
      senderId: req.currentUser.id,
      receiverId: Number(req.body.receiverId),
      amount: req.body.amount
    });
    addFlash(req, "success", "Transaction created and moved to pending confirmation.");
  } catch (error) {
    addFlash(req, "error", error.message);
  }
  res.redirect("/dashboard");
});

app.post("/transactions/:id/cancel", requireAuth, (req, res) => {
  try {
    transactionService.cancelTransaction({
      transactionId: Number(req.params.id),
      senderId: req.currentUser.id
    });
    addFlash(req, "success", "Pending transaction cancelled.");
  } catch (error) {
    addFlash(req, "error", error.message);
  }
  res.redirect("/dashboard");
});

app.post("/transactions/:id/confirm", requireAuth, (req, res) => {
  try {
    transactionService.confirmTransaction({
      transactionId: Number(req.params.id),
      receiverId: req.currentUser.id,
      code: String(req.body.code || "").trim()
    });
    addFlash(req, "success", "Transaction confirmed successfully.");
  } catch (error) {
    addFlash(req, "error", error.message);
  }
  res.redirect("/dashboard");
});

app.use((req, res) => {
  res.status(404).render("pages/not-found");
});

module.exports = { app, port };

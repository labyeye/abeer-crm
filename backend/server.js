const express = require("express");
const dotenv = require("dotenv");
const colors = require("colors");
const cors = require("cors");
const connectDB = require("./config/db");
const { errorHandler } = require("./middleware/errorHandler");

dotenv.config();

connectDB();

const auth = require("./routes/authRoutes");
const inventory = require("./routes/inventoryRoutes");
const staff = require("./routes/staffRoutes");
const branches = require("./routes/branchRoutes");
const attendance = require("./routes/attendanceRoutes");
const clients = require("./routes/clientRoutes");
const rentals = require("./routes/rentalRoutes");
const notifications = require("./routes/notificationRoutes");
const production = require("./routes/productionRoutes");
const dailyExpenses = require("./routes/dailyExpensesRoutes");
const vendors = require("./routes/vendorRoutes");
const payments = require("./routes/paymentRoutes");
const advances = require("./routes/advanceRoutes");
const analytics = require("./routes/analyticsRoutes");
const expenses = require("./routes/expenseRoutes");
const serviceCategories = require("./routes/serviceCategoryRoutes");
const fixedExpenses = require("./routes/fixedExpenseRoutes");
const loans = require("./routes/loanRoutes");
const reimbursements = require("./routes/reimbursementRoutes");

const ai = require("./routes/aiRoutes");
const mobile = require("./routes/mobileRoutes");
const automation = require("./routes/automationRoutes");
const integrations = require("./routes/integrationRoutes");
const bookings = require("./routes/bookingRoutes");
const whatsapp = require("./routes/whatsappRoutes");

const cookieParser = require("cookie-parser");
const app = express();

app.use(require("compression")());

// Log slow API calls (and send their duration) so we can see which pages wait on what.
app.use((req, res, next) => {
  const started = process.hrtime.bigint();
  const writeHead = res.writeHead;
  res.writeHead = function (...args) {
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    res.setHeader("Server-Timing", `app;dur=${ms.toFixed(0)}`);
    res.setHeader("Timing-Allow-Origin", "*");
    return writeHead.apply(this, args);
  };
  res.on("finish", () => {
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    if (ms > 1000) console.warn(`[slow] ${req.method} ${req.originalUrl} ${ms.toFixed(0)}ms`);
  });
  next();
});
app.use(express.json({ limit: "50mb" }));

app.use(express.urlencoded({ limit: "50mb", extended: true }));
app.use(cookieParser());

app.post("/api/staff", (req, res, next) => {
  try {
    console.log(
      "DEBUG /api/staff request headers:",
      Object.keys(req.headers).reduce((acc, k) => {
        acc[k] = req.headers[k];
        return acc;
      }, {}),
    );
    console.log("DEBUG /api/staff cookies:", req.cookies);
    console.log("DEBUG /api/staff query token:", req.query && req.query.token);
  } catch (e) {
    console.warn(
      "DEBUG logger for /api/staff failed",
      e && e.message ? e.message : e,
    );
  }
  next();
});

const corsOptions = {
  origin: [
    "http://localhost:3000",
    "http://localhost:5173",
    "https://abeer-crm.vercel.app",
    "http://abeerobserver.in",
    "https://abeerobserver.in",
    "https://www.abeerobserver.in",
    "https://backend.abeerobserver.in",
  ],
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "Access-Control-Allow-Origin",
  ],
};

app.use(cors(corsOptions));

app.options("*", cors(corsOptions));
app.use((req, res, next) => {
  if (req.method === "OPTIONS") {
    return res.sendStatus(200);
  }
  next();
});

app.use(require("./middleware/activityLogger"));
app.use("/api/auth", auth);
app.use("/api/inventory", inventory);
app.use("/api/staff", staff);
app.use("/api/branches", branches);
app.use("/api/attendance", attendance);
app.use("/api/bookings", bookings);
app.use("/api/clients", clients);
app.use("/api/rentals", rentals);
app.use("/api/notifications", notifications);

app.use("/api/production", production);
app.use("/api/daily-expenses", dailyExpenses);
app.use("/api/vendors", vendors);
app.use("/api/payments", payments);
app.use("/api/advances", advances);
app.use("/api/analytics", analytics);
app.use("/api/expenses", expenses);
app.use("/api/service-categories", serviceCategories);
app.use("/api/fixed-expenses", fixedExpenses);
app.use("/api/loans", loans);
app.use("/api/reimbursements", reimbursements);

app.use("/api/ai", ai);
app.use("/api/mobile", mobile);
app.use("/api/automation", automation);
app.use("/api/integrations", integrations);
app.use("/api/whatsapp", whatsapp);
app.use("/api/activity-logs", require("./routes/activityLogRoutes"));
app.use("/api/dues-statement", require("./routes/duesStatementRoutes"));
app.use("/api/designs", require("./routes/documentDesignRoutes"));

app.use(errorHandler);

if (process.env.NODE_ENV === "production") {
  const path = require("path");
  const frontendDist = path.join(__dirname, "../frontend/dist");
  app.use(express.static(frontendDist));
  app.get("*", (_req, res) => {
    res.sendFile(path.join(frontendDist, "index.html"));
  });
}

const PORT = process.env.PORT || 5000;

const server = app.listen(
  PORT,
  console.log(
    `Server running in ${
      process.env.NODE_ENV || "development"
    } mode on port ${PORT}`.yellow.bold,
  ),
);

const { initializeSocketIO } = require("./config/socket");
initializeSocketIO(server);

// Start WhatsApp automated reminder scheduler
const waScheduler = require("./services/whatsappScheduler");
waScheduler.start();

// Start in-app notification follow-up scheduler (payment & photo-selection reminders)
const followUpScheduler = require("./services/followUpScheduler");
followUpScheduler.start();

process.on("unhandledRejection", (err, promise) => {
  console.log(`Error: ${err.message}`.red);

  server.close(() => process.exit(1));
});

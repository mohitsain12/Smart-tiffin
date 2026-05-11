require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");
const logger = require("./utils/logger");

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ============================
// 🛡️ XSS SANITIZATION
// ============================
const xss = require("xss");

const sanitizeObject = (obj) => {
  if (typeof obj === "string") return xss(obj);
  if (Array.isArray(obj)) return obj.map(item => sanitizeObject(item));
  if (typeof obj === "object" && obj !== null) {
    Object.keys(obj).forEach(key => {
      obj[key] = sanitizeObject(obj[key]);
    });
  }
  return obj;
};

app.use((req, res, next) => {
  if (req.body) req.body = sanitizeObject(req.body);
  if (req.query) req.query = sanitizeObject(req.query);
  if (req.params) req.params = sanitizeObject(req.params);
  next();
});

// HTTP Request Logging
app.use(morgan(':method :url :status :res[content-length] - :response-time ms', { stream: logger.stream }));

// ============================
// 🛡️ RATE LIMITING
// ============================

// General API limiter: 100 requests per 15 minutes per IP
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { success: false, message: "Too many requests. Please try again after 15 minutes." },
  standardHeaders: true,
  legacyHeaders: false,
});

// Strict limiter for auth routes: 10 requests per 15 minutes per IP
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { success: false, message: "Too many login/register attempts. Please try again after 15 minutes." },
  standardHeaders: true,
  legacyHeaders: false,
});

// Apply rate limiters
app.use("/api/dash", apiLimiter);
app.use("/api/payment", apiLimiter);
app.use("/api/login", authLimiter);
app.use("/api/send-otp", authLimiter);
app.use("/api/forgot-password", authLimiter);

// Routes
const authRoutes = require("./routes/authRoutes");
const apiRoutes = require("./routes/apiRoutes");
const paymentRoutes = require("./routes/paymentRoutes");
app.use("/api", authRoutes);
app.use("/api/dash", apiRoutes);
app.use("/api/payment", paymentRoutes);

// Initialize Database Tables
const initDB = require("./config/db-init");
initDB();

// Serve Static Frontend Pages
app.use(express.static(path.join(__dirname, "../frontend")));
// Serve Uploads Directory
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

const db = require("./config/db");

// Automated Billing Loop
// Runs every 12 hours to check for expired subscriptions
setInterval(() => {
  const today = new Date().toISOString().split('T')[0];
  const sql = `SELECT * FROM subscriptions WHERE status = 'active' AND end_date < ?`;

  db.query(sql, [today], (err, subs) => {
    if (err || !subs) return;

    subs.forEach(sub => {
      // Mark expired
      db.query(`UPDATE subscriptions SET status = 'expired' WHERE id = ?`, [sub.id]);

      // Auto-generate renewal invoice
      let price = 0;
      if (sub.plan_duration === 'monthly') price = (sub.plan_type === 'student') ? 2500 : 3500;
      else price = (sub.plan_type === 'student') ? 700 : 900;

      const desc = `Renewal: ${sub.plan_duration.toUpperCase()} ${sub.plan_type.toUpperCase()} Subscription (Vendor #${sub.vendor_id})`;
      db.query(`INSERT INTO invoices (user_id, amount, status, description, due_date) VALUES (?, ?, 'unpaid', ?, ?)`,
        [sub.user_id, price, desc, today]);
    });
  });
}, 1000 * 60 * 60 * 12);

// Start Server
app.listen(process.env.PORT, () => {
  logger.info(`Backend running on port ${process.env.PORT}`);
  logger.info(`Web App visible at http://localhost:${process.env.PORT}`);
  console.log(`Server running at: http://localhost:${process.env.PORT}`);
});

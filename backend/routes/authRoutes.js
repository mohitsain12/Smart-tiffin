const express = require("express");
const router = express.Router();
const db = require("../config/db");
const nodemailer = require("nodemailer");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const otpStore = require("../utils/otpStore");
const logger = require("../utils/logger");

// ============================
// Password & Phone Validators
// ============================
const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#])[A-Za-z\d@$!%*?&#]{8,}$/;
const PHONE_REGEX = /^[6-9]\d{9}$/;
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

function validateEmail(email) {
  if (!email) return "Email address is required.";
  if (!EMAIL_REGEX.test(email)) return "Please enter a valid email address (e.g., name@example.com).";
  // Check for common typos like double TLDs
  if (email.toLowerCase().endsWith(".com.com")) return "Invalid email domain (.com.com).";
  return null;
}

function validatePassword(pw) {
  if (!pw || pw.length < 8) return "Password must be at least 8 characters.";
  if (!/[A-Z]/.test(pw)) return "Password needs at least 1 uppercase letter.";
  if (!/[a-z]/.test(pw)) return "Password needs at least 1 lowercase letter.";
  if (!/\d/.test(pw)) return "Password needs at least 1 number.";
  if (!/[@$!%*?&#]/.test(pw)) return "Password needs at least 1 special character (@$!%*?&#).";
  return null;
}

function validatePhone(phone) {
  if (!phone) return "Phone number is required.";
  const cleaned = phone.replace(/\s|-/g, '');
  if (!PHONE_REGEX.test(cleaned)) return "Enter a valid 10-digit Indian mobile number.";
  return null;
}

// 📧 Mail Config
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});


// ============================
// ✅ SEND OTP
// ============================
router.post("/send-otp", async (req, res) => {
  const { name, email, phone, password, role } = req.body;

  logger.info("Incoming Registration Data: %O", req.body);

  if (!name || !email || !password || !role) {
    return res.json({ success: false, message: "All fields required" });
  }

  // Validate email
  const emailError = validateEmail(email);
  if (emailError) return res.json({ success: false, message: emailError });

  // Validate password strength
  const pwError = validatePassword(password);
  if (pwError) return res.json({ success: false, message: pwError });

  // Validate phone number
  const phoneError = validatePhone(phone);
  if (phoneError) return res.json({ success: false, message: phoneError });

  // Check if email already registered
  db.query("SELECT id FROM users WHERE email = ?", [email], async (err, existing) => {
    if (err) return res.json({ success: false, message: "Database error" });
    if (existing.length > 0) return res.json({ success: false, message: "Email is already registered." });

    const otp = Math.floor(100000 + Math.random() * 900000);
    console.log(`\n============================\n🔑 TERMINAL REGISTRATION OTP for ${email}: ${otp}\n============================\n`);

    // Store temporarily
    otpStore[email] = {
      otp,
      name,
      phone: phone.replace(/\s|-/g, ''),
      password,
      role,
      expires: Date.now() + 5 * 60 * 1000
    };

    try {
      await transporter.sendMail({
        from: process.env.EMAIL_USER,
        to: email,
        subject: "Smart Tiffin OTP",
        text: `Your OTP is ${otp}`
      });

      logger.info("OTP Sent to %s", email);
      res.json({ success: true, message: "OTP sent" });

    } catch (err) {
      logger.error("Mail Error: %O", err);
      res.json({ success: false, message: "Failed to send OTP" });
    }
  });
});


// ============================
// ✅ VERIFY OTP + SAVE USER
// ============================
router.post("/verify-otp", async (req, res) => {
  const { email, otp } = req.body;

  const record = otpStore[email];

  if (!record) {
    return res.json({ success: false, message: "No OTP found" });
  }

  if (Date.now() > record.expires) {
    delete otpStore[email];
    return res.json({ success: false, message: "OTP expired" });
  }

  if (record.otp != otp) {
    return res.json({ success: false, message: "Invalid OTP" });
  }

  const { name, phone, password, role } = record;

  // Hash the password before storing
  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(password, salt);

  const sql = `
    INSERT INTO users (name, email, phone, password, role, is_verified)
    VALUES (?, ?, ?, ?, ?, 1)
  `;

  db.query(sql, [name, email, phone, hashedPassword, role], (err) => {
    if (err) {
      logger.error("API Error: %O", err);
      return res.json({ success: false, message: "Database error" });
    }

    delete otpStore[email];

    res.json({ success: true, message: "User registered successfully" });
  });
});


// ============================
// ✅ LOGIN
// ============================
router.post("/login", (req, res) => {
  const email = req.body.email?.trim();
  const password = req.body.password?.trim();

  if (!email || !password) {
    return res.json({ success: false, message: "Email and password are required." });
  }

  const sql = `SELECT * FROM users WHERE email=? AND is_verified=1`;

  db.query(sql, [email], async (err, result) => {
    if (err) {
      return res.json({ success: false, message: "Server error" });
    }

    if (result.length === 0) {
      return res.json({ success: false, message: "Invalid credentials" });
    }

    const user = result[0];

    // Guard: rider accounts created via admin approval have NULL password until the
    // rider completes setup via the emailed link. Give them a clear message.
    if (!user.password) {
      return res.json({
        success: false,
        message: "Your account is not yet activated. Please check your email for the password setup link."
      });
    }

    // Compare hashed password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.json({ success: false, message: "Invalid credentials" });
    }


    // Don't send hashed password to frontend
    delete user.password;

    // Generate JWT token
    const token = jwt.sign(
      { id: user.id, role: user.role, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    res.json({ success: true, user, token });
  });
});

// ============================
// ✅ FORGOT PASSWORD (SEND OTP)
// ============================
router.post("/forgot-password", async (req, res) => {
  const { email } = req.body;

  if (!email) {
    return res.json({ success: false, message: "Email required" });
  }

  // Validate email
  const emailError = validateEmail(email);
  if (emailError) return res.json({ success: false, message: emailError });

  const sql = `SELECT * FROM users WHERE email=?`;
  db.query(sql, [email], async (err, result) => {
    if (err) return res.json({ success: false, message: "Database error" });
    if (result.length === 0) return res.json({ success: false, message: "User not found" });

    const otp = Math.floor(100000 + Math.random() * 900000);
    console.log(`\n============================\n🔑 TERMINAL RESET OTP for ${email}: ${otp}\n============================\n`);

    // Store temporarily
    otpStore[email] = {
      resetOtp: otp,
      expires: Date.now() + 5 * 60 * 1000
    };

    try {
      await transporter.sendMail({
        from: process.env.EMAIL_USER,
        to: email,
        subject: "Smart Tiffin Password Reset",
        text: `Your password reset OTP is ${otp}. It is valid for 5 minutes.`
      });

      logger.info("Reset OTP Sent to %s", email);
      res.json({ success: true, message: "Reset OTP sent to email" });
    } catch (err) {
      console.log("Mail Error:", err);
      res.json({ success: false, message: "Failed to send OTP email" });
    }
  });
});

// ============================
// ✅ RESET PASSWORD (VERIFY & UPDATE)
// ============================
router.post("/reset-password", async (req, res) => {
  const { email, otp, newPassword } = req.body;

  if (!email || !otp || !newPassword) {
    return res.json({ success: false, message: "All fields are required" });
  }

  // Validate new password strength
  const pwError = validatePassword(newPassword);
  if (pwError) return res.json({ success: false, message: pwError });

  const record = otpStore[email];

  if (!record || !record.resetOtp) {
    return res.json({ success: false, message: "No OTP request found for this email" });
  }

  if (Date.now() > record.expires) {
    delete otpStore[email];
    return res.json({ success: false, message: "OTP has expired" });
  }

  if (record.resetOtp != otp) {
    return res.json({ success: false, message: "Invalid OTP" });
  }

  // Hash the new password before storing
  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(newPassword, salt);

  const sql = `UPDATE users SET password = ? WHERE email = ?`;
  db.query(sql, [hashedPassword, email], (err, result) => {
    if (err) {
      logger.error("API Error: %O", err);
      return res.json({ success: false, message: "Database error" });
    }

    delete otpStore[email];
    res.json({ success: true, message: "Password updated successfully" });
  });
});

// ============================
// ✅ VENDOR CONTACT REQUEST
// ============================
// Ensure the table exists (run once on server start)
const createVendorRequestsTable = `
  CREATE TABLE IF NOT EXISTS vendor_requests (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=INNODB;
`;

db.query(createVendorRequestsTable, (err) => {
  if (err) logger.error('Error creating vendor_requests table: %s', err.message);
});

router.post("/contact-request", (req, res) => {
  const { vendorName, vendorEmail, vendorMessage } = req.body;
  if (!vendorName || !vendorEmail || !vendorMessage) {
    return res.json({ success: false, message: "All fields required" });
  }
  const sql = `INSERT INTO vendor_requests (name, email, message) VALUES (?, ?, ?)`;
  db.query(sql, [vendorName, vendorEmail, vendorMessage], (err) => {
    if (err) {
      logger.error("API Error: %O", err);
      return res.json({ success: false, message: "Database error" });
    }
    res.json({ success: true, message: "Request submitted. Admin will review." });
  });
});



// ============================
// ✅ VERIFY RIDER SETUP TOKEN
// Called by set-rider-password.html on page load to validate the token
// and pre-fill the rider's email for display
// ============================
router.get("/verify-rider-token", (req, res) => {
  const { token } = req.query;

  if (!token) {
    return res.json({ success: false, message: "Token is required" });
  }

  const sql = `
    SELECT id, name, email, rider_setup_token_expires
    FROM users
    WHERE rider_setup_token = ? AND role = 'rider'
    LIMIT 1
  `;

  db.query(sql, [token], (err, results) => {
    if (err) return res.json({ success: false, message: "Database error" });
    if (results.length === 0) {
      return res.json({ success: false, message: "Invalid or already used setup link." });
    }

    const user = results[0];
    const now = new Date();
    const expires = new Date(user.rider_setup_token_expires);

    if (now > expires) {
      return res.json({ success: false, message: "This setup link has expired. Please contact the admin." });
    }

    res.json({ success: true, name: user.name, email: user.email });
  });
});


// ============================
// ✅ RIDER SET PASSWORD
// Called when rider submits the set-password form with a valid token
// ============================
router.post("/rider-set-password", async (req, res) => {
  const { token, password } = req.body;

  if (!token || !password) {
    return res.json({ success: false, message: "Token and password are required" });
  }

  // Validate password strength
  const pwError = validatePassword(password);
  if (pwError) return res.json({ success: false, message: pwError });

  const sql = `
    SELECT id, email, rider_setup_token_expires
    FROM users
    WHERE rider_setup_token = ? AND role = 'rider'
    LIMIT 1
  `;

  db.query(sql, [token], async (err, results) => {
    if (err) return res.json({ success: false, message: "Database error" });
    if (results.length === 0) {
      return res.json({ success: false, message: "Invalid or already used setup link." });
    }

    const user = results[0];
    const now = new Date();
    const expires = new Date(user.rider_setup_token_expires);

    if (now > expires) {
      return res.json({ success: false, message: "This setup link has expired. Please contact the admin." });
    }

    try {
      // Hash the new password
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);

      // Save password and clear token (single-use)
      const updateSql = `
        UPDATE users
        SET password = ?, rider_setup_token = NULL, rider_setup_token_expires = NULL
        WHERE id = ?
      `;

      db.query(updateSql, [hashedPassword, user.id], (updErr) => {
        if (updErr) {
          logger.error("rider-set-password update error: %O", updErr);
          return res.json({ success: false, message: "Database error saving password" });
        }

        logger.info("Rider %s set their password successfully", user.email);
        res.json({ success: true, message: "Password set successfully! You can now log in." });
      });

    } catch (hashErr) {
      logger.error("bcrypt error: %O", hashErr);
      res.json({ success: false, message: "Server error. Please try again." });
    }
  });
});


module.exports = router;


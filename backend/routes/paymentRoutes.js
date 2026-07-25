const express = require("express");
const router = express.Router();
const Razorpay = require("razorpay");
const crypto = require("crypto");
const db = require("../config/db");
const auth = require("../middleware/authMiddleware");
const logger = require("../utils/logger");

// Initialize Razorpay instance
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder',
  key_secret: process.env.RAZORPAY_KEY_SECRET || 'secret_placeholder',
});

// ============================
// ✅ GET RAZORPAY KEY (for frontend)
// ============================
router.get("/key", (req, res) => {
  res.json({ success: true, key: process.env.RAZORPAY_KEY_ID });
});

// ============================
// ✅ CREATE RAZORPAY ORDER
// ============================
router.post("/create-order", auth, async (req, res) => {
  const { amount, type, metadata } = req.body;
  // type: "subscription" or "tiffin_order"
  // metadata: { vendor_id, plan_type, plan_duration, meal_type, quantity }

  if (!amount || amount <= 0) {
    return res.status(400).json({ success: false, message: "Invalid amount" });
  }

  try {
    const notes = {
      user_id: req.user.id.toString(),
      type: type,
    };
    // Razorpay notes require all values to be strings
    if (metadata && typeof metadata === 'object') {
      Object.entries(metadata).forEach(([k, v]) => { notes[k] = String(v); });
    }
    const options = {
      amount: Math.round(amount * 100), // Razorpay expects paise
      currency: "INR",
      receipt: `rcpt_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
      notes,
    };

    const order = await razorpay.orders.create(options);
    res.json({ success: true, order });
  } catch (err) {
    logger.error("Razorpay order creation error: %O", err);
    res.status(500).json({ success: false, message: "Failed to create payment order" });
  }
});

// ============================
// ✅ VERIFY PAYMENT & COMPLETE ACTION
// ============================
router.post("/verify", auth, async (req, res) => {
  const {
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    type,
    metadata,
  } = req.body;

  const userId = req.user.id;

  // Verify signature
  const body = razorpay_order_id + "|" + razorpay_payment_id;
  const expectedSignature = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(body)
    .digest("hex");

  if (expectedSignature !== razorpay_signature) {
    return res.status(400).json({ success: false, message: "Payment verification failed" });
  }

  // Payment verified — now perform the actual action
  if (type === "subscription") {
    const { vendor_id, plan_type, plan_duration, price } = metadata;

    const startDate = new Date();
    const endDate = new Date();
    if (plan_duration === "weekly") {
      endDate.setDate(startDate.getDate() + 7);
    } else {
      endDate.setMonth(startDate.getMonth() + 1);
    }

    const sql = `
      INSERT INTO subscriptions (user_id, vendor_id, plan_type, plan_duration, price, status, start_date, end_date, razorpay_payment_id)
      VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?)
    `;
    db.query(sql, [userId, vendor_id || null, plan_type, plan_duration, price, startDate, endDate, razorpay_payment_id], (err, result) => {
      if (err) {
        logger.error("Subscription DB Error: %O", err);
        return res.status(500).json({ success: false, message: "Database error" });
      }

      // Create paid invoice
      db.query(
        "INSERT INTO invoices (user_id, amount, status, description, due_date, razorpay_payment_id) VALUES (?, ?, 'paid', ?, ?, ?)",
        [userId, price, `${plan_type} (${plan_duration}) Subscription - Vendor #${vendor_id}`, startDate, razorpay_payment_id]
      );

      // Notification
      db.query("INSERT INTO notifications (user_id, message) VALUES (?, ?)",
        [userId, `✅ Payment of ₹${price} successful! ${plan_type} (${plan_duration}) subscription active until ${endDate.toDateString()}`]);

      res.json({ success: true, message: "Subscription activated!", subscriptionId: result.insertId });
    });

  } else if (type === "tiffin_order") {
    const { vendor_id, meal_type, quantity, total_price, delivery_lat, delivery_lng, delivery_address } = metadata;
    const trackingId = "ST-" + Math.random().toString(36).substr(2, 9).toUpperCase();

    const sql = `
      INSERT INTO orders (user_id, vendor_id, meal_type, quantity, total_price, status, tracking_id, razorpay_payment_id, delivery_lat, delivery_lng, delivery_address)
      VALUES (?, ?, ?, ?, ?, 'placed', ?, ?, ?, ?, ?)
    `;
    db.query(sql, [userId, vendor_id || null, meal_type, quantity, total_price, trackingId, razorpay_payment_id, delivery_lat || null, delivery_lng || null, delivery_address || null], (err) => {
      if (err) {
        logger.error("Order DB Error: %O", err);
        return res.status(500).json({ success: false, message: "Database error" });
      }

      // Create paid invoice
      db.query(
        "INSERT INTO invoices (user_id, amount, status, description, due_date, razorpay_payment_id) VALUES (?, ?, 'paid', ?, ?, ?)",
        [userId, total_price, `Tiffin Order: ${meal_type} (Tracking: ${trackingId})`, new Date(), razorpay_payment_id]
      );

      // Notification
      db.query("INSERT INTO notifications (user_id, message) VALUES (?, ?)",
        [userId, `✅ Payment of ₹${total_price} successful! Order placed. Tracking ID: ${trackingId}`]);

      res.json({ success: true, trackingId, message: "Order placed successfully!" });
    });
  } else {
    return res.status(400).json({ success: false, message: "Unknown payment type" });
  }
});

// ============================
// ✅ CHECK USER SUBSCRIPTION FOR VENDOR
// ============================
router.get("/check-subscription/:vendor_id", auth, (req, res) => {
  const userId = req.user.id;
  const vendorId = req.params.vendor_id;

  const sql = `
    SELECT * FROM subscriptions 
    WHERE user_id = ? AND vendor_id = ? AND status = 'active' AND end_date >= CURDATE()
    ORDER BY end_date DESC LIMIT 1
  `;
  db.query(sql, [userId, vendorId], (err, results) => {
    if (err) return res.status(500).json({ success: false, message: "Database error" });

    if (results.length > 0) {
      const sub = results[0];
      const now = new Date();
      const end = new Date(sub.end_date);
      const daysLeft = Math.ceil((end - now) / (1000 * 60 * 60 * 24));

      return res.json({
        success: true,
        hasSubscription: true,
        subscription: {
          id: sub.id,
          plan_type: sub.plan_type,
          plan_duration: sub.plan_duration,
          end_date: sub.end_date,
          daysLeft: daysLeft,
        },
      });
    }

    res.json({ success: true, hasSubscription: false });
  });
});

// ============================
// ✅ GET ALL USER SUBSCRIPTIONS
// ============================
router.get("/my-subscriptions", auth, (req, res) => {
  const userId = req.user.id;
  const sql = `
    SELECT s.*, u.name as vendor_name 
    FROM subscriptions s
    LEFT JOIN users u ON s.vendor_id = u.id
    WHERE s.user_id = ?
    ORDER BY s.created_at DESC
  `;
  db.query(sql, [userId], (err, results) => {
    if (err) return res.status(500).json({ success: false, message: "Database error" });
    res.json({ success: true, subscriptions: results });
  });
});

// ============================
// ✅ GET USER INVOICES
// ============================
router.get("/invoices", auth, (req, res) => {
  const userId = req.user.id;
  db.query("SELECT * FROM invoices WHERE user_id = ? ORDER BY created_at DESC", [userId], (err, results) => {
    if (err) return res.status(500).json({ success: false, message: "Database error" });
    res.json({ success: true, invoices: results });
  });
});

// ============================
// ✅ DOWNLOAD INVOICE (PDF)
// ============================
router.get("/download-invoice/:id", auth, (req, res) => {
  const userId = req.user.id;
  const invoiceId = req.params.id;

  db.query("SELECT * FROM invoices WHERE id = ? AND user_id = ?", [invoiceId, userId], (err, results) => {
    if (err || results.length === 0) return res.status(404).json({ success: false, message: "Invoice not found" });
    
    const invoice = results[0];
    const PDFDocument = require('pdfkit');
    const doc = new PDFDocument({ margin: 50 });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="Invoice_${invoiceId}.pdf"`);
    doc.pipe(res);

    doc.fontSize(24).text('Smart Tiffin Invoice', { align: 'center' });
    doc.moveDown();
    doc.fontSize(12).text(`Invoice ID: #INV-00${invoice.id}`);
    doc.text(`Date: ${new Date(invoice.created_at).toLocaleDateString()}`);
    doc.text(`Status: ${invoice.status.toUpperCase()}`);
    if(invoice.razorpay_payment_id) doc.text(`Transaction ID: ${invoice.razorpay_payment_id}`);
    doc.moveDown();
    
    doc.fontSize(14).text('Description:');
    doc.fontSize(12).text(invoice.description);
    doc.moveDown();
    
    doc.fontSize(16).text(`Amount Paid: Rs ${invoice.amount}`, { align: 'right' });
    doc.moveDown();
    doc.fontSize(10).text('Thank you for choosing Smart Tiffin!', { align: 'center', color: 'grey' });

    doc.end();
  });
});

module.exports = router;

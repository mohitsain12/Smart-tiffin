const express = require("express");
const router = express.Router();
const db = require("../config/db");
const auth = require("../middleware/authMiddleware");
const logger = require("../utils/logger");
const bcrypt = require("bcryptjs");
const multer = require("multer");
const path = require("path");

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, path.join(__dirname, '../uploads/'))
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9)
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname))
  }
});
const upload = multer({ storage: storage });

// ============================
// ✅ GET DASHBOARD STATS
// ============================
router.get("/stats", auth, (req, res) => {
  const userId = req.user.id;

  const stats = {
    totalOrders: 0,
    totalSpent: 0,
    subscription: null,
    recentOrders: []
  };

  // Get Order Stats
  db.query("SELECT COUNT(*) as count, SUM(total_price) as spent FROM orders WHERE user_id = ?", [userId], (err, orderResults) => {
    if (!err && orderResults.length > 0) {
      stats.totalOrders = orderResults[0].count || 0;
      stats.totalSpent = orderResults[0].spent || 0;
    }

    // Get Active Subscription
    db.query("SELECT * FROM subscriptions WHERE user_id = ? AND status = 'active' ORDER BY created_at DESC LIMIT 1", [userId], (err, subResults) => {
      if (!err && subResults.length > 0) {
        stats.subscription = subResults[0];
      }

      // Get Recent Orders
      db.query("SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 5", [userId], (err, recentResults) => {
        if (!err) {
          stats.recentOrders = recentResults;
        }
        res.json({ success: true, stats });
      });
    });
  });
});

// ============================
// ✅ GET VENDORS
// ============================
router.get("/vendors", auth, (req, res) => {
  const query = `
    SELECT u.id, u.name, u.email, u.phone, u.address, u.image_url,
           IFNULL(AVG(vr.rating), 0) as average_rating,
           COUNT(vr.id) as rating_count
    FROM users u
    LEFT JOIN vendor_ratings vr ON u.id = vr.vendor_id
    WHERE u.role = 'vendor'
    GROUP BY u.id
  `;
  db.query(query, (err, results) => {
    if (err) {
      logger.error("Error fetching vendors: %s", err.message);
      return res.status(500).json({ success: false, message: "Database error" });
    }
    res.json({ success: true, vendors: results });
  });
});

// ============================
// ✅ GET VENDOR PROFILE
// ============================
router.get("/vendor-profile", auth, (req, res) => {
  const vendorId = req.user.id;
  const query = `
    SELECT u.id, u.name, u.email, u.phone, u.address, u.image_url,
           IFNULL(AVG(vr.rating), 0) as average_rating
    FROM users u
    LEFT JOIN vendor_ratings vr ON u.id = vr.vendor_id
    WHERE u.id = ?
    GROUP BY u.id
  `;
  db.query(query, [vendorId], (err, results) => {
    if (err || results.length === 0) return res.status(500).json({ success: false });
    res.json({ success: true, profile: results[0] });
  });
});

// ============================
// ✅ UPDATE VENDOR PROFILE
// ============================
router.post("/vendor-profile", auth, upload.single('image_file'), (req, res) => {
  const vendorId = req.user.id;
  const { name, address } = req.body;
  let image_url = req.body.image_url;

  if (req.file) {
    image_url = `http://localhost:5000/uploads/${req.file.filename}`;
  }
  
  db.query(
    "UPDATE users SET name = ?, address = ?, image_url = ? WHERE id = ?",
    [name, address, image_url, vendorId],
    (err) => {
      if (err) return res.status(500).json({ success: false, message: "Database error" });
      res.json({ success: true, message: "Profile updated successfully", image_url: image_url });
    }
  );
});

// ============================
// ✅ GET VENDOR MENU
// ============================
router.get("/menu/:vendor_id", (req, res) => {
  db.query("SELECT * FROM vendor_menus WHERE vendor_id = ?", [req.params.vendor_id], (err, results) => {
    if (err) return res.status(500).json({ success: false, message: "Database error" });
    res.json({ success: true, menu: results });
  });
});

// ============================
// ✅ GET VENDOR PLANS
// ============================
router.get("/vendor-plans/:vendor_id", auth, (req, res) => {
  db.query("SELECT * FROM vendor_plans WHERE vendor_id = ?", [req.params.vendor_id], (err, results) => {
    if (err) return res.status(500).json({ success: false, message: "Database error" });
    res.json({ success: true, plans: results });
  });
});



// ============================
// ✅ ADD MENU ITEM (FOR VENDOR)
// ============================
router.post("/menu-item", (req, res) => {
  const { vendor_id, name, description, price } = req.body;
  if (!vendor_id || !name || !price) return res.status(400).json({ success: false, message: "Missing fields" });
  const sql = "INSERT INTO vendor_menus (vendor_id, name, description, price, is_today_special) VALUES (?, ?, ?, ?, 1)";
  db.query(sql, [vendor_id, name, description, price], (err, result) => {
    if (err) return res.status(500).json({ success: false, message: "Database error" });
    res.json({ success: true, message: "Menu item added successfully" });
  });
});

// ============================
// ✅ TOGGLE TODAY'S SPECIAL
// ============================
router.post("/toggle-menu-item", (req, res) => {
  const { vendor_id, item_id, is_today_special } = req.body;
  const sql = "UPDATE vendor_menus SET is_today_special = ? WHERE id = ? AND vendor_id = ?";
  db.query(sql, [is_today_special ? 1 : 0, item_id, vendor_id], (err) => {
    if (err) return res.status(500).json({ success: false, message: "Database error" });
    res.json({ success: true });
  });
});

// ============================
// ✅ ADD VENDOR PLAN (FOR VENDOR)
// ============================
router.post("/vendor-plan", (req, res) => {
  const { vendor_id, plan_type, plan_duration, price } = req.body;
  const sql = "INSERT INTO vendor_plans (vendor_id, plan_type, plan_duration, price) VALUES (?, ?, ?, ?)";
  db.query(sql, [vendor_id, plan_type, plan_duration, price], (err) => {
    if (err) return res.status(500).json({ success: false, message: "Database error" });
    res.json({ success: true, message: "Plan added successfully" });
  });
});

// ============================
// ✅ SUBSCRIBE
// ============================
router.post("/subscribe", auth, (req, res) => {
  const { vendor_id, plan_type, plan_duration, price } = req.body;
  const userId = req.user.id;

  const startDate = new Date();
  const endDate = new Date();
  if (plan_duration === "weekly") {
    endDate.setDate(startDate.getDate() + 7);
  } else {
    endDate.setMonth(startDate.getMonth() + 1);
  }

  const sql = `
    INSERT INTO subscriptions (user_id, vendor_id, plan_type, plan_duration, price, status, start_date, end_date)
    VALUES (?, ?, ?, ?, ?, 'active', ?, ?)
  `;

  db.query(sql, [userId, vendor_id || null, plan_type, plan_duration, price, startDate, endDate], (err, result) => {
    if (err) {
      logger.error("API Error: %O", err);
      return res.status(500).json({ success: false, message: "Database error" });
    }
    
    // Add a notification
    db.query("INSERT INTO notifications (user_id, message) VALUES (?, ?)", 
      [userId, `Your ${plan_type} (${plan_duration}) subscription is active until ${endDate.toDateString()}`]);

    res.json({ success: true, message: "Subscription activated!" });
  });
});

// ============================
// ✅ GET DELIVERY PARTNERS
// ============================
router.get("/delivery-partners", (req, res) => {
  db.query("SELECT id, name FROM users WHERE role = 'rider'", (err, results) => {
    if (err) return res.status(500).json({ success: false, message: "Database error" });
    // Fallback if no riders exist
    if (results.length === 0) results = [{ id: 999, name: 'Alex - FastRider' }, {id: 1000, name: 'Raju Bhai'}];
    res.json({ success: true, partners: results });
  });
});

// ============================
// ✅ VENDOR LIVE ORDERS
// ============================
router.get("/vendor-orders/:vendor_id", (req, res) => {
  const sql = `
    SELECT o.id as order_id, u.name as user_name, o.meal_type, o.status, o.total_price, o.delivery_partner_id 
    FROM orders o 
    JOIN users u ON o.user_id = u.id 
    WHERE o.vendor_id = ? 
    ORDER BY o.created_at DESC
  `;
  db.query(sql, [req.params.vendor_id], (err, results) => {
    if (err) return res.status(500).json({ success: false, message: "Database error" });
    res.json({ success: true, orders: results });
  });
});

// ============================
// ✅ ASSIGN PARTNER
// ============================
router.post("/assign-order", (req, res) => {
  const { order_id, partner_id } = req.body;
  db.query("UPDATE orders SET status = 'out for delivery', delivery_partner_id = ? WHERE id = ?", [partner_id, order_id], (err) => {
    if (err) return res.status(500).json({ success: false, message: "Database error" });
    res.json({ success: true });
  });
});

// ============================
// ✅ APPLY FOR DELIVERY
// ============================
router.post("/delivery-apply", (req, res) => {
  const { name, email, phone, vehicle_type, vehicle_number, driving_license } = req.body;
  if (!name || !email || !phone || !vehicle_type || !vehicle_number || !driving_license) {
    return res.status(400).json({ success: false, message: "All fields are required" });
  }

  const sql = `INSERT INTO delivery_applications (name, email, phone, vehicle_type, vehicle_number, driving_license, status) VALUES (?, ?, ?, ?, ?, ?, 'pending')`;
  db.query(sql, [name, email, phone, vehicle_type, vehicle_number, driving_license], (err, result) => {
    if (err) {
      if (err.code === 'ER_DUP_ENTRY') return res.status(400).json({ success: false, message: "Email already used for application" });
      logger.error("API Error: %O", err);
      return res.status(500).json({ success: false, message: "Database error" });
    }
    res.json({ success: true, message: "Application submitted successfully" });
  });
});

// ============================
// ✅ GET DELIVERY APPLICATIONS
// ============================
router.get("/delivery-applications", (req, res) => {
  db.query("SELECT * FROM delivery_applications ORDER BY created_at DESC", (err, results) => {
    if (err) return res.status(500).json({ success: false, message: "Database error" });
    res.json({ success: true, applications: results });
  });
});

// ============================
// ✅ APPROVE DELIVERY APPLICATION
// ============================
router.post("/approve-delivery/:id", (req, res) => {
  const appId = req.params.id;

  db.query("SELECT * FROM delivery_applications WHERE id = ?", [appId], (err, results) => {
    if (err || results.length === 0) return res.status(404).json({ success: false, message: "Application not found" });
    const app = results[0];

    if (app.status !== 'pending') return res.status(400).json({ success: false, message: "Application already processed" });

    const defaultPassword = "Password@123";
    const hashedPassword = bcrypt.hashSync(defaultPassword, 10);

    const insertUser = "INSERT INTO users (name, email, phone, password, role, is_verified) VALUES (?, ?, ?, ?, 'rider', 1)";
    db.query(insertUser, [app.name, app.email, app.phone, hashedPassword], (uErr) => {
      if (uErr) {
        if (uErr.code === 'ER_DUP_ENTRY') {
           // User already exists, update role
           db.query("UPDATE users SET role = 'rider' WHERE email = ?", [app.email], (updateErr) => {
              if (updateErr) return res.status(500).json({ success: false, message: "Database error" });
              db.query("UPDATE delivery_applications SET status = 'approved' WHERE id = ?", [appId]);
              return res.json({ success: true, message: "Application approved and existing user updated to rider." });
           });
        } else {
           return res.status(500).json({ success: false, message: "Database error creating user" });
        }
      } else {
        db.query("UPDATE delivery_applications SET status = 'approved' WHERE id = ?", [appId], (updErr) => {
          if (updErr) return res.status(500).json({ success: false, message: "Database error updating application" });
          res.json({ success: true, message: "Application approved and new rider account created. Default password: Password@123" });
        });
      }
    });
  });
});


// ============================
// ✅ VENDOR FINANCIALS
// ============================
router.get("/vendor-financials/:vendor_id", (req, res) => {
  // Aggregate sales for the vendor (from orders and subscriptions)
  // For simplicity, we just fetch them all and let the client aggregate
  const orderSql = "SELECT total_price, created_at FROM orders WHERE vendor_id = ? AND status != 'cancelled'";
  const subSql = "SELECT price as total_price, created_at FROM subscriptions WHERE vendor_id = ? AND status != 'cancelled'";
  
  db.query(orderSql, [req.params.vendor_id], (err1, orders) => {
    if (err1) return res.status(500).json({ success: false, message: "Orders DB err" });
    db.query(subSql, [req.params.vendor_id], (err2, subs) => {
      if (err2) return res.status(500).json({ success: false, message: "Subs DB err" });
      res.json({ success: true, financials: [...orders, ...subs] });
    });
  });
});

// ============================
// ✅ VENDOR FINANCIALS DETAILS (MONTHLY)
// ============================
router.get("/vendor-financials-details/:vendor_id", (req, res) => {
  const vendorId = req.params.vendor_id;
  const currentMonth = new Date().getMonth() + 1; // 1-12
  const currentYear = new Date().getFullYear();

  // Fetch Orders for this month
  const orderSql = `
    SELECT o.id, o.quantity, o.total_price, o.created_at, u.id as user_id, u.name as user_name
    FROM orders o
    JOIN users u ON o.user_id = u.id
    WHERE o.vendor_id = ? AND o.status != 'cancelled' 
      AND MONTH(o.created_at) = ? AND YEAR(o.created_at) = ?
  `;
  
  // Fetch Subscriptions for this month
  const subSql = `
    SELECT s.id, s.price as total_price, s.created_at, s.plan_type, s.plan_duration, u.id as user_id, u.name as user_name
    FROM subscriptions s
    JOIN users u ON s.user_id = u.id
    WHERE s.vendor_id = ? AND s.status != 'cancelled'
      AND MONTH(s.created_at) = ? AND YEAR(s.created_at) = ?
  `;

  db.query(orderSql, [vendorId, currentMonth, currentYear], (err1, orders) => {
    if (err1) return res.status(500).json({ success: false, message: "Orders DB err" });
    
    db.query(subSql, [vendorId, currentMonth, currentYear], (err2, subs) => {
      if (err2) return res.status(500).json({ success: false, message: "Subs DB err" });

      res.json({ 
        success: true, 
        orders: orders || [], 
        subscriptions: subs || [] 
      });
    });
  });
});

// ============================
// ✅ PLACE ORDER
// ============================
router.post("/order", auth, (req, res) => {
  const { vendor_id, meal_type, quantity, total_price, delivery_lat, delivery_lng, delivery_address } = req.body;
  const userId = req.user.id;
  const trackingId = "ST-" + Math.random().toString(36).substr(2, 9).toUpperCase();

  const sql = `
    INSERT INTO orders (user_id, vendor_id, meal_type, quantity, total_price, status, tracking_id, delivery_lat, delivery_lng, delivery_address)
    VALUES (?, ?, ?, ?, ?, 'placed', ?, ?, ?, ?)
  `;

  db.query(sql, [userId, vendor_id || null, meal_type, quantity, total_price, trackingId, delivery_lat || null, delivery_lng || null, delivery_address || null], (err, result) => {
    if (err) {
      logger.error("API Error: %O", err);
      return res.status(500).json({ success: false, message: "Database error" });
    }

    db.query("INSERT INTO notifications (user_id, message) VALUES (?, ?)", 
      [userId, `New order placed! Tracking ID: ${trackingId}`]);

    res.json({ success: true, trackingId, message: "Order placed successfully!" });
  });
});

// ============================
// ✅ GET ORDERS (WITH SEARCH)
// ============================
router.get("/orders", auth, (req, res) => {
  const userId = req.user.id;
  const search = req.query.search || "";

  let sql = "SELECT * FROM orders WHERE user_id = ?";
  let params = [userId];

  if (search) {
    sql += " AND (tracking_id LIKE ? OR meal_type LIKE ?)";
    params.push(`%${search}%`, `%${search}%`);
  }

  sql += " ORDER BY created_at DESC";

  db.query(sql, params, (err, result) => {
    if (err) return res.status(500).json({ success: false, message: "Database error" });
    res.json({ success: true, orders: result });
  });
});

// ============================
// ✅ GET NOTIFICATIONS
// ============================
router.get("/notifications", auth, (req, res) => {
  const userId = req.user.id;

  db.query("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 20", [userId], (err, result) => {
    if (err) return res.status(500).json({ success: false, message: "Database error" });
    res.json({ success: true, notifications: result });
  });
});

router.post("/mark-notifications-read", auth, (req, res) => {
  const userId = req.user.id;
  db.query("UPDATE notifications SET is_read = 1 WHERE user_id = ?", [userId], (err) => {
    if (err) return res.status(500).json({ success: false });
    res.json({ success: true });
  });
});

// ============================
// ✅ TRACK ORDER
// ============================
router.get("/track/:id", auth, (req, res) => {
  const trackingId = req.params.id;

  db.query("SELECT * FROM orders WHERE tracking_id = ?", [trackingId], (err, result) => {
    if (err || result.length === 0) return res.status(404).json({ success: false, message: "Order not found" });
    res.json({ success: true, order: result[0] });
  });
});

// ============================
// ✅ LIVE TRACKING DATA (LEAFLET SIMULATION)
// ============================
router.get("/track/live/:id", auth, (req, res) => {
  const trackingId = req.params.id;

  const sql = `
    SELECT o.*, 
           v.lat as vendor_lat, v.lng as vendor_lng,
           r.lat as rider_lat, r.lng as rider_lng
    FROM orders o
    LEFT JOIN users v ON o.vendor_id = v.id
    LEFT JOIN users r ON o.delivery_partner_id = r.id
    WHERE o.tracking_id = ?
  `;

  db.query(sql, [trackingId], (err, result) => {
    if (err || result.length === 0) return res.status(404).json({ success: false, message: "Order not found" });
    
    const order = result[0];

    // Real DB Locations (fallback to defaults if not set)
    const customerLoc = { lat: parseFloat(order.delivery_lat) || 28.6139, lng: parseFloat(order.delivery_lng) || 77.2090 };
    const vendorLoc = { lat: parseFloat(order.vendor_lat) || 28.6289, lng: parseFloat(order.vendor_lng) || 77.2065 };
    
    let riderLoc;
    let distanceRemaining = 2.5;
    let eta = 15;

    // If Rider is assigned and has a location, use it! Otherwise, simulate.
    if (order.delivery_partner_id && order.rider_lat) {
      riderLoc = { lat: parseFloat(order.rider_lat), lng: parseFloat(order.rider_lng) };
      // Simple rough estimate
      distanceRemaining = Math.abs(customerLoc.lat - riderLoc.lat) * 111 + Math.abs(customerLoc.lng - riderLoc.lng) * 111;
      eta = Math.ceil(distanceRemaining * 3); // ~3 mins per km
    } else {
      // Simulation for orders without a live rider
      const seconds = new Date().getSeconds();
      const progress = (seconds % 30) / 30; // loops every 30s
      
      riderLoc = {
        lat: vendorLoc.lat + (customerLoc.lat - vendorLoc.lat) * progress,
        lng: vendorLoc.lng + (customerLoc.lng - vendorLoc.lng) * progress
      };
      distanceRemaining = (1 - progress) * 2.5;
      eta = Math.ceil((1 - progress) * 15);
    }

    res.json({
      success: true,
      trackingData: {
        tracking_id: order.tracking_id,
        meal_type: order.meal_type,
        status: order.status,
        location: {
          customer: customerLoc,
          vendor: vendorLoc,
          rider: riderLoc
        },
        distance: distanceRemaining.toFixed(1),
        eta: eta
      }
    });
  });
});

// ============================
// ✅ UPDATE PROFILE
// ============================
router.post("/update-profile", auth, (req, res) => {
  const { name, phone, email } = req.body;
  const userId = req.user.id;

  const sql = "UPDATE users SET name = ?, phone = ?, email = ? WHERE id = ?";
  db.query(sql, [name, phone, email, userId], (err, result) => {
    if (err) return res.status(500).json({ success: false, message: "Database error" });
    res.json({ success: true, message: "Profile updated successfully!" });
  });
});
// ============================
// ✅ SUBMIT VENDOR RATING
// ============================
router.post("/vendor-rating", auth, (req, res) => {
  const { vendor_id, rating, feedback } = req.body;
  const userId = req.user.id;

  if (!vendor_id || !rating) {
    return res.status(400).json({ success: false, message: "Missing required fields" });
  }

  const sql = "INSERT INTO vendor_ratings (vendor_id, user_id, rating, feedback) VALUES (?, ?, ?, ?)";
  db.query(sql, [vendor_id, userId, rating, feedback || null], (err, result) => {
    if (err) {
      logger.error("API Error (insert rating): %O", err);
      return res.status(500).json({ success: false, message: "Database error" });
    }
    res.json({ success: true, message: "Rating submitted successfully!" });
  });
});

// ============================
// ✅ GET VENDOR RATINGS
// ============================
router.get("/vendor-ratings/:vendor_id", (req, res) => {
  const vendorId = req.params.vendor_id;
  const sql = `
    SELECT vr.id, vr.rating, vr.feedback, vr.created_at, u.name as user_name 
    FROM vendor_ratings vr
    JOIN users u ON vr.user_id = u.id
    WHERE vr.vendor_id = ?
    ORDER BY vr.created_at DESC
    LIMIT 5
  `;
  db.query(sql, [vendorId], (err, results) => {
    if (err) {
      logger.error("API Error (get ratings): %O", err);
      return res.status(500).json({ success: false, message: "Database error" });
    }
    res.json({ success: true, ratings: results });
  });
});

router.delete("/vendor-rating/:id", auth, (req, res) => {
  const ratingId = req.params.id;
  const vendorId = req.user.id;
  db.query("DELETE FROM vendor_ratings WHERE id = ? AND vendor_id = ?", [ratingId, vendorId], (err) => {
    if (err) return res.status(500).json({ success: false });
    res.json({ success: true });
  });
});

// ============================
// ✅ VENDOR FINANCIAL REPORT
// ============================
router.get("/vendor-report", auth, async (req, res) => {
  const vendorId = req.query.vendor_id;
  const format = req.query.format || 'pdf'; // pdf, excel, word
  const timeframe = req.query.timeframe || 'today'; // today, last_week, last_month

  let dateFilter = "";
  if (timeframe === "today") {
    dateFilter = "DATE(created_at) = CURDATE()";
  } else if (timeframe === "last_week") {
    dateFilter = "created_at >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)";
  } else if (timeframe === "last_month") {
    dateFilter = "created_at >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)";
  } else {
    dateFilter = "1=1"; // fallback
  }

  const orderSql = `
    SELECT u.name as user_name, 'Direct Order' as type, o.created_at as date, o.quantity as qty, o.total_price as amount
    FROM orders o JOIN users u ON o.user_id = u.id
    WHERE o.vendor_id = ? AND o.status != 'cancelled' AND ${dateFilter.replace(/created_at/g, 'o.created_at')}
  `;
  const subSql = `
    SELECT u.name as user_name, CONCAT(s.plan_type, ' Subscription') as type, s.created_at as date, '-' as qty, s.price as amount
    FROM subscriptions s JOIN users u ON s.user_id = u.id
    WHERE s.vendor_id = ? AND s.status != 'cancelled' AND ${dateFilter.replace(/created_at/g, 's.created_at')}
  `;

  db.query(orderSql, [vendorId], (err1, orders) => {
    if (err1) return res.status(500).json({ success: false, message: "DB Error" });
    db.query(subSql, [vendorId], async (err2, subs) => {
      if (err2) return res.status(500).json({ success: false, message: "DB Error" });

      const allTrx = [...orders, ...subs];
      allTrx.sort((a,b) => new Date(b.date) - new Date(a.date));

      let totalAmount = 0;
      allTrx.forEach(t => totalAmount += Number(t.amount));

      const title = `Financial Report - ${timeframe.toUpperCase()}`;

      if (format === 'excel') {
        const ExcelJS = require('exceljs');
        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet('Transactions');
        
        sheet.columns = [
          { header: 'Date', key: 'date', width: 25 },
          { header: 'User', key: 'user', width: 25 },
          { header: 'Type', key: 'type', width: 30 },
          { header: 'Quantity', key: 'qty', width: 10 },
          { header: 'Amount (Rs)', key: 'amount', width: 15 }
        ];

        allTrx.forEach(t => {
          sheet.addRow({
            date: new Date(t.date).toLocaleString(),
            user: t.user_name,
            type: t.type,
            qty: t.qty,
            amount: t.amount
          });
        });
        
        sheet.addRow({ date: 'TOTAL', amount: totalAmount });

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', 'attachment; filename="report.xlsx"');
        await workbook.xlsx.write(res);
        res.end();

      } else if (format === 'pdf') {
        const PDFDocument = require('pdfkit');
        const doc = new PDFDocument({ margin: 30 });
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'attachment; filename="report.pdf"');
        doc.pipe(res);

        doc.fontSize(20).text(title, { align: 'center' });
        doc.moveDown();
        doc.fontSize(14).text(`Total Revenue: Rs ${totalAmount}`, { align: 'center' });
        doc.moveDown(2);

        const tableTop = doc.y;
        let cY = tableTop;
        
        doc.fontSize(10);
        
        const drawRow = (y, d, u, t, q, a, isHeader=false) => {
            if(isHeader) doc.font('Helvetica-Bold'); else doc.font('Helvetica');
            doc.text(d, 35, y);
            doc.text(u, 180, y);
            doc.text(t, 280, y);
            doc.text(q, 430, y);
            doc.text(a, 480, y);
            doc.moveTo(30, y + 15).lineTo(560, y + 15).stroke();
        };

        drawRow(cY, 'Date', 'User', 'Type', 'Qty', 'Amount', true);
        cY += 20;

        allTrx.forEach(t => {
            if (cY > 700) { doc.addPage(); cY = 50; }
            drawRow(cY, new Date(t.date).toLocaleDateString(), t.user_name, t.type, t.qty, t.amount);
            cY += 20;
        });

        doc.end();

      } else if (format === 'word') {
        const docx = require('docx');
        const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, BorderStyle } = docx;

        const tableRows = [];
        tableRows.push(new TableRow({
          children: [
            new TableCell({ children: [new Paragraph({text: "Date", bold: true})], width: { size: 20, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [new Paragraph({text: "User", bold: true})], width: { size: 25, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [new Paragraph({text: "Type", bold: true})], width: { size: 30, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [new Paragraph({text: "Quantity", bold: true})], width: { size: 10, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [new Paragraph({text: "Amount", bold: true})], width: { size: 15, type: WidthType.PERCENTAGE } }),
          ]
        }));

        allTrx.forEach(t => {
          tableRows.push(new TableRow({
            children: [
              new TableCell({ children: [new Paragraph(new Date(t.date).toLocaleDateString())] }),
              new TableCell({ children: [new Paragraph(t.user_name)] }),
              new TableCell({ children: [new Paragraph(t.type)] }),
              new TableCell({ children: [new Paragraph(String(t.qty))] }),
              new TableCell({ children: [new Paragraph(String(t.amount))] }),
            ]
          }));
        });

        const doc = new Document({
            sections: [{
                properties: {},
                children: [
                    new Paragraph({ children: [new TextRun({ text: title, bold: true, size: 32 })] }),
                    new Paragraph({ children: [new TextRun({ text: `Total Revenue: Rs ${totalAmount}`, size: 24 })] }),
                    new Paragraph(""),
                    new Table({
                        rows: tableRows,
                        width: { size: 100, type: WidthType.PERCENTAGE },
                        borders: {
                            top: { style: BorderStyle.SINGLE, size: 1 },
                            bottom: { style: BorderStyle.SINGLE, size: 1 },
                            left: { style: BorderStyle.SINGLE, size: 1 },
                            right: { style: BorderStyle.SINGLE, size: 1 },
                            insideHorizontal: { style: BorderStyle.SINGLE, size: 1 },
                            insideVertical: { style: BorderStyle.SINGLE, size: 1 }
                        }
                    })
                ]
            }]
        });

        Packer.toBase64String(doc).then((b64string) => {
            const buffer = Buffer.from(b64string, 'base64');
            res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
            res.setHeader('Content-Disposition', 'attachment; filename="report.docx"');
            res.send(buffer);
        }).catch(e => res.status(500).json({success: false}));
      }
    });
  });
});
// ============================
// ✅ USER ADDRESSES
// ============================
router.get("/user-addresses", auth, (req, res) => {
  const userId = req.user.id;
  db.query("SELECT * FROM user_addresses WHERE user_id = ? ORDER BY last_used DESC LIMIT 2", [userId], (err, results) => {
    if (err) return res.status(500).json({ success: false, message: "DB Error" });
    res.json({ success: true, addresses: results });
  });
});

router.post("/user-address", auth, (req, res) => {
  const userId = req.user.id;
  const { address_text, lat, lng } = req.body;
  if (!address_text || !lat || !lng) return res.status(400).json({ success: false, message: "Missing location data" });

  // First, check how many addresses exist
  db.query("SELECT id FROM user_addresses WHERE user_id = ? ORDER BY last_used ASC", [userId], (err, results) => {
    if (err) return res.status(500).json({ success: false, message: "DB Error" });
    
    if (results.length >= 2) {
      // Update the oldest one
      const oldestId = results[0].id;
      db.query("UPDATE user_addresses SET address_text=?, lat=?, lng=?, last_used=CURRENT_TIMESTAMP WHERE id=?", 
        [address_text, lat, lng, oldestId], (uErr) => {
          if (uErr) return res.status(500).json({ success: false, message: "DB Error" });
          res.json({ success: true, message: "Address saved", id: oldestId });
      });
    } else {
      // Insert new
      db.query("INSERT INTO user_addresses (user_id, address_text, lat, lng) VALUES (?, ?, ?, ?)", 
        [userId, address_text, lat, lng], (iErr, result) => {
          if (iErr) return res.status(500).json({ success: false, message: "DB Error" });
          res.json({ success: true, message: "Address saved", id: result.insertId });
      });
    }
  });
});

// ============================
// ✅ UPDATE VENDOR/RIDER LOCATION
// ============================
router.post("/update-location", auth, (req, res) => {
  const userId = req.user.id;
  const { lat, lng, address } = req.body;
  
  if (!lat || !lng) return res.status(400).json({ success: false, message: "Missing coordinates" });

  db.query("UPDATE users SET lat = ?, lng = ?, address = ? WHERE id = ?", [lat, lng, address || null, userId], (err) => {
    if (err) return res.status(500).json({ success: false, message: "DB Error" });
    res.json({ success: true, message: "Location updated" });
  });
});

router.get("/user-location/:id", auth, (req, res) => {
  db.query("SELECT lat, lng, address FROM users WHERE id = ?", [req.params.id], (err, results) => {
    if (err || results.length === 0) return res.status(404).json({ success: false, message: "User not found" });
    res.json({ success: true, location: results[0] });
  });
});

// ============================
// ✅ RIDER MISSION API
// ============================
router.get("/rider/mission", auth, (req, res) => {
  const riderId = req.user.id;
  // A rider has one active mission if order status is 'out for delivery'
  const sql = `
    SELECT o.*, v.lat as vendor_lat, v.lng as vendor_lng
    FROM orders o
    LEFT JOIN users v ON o.vendor_id = v.id
    WHERE o.delivery_partner_id = ? AND o.status = 'out for delivery'
    ORDER BY o.created_at DESC LIMIT 1
  `;
  db.query(sql, [riderId], (err, results) => {
    if (err) return res.status(500).json({ success: false });
    if (results.length > 0) {
      res.json({ success: true, order: results[0] });
    } else {
      res.json({ success: true, order: null });
    }
  });
});

router.post("/rider/mark-delivered", auth, (req, res) => {
  const riderId = req.user.id;
  const { order_id } = req.body;
  db.query("UPDATE orders SET status = 'delivered' WHERE id = ? AND delivery_partner_id = ?", [order_id, riderId], (err) => {
    if (err) return res.status(500).json({ success: false });
    
    // Notify customer
    db.query("SELECT user_id FROM orders WHERE id = ?", [order_id], (err2, res2) => {
      if (!err2 && res2.length > 0) {
        db.query("INSERT INTO notifications (user_id, message) VALUES (?, ?)", [res2[0].user_id, `Your order has been delivered! Enjoy your meal.`]);
      }
    });

    res.json({ success: true });
  });
});

// ============================
// ✅ CHANGE PASSWORD
// ============================
router.post("/change-password", auth, async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ success: false, message: "All fields are required" });
  }

  try {
    db.query("SELECT password FROM users WHERE id = ?", [req.user.id], async (err, results) => {
      if (err || results.length === 0) return res.status(500).json({ success: false, message: "User not found" });
      
      const user = results[0];
      const isMatch = await bcrypt.compare(currentPassword, user.password);
      if (!isMatch) {
        return res.status(400).json({ success: false, message: "Incorrect current password" });
      }

      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(newPassword, salt);

      db.query("UPDATE users SET password = ? WHERE id = ?", [hashedPassword, req.user.id], (updateErr) => {
        if (updateErr) return res.status(500).json({ success: false, message: "Database error" });
        res.json({ success: true, message: "Password updated successfully" });
      });
    });
  } catch (error) {
    logger.error("Change Password Error: %O", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

module.exports = router;
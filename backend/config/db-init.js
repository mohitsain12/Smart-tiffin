const db = require("./db");
const logger = require("../utils/logger");

const createTables = () => {
  const tables = [
    `CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      email VARCHAR(255) UNIQUE NOT NULL,
      phone VARCHAR(20) NOT NULL,
      password VARCHAR(255) DEFAULT NULL,
      role ENUM('user', 'vendor', 'admin', 'rider') DEFAULT 'user',
      is_verified BOOLEAN DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=INNODB;`,

    `CREATE TABLE IF NOT EXISTS subscriptions (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      plan_type VARCHAR(50) NOT NULL,
      plan_duration VARCHAR(50) NOT NULL,
      price DECIMAL(10, 2) NOT NULL,
      status ENUM('active', 'expired', 'cancelled') DEFAULT 'active',
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=INNODB;`,

    `CREATE TABLE IF NOT EXISTS orders (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      meal_type VARCHAR(50) NOT NULL,
      quantity INT DEFAULT 1,
      total_price DECIMAL(10, 2) NOT NULL,
      status ENUM('placed', 'preparing', 'out for delivery', 'delivered', 'cancelled') DEFAULT 'placed',
      tracking_id VARCHAR(50) UNIQUE NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=INNODB;`,

    `CREATE TABLE IF NOT EXISTS notifications (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      message TEXT NOT NULL,
      is_read BOOLEAN DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=INNODB;`,

    `CREATE TABLE IF NOT EXISTS invoices (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      amount DECIMAL(10, 2) NOT NULL,
      status ENUM('paid', 'unpaid', 'overdue') DEFAULT 'unpaid',
      description TEXT,
      due_date DATE NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=INNODB;`,

    `CREATE TABLE IF NOT EXISTS vendor_menus (
      id INT AUTO_INCREMENT PRIMARY KEY,
      vendor_id INT NOT NULL,
      name VARCHAR(255) NOT NULL,
      description TEXT,
      price DECIMAL(10, 2) NOT NULL,
      is_today_special BOOLEAN DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (vendor_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=INNODB;`,

    `CREATE TABLE IF NOT EXISTS vendor_plans (
      id INT AUTO_INCREMENT PRIMARY KEY,
      vendor_id INT NOT NULL,
      plan_type VARCHAR(50) NOT NULL,
      plan_duration VARCHAR(50) NOT NULL,
      price DECIMAL(10, 2) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (vendor_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=INNODB;`,

    `CREATE TABLE IF NOT EXISTS vendor_ratings (
      id INT AUTO_INCREMENT PRIMARY KEY,
      vendor_id INT NOT NULL,
      user_id INT NOT NULL,
      rating INT NOT NULL CHECK (rating >= 1 AND rating <= 5),
      feedback TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (vendor_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=INNODB;`,

    `CREATE TABLE IF NOT EXISTS delivery_applications (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      email VARCHAR(255) UNIQUE NOT NULL,
      phone VARCHAR(20) NOT NULL,
      vehicle_type VARCHAR(50) NOT NULL,
      vehicle_number VARCHAR(50) NOT NULL,
      driving_license VARCHAR(100) NOT NULL,
      status ENUM('pending', 'approved', 'rejected') DEFAULT 'pending',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=INNODB;`
  ];

  tables.forEach((sql) => {
    db.query(sql, (err) => {
      if (err) {
        logger.error("Error creating table: %s", err.message);
      }
    });
  });

  // Update existing roles to 'user'
  const updateRoles = "UPDATE users SET role = 'user' WHERE role IN ('student', 'employee');";
  db.query(updateRoles, (err) => {
    if (err) logger.error("Update roles: %s", err.message);
  });

  // Modify ENUM in existing table
  const alterRoleEnum = "ALTER TABLE users MODIFY COLUMN role ENUM('user', 'vendor', 'admin', 'rider') DEFAULT 'user';";
  db.query(alterRoleEnum, (err) => {
    if (err) logger.error("Alter role enum: %s", err.message);
  });

  const alterOrderStatusEnum = "ALTER TABLE orders MODIFY COLUMN status ENUM('placed', 'preparing', 'assigned', 'accepted', 'picked up', 'out for delivery', 'delivered', 'cancelled') DEFAULT 'placed';";
  db.query(alterOrderStatusEnum, (err) => {
    if (err) logger.error("Alter order status enum: %s", err.message);
  });

  // Adding vendor_id to subscriptions and orders safely
  const alterSubscriptions = "ALTER TABLE subscriptions ADD COLUMN vendor_id INT DEFAULT NULL;";
  db.query(alterSubscriptions, (err) => {
    if (err && err.code !== 'ER_DUP_FIELDNAME') logger.error("Alter subscriptions: %s", err.message);
  });
  
  const alterOrders = "ALTER TABLE orders ADD COLUMN vendor_id INT DEFAULT NULL;";
  db.query(alterOrders, (err) => {
    if (err && err.code !== 'ER_DUP_FIELDNAME') logger.error("Alter orders: %s", err.message);
  });

  const alterOrdersDelivery = "ALTER TABLE orders ADD COLUMN delivery_partner_id INT DEFAULT NULL;";
  db.query(alterOrdersDelivery, (err) => {
    if (err && err.code !== 'ER_DUP_FIELDNAME') logger.error("Alter orders delivery_partner_id: %s", err.message);
  });

  // Location tracking additions
  const createUserAddresses = `CREATE TABLE IF NOT EXISTS user_addresses (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    address_text VARCHAR(255) NOT NULL,
    lat DECIMAL(10,8) NOT NULL,
    lng DECIMAL(11,8) NOT NULL,
    last_used TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=INNODB;`;
  db.query(createUserAddresses, (err) => { if(err) logger.error("Create user_addresses: %s", err.message); });

  // Split into individual ALTER statements so each column is handled independently
  // (MySQL fails entire multi-column ALTER if any one column already exists)
  const userColAlters = [
    "ALTER TABLE users ADD COLUMN lat DECIMAL(10,8) DEFAULT NULL;",
    "ALTER TABLE users ADD COLUMN lng DECIMAL(11,8) DEFAULT NULL;",
    "ALTER TABLE users ADD COLUMN address VARCHAR(255) DEFAULT NULL;",
    "ALTER TABLE users ADD COLUMN image_url VARCHAR(500) DEFAULT NULL;"
  ];
  userColAlters.forEach(sql => {
    db.query(sql, err => { if (err && err.code !== 'ER_DUP_FIELDNAME') logger.error("Alter users col: %s", err.message); });
  });

  const alterOrdersLoc = "ALTER TABLE orders ADD COLUMN delivery_lat DECIMAL(10,8) DEFAULT NULL, ADD COLUMN delivery_lng DECIMAL(11,8) DEFAULT NULL, ADD COLUMN delivery_address VARCHAR(255) DEFAULT NULL;";
  db.query(alterOrdersLoc, (err) => { if (err && err.code !== 'ER_DUP_FIELDNAME') logger.error("Alter orders loc: %s", err.message); });

  // Add razorpay_payment_id columns for payment tracking
  const alterOrdersPayment = "ALTER TABLE orders ADD COLUMN razorpay_payment_id VARCHAR(100) DEFAULT NULL;";
  db.query(alterOrdersPayment, (err) => {
    if (err && err.code !== 'ER_DUP_FIELDNAME') logger.error("Alter orders razorpay: %s", err.message);
  });

  const alterSubsPayment = "ALTER TABLE subscriptions ADD COLUMN razorpay_payment_id VARCHAR(100) DEFAULT NULL;";
  db.query(alterSubsPayment, (err) => {
    if (err && err.code !== 'ER_DUP_FIELDNAME') logger.error("Alter subs razorpay: %s", err.message);
  });

  const alterInvoicesPayment = "ALTER TABLE invoices ADD COLUMN razorpay_payment_id VARCHAR(100) DEFAULT NULL;";
  db.query(alterInvoicesPayment, (err) => {
    if (err && err.code !== 'ER_DUP_FIELDNAME') logger.error("Alter invoices razorpay: %s", err.message);
  });

  // Add vendor_approved column — admin controls whether a vendor can access user data
  const alterVendorApproved = "ALTER TABLE users ADD COLUMN vendor_approved BOOLEAN DEFAULT 0;";
  db.query(alterVendorApproved, (err) => {
    if (err && err.code !== 'ER_DUP_FIELDNAME') logger.error("Alter users vendor_approved: %s", err.message);
  });

  // Add rider password-setup token columns
  // rider_setup_token: secure random hex token emailed to the rider after admin approval
  // rider_setup_token_expires: UTC timestamp — token is invalid after this point
  const alterRiderToken = "ALTER TABLE users ADD COLUMN rider_setup_token VARCHAR(128) DEFAULT NULL;";
  db.query(alterRiderToken, (err) => {
    if (err && err.code !== 'ER_DUP_FIELDNAME') logger.error("Alter users rider_setup_token: %s", err.message);
  });

  const alterRiderTokenExpires = "ALTER TABLE users ADD COLUMN rider_setup_token_expires DATETIME DEFAULT NULL;";
  db.query(alterRiderTokenExpires, (err) => {
    if (err && err.code !== 'ER_DUP_FIELDNAME') logger.error("Alter users rider_setup_token_expires: %s", err.message);
  });

  // Add rider duty status column (1 = on duty, 0 = off duty)
  const alterIsDuty = "ALTER TABLE users ADD COLUMN is_duty BOOLEAN DEFAULT 1;";
  db.query(alterIsDuty, (err) => {
    if (err && err.code !== 'ER_DUP_FIELDNAME') logger.error("Alter users is_duty: %s", err.message);
  });

  // Allow NULL passwords — riders are created without a password until they set one via email link.
  // MODIFY COLUMN is idempotent: running it multiple times on an already-nullable column is safe.
  const alterPasswordNullable = "ALTER TABLE users MODIFY COLUMN password VARCHAR(255) DEFAULT NULL;";
  db.query(alterPasswordNullable, (err) => {
    if (err) logger.error("Alter users password nullable: %s", err.message);
    else logger.info("users.password column is nullable (rider-onboarding support active).");
  });

  // Seed admin user if not exists
  db.query("SELECT id FROM users WHERE email = 'admin@smarttiffin.com'", (err, adminRes) => {
    if (!err && adminRes.length === 0) {
      const bcryptAdmin = require("bcryptjs");
      const adminHash = bcryptAdmin.hashSync("Password@123", 10);
      db.query("INSERT INTO users (name, email, phone, password, role, is_verified) VALUES ('Platform Admin', 'admin@smarttiffin.com', '9000000000', ?, 'admin', 1)", [adminHash], (aErr) => {
        if (aErr) logger.error("Seed admin user: %s", aErr.message);
        else logger.info("Default admin user seeded: admin@smarttiffin.com / Password@123");
      });
    }
  });

  // Add dummy user if not exists
  db.query("SELECT id FROM users WHERE email = 'test@example.com'", (err, result) => {
    if (!err && result.length === 0) {
      const bcrypt = require("bcryptjs");
      const hashedPassword = bcrypt.hashSync("Password@123", 10);
      
      // Add Mock Vendor
      db.query("INSERT INTO users (name, email, phone, password, role, is_verified) VALUES ('Healthy Bites Vendor', 'vendor@example.com', '9876543211', ?, 'vendor', 1)", [hashedPassword], (vErr, vRes) => {
        if (!vErr) {
          const vendorId = vRes.insertId;
          
          db.query("INSERT INTO vendor_menus (vendor_id, name, description, price, is_today_special) VALUES (?, 'Homestyle Deluxe Thali', 'Roti, Dal, Sabzi, Rice, Dessert', 150, 1)", [vendorId]);
          db.query("INSERT INTO vendor_menus (vendor_id, name, description, price, is_today_special) VALUES (?, 'Basic Student Tiffin', 'Roti, Dal, Sabzi', 90, 1)", [vendorId]);

          db.query("INSERT INTO vendor_plans (vendor_id, plan_type, plan_duration, price) VALUES (?, 'Student', 'weekly', 700)", [vendorId]);
          db.query("INSERT INTO vendor_plans (vendor_id, plan_type, plan_duration, price) VALUES (?, 'Student', 'monthly', 2500)", [vendorId]);

          db.query("INSERT INTO users (name, email, phone, password, role, is_verified, lat, lng, address) VALUES ('Alex FastRider', 'rider@example.com', '9876543212', ?, 'rider', 1, 28.6139, 77.2090, 'Delhi, India')", [hashedPassword]);

          db.query("INSERT INTO users (name, email, phone, password, role, is_verified) VALUES ('Test User', 'test@example.com', '9876543210', ?, 'user', 1)", [hashedPassword], (err, res) => {
            if (!err) {
              const userId = res.insertId;
              db.query("INSERT INTO subscriptions (user_id, vendor_id, plan_type, plan_duration, price, status, start_date, end_date) VALUES (?, ?, 'Student', 'monthly', 2500, 'active', NOW(), DATE_ADD(NOW(), INTERVAL 1 MONTH))", [userId, vendorId]);
              db.query("INSERT INTO orders (user_id, vendor_id, meal_type, quantity, total_price, status, tracking_id) VALUES (?, ?, 'Homestyle Deluxe Thali', 1, 150, 'delivered', 'ST-WELCOME')", [userId, vendorId]);
              db.query("INSERT INTO notifications (user_id, message) VALUES (?, 'Welcome to Smart Tiffin! Your account is ready.')", [userId]);
            }
          });
        }
      });
    }
  });

  logger.info("Database initialized successfully.");
};

module.exports = createTables;

const db = require("../config/db");
const jwt = require("jsonwebtoken");

const authMiddleware = (req, res, next) => {
  const token = req.header("x-auth-token");

  if (!token) {
    return res.status(401).json({ success: false, message: "No token, authorization denied" });
  }

  try {
    // Verify and decode JWT token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Verify user exists in DB
    const sql = "SELECT * FROM users WHERE id = ?";
    db.query(sql, [decoded.id], (err, result) => {
      if (err || result.length === 0) {
        return res.status(401).json({ success: false, message: "User not found" });
      }
      req.user = result[0];
      next();
    });
  } catch (err) {
    return res.status(401).json({ success: false, message: "Token is invalid or expired" });
  }
};

module.exports = authMiddleware;

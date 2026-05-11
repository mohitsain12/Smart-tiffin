const mysql = require("mysql2");
const logger = require("../utils/logger");

const db = mysql.createConnection({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME
});

db.connect(err => {
  if (err) {
    logger.error("DB Connection Failed: %O", err);
  } else {
    logger.info("MySQL Connected");
    console.log("MySQL Connected");
  }
});

module.exports = db;
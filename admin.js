const express = require("express");
const router = express.Router();
const pool = require("../db");
const jwt = require("jsonwebtoken");

// JWT CONFIGURATION
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  throw new Error("JWT_SECRET is missing");
}

// AUTHENTICATION MIDDLEWARE
function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      message: "Authentication required"
    });
  }

  const token = authHeader.split(" ")[1];

  if (!token) {
    return res.status(401).json({
      message: "Token missing"
    });
  }

  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();

  } catch (error) {
    return res.status(401).json({
      message: "Invalid or expired token"
    });
  }
}

// ADMIN AUTHORIZATION
function adminOnly(req, res, next) {
  if (
    !req.user ||
    req.user.email !== "admin@gmail.com"
  ) {
    return res.status(403).json({
      message: "Access denied. Admin only."
    });
  }

  next();
}

// APPLY AUTHENTICATION TO ALL ADMIN ROUTES
router.use(authenticateToken);
router.use(adminOnly);

// DASHBOARD STATISTICS
router.get("/stats", async (req, res) => {
  try {
    const orders = await pool.query(
      "SELECT COUNT(*) AS total FROM orders"
    );

    const revenue = await pool.query(
      "SELECT COALESCE(SUM(total), 0) AS revenue FROM orders"
    );

    res.json({
      totalOrders: orders.rows[0].total,
      totalRevenue: revenue.rows[0].revenue
    });

  } catch (error) {
    console.error("Admin Stats Error:", error);

    res.status(500).json({
      message: "Unable to fetch dashboard statistics"
    });
  }
});

// ALL ORDERS
router.get("/orders", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        id,
        name,
        total,
        address
      FROM orders
      ORDER BY id DESC
    `);

    res.json(result.rows);

  } catch (error) {
    console.error("Admin Orders Error:", error);

    res.status(500).json({
      message: "Unable to fetch orders"
    });
  }
});

// PAYMENT INFORMATION
router.get("/payments", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        payment_id,
        order_id,
        amount_paid,
        payment_method
      FROM payment
      ORDER BY payment_id DESC
    `);

    res.json(result.rows);

  } catch (error) {
    console.error("Admin Payments Error:", error);

    res.status(500).json({
      message: "Unable to fetch payment information"
    });
  }
});

module.exports = router;
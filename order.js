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

// APPLY AUTHENTICATION TO ALL ORDER ROUTES
router.use(authenticateToken);

// CUSTOMER ORDER HISTORY
router.get("/history", async (req, res) => {
  try {
    const userId = req.user.id;

    // Pagination
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 10);

    if (
      !Number.isInteger(page) ||
      page < 1 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 50
    ) {
      return res.status(400).json({
        message: "Invalid pagination parameters"
      });
    }

    const offset = (page - 1) * limit;

    // Fetch only the logged-in user's orders
    const result = await pool.query(
      `SELECT id, total, created_at
       FROM orders
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    );

    // Count customer's total orders
    const countResult = await pool.query(
      `SELECT COUNT(*) AS total
       FROM orders
       WHERE user_id = $1`,
      [userId]
    );

    res.json({
      orders: result.rows,
      pagination: {
        page,
        limit,
        totalOrders: Number(countResult.rows[0].total)
      }
    });

  } catch (error) {
    console.error("Order History Error:", error);

    res.status(500).json({
      message: "Unable to fetch order history"
    });
  }
});

module.exports = router;
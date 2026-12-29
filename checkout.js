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

  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (error) {
    return res.status(401).json({
      message: "Invalid or expired token"
    });
  }
}

// CHECKOUT
router.post("/", authenticateToken, async (req, res) => {
  const { name, address, payment_method } = req.body;

  // Validate customer name
  if (
    typeof name !== "string" ||
    name.trim().length < 2 ||
    name.trim().length > 100
  ) {
    return res.status(400).json({
      message: "Enter a valid customer name"
    });
  }

  // Validate address
  if (
    typeof address !== "string" ||
    address.trim().length < 5 ||
    address.trim().length > 500
  ) {
    return res.status(400).json({
      message: "Enter a valid delivery address"
    });
  }

  // Validate payment method
  const allowedMethods = ["COD", "UPI", "Card"];

  if (
    typeof payment_method !== "string" ||
    !allowedMethods.includes(payment_method)
  ) {
    return res.status(400).json({
      message: "Invalid payment method"
    });
  }

  let client;

  try {
    client = await pool.connect();

    const userId = req.user.id;

    await client.query("BEGIN");

    // Retrieve and lock cart items
    const cartItems = await client.query(
      `SELECT
        cart.product_id,
        cart.quantity,
        products.price
       FROM cart
       JOIN products
       ON cart.product_id = products.id
       WHERE cart.user_id = $1
       FOR UPDATE OF cart`,
      [userId]
    );

    if (cartItems.rows.length === 0) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        message: "Your cart is empty"
      });
    }

    // Validate quantities and calculate total
    let total = 0;

    for (const item of cartItems.rows) {
      const quantity = Number(item.quantity);
      const price = Number(item.price);

      if (
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 10 ||
        !Number.isFinite(price) ||
        price <= 0
      ) {
        throw new Error("Invalid cart item or product price");
      }

      total += price * quantity;
    }

    total = Number(total.toFixed(2));

    // Create order
    const orderResult = await client.query(
      `INSERT INTO orders (user_id, name, address, total)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [
        userId,
        name.trim(),
        address.trim(),
        total
      ]
    );

    const orderId = orderResult.rows[0].id;

    // Create order items
    for (const item of cartItems.rows) {
      await client.query(
        `INSERT INTO order_items
         (order_id, product_id, quantity, price)
         VALUES ($1, $2, $3, $4)`,
        [
          orderId,
          item.product_id,
          item.quantity,
          item.price
        ]
      );
    }

    // Record payment method
    // This is a demo record, not gateway verification.
    await client.query(
      `INSERT INTO payment
       (order_id, amount_paid, payment_method)
       VALUES ($1, $2, $3)`,
      [
        orderId,
        total,
        payment_method
      ]
    );

    // Clear customer's cart
    await client.query(
      "DELETE FROM cart WHERE user_id = $1",
      [userId]
    );

    await client.query("COMMIT");

    res.status(201).json({
      message: "Order created successfully",
      order_id: orderId,
      total: total,
      payment_status: "Demo record created"
    });

  } catch (error) {
    if (client) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error("Rollback Error:", rollbackError);
      }
    }

    console.error("Checkout Error:", error);

    res.status(500).json({
      message: "Unable to complete checkout"
    });

  } finally {
    if (client) {
      client.release();
    }
  }
});

module.exports = router;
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

// APPLY AUTHENTICATION TO ALL CART ROUTES
router.use(authenticateToken);

// ADD PRODUCT TO CART
router.post("/add", async (req, res) => {
  try {
    const productId = Number(req.body.product_id);
    const userId = req.user.id;

    if (!Number.isInteger(productId) || productId <= 0) {
      return res.status(400).json({
        message: "Invalid product ID"
      });
    }

    // Check whether product exists
    const product = await pool.query(
      "SELECT id FROM products WHERE id = $1",
      [productId]
    );

    if (product.rows.length === 0) {
      return res.status(404).json({
        message: "Product not found"
      });
    }

    // Check existing cart item
    const existing = await pool.query(
      `SELECT id, quantity
       FROM cart
       WHERE user_id = $1 AND product_id = $2`,
      [userId, productId]
    );

    if (existing.rows.length > 0) {
      const currentQuantity = Number(existing.rows[0].quantity);

      if (currentQuantity >= 10) {
        return res.status(400).json({
          message: "Maximum quantity of 10 reached"
        });
      }

      await pool.query(
        `UPDATE cart
         SET quantity = quantity + 1
         WHERE user_id = $1 AND product_id = $2`,
        [userId, productId]
      );

    } else {
      await pool.query(
        `INSERT INTO cart (user_id, product_id, quantity)
         VALUES ($1, $2, 1)`,
        [userId, productId]
      );
    }

    res.json({
      message: "Product added to cart"
    });

  } catch (error) {
    console.error("Add Cart Error:", error);

    res.status(500).json({
      message: "Unable to add product to cart"
    });
  }
});

// GET CART ITEMS
router.get("/", async (req, res) => {
  try {
    const userId = req.user.id;

    const result = await pool.query(
      `SELECT
        cart.id,
        cart.quantity,
        products.name,
        products.price,
        products.image
       FROM cart
       JOIN products
       ON cart.product_id = products.id
       WHERE cart.user_id = $1
       ORDER BY cart.id DESC`,
      [userId]
    );

    const cartItems = result.rows.map(item => ({
      ...item,
      image: item.image
        ? `http://localhost:5000/${item.image}`
        : null
    }));

    res.json(cartItems);

  } catch (error) {
    console.error("Get Cart Error:", error);

    res.status(500).json({
      message: "Unable to fetch cart"
    });
  }
});

// GET CART COUNT
router.get("/count", async (req, res) => {
  try {
    const userId = req.user.id;

    const result = await pool.query(
      `SELECT COALESCE(SUM(quantity), 0) AS total
       FROM cart
       WHERE user_id = $1`,
      [userId]
    );

    res.json({
      count: Number(result.rows[0].total)
    });

  } catch (error) {
    console.error("Cart Count Error:", error);

    res.status(500).json({
      message: "Unable to fetch cart count"
    });
  }
});

// REMOVE ITEM FROM CART
router.delete("/remove/:id", async (req, res) => {
  try {
    const cartId = Number(req.params.id);
    const userId = req.user.id;

    if (!Number.isInteger(cartId) || cartId <= 0) {
      return res.status(400).json({
        message: "Invalid cart item ID"
      });
    }

    const result = await pool.query(
      `DELETE FROM cart
       WHERE id = $1 AND user_id = $2
       RETURNING id`,
      [cartId, userId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "Cart item not found"
      });
    }

    res.json({
      message: "Item removed successfully"
    });

  } catch (error) {
    console.error("Remove Cart Error:", error);

    res.status(500).json({
      message: "Unable to remove cart item"
    });
  }
});

module.exports = router;
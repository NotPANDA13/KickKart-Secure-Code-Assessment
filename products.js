const express = require("express");
const router = express.Router();
const jwt = require("jsonwebtoken");
const multer = require("multer");
const path = require("path");
const pool = require("../db");
const fs = require("fs");

const imageDirectory = path.join(__dirname, "..", "images");

// Ensure images directory exists
if (!fs.existsSync(imageDirectory)) {
  fs.mkdirSync(imageDirectory, { recursive: true });
}

// AUTHENTICATION
function authMiddleware(req, res, next) {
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
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch (error) {
    return res.status(401).json({
      message: "Invalid or expired token"
    });
  }
}

// ADMIN AUTHORIZATION
function isAdmin(req) {
  return req.user && req.user.email === "admin@gmail.com";
}

function adminOnly(req, res, next) {
  if (!isAdmin(req)) {
    return res.status(403).json({
      message: "Access denied. Admin only."
    });
  }

  next();
}

// IMAGE UPLOAD CONFIGURATION
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, imageDirectory);
  },

  filename: (req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const safeName = `${Date.now()}-${Math.round(Math.random() * 1000000)}${extension}`;

    cb(null, safeName);
  }
});

const allowedTypes = [
  "image/jpeg",
  "image/png",
  "image/webp"
];

const upload = multer({
  storage: storage,

  limits: {
    fileSize: 5 * 1024 * 1024
  },

  fileFilter: (req, file, cb) => {
    if (!allowedTypes.includes(file.mimetype)) {
      return cb(new Error("Only JPG, PNG and WEBP images are allowed"));
    }

    cb(null, true);
  }
});

// ADD PRODUCT
router.post(
  "/admin/add",
  authMiddleware,
  adminOnly,
  upload.single("image"),
  async (req, res) => {
    try {
      const { name, price } = req.body;

      if (
        typeof name !== "string" ||
        !name.trim() ||
        name.trim().length > 150
      ) {
        return res.status(400).json({
          message: "Enter a valid product name (maximum 150 characters)"
        });
      }

      const productPrice = Number(price);

      if (!Number.isFinite(productPrice) || productPrice <= 0) {
        return res.status(400).json({
          message: "Enter a valid product price"
        });
      }

      const image = req.file
        ? "images/" + req.file.filename
        : null;

      await pool.query(
        `INSERT INTO products (name, price, image)
         VALUES ($1, $2, $3)`,
        [name.trim(), productPrice, image]
      );

      res.status(201).json({
        message: "Product added successfully"
      });

    } catch (error) {
      console.error("Add Product Error:", error);

      res.status(500).json({
        message: "Unable to add product"
      });
    }
  }
);

// GET ALL PRODUCTS
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT id, name, price, image FROM products ORDER BY id DESC"
    );

    res.json(result.rows);

  } catch (error) {
    console.error("Fetch Products Error:", error);

    res.status(500).json({
      message: "Unable to fetch products"
    });
  }
});

// UPDATE PRODUCT
router.put(
  "/admin/update/:id",
  authMiddleware,
  adminOnly,
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      const { name, price, image } = req.body;

      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
          message: "Invalid product ID"
        });
      }

      if (
        typeof name !== "string" ||
        !name.trim() ||
        name.trim().length > 150
      ) {
        return res.status(400).json({
          message: "Enter a valid product name"
        });
      }

      const productPrice = Number(price);

      if (!Number.isFinite(productPrice) || productPrice <= 0) {
        return res.status(400).json({
          message: "Enter a valid product price"
        });
      }

      const result = await pool.query(
        `UPDATE products
         SET name = $1, price = $2
         WHERE id = $3
         RETURNING id`,
        [name.trim(), productPrice, id]
      );

      if (result.rowCount === 0) {
        return res.status(404).json({
          message: "Product not found"
        });
      }

      res.json({
        message: "Product updated successfully"
      });

    } catch (error) {
      console.error("Update Product Error:", error);

      res.status(500).json({
        message: "Unable to update product"
      });
    }
  }
);

// DELETE PRODUCT - ADMIN ONLY
router.delete(
  "/:id",
  authMiddleware,
  adminOnly,
  async (req, res) => {
    const client = await pool.connect();

    try {
      const id = Number(req.params.id);

      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
          message: "Invalid product ID"
        });
      }

      await client.query("BEGIN");

      const product = await client.query(
        "SELECT id FROM products WHERE id = $1",
        [id]
      );

      if (product.rows.length === 0) {
        await client.query("ROLLBACK");

        return res.status(404).json({
          message: "Product not found"
        });
      }

      // Remove from the cart table used by this application
      await client.query(
        "DELETE FROM cart WHERE product_id = $1",
        [id]
      );

      // Preserve order_items to protect historical order records.
      // A foreign-key constraint may prevent deletion if orders reference it.

      await client.query(
        "DELETE FROM products WHERE id = $1",
        [id]
      );

      await client.query("COMMIT");

      res.json({
        message: "Product deleted successfully"
      });

    } catch (error) {
      await client.query("ROLLBACK");

      console.error("Delete Product Error:", error);

      res.status(500).json({
        message: "Unable to delete product. It may be linked to existing orders."
      });

    } finally {
      client.release();
    }
  }
);

// MULTER ERROR HANDLER
router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    return res.status(400).json({
      message: error.code === "LIMIT_FILE_SIZE"
        ? "Image must be 5 MB or smaller"
        : "Image upload failed"
    });
  }

  if (error.message === "Only JPG, PNG and WEBP images are allowed") {
    return res.status(400).json({
      message: error.message
    });
  }

  next(error);
});

module.exports = router;
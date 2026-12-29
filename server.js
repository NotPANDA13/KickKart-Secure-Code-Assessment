const express = require("express");
const cors = require("cors");
const path = require("path");

// Load environment variables from backend/.env
require("dotenv").config({
  path: path.join(__dirname, ".env")
});

const app = express();

// SERVER CONFIGURATION
const PORT = 5000;
const projectRoot = path.join(__dirname, "..");

// SECURITY HEADERS
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-XSS-Protection", "0");
  next();
});

// CORS CONFIGURATION
const allowedOrigins = [
  "http://localhost:5000",
  "http://127.0.0.1:5000"
];

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error("CORS access denied"));
  }
}));

// REQUEST BODY LIMITS
app.use(express.json({
  limit: "10kb"
}));

app.use(express.urlencoded({
  extended: true,
  limit: "10kb"
}));

// BLOCK ACCESS TO BACKEND SOURCE FILES
app.use("/backend", (req, res) => {
  res.status(404).json({
    message: "Resource not found"
  });
});

// IMAGE DIRECTORY
app.use(
  "/images",
  express.static(path.join(projectRoot, "images"), {
    dotfiles: "deny",
    index: false
  })
);

// API ROUTES
app.use("/api/auth", require("./routes/auth"));
app.use("/api/products", require("./routes/products"));
app.use("/api/cart", require("./routes/cart"));
app.use("/api/checkout", require("./routes/checkout"));
app.use("/api/admin", require("./routes/admin"));
app.use("/api/orders", require("./routes/order"));

// FRONTEND STATIC FILES
app.use(express.static(projectRoot, {
  dotfiles: "deny",
  index: false
}));

// HOMEPAGE
app.get("/", (req, res) => {
  res.sendFile(path.join(projectRoot, "index.html"));
});

// NOT FOUND HANDLER
app.use((req, res) => {
  res.status(404).json({
    message: "Requested resource not found"
  });
});

// GLOBAL ERROR HANDLER
app.use((error, req, res, next) => {
  console.error("Server Error:", error.message);

  if (res.headersSent) {
    return next(error);
  }

  res.status(500).json({
    message: "Internal server error"
  });
});

// START SERVER
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
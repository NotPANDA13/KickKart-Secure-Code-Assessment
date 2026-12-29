const { Pool } = require("pg");
const path = require("path");

require("dotenv").config({
    path: path.join(__dirname, ".env")
});

const requiredVariables = [
    "DB_USER",
    "DB_HOST",
    "DB_NAME",
    "DB_PASSWORD",
    "DB_PORT"
];

for (const variable of requiredVariables) {
    if (!process.env[variable]) {
        throw new Error(`Missing environment variable: ${variable}`);
    }
}

const pool = new Pool({
    user: process.env.DB_USER,
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    password: process.env.DB_PASSWORD,
    port: Number(process.env.DB_PORT)
});

pool.on("error", (error) => {
    console.error("Unexpected database error:", error.message);
});

module.exports = pool;

import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import pg from "pg";
import { fileURLToPath } from "node:url";

dotenv.config();

const { Pool } = pg;

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const CLIENT_URL = process.env.CLIENT_URL || "http://localhost:5173";
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "7d";
const SALT_ROUNDS = 10;

const pool = new Pool({
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT) || 5432,
});

app.use(
  cors({
    origin: CLIENT_URL,
    credentials: true,
  })
);
app.use(express.json());

function createToken(userId) {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is not configured.");
  }

  return jwt.sign({ userId }, process.env.JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN,
  });
}

function buildSafeUser(userRow) {
  return {
    userId: userRow.user_id,
    firstName: userRow.user_first_name,
    lastName: userRow.user_last_name,
    email: userRow.user_email,
    createdAt: userRow.created_at,
  };
}

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function sendServerError(res, message) {
  return res.status(500).json({
    success: false,
    error: message,
  });
}

app.get("/", (req, res) => {
  res.json({
    success: true,
    data: {
      message: "Digital Pill API is running.",
    },
  });
});

async function signupHandler(req, res) {
  const { firstName, lastName, email, password } = req.body;

  if (
    !isNonEmptyString(firstName) ||
    !isNonEmptyString(lastName) ||
    !isNonEmptyString(email) ||
    !isNonEmptyString(password)
  ) {
    return res.status(400).json({
      success: false,
      error: "First name, last name, email, and password are required.",
    });
  }

  if (String(password).length < 8) {
    return res.status(400).json({
      success: false,
      error: "Password must be at least 8 characters long.",
    });
  }

  const normalizedEmail = normalizeEmail(email);

  try {
    const existingUserResult = await pool.query(
      "SELECT user_id FROM users WHERE LOWER(user_email) = $1",
      [normalizedEmail]
    );

    if (existingUserResult.rowCount > 0) {
      return res.status(409).json({
        success: false,
        error: "An account with this email already exists.",
      });
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    const insertUserResult = await pool.query(
      `
        INSERT INTO users (
          user_first_name,
          user_last_name,
          user_email,
          user_password_hash
        )
        VALUES ($1, $2, $3, $4)
        RETURNING
          user_id,
          user_first_name,
          user_last_name,
          user_email,
          created_at
      `,
      [
        firstName.trim(),
        lastName.trim(),
        normalizedEmail,
        passwordHash,
      ]
    );

    return res.status(201).json({
      success: true,
      data: buildSafeUser(insertUserResult.rows[0]),
    });
  } catch (error) {
    console.error("Signup error:", error);
    return sendServerError(res, "Unable to create account.");
  }
}

async function loginHandler(req, res) {
  const { email, password } = req.body;

  if (!isNonEmptyString(email) || !isNonEmptyString(password)) {
    return res.status(400).json({
      success: false,
      error: "Email and password are required.",
    });
  }

  try {
    const userResult = await pool.query(
      `
        SELECT
          user_id,
          user_first_name,
          user_last_name,
          user_email,
          user_password_hash,
          created_at
        FROM users
        WHERE LOWER(user_email) = $1
      `,
      [normalizeEmail(email)]
    );

    if (userResult.rowCount === 0) {
      return res.status(401).json({
        success: false,
        error: "Invalid email or password.",
      });
    }

    const user = userResult.rows[0];
    const passwordMatches = await bcrypt.compare(
      password,
      user.user_password_hash
    );

    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        error: "Invalid email or password.",
      });
    }

    return res.json({
      success: true,
      data: {
        token: createToken(user.user_id),
        user: buildSafeUser(user),
      },
    });
  } catch (error) {
    console.error("Login error:", error);
    return sendServerError(res, "Unable to log in.");
  }
}

app.post("/api/auth/signup", signupHandler);
app.post("/api/auth/register", signupHandler);
app.post("/api/auth/login", loginHandler);

const isDirectRun =
  process.argv[1] &&
  fileURLToPath(import.meta.url) === process.argv[1];

if (isDirectRun) {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

export default app;

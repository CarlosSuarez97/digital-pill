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

function getBearerToken(req) {
  const authorizationHeader = req.headers.authorization || "";

  if (!authorizationHeader.startsWith("Bearer ")) {
    return null;
  }

  return authorizationHeader.slice(7).trim();
}

function requireAuth(req, res, next) {
  const token = getBearerToken(req);

  if (!token) {
    return res.status(401).json({
      success: false,
      error: "Authentication is required.",
    });
  }

  if (!process.env.JWT_SECRET) {
    return sendServerError(res, "Authentication is not configured.");
  }

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    return next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      error: "Invalid or expired token.",
    });
  }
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

app.get("/api/medicines", requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `
        SELECT
          medicine_id,
          medicine_name,
          medicine_dosage,
          medicine_doctor,
          medicine_start_date,
          medicine_end_date,
          medicine_notes,
          medicine_status,
          created_at,
          updated_at
        FROM medicines
        WHERE user_id = $1
        ORDER BY created_at DESC
      `,
      [req.user.userId]
    );

    return res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error("Get medicines error:", error);
    return sendServerError(res, "Unable to load medicines.");
  }
});

app.post("/api/medicines", requireAuth, async (req, res) => {
  const {
    medicineName,
    medicineDosage,
    medicineDoctor,
    medicineStartDate,
    medicineEndDate,
    medicineNotes,
    medicineStatus,
  } = req.body;

  const allowedStatuses = ["active", "paused", "completed", "archived"];

  if (
    !isNonEmptyString(medicineName) ||
    !isNonEmptyString(medicineDosage) ||
    !isNonEmptyString(medicineDoctor) ||
    !isNonEmptyString(medicineStartDate) ||
    !isNonEmptyString(medicineStatus)
  ) {
    return res.status(400).json({
      success: false,
      error:
        "Medication name, dosage, doctor, start date, and status are required.",
    });
  }

  if (medicineStatus && !allowedStatuses.includes(medicineStatus)) {
    return res.status(400).json({
      success: false,
      error: "Medication status is invalid.",
    });
  }

  if (
    medicineStartDate &&
    medicineEndDate &&
    new Date(medicineEndDate) < new Date(medicineStartDate)
  ) {
    return res.status(400).json({
      success: false,
      error: "Medication end date cannot be earlier than the start date.",
    });
  }

  try {
    const result = await pool.query(
      `
        INSERT INTO medicines (
          user_id,
          medicine_name,
          medicine_dosage,
          medicine_doctor,
          medicine_start_date,
          medicine_end_date,
          medicine_notes,
          medicine_status
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING
          medicine_id,
          medicine_name,
          medicine_dosage,
          medicine_doctor,
          medicine_start_date,
          medicine_end_date,
          medicine_notes,
          medicine_status,
          created_at,
          updated_at
      `,
      [
        req.user.userId,
        medicineName.trim(),
        medicineDosage.trim(),
        isNonEmptyString(medicineDoctor) ? medicineDoctor.trim() : null,
        medicineStartDate || null,
        medicineEndDate || null,
        isNonEmptyString(medicineNotes) ? medicineNotes.trim() : null,
        medicineStatus || "active",
      ]
    );

    return res.status(201).json({
      success: true,
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Create medicine error:", error);
    return sendServerError(res, "Unable to save medication.");
  }
});

app.patch("/api/medicines/:id", requireAuth, async (req, res) => {
  const medicineId = Number(req.params.id);
  const {
    medicineName,
    medicineDosage,
    medicineDoctor,
    medicineStartDate,
    medicineEndDate,
    medicineNotes,
    medicineStatus,
  } = req.body;

  const allowedStatuses = ["active", "paused", "completed", "archived"];

  if (!Number.isInteger(medicineId) || medicineId <= 0) {
    return res.status(400).json({
      success: false,
      error: "Medication id is invalid.",
    });
  }

  if (
    !isNonEmptyString(medicineName) ||
    !isNonEmptyString(medicineDosage) ||
    !isNonEmptyString(medicineDoctor) ||
    !isNonEmptyString(medicineStartDate) ||
    !isNonEmptyString(medicineStatus)
  ) {
    return res.status(400).json({
      success: false,
      error:
        "Medication name, dosage, doctor, start date, and status are required when editing.",
    });
  }

  if (medicineStatus && !allowedStatuses.includes(medicineStatus)) {
    return res.status(400).json({
      success: false,
      error: "Medication status is invalid.",
    });
  }

  if (
    medicineStartDate &&
    medicineEndDate &&
    new Date(medicineEndDate) < new Date(medicineStartDate)
  ) {
    return res.status(400).json({
      success: false,
      error: "Medication end date cannot be earlier than the start date.",
    });
  }

  try {
    const result = await pool.query(
      `
        UPDATE medicines
        SET
          medicine_name = $1,
          medicine_dosage = $2,
          medicine_doctor = $3,
          medicine_start_date = $4,
          medicine_end_date = $5,
          medicine_notes = $6,
          medicine_status = $7
        WHERE medicine_id = $8 AND user_id = $9
        RETURNING
          medicine_id,
          medicine_name,
          medicine_dosage,
          medicine_doctor,
          medicine_start_date,
          medicine_end_date,
          medicine_notes,
          medicine_status,
          created_at,
          updated_at
      `,
      [
        medicineName.trim(),
        medicineDosage.trim(),
        isNonEmptyString(medicineDoctor) ? medicineDoctor.trim() : null,
        medicineStartDate || null,
        medicineEndDate || null,
        isNonEmptyString(medicineNotes) ? medicineNotes.trim() : null,
        medicineStatus || "active",
        medicineId,
        req.user.userId,
      ]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        error: "Medication not found.",
      });
    }

    return res.json({
      success: true,
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Update medicine error:", error);
    return sendServerError(res, "Unable to update medication.");
  }
});

app.delete("/api/medicines/:id", requireAuth, async (req, res) => {
  const medicineId = Number(req.params.id);

  if (!Number.isInteger(medicineId) || medicineId <= 0) {
    return res.status(400).json({
      success: false,
      error: "Medication id is invalid.",
    });
  }

  try {
    const result = await pool.query(
      `
        DELETE FROM medicines
        WHERE medicine_id = $1 AND user_id = $2
        RETURNING medicine_id
      `,
      [medicineId, req.user.userId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        error: "Medication not found.",
      });
    }

    return res.json({
      success: true,
      data: {
        medicineId,
      },
    });
  } catch (error) {
    console.error("Delete medicine error:", error);
    return sendServerError(res, "Unable to delete medication.");
  }
});

app.get("/api/treatments", requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `
        SELECT
          treatment_id,
          treatment_name,
          treatment_description,
          treatment_start_date,
          treatment_end_date,
          treatment_status,
          organizer_layout,
          created_at,
          updated_at
        FROM treatments
        WHERE user_id = $1
        ORDER BY created_at DESC
      `,
      [req.user.userId]
    );

    return res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error("Get treatments error:", error);
    return sendServerError(res, "Unable to load treatments.");
  }
});

const isDirectRun =
  process.argv[1] &&
  fileURLToPath(import.meta.url) === process.argv[1];

if (isDirectRun) {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

export default app;

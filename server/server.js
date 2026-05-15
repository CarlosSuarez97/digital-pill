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

app.post("/api/treatments", requireAuth, async (req, res) => {
  const {
    treatmentName,
    treatmentDescription,
    treatmentStartDate,
    treatmentEndDate,
  } = req.body;

  if (
    !isNonEmptyString(treatmentName) ||
    !isNonEmptyString(treatmentDescription) ||
    !isNonEmptyString(treatmentStartDate)
  ) {
    return res.status(400).json({
      success: false,
      error: "Treatment name, description, and start date are required.",
    });
  }

  if (
    treatmentStartDate &&
    treatmentEndDate &&
    new Date(treatmentEndDate) < new Date(treatmentStartDate)
  ) {
    return res.status(400).json({
      success: false,
      error: "Treatment end date cannot be earlier than the start date.",
    });
  }

  try {
    const result = await pool.query(
      `
        INSERT INTO treatments (
          user_id,
          treatment_name,
          treatment_description,
          treatment_start_date,
          treatment_end_date,
          treatment_status
        )
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING
          treatment_id,
          treatment_name,
          treatment_description,
          treatment_start_date,
          treatment_end_date,
          treatment_status,
          organizer_layout,
          created_at,
          updated_at
      `,
      [
        req.user.userId,
        treatmentName.trim(),
        treatmentDescription.trim(),
        treatmentStartDate,
        treatmentEndDate || null,
        "active",
      ]
    );

    return res.status(201).json({
      success: true,
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Create treatment error:", error);
    return sendServerError(res, "Unable to save treatment.");
  }
});

app.get("/api/treatments/:id/medicines", requireAuth, async (req, res) => {
  const treatmentId = Number(req.params.id);

  if (!Number.isInteger(treatmentId) || treatmentId <= 0) {
    return res.status(400).json({
      success: false,
      error: "Treatment id is invalid.",
    });
  }

  try {
    const treatmentResult = await pool.query(
      `
        SELECT treatment_id
        FROM treatments
        WHERE treatment_id = $1 AND user_id = $2
      `,
      [treatmentId, req.user.userId]
    );

    if (treatmentResult.rowCount === 0) {
      return res.status(404).json({
        success: false,
        error: "Treatment not found.",
      });
    }

    const result = await pool.query(
      `
        SELECT
          tm.treatment_medicine_id,
          tm.treatment_id,
          tm.medicine_id,
          tm.medicine_name_snapshot,
          tm.dosage_snapshot,
          tm.doctor_snapshot,
          tm.instructions_snapshot,
          ds.dose_schedule_id,
          ds.dose_time,
          ds.dose_amount,
          ds.dose_frequency,
          ds.days_of_week,
          ds.schedule_notes,
          ds.is_active,
          ds.created_at,
          ds.updated_at
        FROM treatment_medicines tm
        LEFT JOIN dose_schedules ds
          ON ds.treatment_medicine_id = tm.treatment_medicine_id
        INNER JOIN treatments t
          ON t.treatment_id = tm.treatment_id
        WHERE tm.treatment_id = $1
          AND t.user_id = $2
        ORDER BY
          COALESCE(ds.days_of_week[1], 0) ASC,
          ds.dose_time ASC NULLS LAST,
          tm.created_at ASC
      `,
      [treatmentId, req.user.userId]
    );

    return res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error("Get treatment medicines error:", error);
    return sendServerError(res, "Unable to load treatment medication.");
  }
});

app.post("/api/treatments/:id/medicines", requireAuth, async (req, res) => {
  const treatmentId = Number(req.params.id);
  const { medicineId, doseTime, dayOfWeek } = req.body;
  const parsedMedicineId = Number(medicineId);
  const parsedDayOfWeek = Number(dayOfWeek);

  if (!Number.isInteger(treatmentId) || treatmentId <= 0) {
    return res.status(400).json({
      success: false,
      error: "Treatment id is invalid.",
    });
  }

  if (!Number.isInteger(parsedMedicineId) || parsedMedicineId <= 0) {
    return res.status(400).json({
      success: false,
      error: "Medication id is invalid.",
    });
  }

  if (!isNonEmptyString(doseTime)) {
    return res.status(400).json({
      success: false,
      error: "Dose time is required.",
    });
  }

  if (
    !Number.isInteger(parsedDayOfWeek) ||
    parsedDayOfWeek < 0 ||
    parsedDayOfWeek > 6
  ) {
    return res.status(400).json({
      success: false,
      error: "Day of week must be a number from 0 to 6.",
    });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const treatmentResult = await client.query(
      `
        SELECT treatment_id
        FROM treatments
        WHERE treatment_id = $1 AND user_id = $2
      `,
      [treatmentId, req.user.userId]
    );

    if (treatmentResult.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({
        success: false,
        error: "Treatment not found.",
      });
    }

    const medicineResult = await client.query(
      `
        SELECT
          medicine_id,
          medicine_name,
          medicine_dosage,
          medicine_doctor,
          medicine_notes
        FROM medicines
        WHERE medicine_id = $1 AND user_id = $2
      `,
      [parsedMedicineId, req.user.userId]
    );

    if (medicineResult.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({
        success: false,
        error: "Medication not found.",
      });
    }

    const medicine = medicineResult.rows[0];

    const treatmentMedicineResult = await client.query(
      `
        INSERT INTO treatment_medicines (
          treatment_id,
          medicine_id,
          medicine_name_snapshot,
          dosage_snapshot,
          doctor_snapshot,
          instructions_snapshot
        )
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (treatment_id, medicine_id)
        DO UPDATE SET
          medicine_name_snapshot = EXCLUDED.medicine_name_snapshot,
          dosage_snapshot = EXCLUDED.dosage_snapshot,
          doctor_snapshot = EXCLUDED.doctor_snapshot,
          instructions_snapshot = EXCLUDED.instructions_snapshot
        RETURNING
          treatment_medicine_id,
          treatment_id,
          medicine_id,
          medicine_name_snapshot,
          dosage_snapshot,
          doctor_snapshot,
          instructions_snapshot
      `,
      [
        treatmentId,
        parsedMedicineId,
        medicine.medicine_name,
        medicine.medicine_dosage,
        medicine.medicine_doctor || null,
        medicine.medicine_notes || null,
      ]
    );

    const treatmentMedicine = treatmentMedicineResult.rows[0];

    const scheduleResult = await client.query(
      `
        INSERT INTO dose_schedules (
          treatment_medicine_id,
          dose_time,
          dose_amount,
          dose_frequency,
          days_of_week,
          schedule_notes,
          is_active
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING
          dose_schedule_id,
          dose_time,
          dose_amount,
          dose_frequency,
          days_of_week,
          schedule_notes,
          is_active,
          created_at,
          updated_at
      `,
      [
        treatmentMedicine.treatment_medicine_id,
        doseTime.trim(),
        medicine.medicine_dosage,
        "weekly",
        [parsedDayOfWeek],
        null,
        true,
      ]
    );

    await client.query("COMMIT");

    return res.status(201).json({
      success: true,
      data: {
        ...treatmentMedicine,
        ...scheduleResult.rows[0],
      },
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Create treatment medicine error:", error);
    return sendServerError(res, "Unable to save treatment medication.");
  } finally {
    client.release();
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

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

function parseDoseUnits(value) {
  if (value === undefined || value === null || value === "") {
    return 1;
  }

  const parsedValue = Number(value);

  if (!Number.isInteger(parsedValue) || parsedValue <= 0) {
    return null;
  }

  return parsedValue;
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

function buildScheduledDateTimeForToday(timeValue, referenceDate = new Date()) {
  const [rawHours = "0", rawMinutes = "0"] = String(timeValue || "00:00")
    .split(":")
    .map((value) => Number(value));

  const scheduledDateTime = new Date(referenceDate);
  scheduledDateTime.setHours(rawHours, rawMinutes, 0, 0);
  return scheduledDateTime;
}

function buildStartOfToday(referenceDate = new Date()) {
  const start = new Date(referenceDate);
  start.setHours(0, 0, 0, 0);
  return start;
}

function buildStartOfTomorrow(referenceDate = new Date()) {
  const next = buildStartOfToday(referenceDate);
  next.setDate(next.getDate() + 1);
  return next;
}

async function ensureTreatmentStatusConstraint() {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await client.query(`
      UPDATE treatments
      SET treatment_status = 'inactive'
      WHERE treatment_status IN ('paused', 'completed', 'archived')
    `);
    await client.query(`
      ALTER TABLE treatments
      DROP CONSTRAINT IF EXISTS treatments_status_check
    `);
    await client.query(`
      ALTER TABLE treatments
      ADD CONSTRAINT treatments_status_check
      CHECK (treatment_status IN ('active', 'inactive'))
    `);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Treatment status constraint sync error:", error);
    throw error;
  } finally {
    client.release();
  }
}

async function ensureMedicineStatusConstraint() {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await client.query(`
      UPDATE medicines
      SET medicine_status = 'inactive'
      WHERE medicine_status IN ('paused', 'completed', 'archived')
    `);
    await client.query(`
      ALTER TABLE medicines
      DROP CONSTRAINT IF EXISTS medicines_status_check
    `);
    await client.query(`
      ALTER TABLE medicines
      ADD CONSTRAINT medicines_status_check
      CHECK (medicine_status IN ('active', 'inactive'))
    `);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Medicine status constraint sync error:", error);
    throw error;
  } finally {
    client.release();
  }
}

async function ensureMedicineIdentityConstraint() {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await client.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_medicines_user_name_dosage_unique
      ON medicines(user_id, LOWER(medicine_name), LOWER(medicine_dosage))
    `);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Medicine identity constraint sync error:", error);
    throw error;
  } finally {
    client.release();
  }
}

async function ensureMedicinePrescriptionSchema() {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await client.query(`
      ALTER TABLE medicines
      ADD COLUMN IF NOT EXISTS medicine_is_prescribed BOOLEAN
    `);
    await client.query(`
      UPDATE medicines
      SET medicine_is_prescribed = CASE
        WHEN medicine_doctor IS NOT NULL AND LENGTH(TRIM(medicine_doctor)) > 0
          THEN TRUE
        ELSE FALSE
      END
      WHERE medicine_is_prescribed IS NULL
    `);
    await client.query(`
      ALTER TABLE medicines
      ALTER COLUMN medicine_is_prescribed SET DEFAULT FALSE
    `);
    await client.query(`
      ALTER TABLE medicines
      ALTER COLUMN medicine_is_prescribed SET NOT NULL
    `);
    await client.query(`
      ALTER TABLE medicines
      DROP CONSTRAINT IF EXISTS medicines_prescribed_doctor_check
    `);
    await client.query(`
      ALTER TABLE medicines
      ADD CONSTRAINT medicines_prescribed_doctor_check
      CHECK (
        medicine_is_prescribed = FALSE
        OR medicine_doctor IS NOT NULL
      )
    `);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Medicine prescription schema sync error:", error);
    throw error;
  } finally {
    client.release();
  }
}

async function ensureDoseScheduleUnitsSchema() {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await client.query(`
      ALTER TABLE dose_schedules
      ADD COLUMN IF NOT EXISTS dose_units INTEGER
    `);
    await client.query(`
      UPDATE dose_schedules
      SET dose_units = 1
      WHERE dose_units IS NULL
    `);
    await client.query(`
      ALTER TABLE dose_schedules
      ALTER COLUMN dose_units SET DEFAULT 1
    `);
    await client.query(`
      ALTER TABLE dose_schedules
      ALTER COLUMN dose_units SET NOT NULL
    `);
    await client.query(`
      ALTER TABLE dose_schedules
      DROP CONSTRAINT IF EXISTS dose_schedules_units_check
    `);
    await client.query(`
      ALTER TABLE dose_schedules
      ADD CONSTRAINT dose_schedules_units_check
      CHECK (dose_units > 0)
    `);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Dose schedule units schema sync error:", error);
    throw error;
  } finally {
    client.release();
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

app.get("/api/profile", requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `
        SELECT
          user_id,
          user_first_name,
          user_last_name,
          user_email,
          created_at
        FROM users
        WHERE user_id = $1
      `,
      [req.user.userId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        error: "User not found.",
      });
    }

    return res.json({
      success: true,
      data: buildSafeUser(result.rows[0]),
    });
  } catch (error) {
    console.error("Get profile error:", error);
    return sendServerError(res, "Unable to load profile.");
  }
});

app.patch("/api/profile", requireAuth, async (req, res) => {
  const { firstName, lastName, email } = req.body;

  if (
    !isNonEmptyString(firstName) ||
    !isNonEmptyString(lastName) ||
    !isNonEmptyString(email)
  ) {
    return res.status(400).json({
      success: false,
      error: "First name, last name, and email are required.",
    });
  }

  const normalizedEmail = normalizeEmail(email);

  try {
    const duplicateUserResult = await pool.query(
      `
        SELECT user_id
        FROM users
        WHERE LOWER(user_email) = $1
          AND user_id <> $2
      `,
      [normalizedEmail, req.user.userId]
    );

    if (duplicateUserResult.rowCount > 0) {
      return res.status(409).json({
        success: false,
        error: "An account with this email already exists.",
      });
    }

    const result = await pool.query(
      `
        UPDATE users
        SET
          user_first_name = $1,
          user_last_name = $2,
          user_email = $3,
          updated_at = CURRENT_TIMESTAMP
        WHERE user_id = $4
        RETURNING
          user_id,
          user_first_name,
          user_last_name,
          user_email,
          created_at
      `,
      [firstName.trim(), lastName.trim(), normalizedEmail, req.user.userId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        error: "User not found.",
      });
    }

    return res.json({
      success: true,
      data: buildSafeUser(result.rows[0]),
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        error: "An account with this email already exists.",
      });
    }

    console.error("Update profile error:", error);
    return sendServerError(res, "Unable to update profile.");
  }
});

app.post("/api/profile/verify-password", requireAuth, async (req, res) => {
  const { currentPassword } = req.body;

  if (!isNonEmptyString(currentPassword)) {
    return res.status(400).json({
      success: false,
      error: "Current password is required.",
    });
  }

  try {
    const result = await pool.query(
      `
        SELECT user_password_hash
        FROM users
        WHERE user_id = $1
      `,
      [req.user.userId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        error: "User not found.",
      });
    }

    const passwordMatches = await bcrypt.compare(
      currentPassword,
      result.rows[0].user_password_hash
    );

    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        error: "Current password is incorrect.",
      });
    }

    return res.json({
      success: true,
      data: {
        verified: true,
      },
    });
  } catch (error) {
    console.error("Verify profile password error:", error);
    return sendServerError(res, "Unable to verify password.");
  }
});

app.patch("/api/profile/password", requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  if (!isNonEmptyString(currentPassword) || !isNonEmptyString(newPassword)) {
    return res.status(400).json({
      success: false,
      error: "Current password and new password are required.",
    });
  }

  if (String(newPassword).length < 8) {
    return res.status(400).json({
      success: false,
      error: "New password must be at least 8 characters long.",
    });
  }

  try {
    const result = await pool.query(
      `
        SELECT user_password_hash
        FROM users
        WHERE user_id = $1
      `,
      [req.user.userId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        error: "User not found.",
      });
    }

    const passwordMatches = await bcrypt.compare(
      currentPassword,
      result.rows[0].user_password_hash
    );

    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        error: "Current password is incorrect.",
      });
    }

    const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);

    await pool.query(
      `
        UPDATE users
        SET
          user_password_hash = $1,
          updated_at = CURRENT_TIMESTAMP
        WHERE user_id = $2
      `,
      [passwordHash, req.user.userId]
    );

    return res.json({
      success: true,
      data: {
        passwordUpdated: true,
      },
    });
  } catch (error) {
    console.error("Update profile password error:", error);
    return sendServerError(res, "Unable to update password.");
  }
});

app.delete("/api/profile", requireAuth, async (req, res) => {
  const { password } = req.body ?? {};

  if (!isNonEmptyString(password)) {
    return res.status(400).json({
      success: false,
      error: "Password is required.",
    });
  }

  try {
    const userResult = await pool.query(
      `
        SELECT user_password_hash
        FROM users
        WHERE user_id = $1
      `,
      [req.user.userId]
    );

    if (userResult.rowCount === 0) {
      return res.status(404).json({
        success: false,
        error: "User not found.",
      });
    }

    const passwordMatches = await bcrypt.compare(
      password,
      userResult.rows[0].user_password_hash
    );

    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        error: "Password is incorrect.",
      });
    }

    await pool.query(
      `
        DELETE FROM users
        WHERE user_id = $1
      `,
      [req.user.userId]
    );

    return res.json({
      success: true,
      data: {
        deleted: true,
      },
    });
  } catch (error) {
    console.error("Delete profile error:", error);
    return sendServerError(res, "Unable to delete account.");
  }
});

app.get("/api/dashboard/home", requireAuth, async (req, res) => {
  const now = new Date();
  const todayIndex = now.getDay();
  const startOfToday = buildStartOfToday(now);
  const startOfTomorrow = buildStartOfTomorrow(now);

  try {
    const [userResult, treatmentResult, scheduleResult, todayDoseResult] =
      await Promise.all([
        pool.query(
          `
            SELECT
              user_id,
              user_first_name,
              user_last_name
            FROM users
            WHERE user_id = $1
          `,
          [req.user.userId]
        ),
        pool.query(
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
        ),
        pool.query(
          `
            SELECT
              t.treatment_id,
              t.treatment_name,
              t.treatment_description,
              t.treatment_start_date,
              t.treatment_end_date,
              t.treatment_status,
              ds.dose_schedule_id,
              ds.dose_time,
              ds.dose_units,
              ds.days_of_week,
              ds.is_active,
              tm.medicine_id,
              tm.medicine_name_snapshot,
              tm.dosage_snapshot
            FROM treatments t
            LEFT JOIN treatment_medicines tm
              ON tm.treatment_id = t.treatment_id
            LEFT JOIN dose_schedules ds
              ON ds.treatment_medicine_id = tm.treatment_medicine_id
              AND ds.is_active = TRUE
            WHERE t.user_id = $1
              AND t.treatment_status = 'active'
            ORDER BY
              t.created_at DESC,
              COALESCE(ds.days_of_week[1], 0) ASC,
              ds.dose_time ASC NULLS LAST
          `,
          [req.user.userId]
        ),
        pool.query(
          `
            SELECT
              t.treatment_id,
              t.treatment_name,
              ds.dose_schedule_id,
              ds.dose_time,
              ds.dose_units,
              ds.days_of_week,
              tm.medicine_id,
              tm.medicine_name_snapshot,
              tm.dosage_snapshot,
              dl.dose_log_id,
              dl.scheduled_datetime,
              dl.taken_datetime,
              dl.dose_status
            FROM treatments t
            JOIN treatment_medicines tm
              ON tm.treatment_id = t.treatment_id
            JOIN dose_schedules ds
              ON ds.treatment_medicine_id = tm.treatment_medicine_id
            LEFT JOIN dose_logs dl
              ON dl.dose_schedule_id = ds.dose_schedule_id
              AND dl.scheduled_datetime >= $2
              AND dl.scheduled_datetime < $3
            WHERE t.user_id = $1
              AND t.treatment_status = 'active'
              AND ds.is_active = TRUE
              AND ds.days_of_week IS NOT NULL
              AND $4 = ANY(ds.days_of_week)
            ORDER BY ds.dose_time ASC
          `,
          [req.user.userId, startOfToday, startOfTomorrow, todayIndex]
        ),
      ]);

    if (userResult.rowCount === 0) {
      return res.status(404).json({
        success: false,
        error: "User not found.",
      });
    }

    const user = userResult.rows[0];
    const treatments = treatmentResult.rows;
    const treatmentCounts = treatments.reduce(
      (counts, treatment) => {
        if (treatment.treatment_status === "active") {
          counts.active += 1;
        } else {
          counts.inactive += 1;
        }

        return counts;
      },
      { active: 0, inactive: 0 }
    );

    const todayDoses = todayDoseResult.rows.map((dose) => ({
      ...dose,
      scheduled_datetime:
        dose.scheduled_datetime ??
        buildScheduledDateTimeForToday(dose.dose_time, now).toISOString(),
    }));

    return res.json({
      success: true,
      data: {
        user: {
          firstName: user.user_first_name,
          lastName: user.user_last_name,
          fullName: `${user.user_first_name} ${user.user_last_name}`.trim(),
        },
        treatmentCounts,
        activeTreatments: treatments.filter(
          (treatment) => treatment.treatment_status === "active"
        ),
        activeTreatmentSchedules: scheduleResult.rows,
        todayDoses,
      },
    });
  } catch (error) {
    console.error("Get home dashboard error:", error);
    return sendServerError(res, "Unable to load home dashboard.");
  }
});

app.patch("/api/dashboard/doses/:id", requireAuth, async (req, res) => {
  const doseScheduleId = Number(req.params.id);
  const { isTaken } = req.body;

  if (!Number.isInteger(doseScheduleId) || doseScheduleId <= 0) {
    return res.status(400).json({
      success: false,
      error: "Dose schedule id is invalid.",
    });
  }

  if (typeof isTaken !== "boolean") {
    return res.status(400).json({
      success: false,
      error: "Dose taken state must be provided.",
    });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const scheduleResult = await client.query(
      `
        SELECT
          t.treatment_id,
          t.treatment_name,
          ds.dose_schedule_id,
          ds.dose_time,
          ds.dose_units,
          tm.medicine_id,
          tm.medicine_name_snapshot,
          tm.dosage_snapshot
        FROM dose_schedules ds
        JOIN treatment_medicines tm
          ON tm.treatment_medicine_id = ds.treatment_medicine_id
        JOIN treatments t
          ON t.treatment_id = tm.treatment_id
        WHERE ds.dose_schedule_id = $1
          AND t.user_id = $2
      `,
      [doseScheduleId, req.user.userId]
    );

    if (scheduleResult.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({
        success: false,
        error: "Dose schedule not found.",
      });
    }

    const schedule = scheduleResult.rows[0];
    const now = new Date();
    const scheduledDateTime = buildScheduledDateTimeForToday(
      schedule.dose_time,
      now
    );

    if (isTaken) {
      const doseStatus = now > scheduledDateTime ? "late" : "taken";

      const result = await client.query(
        `
          INSERT INTO dose_logs (
            dose_schedule_id,
            scheduled_datetime,
            taken_datetime,
            dose_status
          )
          VALUES ($1, $2, $3, $4)
          ON CONFLICT (dose_schedule_id, scheduled_datetime)
          DO UPDATE SET
            taken_datetime = EXCLUDED.taken_datetime,
            dose_status = EXCLUDED.dose_status
          RETURNING
            dose_log_id,
            scheduled_datetime,
            taken_datetime,
            dose_status
        `,
        [doseScheduleId, scheduledDateTime, now, doseStatus]
      );

      await client.query("COMMIT");

      return res.json({
        success: true,
        data: {
          ...schedule,
          ...result.rows[0],
        },
      });
    }

    await client.query(
      `
        DELETE FROM dose_logs
        WHERE dose_schedule_id = $1
          AND scheduled_datetime = $2
      `,
      [doseScheduleId, scheduledDateTime]
    );

    await client.query("COMMIT");

    return res.json({
      success: true,
      data: {
        ...schedule,
        dose_log_id: null,
        scheduled_datetime: scheduledDateTime.toISOString(),
        taken_datetime: null,
        dose_status: "scheduled",
      },
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Update dose status error:", error);
    return sendServerError(res, "Unable to update dose status.");
  } finally {
    client.release();
  }
});

app.get("/api/medicines", requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `
        SELECT
          medicine_id,
          medicine_name,
          medicine_dosage,
          medicine_is_prescribed,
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
    medicineIsPrescribed,
    medicineDoctor,
    medicineStartDate,
    medicineEndDate,
    medicineNotes,
    medicineStatus,
  } = req.body;

  const allowedStatuses = ["active", "inactive"];

  if (
    !isNonEmptyString(medicineName) ||
    !isNonEmptyString(medicineDosage) ||
    !isNonEmptyString(medicineStartDate) ||
    !isNonEmptyString(medicineStatus) ||
    typeof medicineIsPrescribed !== "boolean"
  ) {
    return res.status(400).json({
      success: false,
      error:
        "Medication name, dosage, prescribed state, start date, and status are required.",
    });
  }

  if (medicineIsPrescribed && !isNonEmptyString(medicineDoctor)) {
    return res.status(400).json({
      success: false,
      error: "Doctor name is required for prescribed medication.",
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
    const duplicateResult = await pool.query(
      `
        SELECT medicine_id
        FROM medicines
        WHERE user_id = $1
          AND LOWER(medicine_name) = LOWER($2)
          AND LOWER(medicine_dosage) = LOWER($3)
      `,
      [req.user.userId, medicineName.trim(), medicineDosage.trim()]
    );

    if (duplicateResult.rowCount > 0) {
      return res.status(409).json({
        success: false,
        error: "A medication with this name and dosage already exists.",
      });
    }

    const result = await pool.query(
      `
        INSERT INTO medicines (
          user_id,
          medicine_name,
          medicine_dosage,
          medicine_is_prescribed,
          medicine_doctor,
          medicine_start_date,
          medicine_end_date,
          medicine_notes,
          medicine_status
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING
          medicine_id,
          medicine_name,
          medicine_dosage,
          medicine_is_prescribed,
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
        medicineIsPrescribed,
        medicineIsPrescribed && isNonEmptyString(medicineDoctor)
          ? medicineDoctor.trim()
          : null,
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
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        error: "A medication with this name and dosage already exists.",
      });
    }

    console.error("Create medicine error:", error);
    return sendServerError(res, "Unable to save medication.");
  }
});

app.patch("/api/medicines/:id", requireAuth, async (req, res) => {
  const medicineId = Number(req.params.id);
  const {
    medicineName,
    medicineDosage,
    medicineIsPrescribed,
    medicineDoctor,
    medicineStartDate,
    medicineEndDate,
    medicineNotes,
    medicineStatus,
  } = req.body;

  const allowedStatuses = ["active", "inactive"];

  if (!Number.isInteger(medicineId) || medicineId <= 0) {
    return res.status(400).json({
      success: false,
      error: "Medication id is invalid.",
    });
  }

  if (
    !isNonEmptyString(medicineName) ||
    !isNonEmptyString(medicineDosage) ||
    !isNonEmptyString(medicineStartDate) ||
    !isNonEmptyString(medicineStatus) ||
    typeof medicineIsPrescribed !== "boolean"
  ) {
    return res.status(400).json({
      success: false,
      error:
        "Medication name, dosage, prescribed state, start date, and status are required when editing.",
    });
  }

  if (medicineIsPrescribed && !isNonEmptyString(medicineDoctor)) {
    return res.status(400).json({
      success: false,
      error: "Doctor name is required for prescribed medication.",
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
    const duplicateResult = await pool.query(
      `
        SELECT medicine_id
        FROM medicines
        WHERE user_id = $1
          AND LOWER(medicine_name) = LOWER($2)
          AND LOWER(medicine_dosage) = LOWER($3)
          AND medicine_id <> $4
      `,
      [req.user.userId, medicineName.trim(), medicineDosage.trim(), medicineId]
    );

    if (duplicateResult.rowCount > 0) {
      return res.status(409).json({
        success: false,
        error: "A medication with this name and dosage already exists.",
      });
    }

    const result = await pool.query(
      `
        UPDATE medicines
        SET
          medicine_name = $1,
          medicine_dosage = $2,
          medicine_is_prescribed = $3,
          medicine_doctor = $4,
          medicine_start_date = $5,
          medicine_end_date = $6,
          medicine_notes = $7,
          medicine_status = $8
        WHERE medicine_id = $9 AND user_id = $10
        RETURNING
          medicine_id,
          medicine_name,
          medicine_dosage,
          medicine_is_prescribed,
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
        medicineIsPrescribed,
        medicineIsPrescribed && isNonEmptyString(medicineDoctor)
          ? medicineDoctor.trim()
          : null,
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
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        error: "A medication with this name and dosage already exists.",
      });
    }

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
    if (error.code === "23503") {
      return res.status(409).json({
        success: false,
        error: "This medication cannot be deleted because it is still tied to a treatment.",
      });
    }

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

app.patch("/api/treatments/:id", requireAuth, async (req, res) => {
  const treatmentId = Number(req.params.id);
  const {
    treatmentDescription,
    treatmentStartDate,
    treatmentEndDate,
    treatmentStatus,
  } = req.body;

  if (!Number.isInteger(treatmentId) || treatmentId <= 0) {
    return res.status(400).json({
      success: false,
      error: "Treatment id is invalid.",
    });
  }

  if (
    !isNonEmptyString(treatmentDescription) ||
    !isNonEmptyString(treatmentStartDate)
  ) {
    return res.status(400).json({
      success: false,
      error: "Treatment description and start date are required.",
    });
  }

  if (
    treatmentStatus !== "active" &&
    treatmentStatus !== "inactive"
  ) {
    return res.status(400).json({
      success: false,
      error: "Treatment status must be active or inactive.",
    });
  }

  if (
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
        UPDATE treatments
        SET
          treatment_description = $1,
          treatment_start_date = $2,
          treatment_end_date = $3,
          treatment_status = $4,
          updated_at = CURRENT_TIMESTAMP
        WHERE treatment_id = $5 AND user_id = $6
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
        treatmentDescription.trim(),
        treatmentStartDate,
        treatmentEndDate || null,
        treatmentStatus,
        treatmentId,
        req.user.userId,
      ]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        error: "Treatment not found.",
      });
    }

    return res.json({
      success: true,
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Update treatment error:", error);
    return sendServerError(res, "Unable to update treatment.");
  }
});

app.delete("/api/treatments/:id", requireAuth, async (req, res) => {
  const treatmentId = Number(req.params.id);

  if (!Number.isInteger(treatmentId) || treatmentId <= 0) {
    return res.status(400).json({
      success: false,
      error: "Treatment id is invalid.",
    });
  }

  try {
    const result = await pool.query(
      `
        DELETE FROM treatments
        WHERE treatment_id = $1 AND user_id = $2
        RETURNING treatment_id
      `,
      [treatmentId, req.user.userId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        error: "Treatment not found.",
      });
    }

    return res.json({
      success: true,
      data: {
        treatmentId,
      },
    });
  } catch (error) {
    console.error("Delete treatment error:", error);
    return sendServerError(res, "Unable to delete treatment.");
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
          ds.dose_units,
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
  const { medicineId, doseTime, dayOfWeek, doseUnits } = req.body;
  const parsedMedicineId = Number(medicineId);
  const parsedDayOfWeek = Number(dayOfWeek);
  const parsedDoseUnits = parseDoseUnits(doseUnits);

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

  if (parsedDoseUnits === null) {
    return res.status(400).json({
      success: false,
      error: "Dose units must be a whole number greater than 0.",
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
          dose_units,
          dose_amount,
          dose_frequency,
          days_of_week,
          schedule_notes,
          is_active
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING
          dose_schedule_id,
          dose_time,
          dose_units,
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
        parsedDoseUnits,
        String(parsedDoseUnits),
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

app.delete(
  "/api/treatments/:id/medicines/schedules/:scheduleId",
  requireAuth,
  async (req, res) => {
    const treatmentId = Number(req.params.id);
    const scheduleId = Number(req.params.scheduleId);

    if (!Number.isInteger(treatmentId) || treatmentId <= 0) {
      return res.status(400).json({
        success: false,
        error: "Treatment id is invalid.",
      });
    }

    if (!Number.isInteger(scheduleId) || scheduleId <= 0) {
      return res.status(400).json({
        success: false,
        error: "Dose schedule id is invalid.",
      });
    }

    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const scheduleResult = await client.query(
        `
          SELECT
            ds.dose_schedule_id,
            ds.treatment_medicine_id
          FROM dose_schedules ds
          JOIN treatment_medicines tm
            ON tm.treatment_medicine_id = ds.treatment_medicine_id
          JOIN treatments t
            ON t.treatment_id = tm.treatment_id
          WHERE ds.dose_schedule_id = $1
            AND tm.treatment_id = $2
            AND t.user_id = $3
        `,
        [scheduleId, treatmentId, req.user.userId]
      );

      if (scheduleResult.rowCount === 0) {
        await client.query("ROLLBACK");
        return res.status(404).json({
          success: false,
          error: "Scheduled medication not found.",
        });
      }

      const { treatment_medicine_id: treatmentMedicineId } =
        scheduleResult.rows[0];

      await client.query(
        `
          DELETE FROM dose_schedules
          WHERE dose_schedule_id = $1
        `,
        [scheduleId]
      );

      await client.query(
        `
          DELETE FROM treatment_medicines
          WHERE treatment_medicine_id = $1
            AND NOT EXISTS (
              SELECT 1
              FROM dose_schedules
              WHERE treatment_medicine_id = $1
            )
        `,
        [treatmentMedicineId]
      );

      await client.query("COMMIT");

      return res.json({
        success: true,
        data: {
          treatmentId,
          scheduleId,
        },
      });
    } catch (error) {
      await client.query("ROLLBACK");
      console.error("Delete treatment medication schedule error:", error);
      return sendServerError(res, "Unable to delete scheduled medication.");
    } finally {
      client.release();
    }
  }
);

const isDirectRun =
  process.argv[1] &&
  fileURLToPath(import.meta.url) === process.argv[1];

if (isDirectRun) {
  ensureTreatmentStatusConstraint()
    .then(() => ensureMedicineStatusConstraint())
    .then(() => ensureMedicineIdentityConstraint())
    .then(() => ensureMedicinePrescriptionSchema())
    .then(() => ensureDoseScheduleUnitsSchema())
    .then(() => {
      app.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
      });
    })
    .catch((error) => {
      console.error("Server startup failed:", error);
      process.exit(1);
    });
}

export default app;

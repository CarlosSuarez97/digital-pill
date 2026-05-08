import bcrypt from "bcryptjs";

import pool from "../db/pool.js";
import { generateToken } from "../utils/generateToken.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;

function getSignupValues(body) {
  return {
    firstName: body.firstName ?? body.user_first_name,
    lastName: body.lastName ?? body.user_last_name,
    email: body.email ?? body.user_email,
    password: body.password ?? body.user_password,
  };
}

function getLoginValues(body) {
  return {
    email: body.email ?? body.user_email,
    password: body.password ?? body.user_password,
  };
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

function validateSignupBody(body) {
  const { firstName, lastName, email, password } = getSignupValues(body);

  if (!firstName?.trim() || !lastName?.trim() || !email?.trim() || !password) {
    return "First name, last name, email, and password are required.";
  }

  if (!EMAIL_PATTERN.test(email.trim())) {
    return "Please provide a valid email address.";
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`;
  }

  return null;
}

function validateLoginBody(body) {
  const { email, password } = getLoginValues(body);

  if (!email?.trim() || !password) {
    return "Email and password are required.";
  }

  return null;
}

export async function signupUser(req, res, next) {
  try {
    const validationError = validateSignupBody(req.body);

    if (validationError) {
      return res.status(400).json({
        success: false,
        error: validationError,
      });
    }

    const signupValues = getSignupValues(req.body);
    const firstName = signupValues.firstName.trim();
    const lastName = signupValues.lastName.trim();
    const email = signupValues.email.trim().toLowerCase();
    const password = signupValues.password;

    const existingUserResult = await pool.query(
      "SELECT user_id FROM users WHERE user_email = $1",
      [email]
    );

    if (existingUserResult.rowCount > 0) {
      return res.status(400).json({
        success: false,
        error: "An account with this email already exists.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const createdUserResult = await pool.query(
      `INSERT INTO users (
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
        created_at`,
      [firstName, lastName, email, passwordHash]
    );

    const user = createdUserResult.rows[0];
    const token = generateToken(user.user_id);

    return res.status(201).json({
      success: true,
      data: {
        user: buildSafeUser(user),
        token,
      },
    });
  } catch (error) {
    console.error("Signup failed:", error);
    error.statusCode = 500;
    error.message = "Unable to create account.";
    next(error);
  }
}

export async function loginUser(req, res, next) {
  try {
    const validationError = validateLoginBody(req.body);

    if (validationError) {
      return res.status(400).json({
        success: false,
        error: validationError,
      });
    }

    const loginValues = getLoginValues(req.body);
    const email = loginValues.email.trim().toLowerCase();
    const password = loginValues.password;

    const userResult = await pool.query(
      `SELECT
        user_id,
        user_first_name,
        user_last_name,
        user_email,
        user_password_hash,
        created_at
      FROM users
      WHERE user_email = $1`,
      [email]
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

    const token = generateToken(user.user_id);

    return res.status(200).json({
      success: true,
      data: {
        user: buildSafeUser(user),
        token,
      },
    });
  } catch (error) {
    console.error("Login failed:", error);
    error.statusCode = 500;
    error.message = "Unable to log in.";
    next(error);
  }
}

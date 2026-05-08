# AGENTS.md — Digital Pill Backend

## Backend Project Overview

This is the backend side of **Digital Pill**, a medication and treatment tracking web application.

The backend is responsible for:

- User registration
- User authentication
- JWT-based protected routes
- Medicine CRUD
- Treatment CRUD
- Assigning medicines to treatments
- Dose schedule management
- Dose log and treatment history management
- PostgreSQL database communication
- Secure API responses for the React frontend

The backend should be built with **Node.js**, **Express.js**, and **PostgreSQL**.

## Required Backend Tech Stack

Use:

- Node.js
- Express.js
- PostgreSQL
- `pg` for database connection
- `cors` for frontend/backend communication
- `dotenv` for environmental variables
- JWT for authentication

Do not introduce new backend frameworks, ORMs, or major libraries unless explicitly requested.

Avoid:

- Prisma
- Sequelize
- TypeORM
- MongoDB
- Firebase
- Supabase
- NestJS
- Koa
- Hapi

This project should use direct PostgreSQL queries through `pg`.

## Important Dependency Note

For JWT authentication, use the JWT dependency that already exists in the project.

In most Node/Express projects, the package is commonly installed as:

```bash
npm install jsonwebtoken
```

and imported like this:

```js
import jwt from "jsonwebtoken";
```

or:

```js
const jwt = require("jsonwebtoken");
```

If the project specifically uses a package named `jwt`, follow the existing project setup.

Do not switch JWT libraries unless explicitly requested.

## Backend Folder Structure

Prefer this structure:

```txt
server/
  controllers/
    authController.js
    medicineController.js
    treatmentController.js
    doseScheduleController.js
    doseLogController.js

  routes/
    authRoutes.js
    medicineRoutes.js
    treatmentRoutes.js
    doseScheduleRoutes.js
    doseLogRoutes.js

  middleware/
    authMiddleware.js
    errorMiddleware.js

  db/
    pool.js

  utils/
    generateToken.js

  server.js
```

If the existing project uses a different structure, preserve it unless a restructure is explicitly requested.

## Database

Use PostgreSQL.

Use the streamlined Digital Pill database structure:

```txt
users
medicines
treatments
treatment_medicines
dose_schedules
dose_logs
```

Do not add a separate `pill_organizers` table unless explicitly requested.

For Version 1, organizer choice belongs inside the `treatments` table as:

```txt
organizer_layout
```

## Database Connection

Use the `pg` package.

Preferred database connection file:

```js
// server/db/pool.js

import pg from "pg";
import dotenv from "dotenv";

dotenv.config();

const { Pool } = pg;

const pool = new Pool({
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
});

export default pool;
```

If the project uses CommonJS, use:

```js
const { Pool } = require("pg");
require("dotenv").config();

const pool = new Pool({
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
});

module.exports = pool;
```

Follow the module style already used in the project.

Do not mix ES modules and CommonJS in the same project unless the existing setup requires it.

## Environment Variables

Use `.env` for backend configuration.

Expected variables:

```txt
PORT=5000
DB_NAME=digital_pill
DB_USER=postgres
DB_PASSWORD=
DB_HOST=localhost
DB_PORT=5432
JWT_SECRET=
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
```

Never hardcode secrets.

Never commit `.env`.

Make sure `.env` is included in `.gitignore`.

## Express Server Setup

The main backend entry file should configure:

- Express
- JSON body parsing
- CORS
- API routes
- error handling
- server listening port

Example:

```js
import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import authRoutes from "./routes/authRoutes.js";
import medicineRoutes from "./routes/medicineRoutes.js";
import treatmentRoutes from "./routes/treatmentRoutes.js";
import doseScheduleRoutes from "./routes/doseScheduleRoutes.js";
import doseLogRoutes from "./routes/doseLogRoutes.js";

dotenv.config();

const app = express();

app.use(
  cors({
    origin: process.env.CLIENT_URL,
    credentials: true,
  })
);

app.use(express.json());

app.use("/api/auth", authRoutes);
app.use("/api/medicines", medicineRoutes);
app.use("/api/treatments", treatmentRoutes);
app.use("/api/dose-schedules", doseScheduleRoutes);
app.use("/api/dose-logs", doseLogRoutes);

app.get("/", (req, res) => {
  res.json({ message: "Digital Pill API is running" });
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
```

Do not place all backend logic directly inside `server.js`.

Keep routes and controllers separated.

## API Route Groups

Use these route groups:

```txt
/api/auth
/api/medicines
/api/treatments
/api/dose-schedules
/api/dose-logs
```

Suggested routes:

```txt
POST   /api/auth/register
POST   /api/auth/login
GET    /api/auth/me

GET    /api/medicines
GET    /api/medicines/:id
POST   /api/medicines
PATCH  /api/medicines/:id
DELETE /api/medicines/:id

GET    /api/treatments
GET    /api/treatments/:id
POST   /api/treatments
PATCH  /api/treatments/:id
DELETE /api/treatments/:id

POST   /api/treatments/:id/medicines
DELETE /api/treatments/:treatmentId/medicines/:medicineId

GET    /api/dose-schedules
POST   /api/dose-schedules
PATCH  /api/dose-schedules/:id
DELETE /api/dose-schedules/:id

GET    /api/dose-logs
POST   /api/dose-logs
PATCH  /api/dose-logs/:id
```

Use RESTful naming.

Use kebab-case for route paths.

Use camelCase for JavaScript variables.

Use snake_case for database fields.

## Authentication Rules

Authentication should use JWT.

JWTs should include the user's ID.

Example token payload:

```js
{
  userId: user.user_id
}
```

Do not include sensitive user information in the token payload.

Avoid storing:

- password hashes
- full profile data
- private information
- medical details

inside the JWT.

## JWT Utility

Suggested utility:

```js
import jwt from "jsonwebtoken";

export function generateToken(userId) {
  return jwt.sign(
    { userId },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );
}
```

If using CommonJS:

```js
const jwt = require("jsonwebtoken");

function generateToken(userId) {
  return jwt.sign(
    { userId },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );
}

module.exports = generateToken;
```

## Auth Middleware

Protected routes should use authentication middleware.

Example behavior:

1. Read token from the `Authorization` header.
2. Verify the token.
3. Attach user data to `req.user`.
4. Continue to the next handler.
5. Reject requests with missing or invalid tokens.

Expected header format:

```txt
Authorization: Bearer <token>
```

Example middleware:

```js
import jwt from "jsonwebtoken";

export function protect(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      success: false,
      error: "Not authorized. No token provided.",
    });
  }

  const token = authHeader.split(" ")[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    req.user = {
      userId: decoded.userId,
    };

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      error: "Not authorized. Invalid token.",
    });
  }
}
```

Use this middleware on all user-specific routes.

## Password Security

Never store plain-text passwords.

The database field should be:

```txt
user_password_hash
```

not:

```txt
user_password
```

If a password hashing dependency is already installed, use it.

If no password hashing dependency exists, do not fake password security. Flag the issue clearly and recommend adding a proper password hashing package such as `bcrypt` or `argon2`.

Do not create authentication that stores plain passwords.

## User Data Protection

A user must only access their own data.

Every query for user-owned data should filter by `user_id`.

Good:

```js
const result = await pool.query(
  "SELECT * FROM medicines WHERE medicine_id = $1 AND user_id = $2",
  [medicineId, req.user.userId]
);
```

Bad:

```js
const result = await pool.query(
  "SELECT * FROM medicines WHERE medicine_id = $1",
  [medicineId]
);
```

This is extremely important because Digital Pill contains personal medication-related information.

## SQL Query Rules

Use parameterized SQL queries.

Good:

```js
const result = await pool.query(
  "SELECT * FROM medicines WHERE user_id = $1",
  [req.user.userId]
);
```

Bad:

```js
const result = await pool.query(
  `SELECT * FROM medicines WHERE user_id = ${req.user.userId}`
);
```

Never concatenate user input directly into SQL strings.

## Response Format

Use consistent JSON responses.

Successful response:

```js
{
  "success": true,
  "data": {}
}
```

Error response:

```js
{
  "success": false,
  "error": "Message here"
}
```

For arrays:

```js
{
  "success": true,
  "data": []
}
```

Avoid inconsistent response shapes.

## Status Codes

Use proper HTTP status codes.

```txt
200 OK — successful read or update
201 Created — successful creation
400 Bad Request — invalid input
401 Unauthorized — missing or invalid authentication
403 Forbidden — authenticated but not allowed
404 Not Found — resource does not exist
500 Internal Server Error — server-side problem
```

Do not return `200` for everything.

## Validation Rules

Validate request bodies before database inserts or updates.

For medicines, validate:

- medicine_name is required
- medicine_dosage is required when appropriate
- dates are valid if provided
- medicine_status is an allowed value

For treatments, validate:

- treatment_name is required
- treatment_status is an allowed value
- organizer_layout is an allowed value
- dates are valid if provided

For dose schedules, validate:

- treatment_medicine_id is required
- dose_time is required
- dose_frequency is valid
- dose_amount is valid

For dose logs, validate:

- dose_schedule_id is required
- scheduled_datetime is required
- dose_status is valid

Do not trust frontend validation alone.

## Allowed Status Values

Use these values consistently.

Medicine status:

```txt
active
paused
completed
archived
```

Treatment status:

```txt
active
paused
completed
archived
```

Dose status:

```txt
scheduled
taken
missed
skipped
late
```

Organizer layout:

```txt
daily
weekly
morning_afternoon_evening_night
custom
```

Dose frequency:

```txt
daily
weekly
custom
as_needed
```

## Medicine Controller Rules

Medicine routes should only return medicines owned by the logged-in user.

Core actions:

- get all medicines for current user
- get one medicine for current user
- create medicine for current user
- update medicine for current user
- archive or delete medicine for current user

Prefer archiving medicines instead of permanently deleting them if they may appear in treatment history.

Suggested soft delete behavior:

```txt
medicine_status = archived
```

## Treatment Controller Rules

Treatment routes should only return treatments owned by the logged-in user.

Treatments should support:

- treatment name
- treatment description
- start date
- end date
- status
- organizer layout

A treatment can include multiple medicines through `treatment_medicines`.

Do not store medicine lists as comma-separated strings.

Bad:

```txt
medicine_ids = "1,2,3"
```

Good:

```txt
treatment_medicines table
```

## Treatment Medicines Rules

`treatment_medicines` is the bridge table between treatments and medicines.

It answers:

```txt
Which medicines are included in this treatment?
```

Use this table when assigning medicines to treatments.

When adding a medicine to a treatment, save snapshot fields such as:

```txt
dosage_snapshot
doctor_snapshot
instructions_snapshot
```

This protects historical treatment data if the original medicine record is edited later.

## Dose Schedule Rules

`dose_schedules` defines when a medicine is supposed to be taken.

It should belong to a `treatment_medicine_id`, not just a raw `medicine_id`.

This matters because the same medicine could appear in different treatments with different schedules.

Example:

```txt
Treatment A uses Medicine X at 8:00 AM.
Treatment B uses Medicine X at 9:00 PM.
```

## Dose Log Rules

`dose_logs` records what actually happened.

It answers:

```txt
Was the scheduled dose taken, missed, skipped, or late?
```

Dose logs are the foundation of treatment history.

Do not delete dose logs casually.

Use them to build:

- daily medication history
- treatment history
- missed dose history
- completion tracking

## Error Handling

Use try/catch in async controllers.

Good:

```js
export async function getMedicines(req, res) {
  try {
    const result = await pool.query(
      "SELECT * FROM medicines WHERE user_id = $1 ORDER BY created_at DESC",
      [req.user.userId]
    );

    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: "Unable to load medicines.",
    });
  }
}
```

Do not expose raw database errors to users.

Bad:

```js
res.json({ error: error.message });
```

Good:

```js
res.status(500).json({
  success: false,
  error: "Unable to complete request.",
});
```

Console logging server errors during development is acceptable.

## CORS Rules

Use `cors`.

Only allow the frontend origin when possible.

Good:

```js
app.use(
  cors({
    origin: process.env.CLIENT_URL,
    credentials: true,
  })
);
```

Avoid using open CORS in production:

```js
app.use(cors());
```

Open CORS is acceptable only temporarily during early local development.

## Medical Safety Rules

Digital Pill is a medication tracking app, not a medical advice app.

The backend should only store and retrieve user-entered medication information.

Do not create backend logic that:

- recommends dosage changes
- tells users to stop taking medicine
- suggests substitute medicines
- diagnoses symptoms
- ranks medications by safety
- interprets medical risk

Allowed behavior:

- store medication data
- store schedules
- store dose logs
- calculate missed or taken doses
- show treatment history
- organize routines

The app may remind, track, and organize.

It must not prescribe, diagnose, or make treatment decisions.

## Security Rules

Always protect user-owned resources.

Never expose:

- password hashes
- JWT secrets
- database credentials
- raw SQL errors
- environment variables

Never hardcode:

- user IDs
- tokens
- passwords
- database credentials

Use authentication middleware for all private routes.

## Backend Development Priorities

When Codex works on the backend, it should prioritize:

1. Security
2. Correct user ownership checks
3. Clear route/controller separation
4. Parameterized SQL queries
5. Consistent JSON responses
6. Maintainable code
7. Compatibility with the React frontend
8. Accurate treatment and dose history

## What Codex Should Do Before Coding

Before making backend changes, Codex should identify:

1. Which route group is affected.
2. Which table or tables are affected.
3. Whether authentication is required.
4. Whether the query must filter by `user_id`.
5. Whether the frontend will need a matching service update.
6. Whether the change affects treatment history.
7. Whether database schema changes are needed.

## What Codex Should Avoid

Avoid:

- adding ORMs
- adding unnecessary dependencies
- mixing database logic directly into routes
- skipping authentication
- returning another user's data
- storing plain passwords
- storing medicine lists as strings
- deleting historical dose logs casually
- exposing raw database errors
- hardcoding secrets
- building SQL through string concatenation
- making medical recommendations
- changing the schema without updating related backend code

## Testing and Verification

When backend changes are made, check:

- server starts without errors
- database connection works
- routes are mounted correctly
- protected routes reject missing tokens
- protected routes accept valid tokens
- SQL queries use the right table and field names
- user-specific routes filter by `user_id`
- JSON responses are consistent
- CORS allows the frontend to connect

Use only scripts that exist in `package.json`.

Common scripts may include:

```bash
npm run dev
npm run server
npm start
npm test
```

Do not invent scripts that are not already defined.

## Final Backend Goal

The Digital Pill backend should demonstrate strong full-stack portfolio skills:

- Express.js API development
- PostgreSQL database design
- `pg` database connection
- JWT authentication
- protected routes
- CRUD operations
- many-to-many relationships
- treatment history handling
- secure user-owned data access
- clean backend organization

The backend should be simple enough to maintain, but realistic enough to show professional-level project thinking.

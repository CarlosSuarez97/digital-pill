-- ============================================================
-- Digital Pill Database Schema
-- PostgreSQL
-- Version 1 - Streamlined
-- ============================================================
--
-- Recommended database name:
-- digital_pill
--
-- To create the database manually in psql, run:
-- CREATE DATABASE digital_pill;
--
-- Then connect to it and run this file.
--
-- This schema uses:
-- - users
-- - medicines
-- - treatments
-- - treatment_medicines
-- - dose_schedules
-- - dose_logs
--
-- The organizer layout is stored directly in the treatments table.
-- This keeps Version 1 simple while still supporting the core app idea.
-- ============================================================


-- ============================================================
-- 1. Drop existing tables and helper function
-- ============================================================
-- Useful during development.
-- In production, do not casually drop tables.

DROP TABLE IF EXISTS dose_logs CASCADE;
DROP TABLE IF EXISTS dose_schedules CASCADE;
DROP TABLE IF EXISTS treatment_medicines CASCADE;
DROP TABLE IF EXISTS treatments CASCADE;
DROP TABLE IF EXISTS medicines CASCADE;
DROP TABLE IF EXISTS users CASCADE;

DROP FUNCTION IF EXISTS update_updated_at_column();


-- ============================================================
-- 2. Helper function for updated_at
-- ============================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;


-- ============================================================
-- 3. Users table
-- ============================================================
-- Stores account information.
-- Do not store plain-text passwords.
-- Store password hashes only.

CREATE TABLE users (
    user_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    user_first_name VARCHAR(100) NOT NULL,
    user_last_name VARCHAR(100) NOT NULL,

    user_email VARCHAR(255) NOT NULL UNIQUE,
    user_password_hash TEXT NOT NULL,

    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT users_email_format_check
        CHECK (user_email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$')
);

CREATE TRIGGER trg_users_updated_at
BEFORE UPDATE ON users
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();


-- ============================================================
-- 4. Medicines table
-- ============================================================
-- Stores medicines created by each user.
-- A medicine belongs to one user.

CREATE TABLE medicines (
    medicine_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    user_id INTEGER NOT NULL,

    medicine_name VARCHAR(150) NOT NULL,
    medicine_dosage VARCHAR(100) NOT NULL,
    medicine_is_prescribed BOOLEAN NOT NULL DEFAULT FALSE,
    medicine_doctor VARCHAR(150),

    medicine_start_date DATE,
    medicine_end_date DATE,

    medicine_notes TEXT,

    medicine_status VARCHAR(30) NOT NULL DEFAULT 'active',

    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_medicines_user
        FOREIGN KEY (user_id)
        REFERENCES users(user_id)
        ON DELETE CASCADE,

    CONSTRAINT medicines_status_check
        CHECK (medicine_status IN ('active', 'inactive')),

    CONSTRAINT medicines_prescribed_doctor_check
        CHECK (
            medicine_is_prescribed = FALSE
            OR medicine_doctor IS NOT NULL
        ),

    CONSTRAINT medicines_date_check
        CHECK (
            medicine_start_date IS NULL
            OR medicine_end_date IS NULL
            OR medicine_end_date >= medicine_start_date
        )
);

CREATE INDEX idx_medicines_user_id
ON medicines(user_id);

CREATE INDEX idx_medicines_status
ON medicines(medicine_status);

CREATE UNIQUE INDEX idx_medicines_user_name_dosage_unique
ON medicines(user_id, LOWER(medicine_name), LOWER(medicine_dosage));

CREATE TRIGGER trg_medicines_updated_at
BEFORE UPDATE ON medicines
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();


-- ============================================================
-- 5. Treatments table
-- ============================================================
-- A treatment is a plan/routine that can include multiple medicines.
-- The organizer layout is stored here for the streamlined Version 1.

CREATE TABLE treatments (
    treatment_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    user_id INTEGER NOT NULL,

    treatment_name VARCHAR(150) NOT NULL,
    treatment_description TEXT,

    treatment_start_date DATE NOT NULL,
    treatment_end_date DATE,

    treatment_status VARCHAR(30) NOT NULL DEFAULT 'active',

    organizer_layout VARCHAR(50) NOT NULL DEFAULT 'weekly',

    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_treatments_user
        FOREIGN KEY (user_id)
        REFERENCES users(user_id)
        ON DELETE CASCADE,

    CONSTRAINT treatments_status_check
        CHECK (treatment_status IN ('active', 'inactive')),

    CONSTRAINT treatments_organizer_layout_check
        CHECK (
            organizer_layout IN (
                'daily',
                'weekly',
                'morning_afternoon_evening_night',
                'custom'
            )
        ),

    CONSTRAINT treatments_date_check
        CHECK (
            treatment_end_date IS NULL
            OR treatment_end_date >= treatment_start_date
        )
);

CREATE INDEX idx_treatments_user_id
ON treatments(user_id);

CREATE INDEX idx_treatments_status
ON treatments(treatment_status);

CREATE TRIGGER trg_treatments_updated_at
BEFORE UPDATE ON treatments
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();


-- ============================================================
-- 6. Treatment medicines table
-- ============================================================
-- Bridge table between treatments and medicines.
-- This answers:
-- "Which medicines are included in this treatment?"
--
-- Snapshot fields help preserve historical accuracy.
-- If the user later edits a medicine, old treatment records still show
-- the medicine name and dosage used at the time.

CREATE TABLE treatment_medicines (
    treatment_medicine_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    treatment_id INTEGER NOT NULL,
    medicine_id INTEGER NOT NULL,

    medicine_name_snapshot VARCHAR(150) NOT NULL,
    dosage_snapshot VARCHAR(100) NOT NULL,
    doctor_snapshot VARCHAR(150),
    instructions_snapshot TEXT,

    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_treatment_medicines_treatment
        FOREIGN KEY (treatment_id)
        REFERENCES treatments(treatment_id)
        ON DELETE CASCADE,

    CONSTRAINT fk_treatment_medicines_medicine
        FOREIGN KEY (medicine_id)
        REFERENCES medicines(medicine_id)
        ON DELETE RESTRICT,

    CONSTRAINT treatment_medicines_unique_pair
        UNIQUE (treatment_id, medicine_id)
);

CREATE INDEX idx_treatment_medicines_treatment_id
ON treatment_medicines(treatment_id);

CREATE INDEX idx_treatment_medicines_medicine_id
ON treatment_medicines(medicine_id);

CREATE TRIGGER trg_treatment_medicines_updated_at
BEFORE UPDATE ON treatment_medicines
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();


-- ============================================================
-- 7. Dose schedules table
-- ============================================================
-- Stores when a medicine inside a treatment should be taken.
--
-- days_of_week uses numbers:
-- 0 = Sunday
-- 1 = Monday
-- 2 = Tuesday
-- 3 = Wednesday
-- 4 = Thursday
-- 5 = Friday
-- 6 = Saturday
--
-- Example:
-- Daily schedule: {0,1,2,3,4,5,6}
-- Weekdays only:  {1,2,3,4,5}

CREATE TABLE dose_schedules (
    dose_schedule_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    treatment_medicine_id INTEGER NOT NULL,

    dose_time TIME NOT NULL,
    dose_units INTEGER NOT NULL DEFAULT 1,
    dose_amount VARCHAR(100) NOT NULL,

    dose_frequency VARCHAR(30) NOT NULL DEFAULT 'daily',

    days_of_week SMALLINT[],

    schedule_notes TEXT,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_dose_schedules_treatment_medicine
        FOREIGN KEY (treatment_medicine_id)
        REFERENCES treatment_medicines(treatment_medicine_id)
        ON DELETE CASCADE,

    CONSTRAINT dose_schedules_frequency_check
        CHECK (dose_frequency IN ('daily', 'weekly', 'custom', 'as_needed')),

    CONSTRAINT dose_schedules_units_check
        CHECK (dose_units > 0),

    CONSTRAINT dose_schedules_days_of_week_check
        CHECK (
            days_of_week IS NULL
            OR days_of_week <@ ARRAY[0, 1, 2, 3, 4, 5, 6]::SMALLINT[]
        )
);

CREATE INDEX idx_dose_schedules_treatment_medicine_id
ON dose_schedules(treatment_medicine_id);

CREATE INDEX idx_dose_schedules_is_active
ON dose_schedules(is_active);

CREATE TRIGGER trg_dose_schedules_updated_at
BEFORE UPDATE ON dose_schedules
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();


-- ============================================================
-- 8. Dose logs table
-- ============================================================
-- Stores the actual dose history.
-- This answers:
-- "Was this scheduled dose taken, missed, skipped, or late?"

CREATE TABLE dose_logs (
    dose_log_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    dose_schedule_id INTEGER NOT NULL,

    scheduled_datetime TIMESTAMP WITH TIME ZONE NOT NULL,
    taken_datetime TIMESTAMP WITH TIME ZONE,

    dose_status VARCHAR(30) NOT NULL DEFAULT 'scheduled',

    dose_notes TEXT,

    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_dose_logs_dose_schedule
        FOREIGN KEY (dose_schedule_id)
        REFERENCES dose_schedules(dose_schedule_id)
        ON DELETE CASCADE,

    CONSTRAINT dose_logs_status_check
        CHECK (dose_status IN ('scheduled', 'taken', 'missed', 'skipped', 'late')),

    CONSTRAINT dose_logs_taken_datetime_check
        CHECK (
            (
                dose_status IN ('taken', 'late')
                AND taken_datetime IS NOT NULL
            )
            OR
            (
                dose_status NOT IN ('taken', 'late')
            )
        ),

    CONSTRAINT dose_logs_unique_scheduled_dose
        UNIQUE (dose_schedule_id, scheduled_datetime)
);

CREATE INDEX idx_dose_logs_dose_schedule_id
ON dose_logs(dose_schedule_id);

CREATE INDEX idx_dose_logs_scheduled_datetime
ON dose_logs(scheduled_datetime);

CREATE INDEX idx_dose_logs_status
ON dose_logs(dose_status);

CREATE TRIGGER trg_dose_logs_updated_at
BEFORE UPDATE ON dose_logs
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();


-- ============================================================
-- 9. Helpful views
-- ============================================================
-- These views are optional but useful for development.
-- They make it easier to read joined data.

CREATE OR REPLACE VIEW user_medicines_view AS
SELECT
    u.user_id,
    u.user_first_name,
    u.user_last_name,
    m.medicine_id,
    m.medicine_name,
    m.medicine_dosage,
    m.medicine_is_prescribed,
    m.medicine_doctor,
    m.medicine_start_date,
    m.medicine_end_date,
    m.medicine_status
FROM users u
JOIN medicines m
    ON u.user_id = m.user_id;


CREATE OR REPLACE VIEW treatment_details_view AS
SELECT
    t.treatment_id,
    t.user_id,
    t.treatment_name,
    t.treatment_status,
    t.organizer_layout,
    tm.treatment_medicine_id,
    tm.medicine_id,
    tm.medicine_name_snapshot,
    tm.dosage_snapshot,
    ds.dose_schedule_id,
    ds.dose_time,
    ds.dose_amount,
    ds.dose_frequency,
    ds.days_of_week,
    ds.is_active
FROM treatments t
LEFT JOIN treatment_medicines tm
    ON t.treatment_id = tm.treatment_id
LEFT JOIN dose_schedules ds
    ON tm.treatment_medicine_id = ds.treatment_medicine_id;


CREATE OR REPLACE VIEW dose_history_view AS
SELECT
    dl.dose_log_id,
    t.user_id,
    t.treatment_id,
    t.treatment_name,
    tm.treatment_medicine_id,
    tm.medicine_id,
    tm.medicine_name_snapshot,
    tm.dosage_snapshot,
    ds.dose_schedule_id,
    ds.dose_time,
    dl.scheduled_datetime,
    dl.taken_datetime,
    dl.dose_status,
    dl.dose_notes
FROM dose_logs dl
JOIN dose_schedules ds
    ON dl.dose_schedule_id = ds.dose_schedule_id
JOIN treatment_medicines tm
    ON ds.treatment_medicine_id = tm.treatment_medicine_id
JOIN treatments t
    ON tm.treatment_id = t.treatment_id;


-- ============================================================
-- 10. Example development queries
-- ============================================================
-- These are commented out on purpose.
-- Uncomment and adapt if you want test data.
--
-- INSERT INTO users (
--     user_first_name,
--     user_last_name,
--     user_email,
--     user_password_hash
-- )
-- VALUES (
--     'Carlos',
--     'Suarez',
--     'carlos@example.com',
--     'hashed_password_here'
-- );
--
-- INSERT INTO medicines (
--     user_id,
--     medicine_name,
--     medicine_dosage,
--     medicine_doctor,
--     medicine_start_date,
--     medicine_status
-- )
-- VALUES (
--     1,
--     'Example Medicine',
--     '500mg',
--     'Dr. Smith',
--     CURRENT_DATE,
--     'active'
-- );
--
-- INSERT INTO treatments (
--     user_id,
--     treatment_name,
--     treatment_description,
--     treatment_start_date,
--     treatment_status,
--     organizer_layout
-- )
-- VALUES (
--     1,
--     'Example Treatment',
--     'Demo treatment for development.',
--     CURRENT_DATE,
--     'active',
--     'weekly'
-- );
--
-- INSERT INTO treatment_medicines (
--     treatment_id,
--     medicine_id,
--     medicine_name_snapshot,
--     dosage_snapshot,
--     doctor_snapshot
-- )
-- SELECT
--     1,
--     medicine_id,
--     medicine_name,
--     medicine_dosage,
--     medicine_doctor
-- FROM medicines
-- WHERE medicine_id = 1;
--
-- INSERT INTO dose_schedules (
--     treatment_medicine_id,
--     dose_time,
--     dose_units,
--     dose_amount,
--     dose_frequency,
--     days_of_week
-- )
-- VALUES (
--     1,
--     '08:00',
--     1,
--     '1',
--     'daily',
--     ARRAY[0,1,2,3,4,5,6]::SMALLINT[]
-- );
--
-- INSERT INTO dose_logs (
--     dose_schedule_id,
--     scheduled_datetime,
--     taken_datetime,
--     dose_status
-- )
-- VALUES (
--     1,
--     CURRENT_DATE + TIME '08:00',
--     CURRENT_TIMESTAMP,
--     'taken'
-- );


-- ============================================================
-- End of Digital Pill database schema
-- ============================================================

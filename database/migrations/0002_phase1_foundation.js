/**
 * Phase 1 Foundation Migration:
 * Core tables, constraints, indexes, and empty Phase 3 coin/character tables.
 */
exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    CREATE EXTENSION IF NOT EXISTS pgcrypto;

    CREATE TABLE users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('student', 'faculty', 'admin')),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'blocked')),
      last_login TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE departments (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name TEXT NOT NULL,
      code TEXT NOT NULL UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE faculty (
      user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE RESTRICT,
      full_name TEXT NOT NULL,
      department_id UUID NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
      designation TEXT NOT NULL,
      hod_flag BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE students (
      user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE RESTRICT,
      usn TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      department_id UUID NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
      year INTEGER NOT NULL CHECK (year BETWEEN 1 AND 4),
      current_semester INTEGER NOT NULL CHECK (current_semester BETWEEN 1 AND 8),
      section TEXT NOT NULL,
      batch INTEGER NOT NULL,
      proctor_id UUID REFERENCES faculty(user_id) ON DELETE SET NULL,
      hide_from_leaderboard BOOLEAN NOT NULL DEFAULT FALSE,
      bio TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE external_accounts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      student_id UUID NOT NULL REFERENCES students(user_id) ON DELETE RESTRICT,
      platform TEXT NOT NULL CHECK (platform IN ('leetcode', 'github')),
      username TEXT NOT NULL,
      verification_code TEXT,
      verified_at TIMESTAMPTZ,
      last_synced_at TIMESTAMPTZ,
      oauth_connected BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT uq_external_accounts_student_platform UNIQUE (student_id, platform)
    );

    CREATE TABLE leetcode_snapshots (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      student_id UUID NOT NULL REFERENCES students(user_id) ON DELETE RESTRICT,
      snapshot_date DATE NOT NULL,
      easy_count INTEGER NOT NULL CHECK (easy_count >= 0),
      medium_count INTEGER NOT NULL CHECK (medium_count >= 0),
      hard_count INTEGER NOT NULL CHECK (hard_count >= 0),
      source TEXT NOT NULL DEFAULT 'synced' CHECK (source IN ('synced', 'manual')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT uq_leetcode_snapshots_student_date UNIQUE (student_id, snapshot_date)
    );

    CREATE TABLE streaks (
      student_id UUID PRIMARY KEY REFERENCES students(user_id) ON DELETE RESTRICT,
      current_streak INTEGER NOT NULL DEFAULT 0 CHECK (current_streak >= 0),
      longest_streak INTEGER NOT NULL DEFAULT 0 CHECK (longest_streak >= 0),
      last_active_date DATE,
      freezes_left INTEGER NOT NULL DEFAULT 2 CHECK (freezes_left BETWEEN 0 AND 2),
      last_freeze_refill_month TEXT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE coin_ledger (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      student_id UUID NOT NULL REFERENCES students(user_id) ON DELETE RESTRICT,
      amount INTEGER NOT NULL,
      reason TEXT NOT NULL,
      idempotency_key TEXT NOT NULL UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE characters (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name TEXT NOT NULL,
      rarity TEXT NOT NULL CHECK (rarity IN ('common', 'rare', 'epic', 'legendary')),
      price INTEGER NOT NULL CHECK (price > 0),
      asset_key TEXT NOT NULL,
      is_placeholder BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE student_characters (
      student_id UUID NOT NULL REFERENCES students(user_id) ON DELETE RESTRICT,
      character_id UUID NOT NULL REFERENCES characters(id) ON DELETE RESTRICT,
      is_equipped BOOLEAN NOT NULL DEFAULT FALSE,
      unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (student_id, character_id)
    );

    CREATE TABLE audit_logs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      entity TEXT NOT NULL,
      entity_id TEXT,
      metadata JSONB,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_users_role_status ON users (role, status);
    CREATE INDEX idx_students_dept_sec_batch ON students (department_id, section, batch);
    CREATE INDEX idx_leetcode_snapshots_student_date ON leetcode_snapshots (student_id, snapshot_date DESC);
    CREATE INDEX idx_leetcode_snapshots_date ON leetcode_snapshots (snapshot_date);
    CREATE INDEX idx_audit_logs_created_at ON audit_logs (created_at DESC);
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP TABLE IF EXISTS audit_logs;
    DROP TABLE IF EXISTS student_characters;
    DROP TABLE IF EXISTS characters;
    DROP TABLE IF EXISTS coin_ledger;
    DROP TABLE IF EXISTS streaks;
    DROP TABLE IF EXISTS leetcode_snapshots;
    DROP TABLE IF EXISTS external_accounts;
    DROP TABLE IF EXISTS students;
    DROP TABLE IF EXISTS faculty;
    DROP TABLE IF EXISTS departments;
    DROP TABLE IF EXISTS users;
  `);
};

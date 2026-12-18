/**
 * Assigned-Proctor academic verification workflow.
 *
 * Additive-only migration:
 * - Keeps existing CGPA/backlog values and 0013 verification statuses.
 * - Adds pending verification requests.
 * - Adds immutable verification history.
 * - Adds 'due' status for six-month re-verification.
 */
exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE students
      ADD COLUMN IF NOT EXISTS cgpa_verification_status TEXT NOT NULL DEFAULT 'not_submitted'
        CHECK (cgpa_verification_status IN ('not_submitted', 'pending', 'verified', 'rejected', 'due')),
      ADD COLUMN IF NOT EXISTS active_backlogs_verification_status TEXT NOT NULL DEFAULT 'not_submitted'
        CHECK (active_backlogs_verification_status IN ('not_submitted', 'pending', 'verified', 'rejected', 'due'));
  `);

  pgm.sql(`
    ALTER TABLE students
      DROP CONSTRAINT IF EXISTS students_cgpa_verification_status_check,
      DROP CONSTRAINT IF EXISTS students_active_backlogs_verification_status_check;

    ALTER TABLE students
      ADD CONSTRAINT students_cgpa_verification_status_check
        CHECK (cgpa_verification_status IN ('not_submitted', 'pending', 'verified', 'rejected', 'due')),
      ADD CONSTRAINT students_active_backlogs_verification_status_check
        CHECK (active_backlogs_verification_status IN ('not_submitted', 'pending', 'verified', 'rejected', 'due'));
  `);

  pgm.sql(`
    CREATE TABLE academic_verification_requests (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      student_id UUID NOT NULL REFERENCES students(user_id) ON DELETE RESTRICT,
      proctor_id UUID REFERENCES faculty(user_id) ON DELETE RESTRICT,
      cgpa NUMERIC(4,2) NOT NULL CHECK (cgpa >= 0 AND cgpa <= 10),
      active_backlogs INTEGER NOT NULL CHECK (active_backlogs >= 0),
      status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'verified', 'rejected', 'due')),
      rejection_reason TEXT NOT NULL DEFAULT '',
      submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      reviewed_at TIMESTAMPTZ,
      reviewed_by UUID REFERENCES users(id),
      due_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_academic_verification_requests_student
      ON academic_verification_requests(student_id, submitted_at DESC);
    CREATE INDEX idx_academic_verification_requests_proctor_status
      ON academic_verification_requests(proctor_id, status, submitted_at DESC);

    CREATE TABLE academic_verification_history (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      student_id UUID NOT NULL REFERENCES students(user_id) ON DELETE RESTRICT,
      request_id UUID REFERENCES academic_verification_requests(id) ON DELETE RESTRICT,
      cgpa NUMERIC(4,2) NOT NULL CHECK (cgpa >= 0 AND cgpa <= 10),
      active_backlogs INTEGER NOT NULL CHECK (active_backlogs >= 0),
      verifier_id UUID NOT NULL REFERENCES users(id),
      action TEXT NOT NULL CHECK (action IN ('approved', 'rejected', 'expired')),
      rejection_reason TEXT NOT NULL DEFAULT '',
      verified_at TIMESTAMPTZ NOT NULL,
      valid_until TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_academic_verification_history_student
      ON academic_verification_history(student_id, verified_at DESC);
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP TABLE IF EXISTS academic_verification_history;
    DROP TABLE IF EXISTS academic_verification_requests;

    ALTER TABLE students
      DROP CONSTRAINT IF EXISTS students_cgpa_verification_status_check,
      DROP CONSTRAINT IF EXISTS students_active_backlogs_verification_status_check;
  `);
};

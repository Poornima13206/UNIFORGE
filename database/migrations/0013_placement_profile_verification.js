/**
 * College placement profile-verification workflow.
 *
 * Additive-only migration. Existing CGPA/backlog values and verification
 * timestamps are preserved. It adds explicit submission, review and correction
 * states to the existing students row.
 */
exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE students
      ADD COLUMN IF NOT EXISTS cgpa_verification_status TEXT NOT NULL DEFAULT 'not_submitted'
        CHECK (cgpa_verification_status IN ('not_submitted', 'pending', 'verified', 'rejected')),
      ADD COLUMN IF NOT EXISTS active_backlogs_verification_status TEXT NOT NULL DEFAULT 'not_submitted'
        CHECK (active_backlogs_verification_status IN ('not_submitted', 'pending', 'verified', 'rejected')),
      ADD COLUMN IF NOT EXISTS cgpa_submitted_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS active_backlogs_submitted_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS cgpa_reviewed_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS active_backlogs_reviewed_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS cgpa_reviewed_by UUID REFERENCES users(id),
      ADD COLUMN IF NOT EXISTS active_backlogs_reviewed_by UUID REFERENCES users(id),
      ADD COLUMN IF NOT EXISTS cgpa_verification_remark TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS active_backlogs_verification_remark TEXT NOT NULL DEFAULT '';

    UPDATE students
    SET cgpa_verification_status =
      CASE
        WHEN cgpa IS NOT NULL AND cgpa_verified_at IS NOT NULL AND cgpa_verified_by IS NOT NULL
          THEN 'verified'
        WHEN cgpa IS NOT NULL THEN 'pending'
        ELSE 'not_submitted'
      END;

    UPDATE students
    SET active_backlogs_verification_status =
      CASE
        WHEN active_backlogs_verified_at IS NOT NULL AND active_backlogs_verified_by IS NOT NULL
          THEN 'verified'
        ELSE 'not_submitted'
      END;
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    ALTER TABLE students
      DROP COLUMN IF EXISTS cgpa_verification_remark,
      DROP COLUMN IF EXISTS active_backlogs_verification_remark,
      DROP COLUMN IF EXISTS cgpa_reviewed_by,
      DROP COLUMN IF EXISTS active_backlogs_reviewed_by,
      DROP COLUMN IF EXISTS cgpa_reviewed_at,
      DROP COLUMN IF EXISTS active_backlogs_reviewed_at,
      DROP COLUMN IF EXISTS cgpa_submitted_at,
      DROP COLUMN IF EXISTS active_backlogs_submitted_at,
      DROP COLUMN IF EXISTS active_backlogs_verification_status,
      DROP COLUMN IF EXISTS cgpa_verification_status;
  `);
};

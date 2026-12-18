/**
 * Additive contest and Alumni Talk enhancements.
 * Preserves all existing contest and alumni records.
 */
exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE contests
      ADD COLUMN IF NOT EXISTS contest_type TEXT NOT NULL DEFAULT 'weekly',
      ADD COLUMN IF NOT EXISTS instructions TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS contest_url TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS contest_date DATE,
      ADD COLUMN IF NOT EXISTS registration_deadline TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS duration_minutes INTEGER,
      ADD COLUMN IF NOT EXISTS target_batches JSONB NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS target_branch_ids UUID[] NOT NULL DEFAULT '{}'::uuid[],
      ADD COLUMN IF NOT EXISTS target_semesters JSONB NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'published'
        CHECK (status IN ('draft', 'published', 'closed', 'completed'));

    UPDATE contests
    SET contest_date = COALESCE(contest_date, (starts_at AT TIME ZONE 'Asia/Kolkata')::date),
        duration_minutes = COALESCE(
          duration_minutes,
          GREATEST(1, CEIL(EXTRACT(EPOCH FROM (ends_at - starts_at)) / 60)::int)
        );

    ALTER TABLE alumni_posts
      ADD COLUMN IF NOT EXISTS company_or_role TEXT,
      ADD COLUMN IF NOT EXISTS talk_date DATE,
      ADD COLUMN IF NOT EXISTS start_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS end_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS venue TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS meeting_link TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS registration_instructions TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS target_batches JSONB NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS target_branch_ids UUID[] NOT NULL DEFAULT '{}'::uuid[],
      ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'published'
        CHECK (status IN ('draft', 'published', 'closed'));

    UPDATE alumni_posts
    SET talk_date = COALESCE(talk_date, (posted_at AT TIME ZONE 'Asia/Kolkata')::date);
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    ALTER TABLE alumni_posts
      DROP COLUMN IF EXISTS status,
      DROP COLUMN IF EXISTS target_branch_ids,
      DROP COLUMN IF EXISTS target_batches,
      DROP COLUMN IF EXISTS registration_instructions,
      DROP COLUMN IF EXISTS meeting_link,
      DROP COLUMN IF EXISTS venue,
      DROP COLUMN IF EXISTS end_at,
      DROP COLUMN IF EXISTS start_at,
      DROP COLUMN IF EXISTS talk_date,
      DROP COLUMN IF EXISTS company_or_role;

    ALTER TABLE contests
      DROP COLUMN IF EXISTS status,
      DROP COLUMN IF EXISTS target_semesters,
      DROP COLUMN IF EXISTS target_branch_ids,
      DROP COLUMN IF EXISTS target_batches,
      DROP COLUMN IF EXISTS duration_minutes,
      DROP COLUMN IF EXISTS registration_deadline,
      DROP COLUMN IF EXISTS contest_date,
      DROP COLUMN IF EXISTS contest_url,
      DROP COLUMN IF EXISTS instructions,
      DROP COLUMN IF EXISTS contest_type;
  `);
};

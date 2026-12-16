/**
 * Phase 4 Career & Analytics Migration:
 * - resume_share_links (off by default, unguessable token, email/phone privacy flags)
 * - readiness_scores (weighted DSA, interview, projects, certificates)
 */
exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE resume_share_links (
      student_id UUID PRIMARY KEY REFERENCES students(user_id) ON DELETE RESTRICT,
      share_token TEXT NOT NULL UNIQUE,
      is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
      show_email BOOLEAN NOT NULL DEFAULT FALSE,
      show_phone BOOLEAN NOT NULL DEFAULT FALSE,
      phone TEXT NOT NULL DEFAULT '',
      headline TEXT NOT NULL DEFAULT '',
      excluded_cert_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
      excluded_repo_names JSONB NOT NULL DEFAULT '[]'::jsonb,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE readiness_scores (
      student_id UUID PRIMARY KEY REFERENCES students(user_id) ON DELETE RESTRICT,
      dsa_score NUMERIC(5,2) NOT NULL DEFAULT 0,
      interview_score NUMERIC(5,2),
      projects_score NUMERIC(5,2) NOT NULL DEFAULT 0,
      certificates_score NUMERIC(5,2) NOT NULL DEFAULT 0,
      total_score NUMERIC(5,2) NOT NULL DEFAULT 0,
      provisional BOOLEAN NOT NULL DEFAULT TRUE,
      missing_components JSONB NOT NULL DEFAULT '[]'::jsonb,
      computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_resume_share_links_token ON resume_share_links (share_token) WHERE is_enabled = TRUE;
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP TABLE IF EXISTS readiness_scores;
    DROP TABLE IF EXISTS resume_share_links;
  `);
};

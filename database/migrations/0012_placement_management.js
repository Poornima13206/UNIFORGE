/**
 * Phase 7 College Placement Management:
 * - Additive placement opportunity and application tables
 * - Protected, separately verified CGPA and backlog fields
 * - Expanded notification types
 *
 * This migration is forward-only and additive. It does not modify or remove
 * existing student, account, certificate, interview, points, activity or
 * notification records.
 */
exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE students
      ADD COLUMN IF NOT EXISTS cgpa NUMERIC(4,2),
      ADD COLUMN IF NOT EXISTS active_backlogs INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS cgpa_verified_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS cgpa_verified_by UUID REFERENCES users(id),
      ADD COLUMN IF NOT EXISTS active_backlogs_verified_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS active_backlogs_verified_by UUID REFERENCES users(id);

    ALTER TABLE students
      ADD CONSTRAINT students_cgpa_check
      CHECK (cgpa IS NULL OR (cgpa >= 0 AND cgpa <= 10));

    ALTER TABLE students
      ADD CONSTRAINT students_active_backlogs_check
      CHECK (active_backlogs >= 0);

    CREATE TABLE placement_opportunities (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      publisher_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      responsible_publisher_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      company_name TEXT NOT NULL,
      company_logo_url TEXT NOT NULL DEFAULT '',
      job_title TEXT NOT NULL,
      company_description TEXT NOT NULL DEFAULT '',
      job_description TEXT NOT NULL,
      eligible_batches JSONB NOT NULL DEFAULT '[]'::jsonb,
      eligible_branch_ids UUID[] NOT NULL DEFAULT '{}'::uuid[],
      minimum_cgpa NUMERIC(4,2),
      maximum_backlogs INTEGER,
      required_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
      other_eligibility_requirements TEXT NOT NULL DEFAULT '',
      salary_or_stipend TEXT NOT NULL DEFAULT '',
      company_visit_date DATE,
      application_open_date DATE NOT NULL,
      application_close_date DATE NOT NULL,
      additional_instructions TEXT NOT NULL DEFAULT '',
      official_company_url TEXT NOT NULL DEFAULT '',
      allow_exceptions BOOLEAN NOT NULL DEFAULT FALSE,
      status TEXT NOT NULL DEFAULT 'upcoming'
        CHECK (status IN ('upcoming', 'open', 'closed', 'completed')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT placement_application_dates_check
        CHECK (application_open_date <= application_close_date),
      CONSTRAINT placement_minimum_cgpa_check
        CHECK (minimum_cgpa IS NULL OR (minimum_cgpa >= 0 AND minimum_cgpa <= 10)),
      CONSTRAINT placement_maximum_backlogs_check
        CHECK (maximum_backlogs IS NULL OR maximum_backlogs >= 0)
    );

    CREATE INDEX idx_placement_opportunities_status ON placement_opportunities(status);
    CREATE INDEX idx_placement_opportunities_close_date ON placement_opportunities(application_close_date);
    CREATE INDEX idx_placement_opportunities_publisher ON placement_opportunities(publisher_id);
    CREATE INDEX idx_placement_opportunities_responsible ON placement_opportunities(responsible_publisher_id);
    CREATE INDEX idx_placement_opportunities_batches ON placement_opportunities USING GIN (eligible_batches);

    CREATE TABLE placement_applications (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      opportunity_id UUID NOT NULL REFERENCES placement_opportunities(id) ON DELETE RESTRICT,
      student_id UUID NOT NULL REFERENCES students(user_id) ON DELETE RESTRICT,
      technical_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
      experience_projects TEXT NOT NULL DEFAULT '',
      resume_file_key TEXT NOT NULL,
      resume_mime_type TEXT NOT NULL,
      resume_size_bytes INTEGER NOT NULL,
      additional_info TEXT NOT NULL DEFAULT '',
      cgpa_snapshot NUMERIC(4,2),
      active_backlogs_snapshot INTEGER,
      eligibility_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
      exception_requested BOOLEAN NOT NULL DEFAULT FALSE,
      status TEXT NOT NULL DEFAULT 'submitted'
        CHECK (status IN ('submitted', 'under_review', 'shortlisted', 'rejected', 'selected')),
      internal_remarks TEXT NOT NULL DEFAULT '',
      reviewed_by UUID REFERENCES users(id),
      submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      reviewed_at TIMESTAMPTZ,
      CONSTRAINT uq_placement_application_opportunity_student
        UNIQUE (opportunity_id, student_id),
      CONSTRAINT placement_resume_size_check
        CHECK (resume_size_bytes > 0 AND resume_size_bytes <= 5242880)
    );

    CREATE INDEX idx_placement_applications_opportunity ON placement_applications(opportunity_id);
    CREATE INDEX idx_placement_applications_student ON placement_applications(student_id);
    CREATE INDEX idx_placement_applications_status ON placement_applications(status);
    CREATE INDEX idx_placement_applications_submitted ON placement_applications(submitted_at DESC);

    ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
    ALTER TABLE notifications
      ADD CONSTRAINT notifications_type_check
      CHECK (type IN (
        'certificate_submitted', 'certificate_decision', 'announcement', 'proctor_alert', 'proctee_message',
        'connection_request', 'connection_accepted', 'quiz_result', 'achievement_unlocked',
        'coin_reward', 'badge_earned', 'roadmap_milestone', 'contest_upcoming', 'account_issue',
        'placement_published', 'placement_application_received', 'placement_status_changed'
      ));
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
    ALTER TABLE notifications
      ADD CONSTRAINT notifications_type_check
      CHECK (type IN (
        'certificate_submitted', 'certificate_decision', 'announcement', 'proctor_alert', 'proctee_message',
        'connection_request', 'connection_accepted', 'quiz_result', 'achievement_unlocked',
        'coin_reward', 'badge_earned', 'roadmap_milestone', 'contest_upcoming', 'account_issue'
      ));

    DROP TABLE IF EXISTS placement_applications;
    DROP TABLE IF EXISTS placement_opportunities;

    ALTER TABLE students
      DROP CONSTRAINT IF EXISTS students_active_backlogs_check,
      DROP CONSTRAINT IF EXISTS students_cgpa_check,
      DROP COLUMN IF EXISTS cgpa_verified_by,
      DROP COLUMN IF EXISTS cgpa_verified_at,
      DROP COLUMN IF EXISTS active_backlogs_verified_by,
      DROP COLUMN IF EXISTS active_backlogs_verified_at,
      DROP COLUMN IF EXISTS active_backlogs,
      DROP COLUMN IF EXISTS cgpa;
  `);
};

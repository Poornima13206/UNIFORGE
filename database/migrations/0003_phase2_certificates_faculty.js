/**
 * Phase 2 Certificates, Announcements, and Notifications Migration.
 */
exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE certificates (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      student_id UUID NOT NULL REFERENCES students(user_id) ON DELETE RESTRICT,
      reviewer_id UUID NOT NULL REFERENCES faculty(user_id) ON DELETE RESTRICT,
      title TEXT NOT NULL,
      submission_type TEXT NOT NULL DEFAULT 'certificate' CHECK (submission_type IN ('certificate', 'leetcode_screenshot')),
      category TEXT NOT NULL CHECK (category IN ('technical', 'sports', 'cultural', 'research', 'internship')),
      level TEXT NOT NULL CHECK (level IN ('college', 'state', 'national', 'international')),
      result TEXT NOT NULL CHECK (result IN ('participation', 'winner', 'runner-up')),
      issue_date DATE NOT NULL,
      academic_year TEXT NOT NULL,
      file_key TEXT NOT NULL,
      file_mime TEXT NOT NULL,
      file_size INTEGER NOT NULL CHECK (file_size > 0),
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'withdrawn')),
      reviewer_comment TEXT,
      reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
      review_time TIMESTAMPTZ,
      uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE announcements (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      author_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'update' CHECK (type IN ('update', 'event')),
      event_date DATE,
      target_type TEXT NOT NULL CHECK (target_type IN ('everyone', 'semester', 'proctee_group')),
      target_value TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE notifications (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      recipient_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK (type IN ('certificate_submitted', 'certificate_decision', 'announcement', 'proctor_alert', 'proctee_message')),
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      reference_id UUID,
      inactivity_period_key TEXT,
      is_read BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_certificates_status ON certificates (status);
    CREATE INDEX idx_certificates_student_status ON certificates (student_id, status);
    CREATE INDEX idx_certificates_reviewer_status ON certificates (reviewer_id, status);
    CREATE INDEX idx_announcements_target ON announcements (target_type, target_value, created_at DESC);
    CREATE INDEX idx_notifications_recipient_read ON notifications (recipient_id, is_read, created_at DESC);
    CREATE UNIQUE INDEX uq_notifications_inactivity_dedupe
      ON notifications (recipient_id, reference_id, inactivity_period_key)
      WHERE inactivity_period_key IS NOT NULL;
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP TABLE IF EXISTS notifications;
    DROP TABLE IF EXISTS announcements;
    DROP TABLE IF EXISTS certificates;
  `);
};

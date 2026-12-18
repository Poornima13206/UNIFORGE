/**
 * Additive certificate repository and announcement targeting support.
 *
 * Preserves existing certificates, files, owners, submissions and reviews.
 * Adds access requests and certificate verification history without
 * transferring ownership or deleting any existing record.
 */
exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE certificates
      ADD COLUMN IF NOT EXISTS owned_by_proctor_id UUID REFERENCES faculty(user_id) ON DELETE RESTRICT,
      ADD COLUMN IF NOT EXISTS assigned_proctor_at_submission UUID REFERENCES faculty(user_id) ON DELETE RESTRICT,
      ADD COLUMN IF NOT EXISTS semester INTEGER,
      ADD COLUMN IF NOT EXISTS approval_date TIMESTAMPTZ;

    ALTER TABLE certificates ALTER COLUMN reviewer_id DROP NOT NULL;

    UPDATE certificates c
    SET owned_by_proctor_id = COALESCE(c.owned_by_proctor_id, c.reviewer_id),
        assigned_proctor_at_submission = COALESCE(
          c.assigned_proctor_at_submission,
          c.reviewer_id
        );

    CREATE TABLE IF NOT EXISTS certificate_verification_history (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      certificate_id UUID NOT NULL REFERENCES certificates(id) ON DELETE RESTRICT,
      previous_status TEXT,
      new_status TEXT NOT NULL,
      action_by UUID REFERENCES users(id),
      comment TEXT NOT NULL DEFAULT '',
      admin_override BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_certificate_verification_history_cert
      ON certificate_verification_history(certificate_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS certificate_access_requests (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      certificate_id UUID NOT NULL REFERENCES certificates(id) ON DELETE RESTRICT,
      requester_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      assigned_proctor_id UUID REFERENCES faculty(user_id) ON DELETE RESTRICT,
      status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected')),
      reason TEXT NOT NULL DEFAULT '',
      response_comment TEXT NOT NULL DEFAULT '',
      reviewed_by UUID REFERENCES users(id),
      requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      reviewed_at TIMESTAMPTZ,
      UNIQUE (certificate_id, requester_id)
    );

    CREATE INDEX IF NOT EXISTS idx_certificate_access_request_proctor
      ON certificate_access_requests(assigned_proctor_id, status, requested_at DESC);

    ALTER TABLE announcements
      ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'announcement',
      ADD COLUMN IF NOT EXISTS deadline_date DATE,
      ADD COLUMN IF NOT EXISTS target_batches JSONB NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS target_branch_ids UUID[] NOT NULL DEFAULT '{}'::uuid[];

    ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
    ALTER TABLE notifications
      ADD CONSTRAINT notifications_type_check
      CHECK (type IN (
        'certificate_submitted', 'certificate_decision', 'announcement', 'proctor_alert', 'proctee_message',
        'connection_request', 'connection_accepted', 'quiz_result', 'achievement_unlocked',
        'coin_reward', 'badge_earned', 'roadmap_milestone', 'contest_upcoming', 'account_issue',
        'placement_published', 'placement_application_received', 'placement_status_changed',
        'quiz_published', 'quiz_submitted', 'quiz_results_published',
        'certificate_access_requested', 'certificate_access_decision'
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
        'coin_reward', 'badge_earned', 'roadmap_milestone', 'contest_upcoming', 'account_issue',
        'placement_published', 'placement_application_received', 'placement_status_changed',
        'quiz_published', 'quiz_submitted', 'quiz_results_published'
      ));

    ALTER TABLE announcements
      DROP COLUMN IF EXISTS target_branch_ids,
      DROP COLUMN IF EXISTS target_batches,
      DROP COLUMN IF EXISTS deadline_date,
      DROP COLUMN IF EXISTS category;

    DROP TABLE IF EXISTS certificate_access_requests;
    DROP TABLE IF EXISTS certificate_verification_history;

    ALTER TABLE certificates
      DROP COLUMN IF EXISTS approval_date,
      DROP COLUMN IF EXISTS semester,
      DROP COLUMN IF EXISTS assigned_proctor_at_submission,
      DROP COLUMN IF EXISTS owned_by_proctor_id;
  `);
};

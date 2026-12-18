/**
 * Dedicated managed quiz feature.
 *
 * Additive-only: preserves existing quiz practice questions and attempts.
 * Adds faculty-created scheduled quizzes, target assignments, submissions,
 * short-answer grading and result-release state.
 */
exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE managed_quizzes (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      faculty_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      title TEXT NOT NULL,
      subject TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      instructions TEXT NOT NULL DEFAULT '',
      duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
      start_at TIMESTAMPTZ NOT NULL,
      end_at TIMESTAMPTZ NOT NULL,
      target_batches JSONB NOT NULL DEFAULT '[]'::jsonb,
      target_branch_ids UUID[] NOT NULL DEFAULT '{}'::uuid[],
      target_years JSONB NOT NULL DEFAULT '[]'::jsonb,
      target_semesters JSONB NOT NULL DEFAULT '[]'::jsonb,
      total_marks NUMERIC(8,2) NOT NULL DEFAULT 0 CHECK (total_marks >= 0),
      passing_marks NUMERIC(8,2) NOT NULL DEFAULT 0 CHECK (passing_marks >= 0),
      max_attempts INTEGER NOT NULL DEFAULT 1 CHECK (max_attempts > 0),
      release_results_immediately BOOLEAN NOT NULL DEFAULT FALSE,
      results_released BOOLEAN NOT NULL DEFAULT FALSE,
      status TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'published', 'closed')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT managed_quiz_schedule_check CHECK (start_at < end_at)
    );

    CREATE INDEX idx_managed_quizzes_faculty ON managed_quizzes(faculty_id, created_at DESC);
    CREATE INDEX idx_managed_quizzes_status_schedule ON managed_quizzes(status, start_at, end_at);

    CREATE TABLE managed_quiz_questions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      quiz_id UUID NOT NULL REFERENCES managed_quizzes(id) ON DELETE CASCADE,
      position INTEGER NOT NULL CHECK (position > 0),
      question_type TEXT NOT NULL CHECK (question_type IN ('mcq', 'multiple_select', 'true_false', 'short_answer')),
      question_text TEXT NOT NULL,
      options JSONB NOT NULL DEFAULT '[]'::jsonb,
      correct_answers JSONB NOT NULL DEFAULT '[]'::jsonb,
      evaluation_criteria TEXT NOT NULL DEFAULT '',
      marks NUMERIC(8,2) NOT NULL DEFAULT 1 CHECK (marks >= 0),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT uq_managed_quiz_question_position UNIQUE (quiz_id, position)
    );

    CREATE TABLE managed_quiz_attempts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      quiz_id UUID NOT NULL REFERENCES managed_quizzes(id) ON DELETE RESTRICT,
      student_id UUID NOT NULL REFERENCES students(user_id) ON DELETE RESTRICT,
      attempt_number INTEGER NOT NULL DEFAULT 1 CHECK (attempt_number > 0),
      status TEXT NOT NULL DEFAULT 'in_progress'
        CHECK (status IN ('in_progress', 'submitted', 'expired', 'manual_review')),
      answers JSONB NOT NULL DEFAULT '{}'::jsonb,
      objective_marks NUMERIC(8,2) NOT NULL DEFAULT 0,
      manual_marks NUMERIC(8,2),
      marks_obtained NUMERIC(8,2),
      started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      submitted_at TIMESTAMPTZ,
      expires_at TIMESTAMPTZ NOT NULL,
      total_marks_snapshot NUMERIC(8,2) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT uq_managed_quiz_attempt UNIQUE (quiz_id, student_id, attempt_number)
    );

    CREATE INDEX idx_managed_quiz_attempts_quiz ON managed_quiz_attempts(quiz_id, submitted_at DESC);
    CREATE INDEX idx_managed_quiz_attempts_student ON managed_quiz_attempts(student_id, started_at DESC);

    CREATE TABLE managed_quiz_answer_reviews (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      attempt_id UUID NOT NULL REFERENCES managed_quiz_attempts(id) ON DELETE CASCADE,
      question_id UUID NOT NULL REFERENCES managed_quiz_questions(id) ON DELETE RESTRICT,
      answer JSONB NOT NULL DEFAULT 'null'::jsonb,
      is_correct BOOLEAN,
      marks_awarded NUMERIC(8,2) NOT NULL DEFAULT 0,
      faculty_feedback TEXT NOT NULL DEFAULT '',
      requires_manual_review BOOLEAN NOT NULL DEFAULT FALSE,
      reviewed_by UUID REFERENCES users(id),
      reviewed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT uq_managed_quiz_answer_attempt_question UNIQUE (attempt_id, question_id)
    );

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
        'placement_published', 'placement_application_received', 'placement_status_changed'
      ));

    DROP TABLE IF EXISTS managed_quiz_answer_reviews;
    DROP TABLE IF EXISTS managed_quiz_attempts;
    DROP TABLE IF EXISTS managed_quiz_questions;
    DROP TABLE IF EXISTS managed_quizzes;
  `);
};

/**
 * Uniforge Enhancements Migration (0009):
 * Adds schema support for:
 * - Extended student profile & privacy settings
 * - Custom learning resources & project roadmap tracker
 * - Expanded quiz subjects & interview categories/difficulty
 * - Student portfolio items & resume settings
 * - Character level requirements & descriptions
 * - Certificate issuing organization, activity feed (likes/comments), and expanded notification types
 * - GitHub recent_activity JSONB for genuine contribution heatmap events
 */
exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE students
      ADD COLUMN IF NOT EXISTS avatar_url TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS headline TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS skills JSONB NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS interests JSONB NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS github_url TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS linkedin_url TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS portfolio_url TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS profile_visibility TEXT NOT NULL DEFAULT 'college'
        CHECK (profile_visibility IN ('college', 'connections', 'private')),
      ADD COLUMN IF NOT EXISTS portfolio_visibility BOOLEAN NOT NULL DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS contact_visibility BOOLEAN NOT NULL DEFAULT FALSE;

    ALTER TABLE github_stats
      ADD COLUMN IF NOT EXISTS avatar_url TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS profile_bio TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS recent_activity JSONB NOT NULL DEFAULT '[]'::jsonb;

    CREATE TABLE IF NOT EXISTS student_learning_resources (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      student_id UUID NOT NULL REFERENCES students(user_id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      url TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'DSA',
      description TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_learning_resources_student ON student_learning_resources (student_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS student_project_roadmap (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      student_id UUID NOT NULL REFERENCES students(user_id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN (
        'Beginner Projects', 'Intermediate Projects', 'Advanced Projects', 'AI/ML Projects', 'Full Stack Projects'
      )),
      status TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'in_progress', 'completed')),
      github_url TEXT NOT NULL DEFAULT '',
      live_url TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      completed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_project_roadmap_student ON student_project_roadmap (student_id, created_at DESC);

    ALTER TABLE quiz_questions DROP CONSTRAINT IF EXISTS quiz_questions_subject_check;
    ALTER TABLE quiz_questions
      ADD CONSTRAINT quiz_questions_subject_check
      CHECK (subject IN ('OS', 'DBMS', 'CN', 'OOP', 'aptitude', 'Java', 'Python', 'DSA'));

    ALTER TABLE quiz_attempts
      ADD COLUMN IF NOT EXISTS time_taken_seconds INTEGER;

    ALTER TABLE interview_sessions
      ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'technical',
      ADD COLUMN IF NOT EXISTS difficulty TEXT NOT NULL DEFAULT 'medium';

    CREATE TABLE IF NOT EXISTS student_portfolio_items (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      student_id UUID NOT NULL REFERENCES students(user_id) ON DELETE CASCADE,
      category TEXT NOT NULL CHECK (category IN (
        'project', 'github_repo', 'research_paper', 'skill', 'certification',
        'internship', 'hackathon', 'achievement', 'workshop', 'publication', 'extracurricular'
      )),
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      url TEXT NOT NULL DEFAULT '',
      secondary_url TEXT NOT NULL DEFAULT '',
      item_date DATE,
      metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_portfolio_items_student_cat ON student_portfolio_items (student_id, category, created_at DESC);

    ALTER TABLE resume_share_links
      ADD COLUMN IF NOT EXISTS introduction TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS public_profile_visible BOOLEAN NOT NULL DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS template TEXT NOT NULL DEFAULT 'classic',
      ADD COLUMN IF NOT EXISTS excluded_portfolio_ids JSONB NOT NULL DEFAULT '[]'::jsonb;

    ALTER TABLE characters
      ADD COLUMN IF NOT EXISTS min_level INTEGER NOT NULL DEFAULT 1,
      ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '';

    ALTER TABLE certificates
      ADD COLUMN IF NOT EXISTS issuing_organization TEXT NOT NULL DEFAULT '';

    CREATE TABLE IF NOT EXISTS activity_feed_events (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      student_id UUID NOT NULL REFERENCES students(user_id) ON DELETE CASCADE,
      event_type TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
      is_public BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_activity_feed_created ON activity_feed_events (created_at DESC);

    CREATE TABLE IF NOT EXISTS activity_feed_likes (
      event_id UUID NOT NULL REFERENCES activity_feed_events(id) ON DELETE CASCADE,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (event_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS activity_feed_comments (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      event_id UUID NOT NULL REFERENCES activity_feed_events(id) ON DELETE CASCADE,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_activity_feed_comments_event ON activity_feed_comments (event_id, created_at ASC);

    ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
    ALTER TABLE notifications
      ADD CONSTRAINT notifications_type_check
      CHECK (type IN (
        'certificate_submitted', 'certificate_decision', 'announcement', 'proctor_alert', 'proctee_message',
        'connection_request', 'connection_accepted', 'quiz_result', 'achievement_unlocked',
        'coin_reward', 'badge_earned', 'roadmap_milestone', 'contest_upcoming', 'account_issue'
      ));
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
    ALTER TABLE notifications
      ADD CONSTRAINT notifications_type_check
      CHECK (type IN ('certificate_submitted', 'certificate_decision', 'announcement', 'proctor_alert', 'proctee_message'));

    DROP TABLE IF EXISTS activity_feed_comments;
    DROP TABLE IF EXISTS activity_feed_likes;
    DROP TABLE IF EXISTS activity_feed_events;
    ALTER TABLE certificates DROP COLUMN IF EXISTS issuing_organization;
    ALTER TABLE characters DROP COLUMN IF EXISTS description, DROP COLUMN IF EXISTS min_level;
    ALTER TABLE resume_share_links
      DROP COLUMN IF EXISTS excluded_portfolio_ids,
      DROP COLUMN IF EXISTS template,
      DROP COLUMN IF EXISTS public_profile_visible,
      DROP COLUMN IF EXISTS introduction;
    DROP TABLE IF EXISTS student_portfolio_items;
    ALTER TABLE interview_sessions DROP COLUMN IF EXISTS difficulty, DROP COLUMN IF EXISTS category;
    ALTER TABLE quiz_attempts DROP COLUMN IF EXISTS time_taken_seconds;
    ALTER TABLE quiz_questions DROP CONSTRAINT IF EXISTS quiz_questions_subject_check;
    ALTER TABLE quiz_questions
      ADD CONSTRAINT quiz_questions_subject_check
      CHECK (subject IN ('OS', 'DBMS', 'CN', 'OOP', 'aptitude'));
    DROP TABLE IF EXISTS student_project_roadmap;
    DROP TABLE IF EXISTS student_learning_resources;
    ALTER TABLE github_stats
      DROP COLUMN IF EXISTS recent_activity,
      DROP COLUMN IF EXISTS profile_bio,
      DROP COLUMN IF EXISTS avatar_url;
    ALTER TABLE students
      DROP COLUMN IF EXISTS contact_visibility,
      DROP COLUMN IF EXISTS portfolio_visibility,
      DROP COLUMN IF EXISTS profile_visibility,
      DROP COLUMN IF EXISTS portfolio_url,
      DROP COLUMN IF EXISTS linkedin_url,
      DROP COLUMN IF EXISTS github_url,
      DROP COLUMN IF EXISTS interests,
      DROP COLUMN IF EXISTS skills,
      DROP COLUMN IF EXISTS headline,
      DROP COLUMN IF EXISTS avatar_url;
  `);
};

/**
 * Phase 3 Engagement Migration:
 * Roadmap, GitHub stats, Badges & XP, Connections, Reports/Blocks, Contests,
 * Alumni posts, Solved LeetCode slugs, and Achievers Meet / Best Outgoing tables.
 */
exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE roadmap_items (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      track TEXT NOT NULL DEFAULT 'dsa_sde',
      topic TEXT NOT NULL,
      item_order INTEGER NOT NULL,
      problem_title TEXT NOT NULL,
      problem_slug TEXT,
      link TEXT NOT NULL,
      difficulty TEXT NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard', 'project')),
      source_platform TEXT NOT NULL CHECK (source_platform IN ('leetcode', 'gfg', 'coding_ninjas', 'github', 'other')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT uq_roadmap_items_track_order_title UNIQUE (track, item_order, problem_title)
    );

    CREATE TABLE student_roadmap_progress (
      student_id UUID NOT NULL REFERENCES students(user_id) ON DELETE RESTRICT,
      roadmap_item_id UUID NOT NULL REFERENCES roadmap_items(id) ON DELETE CASCADE,
      completed_via TEXT NOT NULL CHECK (completed_via IN ('auto_sync', 'manual', 'github_repo')),
      repo_url TEXT,
      completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (student_id, roadmap_item_id)
    );

    CREATE TABLE solved_leetcode_slugs (
      student_id UUID NOT NULL REFERENCES students(user_id) ON DELETE RESTRICT,
      problem_slug TEXT NOT NULL,
      solved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (student_id, problem_slug)
    );

    CREATE TABLE github_stats (
      student_id UUID PRIMARY KEY REFERENCES students(user_id) ON DELETE RESTRICT,
      username TEXT NOT NULL,
      public_repos INTEGER NOT NULL DEFAULT 0,
      total_commits INTEGER NOT NULL DEFAULT 0,
      languages JSONB NOT NULL DEFAULT '[]'::jsonb,
      repositories JSONB NOT NULL DEFAULT '[]'::jsonb,
      last_synced_at TIMESTAMPTZ,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE student_xp (
      student_id UUID PRIMARY KEY REFERENCES students(user_id) ON DELETE RESTRICT,
      total_xp INTEGER NOT NULL DEFAULT 0 CHECK (total_xp >= 0),
      level INTEGER NOT NULL DEFAULT 1 CHECK (level >= 1),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE xp_events (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      student_id UUID NOT NULL REFERENCES students(user_id) ON DELETE RESTRICT,
      amount INTEGER NOT NULL,
      reason TEXT NOT NULL,
      idempotency_key TEXT NOT NULL UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE badges (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      criteria_type TEXT NOT NULL,
      threshold INTEGER NOT NULL DEFAULT 1,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE student_badges (
      student_id UUID NOT NULL REFERENCES students(user_id) ON DELETE RESTRICT,
      badge_id UUID NOT NULL REFERENCES badges(id) ON DELETE CASCADE,
      awarded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (student_id, badge_id)
    );

    CREATE TABLE connections (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      requester_id UUID NOT NULL REFERENCES students(user_id) ON DELETE RESTRICT,
      addressee_id UUID NOT NULL REFERENCES students(user_id) ON DELETE RESTRICT,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT chk_connections_not_self CHECK (requester_id <> addressee_id),
      CONSTRAINT uq_connections_pair UNIQUE (requester_id, addressee_id)
    );

    CREATE TABLE blocks (
      blocker_id UUID NOT NULL REFERENCES students(user_id) ON DELETE RESTRICT,
      blocked_id UUID NOT NULL REFERENCES students(user_id) ON DELETE RESTRICT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT chk_blocks_not_self CHECK (blocker_id <> blocked_id),
      PRIMARY KEY (blocker_id, blocked_id)
    );

    CREATE TABLE reports (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      reporter_id UUID NOT NULL REFERENCES students(user_id) ON DELETE RESTRICT,
      target_user_id UUID NOT NULL REFERENCES students(user_id) ON DELETE RESTRICT,
      connection_id UUID REFERENCES connections(id) ON DELETE SET NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
      resolution_note TEXT,
      resolved_by UUID REFERENCES users(id) ON DELETE SET NULL,
      resolved_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE contests (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      starts_at TIMESTAMPTZ NOT NULL,
      ends_at TIMESTAMPTZ NOT NULL,
      problems JSONB NOT NULL DEFAULT '[]'::jsonb,
      created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE contest_scores (
      contest_id UUID NOT NULL REFERENCES contests(id) ON DELETE CASCADE,
      student_id UUID NOT NULL REFERENCES students(user_id) ON DELETE RESTRICT,
      problems_solved INTEGER NOT NULL DEFAULT 0,
      solved_slugs JSONB NOT NULL DEFAULT '[]'::jsonb,
      earliest_finish_at TIMESTAMPTZ,
      joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (contest_id, student_id)
    );

    CREATE TABLE alumni_posts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      author_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      title TEXT NOT NULL,
      speaker_name TEXT NOT NULL,
      speaker_batch TEXT,
      company_or_role TEXT,
      summary TEXT NOT NULL,
      link TEXT,
      posted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE achievers_shortlists (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      academic_year TEXT NOT NULL,
      list_type TEXT NOT NULL CHECK (list_type IN ('achievers_meet', 'best_outgoing')),
      student_id UUID NOT NULL REFERENCES students(user_id) ON DELETE RESTRICT,
      department_id UUID NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
      shortlisted_by UUID NOT NULL REFERENCES faculty(user_id) ON DELETE RESTRICT,
      notes TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT uq_achievers_shortlists_unique UNIQUE (academic_year, list_type, student_id)
    );

    CREATE TABLE achievers_finalizations (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      academic_year TEXT NOT NULL,
      list_type TEXT NOT NULL CHECK (list_type IN ('achievers_meet', 'best_outgoing')),
      cutoff_date DATE NOT NULL,
      is_locked BOOLEAN NOT NULL DEFAULT FALSE,
      finalized_by UUID REFERENCES users(id) ON DELETE SET NULL,
      finalized_at TIMESTAMPTZ,
      snapshot_data JSONB,
      CONSTRAINT uq_achievers_finalizations_year_type UNIQUE (academic_year, list_type)
    );

    CREATE INDEX idx_roadmap_items_track_order ON roadmap_items (track, item_order);
    CREATE INDEX idx_connections_addressee_status ON connections (addressee_id, status);
    CREATE INDEX idx_reports_status ON reports (status, created_at DESC);
    CREATE INDEX idx_contests_dates ON contests (starts_at, ends_at);
    CREATE INDEX idx_achievers_shortlists_year_type ON achievers_shortlists (academic_year, list_type, department_id);
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP TABLE IF EXISTS achievers_finalizations;
    DROP TABLE IF EXISTS achievers_shortlists;
    DROP TABLE IF EXISTS alumni_posts;
    DROP TABLE IF EXISTS contest_scores;
    DROP TABLE IF EXISTS contests;
    DROP TABLE IF EXISTS reports;
    DROP TABLE IF EXISTS blocks;
    DROP TABLE IF EXISTS connections;
    DROP TABLE IF EXISTS student_badges;
    DROP TABLE IF EXISTS badges;
    DROP TABLE IF EXISTS xp_events;
    DROP TABLE IF EXISTS student_xp;
    DROP TABLE IF EXISTS github_stats;
    DROP TABLE IF EXISTS solved_leetcode_slugs;
    DROP TABLE IF EXISTS student_roadmap_progress;
    DROP TABLE IF EXISTS roadmap_items;
  `);
};

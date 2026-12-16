/**
 * Phase 5 Quiz Engine, Weak-Topic Detection, pgvector RAG, and AI Interview Migration.
 */
exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    CREATE EXTENSION IF NOT EXISTS vector;

    CREATE TABLE quiz_questions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      subject TEXT NOT NULL CHECK (subject IN ('OS', 'DBMS', 'CN', 'OOP', 'aptitude')),
      topic TEXT NOT NULL,
      question_text TEXT NOT NULL,
      options JSONB NOT NULL,
      correct_index INTEGER NOT NULL CHECK (correct_index BETWEEN 0 AND 3),
      difficulty TEXT NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard')),
      explanation TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE quiz_attempts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      student_id UUID NOT NULL REFERENCES students(user_id) ON DELETE RESTRICT,
      subject TEXT NOT NULL,
      topic TEXT,
      mode TEXT NOT NULL CHECK (mode IN ('practice', 'timed_test')),
      question_ids JSONB NOT NULL,
      answers JSONB,
      score INTEGER,
      total_questions INTEGER NOT NULL,
      points_awarded INTEGER NOT NULL DEFAULT 0,
      started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      expires_at TIMESTAMPTZ,
      submitted_at TIMESTAMPTZ
    );

    CREATE TABLE student_knowledge_chunks (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      student_id UUID NOT NULL REFERENCES students(user_id) ON DELETE CASCADE,
      source_type TEXT NOT NULL CHECK (source_type IN ('roadmap', 'solved_problem', 'quiz', 'project')),
      source_ref TEXT NOT NULL,
      chunk_text TEXT NOT NULL,
      embedding vector(384) NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT uq_student_knowledge_chunk UNIQUE (student_id, source_type, source_ref)
    );

    CREATE TABLE interview_sessions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      student_id UUID NOT NULL REFERENCES students(user_id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'expired', 'insufficient_material')),
      turn_count INTEGER NOT NULL DEFAULT 0,
      max_turns INTEGER NOT NULL DEFAULT 8,
      retrieved_chunk_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
      started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      expires_at TIMESTAMPTZ NOT NULL,
      completed_at TIMESTAMPTZ
    );

    CREATE TABLE interview_turns (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      session_id UUID NOT NULL REFERENCES interview_sessions(id) ON DELETE CASCADE,
      turn_number INTEGER NOT NULL,
      question_text TEXT NOT NULL,
      student_answer TEXT,
      evaluation_score NUMERIC(5,2),
      evaluation_feedback TEXT,
      topic_tag TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      answered_at TIMESTAMPTZ,
      CONSTRAINT uq_interview_session_turn UNIQUE (session_id, turn_number)
    );

    CREATE TABLE interview_reports (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      session_id UUID NOT NULL UNIQUE REFERENCES interview_sessions(id) ON DELETE CASCADE,
      overall_score NUMERIC(5,2) NOT NULL,
      correctness_summary JSONB NOT NULL,
      weak_topics JSONB NOT NULL,
      suggestions TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_quiz_questions_subject_topic ON quiz_questions (subject, topic);
    CREATE INDEX idx_quiz_attempts_student ON quiz_attempts (student_id, started_at DESC);
    CREATE INDEX idx_knowledge_chunks_student ON student_knowledge_chunks (student_id);
    CREATE INDEX idx_interview_sessions_student_started ON interview_sessions (student_id, started_at DESC);
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP TABLE IF EXISTS interview_reports;
    DROP TABLE IF EXISTS interview_turns;
    DROP TABLE IF EXISTS interview_sessions;
    DROP TABLE IF EXISTS student_knowledge_chunks;
    DROP TABLE IF EXISTS quiz_attempts;
    DROP TABLE IF EXISTS quiz_questions;
  `);
};

'use client';

import { useCallback, useEffect, useState } from 'react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { ApiError, apiFetch } from '@/lib/api';

interface TopicOption {
  subject: 'OS' | 'DBMS' | 'CN' | 'OOP' | 'aptitude';
  topic: string;
  questionCount: number;
}

interface ActiveAttempt {
  attemptId: string;
  subject: string;
  mode: 'practice' | 'timed_test';
  expiresAt: string | null;
  questions: Array<{
    id: string;
    subject: string;
    topic: string;
    questionText: string;
    options: string[];
    difficulty: string;
  }>;
}

interface QuizResult {
  attemptId: string;
  expired: boolean;
  score: number;
  totalQuestions: number;
  pointsAwarded: number;
  review: Array<{
    questionId: string;
    topic: string;
    questionText: string;
    options: string[];
    selectedIndex: number | null;
    correctIndex: number;
    isCorrect: boolean;
    explanation: string;
  }>;
}

interface WeakTopicsData {
  weakTopics: Array<{ source: string; subjectOrTrack: string; topic: string; scorePercent: number }>;
  adaptiveSuggestions: Array<{
    id: string;
    topic: string;
    problemTitle: string;
    link: string;
    difficulty: string;
    highlightedReason: string;
  }>;
}

export default function StudentQuizzesPage() {
  const [topics, setTopics] = useState<TopicOption[]>([]);
  const [weakData, setWeakData] = useState<WeakTopicsData | null>(null);
  const [subject, setSubject] = useState<'OS' | 'DBMS' | 'CN' | 'OOP' | 'aptitude'>('OS');
  const [mode, setMode] = useState<'practice' | 'timed_test'>('practice');
  const [active, setActive] = useState<ActiveAttempt | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadInitial = useCallback(async () => {
    try {
      const [tRes, wRes] = await Promise.all([
        apiFetch<TopicOption[]>('/quiz/topics'),
        apiFetch<WeakTopicsData>('/weak-topics/me'),
      ]);
      setTopics(tRes);
      setWeakData(wRes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load quizzes');
    }
  }, []);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    if (!active?.expiresAt) {
      setSecondsLeft(null);
      return;
    }
    const timer = window.setInterval(() => {
      const diff = Math.max(
        0,
        Math.floor((new Date(active.expiresAt!).getTime() - Date.now()) / 1000),
      );
      setSecondsLeft(diff);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [active]);

  const onStart = async () => {
    setError(null);
    setResult(null);
    setAnswers({});
    try {
      const res = await apiFetch<ActiveAttempt>('/quiz/attempts/start', {
        method: 'POST',
        body: JSON.stringify({ subject, mode, count: 4, durationMinutes: 5 }),
      });
      setActive(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not start quiz');
    }
  };

  const onSubmit = async () => {
    if (!active) return;
    setError(null);
    try {
      const res = await apiFetch<QuizResult>(`/quiz/attempts/${active.attemptId}/submit`, {
        method: 'POST',
        body: JSON.stringify({ answers }),
      });
      setResult(res);
      setActive(null);
      await loadInitial();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Submit failed');
    }
  };

  return (
    <ProtectedRoute allowedRoles={['student']}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-ink">
            Core Subject Quizzes & Weak-Topic Detection
          </h1>
          <p className="mt-1 text-sm text-muted">
            Practice OS, DBMS, CN, OOP, and Aptitude with timed tests and adaptive suggestions.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-status-rejected bg-card px-4 py-3 text-sm text-status-rejected"
          >
            {error}
          </div>
        )}

        <section className="rounded-xl border border-border bg-card p-6 space-y-4">
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label htmlFor="quiz-subject" className="block text-xs font-medium text-muted">
                Subject
              </label>
              <select
                id="quiz-subject"
                value={subject}
                onChange={(e) =>
                  setSubject(e.target.value as 'OS' | 'DBMS' | 'CN' | 'OOP' | 'aptitude')
                }
                className="mt-1 rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
              >
                <option value="OS">Operating Systems (OS)</option>
                <option value="DBMS">DBMS</option>
                <option value="CN">Computer Networks (CN)</option>
                <option value="OOP">OOP</option>
                <option value="aptitude">Aptitude</option>
              </select>
            </div>

            <div>
              <label htmlFor="quiz-mode" className="block text-xs font-medium text-muted">
                Mode
              </label>
              <select
                id="quiz-mode"
                value={mode}
                onChange={(e) => setMode(e.target.value as 'practice' | 'timed_test')}
                className="mt-1 rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
              >
                <option value="practice">Practice MCQs</option>
                <option value="timed_test">Timed Test (5 min)</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => void onStart()}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-card hover:bg-primary-hover"
            >
              Start Quiz
            </button>
          </div>

          <p className="font-mono text-xs text-muted">
            Available topic banks: {topics.length} topic groups loaded
          </p>
        </section>

        {active && (
          <section className="rounded-xl border border-primary bg-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-ink">
                Active {active.subject} {active.mode === 'timed_test' ? 'Timed Test' : 'Practice'}
              </h2>
              {secondsLeft !== null && (
                <span className="font-mono text-sm font-semibold text-status-streak">
                  Time Left: {Math.floor(secondsLeft / 60)}:
                  {String(secondsLeft % 60).padStart(2, '0')}
                </span>
              )}
            </div>

            <div className="space-y-4">
              {active.questions.map((q, idx) => (
                <div key={q.id} className="rounded-lg border border-border bg-canvas p-4 space-y-2">
                  <p className="text-sm font-medium text-ink">
                    {idx + 1}. {q.questionText}
                  </p>
                  <div className="space-y-1.5">
                    {q.options.map((opt, optIdx) => (
                      <label key={optIdx} className="flex items-center gap-2 text-sm text-muted">
                        <input
                          type="radio"
                          name={`q-${q.id}`}
                          checked={answers[q.id] === optIdx}
                          onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                        />
                        {opt}
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void onSubmit()}
              className="rounded-lg bg-primary px-5 py-2 text-sm font-medium text-card"
            >
              Submit Answers
            </button>
          </section>
        )}

        {result && (
          <section className="rounded-xl border border-border bg-card p-6 space-y-3">
            <h2 className="text-lg font-semibold text-ink">
              Score: {result.score} / {result.totalQuestions} (+{result.pointsAwarded} pts)
              {result.expired ? ' (Timer Expired)' : ''}
            </h2>
            {result.review.map((r) => (
              <div key={r.questionId} className="rounded border border-border bg-canvas p-3 text-xs">
                <p className="font-medium text-ink">{r.questionText}</p>
                <p className={r.isCorrect ? 'mt-1 text-status-approved' : 'mt-1 text-status-rejected'}>
                  {r.isCorrect ? 'Correct' : `Incorrect — Correct: ${r.options[r.correctIndex]}`}
                </p>
                {r.explanation && <p className="mt-1 text-muted">{r.explanation}</p>}
              </div>
            ))}
          </section>
        )}

        {weakData && (
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-border bg-card p-6">
              <h2 className="text-lg font-semibold text-ink">Detected Weak Topics</h2>
              {weakData.weakTopics.length === 0 ? (
                <p className="mt-2 text-sm text-muted">No weak topics detected yet.</p>
              ) : (
                <div className="mt-3 space-y-2 text-xs">
                  {weakData.weakTopics.map((w) => (
                    <div
                      key={`${w.source}-${w.topic}`}
                      className="flex items-center justify-between rounded border border-border bg-canvas px-3 py-2"
                    >
                      <span className="text-ink">
                        [{w.subjectOrTrack}] {w.topic}
                      </span>
                      <span className="font-mono text-status-rejected">{w.scorePercent}%</span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-xl border border-border bg-card p-6">
              <h2 className="text-lg font-semibold text-ink">Adaptive Roadmap Suggestions</h2>
              <div className="mt-3 space-y-2 text-xs">
                {weakData.adaptiveSuggestions.map((s) => (
                  <div key={s.id} className="rounded border border-border bg-canvas p-3">
                    <a
                      href={s.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-primary"
                    >
                      {s.problemTitle} ({s.difficulty})
                    </a>
                    <p className="mt-0.5 text-muted">{s.highlightedReason}</p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}

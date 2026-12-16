'use client';

import { useCallback, useEffect, useState } from 'react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { ApiError, apiFetch } from '@/lib/api';

interface SessionsListResponse {
  usage: { used: number; cap: number };
  privacyNotice: string;
  sessions: Array<{
    id: string;
    status: string;
    turn_count: number;
    max_turns: number;
    started_at: string;
    overall_score: string | null;
    weak_topics: string[] | null;
    suggestions: string | null;
  }>;
}

export default function StudentAiInterviewPage() {
  const [data, setData] = useState<SessionsListResponse | null>(null);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [question, setQuestion] = useState<string | null>(null);
  const [topicTag, setTopicTag] = useState<string | null>(null);
  const [turnNumber, setTurnNumber] = useState<number>(1);
  const [maxTurns, setMaxTurns] = useState<number>(8);
  const [answer, setAnswer] = useState('');
  const [lastEval, setLastEval] = useState<{ score: number; feedback: string } | null>(null);
  const [report, setReport] = useState<{
    overallScore: number;
    weakTopics: string[];
    suggestions: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    try {
      const res = await apiFetch<SessionsListResponse>('/interview/sessions/me');
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load interview history');
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const onStart = async () => {
    setBusy(true);
    setError(null);
    setReport(null);
    setLastEval(null);
    try {
      const res = await apiFetch<{
        canStart: boolean;
        message?: string;
        sessionId?: string;
        turnNumber?: number;
        maxTurns?: number;
        question?: string;
        topicTag?: string;
      }>('/interview/start', { method: 'POST' });

      if (!res.canStart) {
        setError(res.message || 'Complete more roadmap/quiz/project items first.');
        return;
      }

      setActiveSessionId(res.sessionId ?? null);
      setQuestion(res.question ?? null);
      setTopicTag(res.topicTag ?? null);
      setTurnNumber(res.turnNumber ?? 1);
      setMaxTurns(res.maxTurns ?? 8);
      await loadSessions();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to start AI interview');
    } finally {
      setBusy(false);
    }
  };

  const onSubmitAnswer = async (finishNow = false) => {
    if (!activeSessionId || !answer.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{
        completed: boolean;
        evaluation: { score: number; feedback: string };
        nextTurn?: { turnNumber: number; maxTurns: number; question: string; topicTag: string };
        report?: { overallScore: number; weakTopics: string[]; suggestions: string };
      }>(`/interview/${activeSessionId}/answer`, {
        method: 'POST',
        body: JSON.stringify({ answer, finishNow }),
      });

      setLastEval(res.evaluation);
      setAnswer('');

      if (res.completed && res.report) {
        setReport(res.report);
        setActiveSessionId(null);
        setQuestion(null);
        await loadSessions();
      } else if (res.nextTurn) {
        setTurnNumber(res.nextTurn.turnNumber);
        setMaxTurns(res.nextTurn.maxTurns);
        setQuestion(res.nextTurn.question);
        setTopicTag(res.nextTurn.topicTag);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to evaluate answer (your text is safe to retry)');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ProtectedRoute allowedRoles={['student']}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-ink">AI Technical Interview</h1>
            <p className="mt-1 text-sm text-muted">
              Text-only interview strictly scoped to your completed roadmap items, quizzes, and projects.
            </p>
          </div>
          {data && (
            <span className="rounded-full border border-border bg-card px-3 py-1 font-mono text-xs text-ink">
              Weekly Cap: {data.usage.used} / {data.usage.cap} used
            </span>
          )}
        </div>

        {data && (
          <div className="rounded-lg border border-border bg-card px-4 py-3 text-xs text-muted">
            {data.privacyNotice}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-status-rejected bg-card px-4 py-3 text-sm text-status-rejected"
          >
            {error}
          </div>
        )}

        {!activeSessionId && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onStart()}
            className="rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-card hover:bg-primary-hover disabled:opacity-60"
          >
            {busy ? 'Preparing Interview...' : 'Start New AI Interview'}
          </button>
        )}

        {activeSessionId && question && (
          <section className="rounded-xl border border-primary bg-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs text-primary">
                Turn {turnNumber} / {maxTurns} {topicTag ? `· ${topicTag}` : ''}
              </span>
            </div>
            <p className="text-base font-medium text-ink">{question}</p>

            {lastEval && (
              <div className="rounded-lg border border-border bg-canvas p-3 text-xs text-muted">
                Previous Answer Score: <span className="font-mono text-ink">{lastEval.score}/100</span> —{' '}
                {lastEval.feedback}
              </div>
            )}

            <textarea
              rows={5}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Write your technical answer here..."
              className="w-full rounded-lg border border-border bg-canvas p-3 text-sm text-ink"
            />
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={busy || !answer.trim()}
                onClick={() => void onSubmitAnswer(false)}
                className="rounded-lg bg-primary px-4 py-2 text-xs font-medium text-card disabled:opacity-60"
              >
                Submit & Next Question
              </button>
              <button
                type="button"
                disabled={busy || !answer.trim()}
                onClick={() => void onSubmitAnswer(true)}
                className="rounded-lg border border-border bg-canvas px-4 py-2 text-xs font-medium text-ink"
              >
                Submit & Finish Interview
              </button>
            </div>
          </section>
        )}

        {report && (
          <section className="rounded-xl border border-status-approved bg-card p-6 space-y-2">
            <h2 className="text-lg font-semibold text-ink">
              Interview Report — Score: <span className="font-mono text-primary">{report.overallScore}/100</span>
            </h2>
            <p className="text-sm text-muted">{report.suggestions}</p>
            {report.weakTopics.length > 0 && (
              <p className="font-mono text-xs text-status-rejected">
                Weak Topics: {report.weakTopics.join(', ')}
              </p>
            )}
          </section>
        )}

        {data && (
          <section className="rounded-xl border border-border bg-card p-6">
            <h2 className="text-lg font-semibold text-ink">Interview History</h2>
            {data.sessions.length === 0 ? (
              <p className="mt-2 text-sm text-muted">No AI interview sessions yet.</p>
            ) : (
              <div className="mt-3 space-y-2 text-xs">
                {data.sessions.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-border bg-canvas px-3 py-2"
                  >
                    <span className="font-mono text-ink">
                      {new Date(s.started_at).toLocaleString()} · {s.status} ({s.turn_count}/{s.max_turns} turns)
                    </span>
                    <span className="font-mono font-semibold text-primary">
                      {s.overall_score !== null ? `${s.overall_score}/100` : 'In Progress'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </ProtectedRoute>
  );
}

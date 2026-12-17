'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Bot,
  CheckCircle2,
  Play,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import {
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  PageHeader,
  SectionCard,
  StatusBadge,
} from '@/components/ui/UniforgeUI';
import { ApiError, apiFetch } from '@/lib/api';

type InterviewCategory = 'technical' | 'hr' | 'java' | 'python' | 'dbms' | 'oop' | 'dsa';
type InterviewDifficulty = 'easy' | 'medium' | 'hard';

const CATEGORIES: Array<{ id: InterviewCategory; label: string; desc: string }> = [
  { id: 'technical', label: 'Technical Interview', desc: 'Mixed DSA, CS core & projects' },
  { id: 'hr', label: 'HR Interview', desc: 'Behavioral, projects & teamwork stories' },
  { id: 'java', label: 'Java Interview', desc: 'JVM, OOP, concurrency & collections' },
  { id: 'python', label: 'Python Interview', desc: 'Python internals, idioms & projects' },
  { id: 'dbms', label: 'DBMS Interview', desc: 'Normalization, indexing & transactions' },
  { id: 'oop', label: 'OOP Interview', desc: 'SOLID design, patterns & abstractions' },
  { id: 'dsa', label: 'DSA Interview', desc: 'Solved problems, complexity & trade-offs' },
];

interface SessionsListResponse {
  usage: { used: number; cap: number };
  llmConfigured: boolean;
  stats: {
    totalSessions: number;
    completedSessions: number;
    averageScore: number | null;
  };
  privacyNotice: string;
  sessions: Array<{
    id: string;
    status: string;
    category: string;
    difficulty: string;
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
  const [category, setCategory] = useState<InterviewCategory>('technical');
  const [difficulty, setDifficulty] = useState<InterviewDifficulty>('medium');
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
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<SessionsListResponse>('/interview/sessions/me');
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load interview history');
    } finally {
      setLoading(false);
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
      }>('/interview/start', {
        method: 'POST',
        body: JSON.stringify({ category, difficulty }),
      });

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
      setError(
        err instanceof ApiError
          ? err.message
          : 'Failed to evaluate answer (your answer is saved and safe to retry)',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <ProtectedRoute allowedRoles={['student']}>
      <div className="space-y-6">
        <PageHeader
          badge="PGVECTOR RAG · GROUNDED IN YOUR COMPLETED WORK"
          title="AI Technical & HR Interview"
          subtitle="Practice text-based interviews scoped strictly to your completed DSA roadmap items, quiz history, and GitHub repositories."
          icon={<Bot className="h-6 w-6 text-white" />}
          actions={
            data && (
              <div className="rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-right backdrop-blur-sm">
                <p className="font-mono text-lg font-bold text-white">
                  {data.usage.used} / {data.usage.cap}
                </p>
                <p className="font-mono text-[11px] text-white/80">Weekly Cap Used</p>
              </div>
            )
          }
        />

        {loading && <LoadingSkeleton rows={2} />}

        {error && <ErrorBanner message={error} onRetry={() => void loadSessions()} />}

        {!loading && data && !data.llmConfigured && (
          <div className="flex flex-wrap items-start gap-3 rounded-2xl border border-status-medium/50 bg-status-medium/10 p-4 text-xs text-ink">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-status-medium" />
            <div>
              <p className="font-bold text-ink">Live LLM Provider Configuration Required</p>
              <p className="mt-1 text-muted">
                <code className="font-mono text-ink">LLM_API_KEY</code> is currently not configured
                in your backend <code className="font-mono text-ink">.env</code>. Add{' '}
                <code className="font-mono text-ink">LLM_API_KEY</code> (and optional{' '}
                <code className="font-mono text-ink">LLM_API_URL</code> /{' '}
                <code className="font-mono text-ink">LLM_MODEL</code>) on the backend server to run
                live AI interviews. Uniforge will not fake AI evaluation responses.
              </p>
            </div>
          </div>
        )}

        {!loading && data && (
          <>
            {/* Performance Stats */}
            <div className="grid gap-4 sm:grid-cols-3">
              <SectionCard className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted">Sessions Completed</span>
                  <CheckCircle2 className="h-4 w-4 text-accent-emerald" />
                </div>
                <p className="mt-1 font-mono text-2xl font-bold text-ink">
                  {data.stats.completedSessions}
                </p>
              </SectionCard>
              <SectionCard className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted">Average Score</span>
                  <BarChart3 className="h-4 w-4 text-primary" />
                </div>
                <p className="mt-1 font-mono text-2xl font-bold text-primary">
                  {data.stats.averageScore !== null ? `${data.stats.averageScore}/100` : '—'}
                </p>
              </SectionCard>
              <SectionCard className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted">Weekly Allowance</span>
                  <Award className="h-4 w-4 text-status-streak" />
                </div>
                <p className="mt-1 font-mono text-2xl font-bold text-status-streak">
                  {data.usage.cap - data.usage.used} left
                </p>
              </SectionCard>
            </div>

            {/* Privacy Notice */}
            <div className="flex items-center gap-2.5 rounded-xl border border-border bg-card px-4 py-3 text-xs text-muted shadow-card">
              <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
              <span>{data.privacyNotice}</span>
            </div>
          </>
        )}

        {/* Interview Setup */}
        {!loading && !activeSessionId && (
          <SectionCard className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-ink">Configure Mock Interview</h2>
                <p className="text-xs text-muted">Select an interview track and difficulty level.</p>
              </div>
              <div className="inline-flex rounded-xl border border-border bg-subtle p-1">
                {(['easy', 'medium', 'hard'] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDifficulty(d)}
                    className={`rounded-lg px-3 py-1.5 font-mono text-xs font-semibold capitalize ${
                      difficulty === d ? 'bg-primary text-white' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {CATEGORIES.map((cat) => {
                const selected = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`rounded-xl border p-4 text-left transition ${
                      selected
                        ? 'border-primary bg-primary-tint shadow-card'
                        : 'border-border bg-subtle hover:border-primary-soft'
                    }`}
                  >
                    <p className="text-sm font-bold text-ink">{cat.label}</p>
                    <p className="mt-1 text-xs text-muted">{cat.desc}</p>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              {!data?.llmConfigured && (
                <p className="text-xs font-medium text-status-medium">
                  Configure <code className="font-mono">LLM_API_KEY</code> in backend{' '}
                  <code className="font-mono">.env</code> to enable live interview sessions.
                </p>
              )}
              <button
                type="button"
                disabled={busy || !data?.llmConfigured}
                onClick={() => void onStart()}
                className="ml-auto inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-primary to-primary-soft px-5 py-2.5 text-xs font-semibold text-white shadow-card hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Play className="h-4 w-4" />
                {busy
                  ? 'Preparing Grounded Questions...'
                  : !data?.llmConfigured
                  ? 'LLM Key Required'
                  : `Start ${category.toUpperCase()} Interview`}
              </button>
            </div>
          </SectionCard>
        )}

        {/* Active Interview Turn */}
        {activeSessionId && question && (
          <SectionCard className="border-primary/40 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge tone="info">
                Turn {turnNumber} / {maxTurns} {topicTag ? `· ${topicTag}` : ''}
              </StatusBadge>
              <StatusBadge tone="neutral">
                {category.toUpperCase()} · {difficulty.toUpperCase()}
              </StatusBadge>
            </div>
            <p className="text-base font-semibold text-ink">{question}</p>

            {lastEval && (
              <div className="rounded-xl border border-border bg-subtle p-3.5 text-xs text-muted">
                Previous Answer Score:{' '}
                <span className="font-mono font-bold text-primary">{lastEval.score}/100</span> —{' '}
                {lastEval.feedback}
              </div>
            )}

            <textarea
              rows={5}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Write your technical answer here..."
              className="w-full rounded-xl border border-border bg-subtle p-3.5 text-sm text-ink focus:border-primary focus:outline-none"
            />
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={busy || !answer.trim()}
                onClick={() => void onSubmitAnswer(false)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5" />
                Submit & Next Question
              </button>
              <button
                type="button"
                disabled={busy || !answer.trim()}
                onClick={() => void onSubmitAnswer(true)}
                className="rounded-xl border border-border bg-subtle px-4 py-2 text-xs font-semibold text-ink hover:border-primary"
              >
                Submit & Finish Interview
              </button>
            </div>
          </SectionCard>
        )}

        {/* Completed Report */}
        {report && (
          <SectionCard className="border-accent-emerald/40 space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-accent-emerald" />
              <h2 className="text-lg font-bold text-ink">
                Interview Report — Score:{' '}
                <span className="font-mono text-primary">{report.overallScore}/100</span>
              </h2>
            </div>
            <p className="text-sm text-muted">{report.suggestions}</p>
            {report.weakTopics.length > 0 && (
              <p className="font-mono text-xs text-status-rejected">
                Weak Topics: {report.weakTopics.join(', ')}
              </p>
            )}
          </SectionCard>
        )}

        {/* Interview History */}
        {!loading && data && (
          <SectionCard>
            <h2 className="text-base font-bold text-ink">Interview History</h2>
            {data.sessions.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  icon={<Bot className="h-6 w-6" />}
                  title="No AI interview sessions yet"
                  description="Select a category and difficulty above to launch your first RAG-grounded mock interview."
                />
              </div>
            ) : (
              <div className="mt-4 space-y-2.5 text-xs">
                {data.sessions.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-subtle px-4 py-3"
                  >
                    <div>
                      <p className="font-semibold text-ink">
                        {(s.category || 'technical').toUpperCase()} ·{' '}
                        {(s.difficulty || 'medium').toUpperCase()}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-muted">
                        {new Date(s.started_at).toLocaleString()} · {s.status} ({s.turn_count}/
                        {s.max_turns} turns)
                      </p>
                    </div>
                    <StatusBadge tone={s.overall_score !== null ? 'approved' : 'pending'}>
                      {s.overall_score !== null ? `${s.overall_score}/100` : 'In Progress'}
                    </StatusBadge>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        )}
      </div>
    </ProtectedRoute>
  );
}

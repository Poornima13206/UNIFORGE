'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  Clock,
  Compass,
  ExternalLink,
  HelpCircle,
  Play,
  Send,
  Sparkles,
  XCircle,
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

type QuizSubject = 'OS' | 'DBMS' | 'CN' | 'OOP' | 'aptitude' | 'Java' | 'Python' | 'DSA';

const SUBJECT_META: Array<{ id: QuizSubject; label: string; desc: string }> = [
  { id: 'OS', label: 'Operating Systems', desc: 'Scheduling, deadlocks, virtual memory & sync' },
  { id: 'DBMS', label: 'DBMS', desc: 'Normalization, ACID, B+ trees & SQL' },
  { id: 'CN', label: 'Computer Networks', desc: 'TCP flow control, CIDR, DNS & HTTP' },
  { id: 'OOP', label: 'Object-Oriented Prog.', desc: 'SOLID, polymorphism, encapsulation & patterns' },
  { id: 'aptitude', label: 'Aptitude', desc: 'Quantitative, probability, percentages & work' },
  { id: 'Java', label: 'Java', desc: 'JVM metaspace, collections, volatile & streams' },
  { id: 'Python', label: 'Python', desc: 'Sets, immutability, generators & GIL' },
  { id: 'DSA', label: 'Data Structures & Algos', desc: 'Binary search, Dijkstra, DP & BSTs' },
];

interface TopicOption {
  subject: QuizSubject;
  topic: string;
  questionCount: number;
}

interface ActiveAttempt {
  attemptId: string;
  subject: string;
  mode: 'practice' | 'timed_test';
  isSamplePracticeMaterial?: boolean;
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
  subject: string;
  expired: boolean;
  score: number;
  incorrectCount: number;
  unansweredCount: number;
  totalQuestions: number;
  accuracyPercent: number;
  timeTakenSeconds: number;
  pointsAwarded: number;
  topicPerformance: Array<{ topic: string; correct: number; total: number; accuracyPercent: number }>;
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

interface AttemptHistory {
  id: string;
  subject: string;
  mode: string;
  score: number | null;
  total_questions: number;
  time_taken_seconds: number | null;
  submitted_at: string | null;
}

interface ManagedQuiz {
  id: string;
  title: string;
  subject: string;
  description: string;
  instructions: string;
  durationMinutes: number;
  startAt: string;
  endAt: string;
  totalMarks: number;
  passingMarks: number;
  maxAttempts: number;
  status: 'upcoming' | 'active' | 'completed' | 'missed';
  attemptStatus: string;
  attemptCount: number;
  latestMarks: number | null;
  submittedAt: string | null;
  resultsReleased: boolean;
  facultyName: string;
}

export default function StudentQuizzesPage() {
  const [topics, setTopics] = useState<TopicOption[]>([]);
  const [weakData, setWeakData] = useState<WeakTopicsData | null>(null);
  const [attempts, setAttempts] = useState<AttemptHistory[]>([]);
  const [managedQuizzes, setManagedQuizzes] = useState<ManagedQuiz[]>([]);
  const [subject, setSubject] = useState<QuizSubject>('OS');
  const [mode, setMode] = useState<'practice' | 'timed_test'>('practice');
  const [active, setActive] = useState<ActiveAttempt | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  const [startedMs, setStartedMs] = useState<number>(Date.now());
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [managedActive, setManagedActive] = useState<{
    attemptId: string;
    expiresAt: string;
    answers: Record<string, unknown>;
    quiz: {
      id: string;
      title: string;
      instructions: string;
      totalMarks: number;
      questions: Array<{
        id: string;
        position: number;
        questionType: 'mcq' | 'multiple_select' | 'true_false' | 'short_answer';
        questionText: string;
        options: string[];
        marks: number;
      }>;
    };
  } | null>(null);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, wRes, aRes, mRes] = await Promise.all([
        apiFetch<TopicOption[]>('/quiz/topics'),
        apiFetch<WeakTopicsData>('/weak-topics/me'),
        apiFetch<AttemptHistory[]>('/quiz/attempts/me'),
        apiFetch<ManagedQuiz[]>('/quiz/student/managed'),
      ]);
      setTopics(tRes);
      setWeakData(wRes);
      setAttempts(aRes);
      setManagedQuizzes(mRes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load quizzes');
    } finally {
      setLoading(false);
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
    const updateTimer = () => {
      const diff = Math.max(
        0,
        Math.floor((new Date(active.expiresAt!).getTime() - Date.now()) / 1000),
      );
      setSecondsLeft(diff);
    };
    updateTimer();
    const timer = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(timer);
  }, [active]);

  useEffect(() => {
    if (!managedActive) return;
    const expire = () => {
      if (Date.now() >= new Date(managedActive.expiresAt).getTime()) {
        void apiFetch(
          `/quiz/student/managed/attempts/${managedActive.attemptId}/submit`,
          {
            method: 'POST',
            body: JSON.stringify({
              answers: managedActive.answers ?? {},
              timeTakenSeconds: 0,
            }),
          },
        ).finally(() => {
          setManagedActive(null);
          void loadInitial();
        });
      }
    };
    const timer = window.setInterval(expire, 1000);
    return () => window.clearInterval(timer);
  }, [managedActive, loadInitial]);

  const onStart = async (chosenSubject?: QuizSubject) => {
    const targetSubject = chosenSubject ?? subject;
    if (chosenSubject) setSubject(chosenSubject);
    setError(null);
    setResult(null);
    setAnswers({});
    setCurrentIdx(0);
    try {
      const res = await apiFetch<ActiveAttempt>('/quiz/attempts/start', {
        method: 'POST',
        body: JSON.stringify({
          subject: targetSubject,
          mode,
          count: 4,
          durationMinutes: 5,
        }),
      });
      setStartedMs(Date.now());
      setActive(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not start quiz');
    }
  };

  const onSubmit = async () => {
    if (!active) return;
    setError(null);
    const timeTakenSeconds = Math.max(1, Math.round((Date.now() - startedMs) / 1000));
    try {
      const res = await apiFetch<QuizResult>(`/quiz/attempts/${active.attemptId}/submit`, {
        method: 'POST',
        body: JSON.stringify({ answers, timeTakenSeconds }),
      });
      setResult(res);
      setActive(null);
      await loadInitial();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Submit failed');
    }
  };

  const startManagedQuiz = async (quiz: ManagedQuiz) => {
    setError(null);
    try {
      const detail = await apiFetch<{
        attemptId: string;
        expiresAt: string;
        answers: Record<string, unknown>;
        quiz: typeof managedActive extends null ? never : NonNullable<typeof managedActive>['quiz'];
      }>(`/quiz/student/managed/${quiz.id}/start`, { method: 'POST' });
      setManagedActive(detail);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not start quiz');
    }
  };

  const saveManagedAnswers = async (answers: Record<string, unknown>) => {
    if (!managedActive) return;
    await apiFetch(`/quiz/student/managed/attempts/${managedActive.attemptId}/answers`, {
      method: 'PATCH',
      body: JSON.stringify({ answers }),
    }).catch(() => undefined);
  };

  const setManagedAnswer = (questionId: string, answer: unknown) => {
    if (!managedActive) return;
    const next = { ...(managedActive.answers ?? {}), [questionId]: answer };
    const updated = { ...managedActive, answers: next };
    setManagedActive(updated);
    void saveManagedAnswers(next);
  };

  const submitManagedQuiz = async () => {
    if (!managedActive) return;
    setError(null);
    try {
      await apiFetch(`/quiz/student/managed/attempts/${managedActive.attemptId}/submit`, {
        method: 'POST',
        body: JSON.stringify({
          answers: managedActive.answers ?? {},
          timeTakenSeconds: 0,
        }),
      });
      setManagedActive(null);
      await loadInitial();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Quiz submission failed');
    }
  };

  const currentQuestion = active?.questions[currentIdx];
  const answeredCount = active
    ? active.questions.filter((q) => answers[q.id] !== undefined).length
    : 0;

  return (
    <ProtectedRoute allowedRoles={['student']}>
      <div className="space-y-6">
        <PageHeader
          badge="SAMPLE PRACTICE MATERIAL · ALL 8 SUBJECTS"
          title="Core Subject Quizzes & Weak-Topic Detection"
          subtitle="Practice OS, DBMS, CN, OOP, Aptitude, Java, Python, and DSA with interactive navigation, countdown timers, and adaptive roadmap suggestions."
          icon={<BookOpenCheck className="h-6 w-6 text-white" />}
        />

        {error && <ErrorBanner message={error} onRetry={() => void loadInitial()} />}

        {loading && <LoadingSkeleton rows={2} />}

        {!loading && !managedActive && (
          <SectionCard>
            <h2 className="text-base font-bold text-ink">Assigned Quizzes</h2>
            {managedQuizzes.length === 0 ? (
              <p className="mt-3 text-sm text-muted">No assigned quizzes yet.</p>
            ) : (
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {managedQuizzes.map((quiz) => (
                  <div key={quiz.id} className="rounded-xl border border-border bg-subtle p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-muted">{quiz.subject} · {quiz.facultyName}</p>
                        <h3 className="mt-1 font-bold text-ink">{quiz.title}</h3>
                      </div>
                      <StatusBadge tone={quiz.status === 'active' ? 'approved' : 'neutral'}>
                        {quiz.status.toUpperCase()}
                      </StatusBadge>
                    </div>
                    <p className="mt-2 text-xs text-muted">
                      {quiz.totalMarks} marks · {quiz.durationMinutes} minutes · Attempts {quiz.attemptCount}/{quiz.maxAttempts}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {new Date(quiz.startAt).toLocaleString()} — {new Date(quiz.endAt).toLocaleString()}
                    </p>
                    {quiz.resultsReleased && quiz.latestMarks !== null ? (
                      <p className="mt-2 text-xs font-semibold text-primary">
                        Published result: {quiz.latestMarks}/{quiz.totalMarks}
                      </p>
                    ) : quiz.status === 'completed' ? (
                      <p className="mt-2 text-xs font-semibold text-status-medium">Results pending</p>
                    ) : null}
                    {quiz.status === 'active' && quiz.attemptCount < quiz.maxAttempts && (
                      <button
                        type="button"
                        onClick={() => void startManagedQuiz(quiz)}
                        className="mt-3 inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Start Quiz
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        )}

        {managedActive && (
          <SectionCard>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-ink">{managedActive.quiz.title}</h2>
                <p className="mt-1 text-xs text-muted">{managedActive.quiz.instructions}</p>
              </div>
              <StatusBadge tone="pending">Attempt In Progress</StatusBadge>
            </div>
            <div className="mt-4 space-y-4">
              {managedActive.quiz.questions.map((question) => (
                <div key={question.id} className="rounded-xl border border-border bg-subtle p-4">
                  <p className="text-sm font-semibold text-ink">
                    {question.position}. {question.questionText} <span className="text-xs text-muted">({question.marks} marks)</span>
                  </p>
                  {question.questionType === 'mcq' && (
                    <div className="mt-3 space-y-2">
                      {question.options.map((option) => (
                        <label key={option} className="flex items-center gap-2 text-xs text-ink">
                          <input
                            type="radio"
                            name={question.id}
                            checked={managedActive.answers[question.id] === option}
                            onChange={() => setManagedAnswer(question.id, option)}
                          />
                          {option}
                        </label>
                      ))}
                    </div>
                  )}
                  {question.questionType === 'multiple_select' && (
                    <div className="mt-3 space-y-2">
                      {question.options.map((option) => {
                        const current = Array.isArray(managedActive.answers[question.id])
                          ? (managedActive.answers[question.id] as string[])
                          : [];
                        const checked = current.includes(option);
                        return (
                          <label key={option} className="flex items-center gap-2 text-xs text-ink">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setManagedAnswer(
                                  question.id,
                                  checked
                                    ? current.filter((value) => value !== option)
                                    : [...current, option],
                                )
                              }
                            />
                            {option}
                          </label>
                        );
                      })}
                    </div>
                  )}
                  {question.questionType === 'true_false' && (
                    <div className="mt-3 flex gap-4 text-xs">
                      {['True', 'False'].map((option) => (
                        <label key={option} className="flex items-center gap-2">
                          <input
                            type="radio"
                            name={question.id}
                            checked={managedActive.answers[question.id] === option}
                            onChange={() => setManagedAnswer(question.id, option)}
                          />
                          {option}
                        </label>
                      ))}
                    </div>
                  )}
                  {question.questionType === 'short_answer' && (
                    <textarea
                      rows={3}
                      value={String(managedActive.answers[question.id] ?? '')}
                      onChange={(event) => setManagedAnswer(question.id, event.target.value)}
                      className="mt-3 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm"
                    />
                  )}
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void submitManagedQuiz()}
              className="mt-4 inline-flex items-center gap-1 rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-white"
            >
              <Send className="h-4 w-4" />
              Submit Quiz
            </button>
          </SectionCard>
        )}

        {/* Subject Grid & Mode Config */}
        {!loading && !active && (
          <SectionCard>
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
              <div>
                <h2 className="text-base font-bold text-ink">Choose Subject & Mode</h2>
                <p className="text-xs text-muted">
                  Sample practice questions across 8 engineering subjects ({topics.length} topic banks loaded).
                </p>
              </div>
              <div className="inline-flex rounded-xl border border-border bg-subtle p-1">
                <button
                  type="button"
                  onClick={() => setMode('practice')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    mode === 'practice' ? 'bg-primary text-white' : 'text-muted hover:text-ink'
                  }`}
                >
                  Practice Mode
                </button>
                <button
                  type="button"
                  onClick={() => setMode('timed_test')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    mode === 'timed_test' ? 'bg-primary text-white' : 'text-muted hover:text-ink'
                  }`}
                >
                  Timed Test (5 min)
                </button>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {SUBJECT_META.map((s) => {
                const selected = subject === s.id;
                const count = topics
                  .filter((t) => t.subject === s.id)
                  .reduce((acc, t) => acc + t.questionCount, 0);
                return (
                  <div
                    key={s.id}
                    onClick={() => setSubject(s.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') setSubject(s.id);
                    }}
                    className={`cursor-pointer rounded-xl border p-4 transition ${
                      selected
                        ? 'border-primary bg-primary-tint shadow-card'
                        : 'border-border bg-subtle hover:border-primary-soft'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-primary">{s.id}</span>
                      <StatusBadge tone="neutral">{count} Qs</StatusBadge>
                    </div>
                    <p className="mt-2 text-sm font-bold text-ink">{s.label}</p>
                    <p className="mt-1 text-xs text-muted">{s.desc}</p>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <span className="text-xs text-muted">
                Selected: <strong className="text-ink">{subject}</strong> ·{' '}
                {mode === 'timed_test' ? 'Timed Test (5 min server-enforced)' : 'Practice Mode'}
              </span>
              <button
                type="button"
                onClick={() => void onStart()}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-primary to-primary-soft px-5 py-2.5 text-xs font-semibold text-white shadow-card hover:opacity-95"
              >
                <Play className="h-4 w-4" />
                Start {subject} Quiz
              </button>
            </div>
          </SectionCard>
        )}

        {/* Active Quiz Runner */}
        {active && currentQuestion && (
          <SectionCard className="border-primary/40">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <StatusBadge tone="info">
                    {active.subject} · {active.mode === 'timed_test' ? 'Timed Test' : 'Practice'}
                  </StatusBadge>
                  <StatusBadge tone="neutral">Sample Practice Material</StatusBadge>
                </div>
                <p className="mt-1.5 font-mono text-xs text-muted">
                  Question {currentIdx + 1} of {active.questions.length} · {answeredCount} answered
                </p>
              </div>
              {secondsLeft !== null && (
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-status-streak/40 bg-status-streak/10 px-3 py-1.5 font-mono text-sm font-bold text-status-streak">
                  <Clock className="h-4 w-4" />
                  {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
                </div>
              )}
            </div>

            {/* Progress Bar */}
            <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-primary-tint">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{
                  width: `${Math.round(((currentIdx + 1) / active.questions.length) * 100)}%`,
                }}
              />
            </div>

            {/* Question Navigator Pills */}
            <div className="mt-4 flex flex-wrap gap-2">
              {active.questions.map((q, idx) => {
                const isAnswered = answers[q.id] !== undefined;
                const isCurrent = idx === currentIdx;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`h-8 w-8 rounded-lg font-mono text-xs font-semibold transition ${
                      isCurrent
                        ? 'bg-primary text-white shadow-card'
                        : isAnswered
                          ? 'border border-accent-emerald/40 bg-accent-emerald/15 text-accent-emerald'
                          : 'border border-border bg-subtle text-muted hover:border-primary'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            {/* Active Question Card */}
            <div className="mt-5 rounded-xl border border-border bg-subtle p-5">
              <div className="flex items-center justify-between text-xs text-muted">
                <span className="font-mono">{currentQuestion.topic}</span>
                <StatusBadge tone="neutral">{currentQuestion.difficulty}</StatusBadge>
              </div>
              <p className="mt-2 text-base font-semibold text-ink">
                {currentIdx + 1}. {currentQuestion.questionText}
              </p>

              <div className="mt-4 space-y-2.5">
                {currentQuestion.options.map((opt, optIdx) => {
                  const checked = answers[currentQuestion.id] === optIdx;
                  return (
                    <label
                      key={optIdx}
                      className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm transition ${
                        checked
                          ? 'border-primary bg-primary-tint font-medium text-ink'
                          : 'border-border bg-card text-muted hover:border-primary-soft'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`q-${currentQuestion.id}`}
                        checked={checked}
                        onChange={() =>
                          setAnswers((prev) => ({ ...prev, [currentQuestion.id]: optIdx }))
                        }
                        className="accent-primary"
                      />
                      <span>{opt}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Next / Prev / Submit Controls */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-subtle px-4 py-2 text-xs font-semibold text-ink disabled:opacity-40"
              >
                <ArrowLeft className="h-4 w-4" />
                Previous
              </button>

              <div className="flex items-center gap-2">
                {currentIdx < active.questions.length - 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentIdx((i) => Math.min(active.questions.length - 1, i + 1))
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-primary bg-primary-tint px-4 py-2 text-xs font-semibold text-primary"
                  >
                    Next
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void onSubmit()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-accent-emerald px-5 py-2 text-xs font-semibold text-white shadow-card hover:opacity-95"
                >
                  <Send className="h-3.5 w-3.5" />
                  Submit Quiz
                </button>
              </div>
            </div>
          </SectionCard>
        )}

        {/* Quiz Results */}
        {result && (
          <SectionCard className="border-accent-emerald/40 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <StatusBadge tone={result.accuracyPercent >= 60 ? 'approved' : 'pending'}>
                  {result.subject} Result {result.expired ? '· Timer Expired' : ''}
                </StatusBadge>
                <h2 className="mt-2 text-xl font-bold text-ink">
                  Score: {result.score} / {result.totalQuestions} ({result.accuracyPercent}% Accuracy)
                </h2>
              </div>
              <span className="rounded-xl bg-primary-tint px-3.5 py-2 font-mono text-xs font-bold text-primary">
                +{result.pointsAwarded} Quiz Pts · +10 Coins
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-xl border border-border bg-subtle p-3">
                <p className="text-[11px] text-muted">Total Questions</p>
                <p className="mt-1 font-mono text-lg font-bold text-ink">{result.totalQuestions}</p>
              </div>
              <div className="rounded-xl border border-border bg-subtle p-3">
                <p className="text-[11px] text-muted">Correct</p>
                <p className="mt-1 font-mono text-lg font-bold text-accent-emerald">{result.score}</p>
              </div>
              <div className="rounded-xl border border-border bg-subtle p-3">
                <p className="text-[11px] text-muted">Incorrect</p>
                <p className="mt-1 font-mono text-lg font-bold text-status-rejected">
                  {result.incorrectCount}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-subtle p-3">
                <p className="text-[11px] text-muted">Unanswered</p>
                <p className="mt-1 font-mono text-lg font-bold text-status-medium">
                  {result.unansweredCount}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-subtle p-3">
                <p className="text-[11px] text-muted">Accuracy</p>
                <p className="mt-1 font-mono text-lg font-bold text-primary">
                  {result.accuracyPercent}%
                </p>
              </div>
              <div className="rounded-xl border border-border bg-subtle p-3">
                <p className="text-[11px] text-muted">Time Taken</p>
                <p className="mt-1 font-mono text-lg font-bold text-ink">
                  {result.timeTakenSeconds}s
                </p>
              </div>
            </div>

            {/* Topic-wise performance */}
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-ink">Topic-Wise Performance</h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {result.topicPerformance.map((tp) => (
                  <div
                    key={tp.topic}
                    className="flex items-center justify-between rounded-xl border border-border bg-subtle px-3.5 py-2 text-xs"
                  >
                    <span className="font-medium text-ink">{tp.topic}</span>
                    <span className="font-mono font-semibold text-primary">
                      {tp.correct}/{tp.total} ({tp.accuracyPercent}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Detailed Answer Review */}
            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-ink">Answer Review</h3>
              {result.review.map((r) => (
                <div key={r.questionId} className="rounded-xl border border-border bg-subtle p-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-ink">{r.questionText}</p>
                    {r.isCorrect ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-accent-emerald" />
                    ) : r.selectedIndex === null ? (
                      <HelpCircle className="h-4 w-4 shrink-0 text-status-medium" />
                    ) : (
                      <XCircle className="h-4 w-4 shrink-0 text-status-rejected" />
                    )}
                  </div>
                  <p className="mt-1.5 font-medium text-muted">
                    Correct Answer:{' '}
                    <span className="text-accent-emerald">{r.options[r.correctIndex]}</span>
                  </p>
                  {r.explanation && <p className="mt-1 text-muted">{r.explanation}</p>}
                </div>
              ))}
            </div>
          </SectionCard>
        )}

        {/* Weak Topics & Adaptive Roadmap + Attempt History */}
        {!loading && weakData && (
          <div className="grid gap-6 lg:grid-cols-2">
            <SectionCard>
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-status-rejected" />
                <h2 className="text-base font-bold text-ink">Detected Weak Topics</h2>
              </div>
              {weakData.weakTopics.length === 0 ? (
                <div className="mt-4">
                  <EmptyState
                    title="No weak topics detected yet"
                    description="Complete quizzes or roadmap modules to identify topics below 50% mastery."
                  />
                </div>
              ) : (
                <div className="mt-4 space-y-2 text-xs">
                  {weakData.weakTopics.map((w) => (
                    <div
                      key={`${w.source}-${w.topic}`}
                      className="flex items-center justify-between rounded-xl border border-border bg-subtle px-3.5 py-2.5"
                    >
                      <span className="font-medium text-ink">
                        [{w.subjectOrTrack}] {w.topic}
                      </span>
                      <span className="font-mono font-bold text-status-rejected">
                        {w.scorePercent}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>

            <SectionCard>
              <div className="flex items-center gap-2">
                <Compass className="h-5 w-5 text-primary" />
                <h2 className="text-base font-bold text-ink">Adaptive Roadmap Suggestions</h2>
              </div>
              <div className="mt-4 space-y-2.5 text-xs">
                {weakData.adaptiveSuggestions.slice(0, 5).map((s) => (
                  <div key={s.id} className="rounded-xl border border-border bg-subtle p-3">
                    <a
                      href={s.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                    >
                      {s.problemTitle} ({s.difficulty})
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <p className="mt-0.5 text-muted">{s.highlightedReason}</p>
                  </div>
                ))}
              </div>
            </SectionCard>
          </div>
        )}

        {/* Recent Quiz Attempts */}
        {!loading && attempts.length > 0 && (
          <SectionCard>
            <h2 className="text-base font-bold text-ink">Saved Quiz History</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted">
                    <th className="py-2 pr-4">Subject</th>
                    <th className="py-2 pr-4">Mode</th>
                    <th className="py-2 pr-4">Score</th>
                    <th className="py-2 pr-4">Time</th>
                    <th className="py-2 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {attempts.slice(0, 8).map((a) => (
                    <tr key={a.id}>
                      <td className="py-2 pr-4 font-semibold text-ink">{a.subject}</td>
                      <td className="py-2 pr-4 font-mono text-muted">{a.mode}</td>
                      <td className="py-2 pr-4 font-mono font-semibold text-primary">
                        {a.score !== null ? `${a.score}/${a.total_questions}` : 'In Progress'}
                      </td>
                      <td className="py-2 pr-4 font-mono text-muted">
                        {a.time_taken_seconds ? `${a.time_taken_seconds}s` : '—'}
                      </td>
                      <td className="py-2 text-right font-mono text-muted">
                        {a.submitted_at ? new Date(a.submitted_at).toLocaleDateString() : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        )}
      </div>
    </ProtectedRoute>
  );
}

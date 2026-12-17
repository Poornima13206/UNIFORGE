'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Bell,
  BookOpenCheck,
  Code2,
  Flame,
  GitBranch,
  Link2,
  Map as MapIcon,
  Swords,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CodingHeatmap, type HeatmapDay, type StreakMilestone } from '@/components/CodingHeatmap';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { CharacterAvatar } from '@/components/rewards/CharacterAvatar';
import {
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  SectionCard,
  StatusBadge,
} from '@/components/ui/UniforgeUI';
import { ApiError, apiFetch } from '@/lib/api';

interface StudentProfileResponse {
  id: string;
  fullName: string;
  usn: string;
  collegeName: string;
  branch: string;
  branchName: string;
  year: number;
  currentSemester: number;
  section: string;
  batch: number;
  proctorName: string | null;
  equippedCharacter: { name: string; rarity: string; asset_key?: string } | null;
  xp: { totalXp: number; level: number };
  streak: {
    currentStreak: number;
    longestStreak: number;
    lastActiveDate: string | null;
    freezesLeft: number;
    milestones?: StreakMilestone[];
  };
  rank: {
    hiddenFromLeaderboard: boolean;
    allTimePoints: number;
    monthPoints: number;
    collegeRank: number | null;
    branchRank: number | null;
    sectionRank: number | null;
    totalStudents: number;
  };
  latestStats: {
    snapshotDate: string;
    easy: number;
    medium: number;
    hard: number;
    source: string;
  } | null;
  accounts: {
    leetcode: {
      username: string;
      verified: boolean;
      lastSyncedAt: string | null;
    } | null;
    github: {
      username: string;
      connected: boolean;
    } | null;
  };
}

interface StatsResponse {
  range: string;
  lastUpdated: string | null;
  daily: Array<{ date: string; gainedToday: number; easy: number; medium: number; hard: number }>;
  monthly: Array<{ month: string; solvedDelta: number }>;
  heatmap: HeatmapDay[];
  totalActiveDays: number;
  verifiedActivityDays: number;
  manualActivityDays: number;
  totalProblemsSolved: number;
  currentStreak: number;
  longestStreak: number;
  milestones: StreakMilestone[];
}

interface DashboardSummaryResponse {
  weeklyProgress: {
    problemsSolvedDelta: number;
    roadmapItemsCompleted: number;
    quizzesCompleted: number;
  };
  roadmapCompletion: {
    totalCount: number;
    completedCount: number;
    percentage: number;
  };
  recentAchievements: {
    certificates: Array<{ id: string; title: string; category: string; level: string; issue_date: string }>;
    badges: Array<{ code: string; name: string; awarded_at: string }>;
  };
  upcomingContests: Array<{ id: string; title: string; starts_at: string; ends_at: string }>;
  recentQuizResults: Array<{
    id: string;
    subject: string;
    score: number;
    total_questions: number;
    submitted_at: string;
  }>;
  recentNotifications: Array<{
    id: string;
    type: string;
    title: string;
    is_read: boolean;
    created_at: string;
  }>;
}

export default function StudentDashboardPage() {
  const [profile, setProfile] = useState<StudentProfileResponse | null>(null);
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [summary, setSummary] = useState<DashboardSummaryResponse | null>(null);
  const [range, setRange] = useState<'7d' | '30d' | '90d' | 'all'>('30d');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [p, s, d] = await Promise.all([
        apiFetch<StudentProfileResponse>('/student/profile'),
        apiFetch<StatsResponse>(`/stats/me?range=${range}`),
        apiFetch<DashboardSummaryResponse>('/student/dashboard'),
      ]);
      setProfile(p);
      setStats(s);
      setSummary(d);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const totalSolved =
    (profile?.latestStats?.easy ?? 0) +
    (profile?.latestStats?.medium ?? 0) +
    (profile?.latestStats?.hard ?? 0);

  return (
    <ProtectedRoute allowedRoles={['student']}>
      <div className="space-y-6">
        {loading && <LoadingSkeleton rows={3} />}

        {!loading && error && <ErrorBanner message={error} onRetry={() => void loadDashboard()} />}

        {!loading && !error && profile && (
          <>
            {/* A. Student Profile Banner */}
            <section className="uniforge-card rounded-2xl bg-gradient-to-r from-navy via-primary to-primary-soft p-6 text-white">
              <div className="flex flex-wrap items-center justify-between gap-6">
                <div className="flex items-start gap-4">
                  {profile.equippedCharacter ? (
                    <CharacterAvatar
                      assetKey={profile.equippedCharacter.asset_key ?? 'byte'}
                      name={profile.equippedCharacter.name}
                      size="sm"
                      className="h-16 w-16 border-white/25"
                    />
                  ) : (
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/15 font-mono text-xl font-bold text-white backdrop-blur-sm">
                      {profile.fullName
                        .split(/\s+/)
                        .filter(Boolean)
                        .slice(0, 2)
                        .map((p) => p[0])
                        .join('')
                        .toUpperCase()}
                    </div>
                  )}
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-mono text-[11px] font-medium">
                        {profile.collegeName}
                      </span>
                      <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-mono text-[11px]">
                        Level {profile.xp.level} · {profile.xp.totalXp} XP
                      </span>
                      {profile.equippedCharacter && (
                        <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px]">
                          Avatar: {profile.equippedCharacter.name}
                        </span>
                      )}
                    </div>
                    <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-white">
                      {profile.fullName}
                    </h1>
                    <p className="mt-1 font-mono text-xs text-white/85">
                      {profile.usn} · Branch {profile.branch} ({profile.branchName}) · Year{' '}
                      {profile.year} / Sem {profile.currentSemester} · Sec {profile.section} · Batch{' '}
                      {profile.batch}
                    </p>
                    <p className="mt-1 text-xs text-white/80">
                      Assigned Proctor: {profile.proctorName ?? 'Unassigned'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <Link
                    href="/student/accounts"
                    className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-navy shadow-card transition hover:bg-primary-tint"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    Manage Accounts
                  </Link>
                  <Link
                    href="/student/leaderboards"
                    className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-white/20"
                  >
                    <Trophy className="h-3.5 w-3.5" />
                    View Leaderboards
                  </Link>
                </div>
              </div>
            </section>

            {/* B. 4 Statistics Cards */}
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <SectionCard interactive className="p-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-muted">Current Coding Streak</p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-status-streak/15 text-status-streak">
                    <Flame className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-2 font-mono text-3xl font-bold text-status-streak">
                  {profile.streak.currentStreak}d
                </p>
                <p className="mt-1 font-mono text-xs text-muted">
                  Longest: {profile.streak.longestStreak}d · Freezes: {profile.streak.freezesLeft}/2
                </p>
              </SectionCard>

              <SectionCard interactive className="p-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-muted">College Rank (Own View)</p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary-tint text-primary">
                    <Trophy className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-2 font-mono text-3xl font-bold text-primary">
                  {profile.rank.collegeRank ? `#${profile.rank.collegeRank}` : '—'}
                </p>
                <p className="mt-1 font-mono text-xs text-muted">
                  Branch: {profile.rank.branchRank ? `#${profile.rank.branchRank}` : '—'} ·{' '}
                  {profile.rank.allTimePoints} pts
                </p>
              </SectionCard>

              <SectionCard interactive className="p-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-muted">LeetCode Problems Solved</p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent-emerald/15 text-accent-emerald">
                    <Code2 className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-2 font-mono text-3xl font-bold text-ink">{totalSolved}</p>
                <div className="mt-1 flex items-center gap-2 font-mono text-xs font-semibold">
                  <span className="text-status-easy">E {profile.latestStats?.easy ?? 0}</span>
                  <span className="text-status-medium">M {profile.latestStats?.medium ?? 0}</span>
                  <span className="text-status-hard">H {profile.latestStats?.hard ?? 0}</span>
                </div>
              </SectionCard>

              <SectionCard interactive className="p-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-muted">Linked Accounts</p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary-tint text-primary">
                    <GitBranch className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-ink">LeetCode</span>
                    <StatusBadge tone={profile.accounts.leetcode?.verified ? 'approved' : 'pending'}>
                      {profile.accounts.leetcode?.verified
                        ? profile.accounts.leetcode.username
                        : 'Unverified'}
                    </StatusBadge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-ink">GitHub</span>
                    <StatusBadge tone={profile.accounts.github?.connected ? 'approved' : 'neutral'}>
                      {profile.accounts.github?.connected
                        ? profile.accounts.github.username
                        : 'Not linked'}
                    </StatusBadge>
                  </div>
                </div>
              </SectionCard>
            </section>

            {/* C. Coding Activity & 365-Day Heatmap */}
            <SectionCard>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-ink">Coding Activity & Consistency</h2>
                  <p className="text-xs text-muted">
                    365-day IST contribution heatmap plus daily & monthly LeetCode progress
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(['7d', '30d', '90d', 'all'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRange(r)}
                      className={`rounded-xl px-3 py-1.5 font-mono text-xs font-medium transition ${
                        range === r
                          ? 'bg-primary text-white shadow-card'
                          : 'border border-border bg-subtle text-muted hover:border-primary hover:text-ink'
                      }`}
                    >
                      {r.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              {stats && (
                <CodingHeatmap
                  heatmap={stats.heatmap}
                  currentStreak={stats.currentStreak}
                  longestStreak={stats.longestStreak}
                  freezesLeft={profile.streak.freezesLeft}
                  totalActiveDays={stats.totalActiveDays}
                  verifiedActivityDays={stats.verifiedActivityDays}
                  manualActivityDays={stats.manualActivityDays}
                  totalProblemsSolved={stats.totalProblemsSolved}
                  milestones={stats.milestones}
                />
              )}

              {!stats || stats.daily.length === 0 ? (
                <div className="mt-6">
                  <EmptyState
                    icon={<Code2 className="h-6 w-6" />}
                    title="No synced LeetCode snapshots in this range yet"
                    description="Verify your LeetCode profile bio or submit a manual screenshot fallback to populate daily and monthly trend charts."
                    action={
                      <Link
                        href="/student/accounts"
                        className="inline-flex rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover"
                      >
                        Connect Coding Accounts
                      </Link>
                    }
                  />
                </div>
              ) : (
                <div className="mt-6 grid gap-6 lg:grid-cols-2">
                  <div className="h-64 rounded-xl border border-border bg-subtle p-4">
                    <p className="mb-2 text-xs font-semibold text-ink">Daily Problems Gained</p>
                    <ResponsiveContainer width="100%" height="90%">
                      <BarChart data={stats.daily}>
                        <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" />
                        <XAxis
                          dataKey="date"
                          tick={{ fill: 'var(--color-text-muted)', fontSize: 11 }}
                        />
                        <YAxis tick={{ fill: 'var(--color-text-muted)', fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="gainedToday" fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="h-64 rounded-xl border border-border bg-subtle p-4">
                    <p className="mb-2 text-xs font-semibold text-ink">Monthly Activity</p>
                    <ResponsiveContainer width="100%" height="90%">
                      <BarChart data={stats.monthly}>
                        <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" />
                        <XAxis
                          dataKey="month"
                          tick={{ fill: 'var(--color-text-muted)', fontSize: 11 }}
                        />
                        <YAxis tick={{ fill: 'var(--color-text-muted)', fontSize: 11 }} />
                        <Tooltip />
                        <Bar
                          dataKey="solvedDelta"
                          fill="var(--color-accent-teal)"
                          radius={[4, 4, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </SectionCard>

            {/* D. Additional Clean Summary Sections */}
            {summary && (
              <div className="grid gap-6 lg:grid-cols-2">
                {/* Weekly Progress & Roadmap Completion */}
                <SectionCard>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="h-5 w-5 text-primary" />
                      <h2 className="text-base font-bold text-ink">Weekly Coding & Roadmap Progress</h2>
                    </div>
                    <Link
                      href="/student/roadmap"
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      Open Roadmap →
                    </Link>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-3">
                    <div className="rounded-xl border border-border bg-subtle p-3">
                      <p className="text-[11px] text-muted">Solved (7d)</p>
                      <p className="mt-1 font-mono text-xl font-bold text-primary">
                        +{summary.weeklyProgress.problemsSolvedDelta}
                      </p>
                    </div>
                    <div className="rounded-xl border border-border bg-subtle p-3">
                      <p className="text-[11px] text-muted">Roadmap Tasks</p>
                      <p className="mt-1 font-mono text-xl font-bold text-accent-emerald">
                        {summary.weeklyProgress.roadmapItemsCompleted}
                      </p>
                    </div>
                    <div className="rounded-xl border border-border bg-subtle p-3">
                      <p className="text-[11px] text-muted">Quizzes Taken</p>
                      <p className="mt-1 font-mono text-xl font-bold text-ink">
                        {summary.weeklyProgress.quizzesCompleted}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 rounded-xl border border-border bg-subtle p-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 font-semibold text-ink">
                        <MapIcon className="h-4 w-4 text-primary" />
                        Overall DSA Roadmap Completion
                      </span>
                      <span className="font-mono font-bold text-primary">
                        {summary.roadmapCompletion.percentage}% ({summary.roadmapCompletion.completedCount}
                        /{summary.roadmapCompletion.totalCount})
                      </span>
                    </div>
                    <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-primary-tint">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-primary to-primary-soft transition-all"
                        style={{ width: `${summary.roadmapCompletion.percentage}%` }}
                      />
                    </div>
                  </div>
                </SectionCard>

                {/* Recent Achievements */}
                <SectionCard>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Award className="h-5 w-5 text-accent-emerald" />
                      <h2 className="text-base font-bold text-ink">Recent Achievements</h2>
                    </div>
                    <Link
                      href="/student/certificates"
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      View All →
                    </Link>
                  </div>

                  {summary.recentAchievements.certificates.length === 0 &&
                  summary.recentAchievements.badges.length === 0 ? (
                    <div className="mt-4">
                      <EmptyState
                        icon={<Award className="h-5 w-5" />}
                        title="No verified achievements yet"
                        description="Upload a certificate or earn your first badge through coding practice."
                      />
                    </div>
                  ) : (
                    <div className="mt-4 space-y-2.5">
                      {summary.recentAchievements.badges.map((b) => (
                        <div
                          key={b.code}
                          className="flex items-center justify-between rounded-xl border border-border bg-subtle px-3.5 py-2.5 text-xs"
                        >
                          <span className="font-semibold text-ink">Badge: {b.name}</span>
                          <StatusBadge tone="approved">Earned</StatusBadge>
                        </div>
                      ))}
                      {summary.recentAchievements.certificates.map((c) => (
                        <div
                          key={c.id}
                          className="flex items-center justify-between rounded-xl border border-border bg-subtle px-3.5 py-2.5 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-ink">{c.title}</p>
                            <p className="font-mono text-[11px] text-muted">
                              {c.category} · {c.level} · {c.issue_date}
                            </p>
                          </div>
                          <StatusBadge tone="approved">Approved</StatusBadge>
                        </div>
                      ))}
                    </div>
                  )}
                </SectionCard>

                {/* Upcoming Contests & Recent Quizzes */}
                <SectionCard>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Swords className="h-5 w-5 text-primary" />
                      <h2 className="text-base font-bold text-ink">Upcoming Contests & Quizzes</h2>
                    </div>
                    <Link
                      href="/student/contests"
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      Contests →
                    </Link>
                  </div>

                  <div className="mt-4 space-y-3">
                    {summary.upcomingContests.length === 0 ? (
                      <p className="rounded-xl border border-border bg-subtle px-3.5 py-3 text-xs text-muted">
                        No active or upcoming weekly contests right now.
                      </p>
                    ) : (
                      summary.upcomingContests.map((c) => (
                        <div
                          key={c.id}
                          className="flex items-center justify-between rounded-xl border border-border bg-subtle px-3.5 py-2.5 text-xs"
                        >
                          <span className="font-semibold text-ink">{c.title}</span>
                          <span className="font-mono text-[11px] text-muted">
                            Ends {new Date(c.ends_at).toLocaleDateString()}
                          </span>
                        </div>
                      ))
                    )}

                    <div className="border-t border-border pt-3">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                          <BookOpenCheck className="h-4 w-4 text-primary" />
                          Recent Quiz Results
                        </span>
                        <Link
                          href="/student/quizzes"
                          className="text-xs font-semibold text-primary hover:underline"
                        >
                          Take Quiz →
                        </Link>
                      </div>
                      {summary.recentQuizResults.length === 0 ? (
                        <p className="text-xs text-muted">No completed quizzes yet.</p>
                      ) : (
                        <div className="space-y-2">
                          {summary.recentQuizResults.map((q) => (
                            <div
                              key={q.id}
                              className="flex items-center justify-between rounded-xl border border-border bg-subtle px-3 py-2 text-xs"
                            >
                              <span className="font-medium text-ink">{q.subject}</span>
                              <span className="font-mono font-semibold text-primary">
                                {q.score}/{q.total_questions}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </SectionCard>

                {/* Recent Notifications */}
                <SectionCard>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Bell className="h-5 w-5 text-status-streak" />
                      <h2 className="text-base font-bold text-ink">Recent Notifications</h2>
                    </div>
                    <Link
                      href="/notifications"
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      All Alerts →
                    </Link>
                  </div>

                  {summary.recentNotifications.length === 0 ? (
                    <div className="mt-4">
                      <EmptyState
                        icon={<Bell className="h-5 w-5" />}
                        title="All caught up"
                        description="You have no recent notifications or proctor updates."
                      />
                    </div>
                  ) : (
                    <div className="mt-4 space-y-2.5">
                      {summary.recentNotifications.map((n) => (
                        <div
                          key={n.id}
                          className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                            n.is_read
                              ? 'border-border bg-subtle'
                              : 'border-primary/40 bg-primary-tint'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-ink">{n.title}</span>
                            <span className="font-mono text-[10px] text-muted">
                              {new Date(n.created_at).toLocaleDateString()}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </SectionCard>
              </div>
            )}
          </>
        )}
      </div>
    </ProtectedRoute>
  );
}

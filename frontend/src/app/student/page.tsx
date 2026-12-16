'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { ApiError, apiFetch } from '@/lib/api';

interface StudentProfileResponse {
  id: string;
  fullName: string;
  usn: string;
  branch: string;
  branchName: string;
  year: number;
  currentSemester: number;
  section: string;
  batch: number;
  proctorName: string | null;
  streak: {
    currentStreak: number;
    longestStreak: number;
    lastActiveDate: string | null;
    freezesLeft: number;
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
}

export default function StudentDashboardPage() {
  const [profile, setProfile] = useState<StudentProfileResponse | null>(null);
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [range, setRange] = useState<'7d' | '30d' | 'all'>('30d');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [p, s] = await Promise.all([
          apiFetch<StudentProfileResponse>('/student/profile'),
          apiFetch<StatsResponse>(`/stats/me?range=${range}`),
        ]);
        if (!cancelled) {
          setProfile(p);
          setStats(s);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : 'Failed to load dashboard');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [range]);

  return (
    <ProtectedRoute allowedRoles={['student']}>
      <div className="space-y-6">
        {loading && (
          <div className="rounded-xl border border-border bg-card p-8 text-center">
            <p className="text-sm text-muted">Loading student dashboard...</p>
          </div>
        )}

        {!loading && error && (
          <div
            role="alert"
            className="rounded-xl border border-status-rejected bg-card p-6 text-sm text-status-rejected"
          >
            {error}
          </div>
        )}

        {!loading && !error && profile && (
          <>
            <section className="rounded-xl border border-border bg-card p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="font-mono text-xs text-muted">
                    {profile.usn} · Branch {profile.branch} · Year {profile.year} · Sem{' '}
                    {profile.currentSemester} · Sec {profile.section}
                  </p>
                  <h1 className="mt-1 text-2xl font-semibold text-ink">{profile.fullName}</h1>
                  <p className="mt-1 text-xs text-muted">
                    Proctor: {profile.proctorName ?? 'Unassigned'} · Batch {profile.batch}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href="/student/accounts"
                    className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-card hover:bg-primary-hover"
                  >
                    Manage Accounts
                  </Link>
                  <Link
                    href="/student/leaderboards"
                    className="rounded-lg border border-border bg-canvas px-4 py-2 text-sm font-medium text-ink hover:border-primary"
                  >
                    View Leaderboards
                  </Link>
                </div>
              </div>
            </section>

            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-border bg-card p-5">
                <p className="text-xs font-medium text-muted">Current Streak (IST)</p>
                <p className="mt-2 font-mono text-3xl font-semibold text-status-streak">
                  {profile.streak.currentStreak}d
                </p>
                <p className="mt-1 font-mono text-xs text-muted">
                  Longest: {profile.streak.longestStreak}d · Freezes: {profile.streak.freezesLeft}/2
                </p>
              </div>

              <div className="rounded-xl border border-border bg-card p-5">
                <p className="text-xs font-medium text-muted">College Rank (Own View)</p>
                <p className="mt-2 font-mono text-3xl font-semibold text-primary">
                  {profile.rank.collegeRank ? `#${profile.rank.collegeRank}` : '—'}
                </p>
                <p className="mt-1 font-mono text-xs text-muted">
                  Branch: {profile.rank.branchRank ? `#${profile.rank.branchRank}` : '—'} ·{' '}
                  {profile.rank.allTimePoints} pts
                </p>
              </div>

              <div className="rounded-xl border border-border bg-card p-5">
                <p className="text-xs font-medium text-muted">LeetCode Solved</p>
                <div className="mt-2 flex items-baseline gap-3 font-mono text-lg font-semibold">
                  <span className="text-accent-teal">E {profile.latestStats?.easy ?? 0}</span>
                  <span className="text-status-medium">M {profile.latestStats?.medium ?? 0}</span>
                  <span className="text-status-hard">H {profile.latestStats?.hard ?? 0}</span>
                </div>
                <p className="mt-2 text-xs text-muted">
                  {profile.accounts.leetcode?.lastSyncedAt
                    ? `Last updated: ${new Date(profile.accounts.leetcode.lastSyncedAt).toLocaleString()}`
                    : 'Not synced yet'}
                </p>
              </div>

              <div className="rounded-xl border border-border bg-card p-5">
                <p className="text-xs font-medium text-muted">Linked Accounts</p>
                <div className="mt-2 space-y-1 text-sm">
                  <p className="text-ink">
                    LeetCode:{' '}
                    <span className="font-mono text-xs text-muted">
                      {profile.accounts.leetcode?.verified
                        ? profile.accounts.leetcode.username
                        : 'Unverified'}
                    </span>
                  </p>
                  <p className="text-ink">
                    GitHub:{' '}
                    <span className="font-mono text-xs text-muted">
                      {profile.accounts.github?.connected
                        ? profile.accounts.github.username
                        : 'Not linked'}
                    </span>
                  </p>
                </div>
              </div>
            </section>

            <section className="rounded-xl border border-border bg-card p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-ink">Coding Activity</h2>
                  <p className="text-xs text-muted">
                    Daily solved progress and monthly totals from LeetCode snapshots
                  </p>
                </div>
                <div className="flex gap-2">
                  {(['7d', '30d', 'all'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRange(r)}
                      className={
                        range === r
                          ? 'rounded-lg bg-primary-tint px-3 py-1 font-mono text-xs font-medium text-primary'
                          : 'rounded-lg border border-border bg-canvas px-3 py-1 font-mono text-xs text-muted'
                      }
                    >
                      {r.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              {!stats || stats.daily.length === 0 ? (
                <div className="mt-6 rounded-lg border border-border bg-canvas p-8 text-center">
                  <p className="text-sm font-medium text-ink">No synced activity yet</p>
                  <p className="mt-1 text-xs text-muted">
                    Link and verify your LeetCode account to see daily and monthly charts.
                  </p>
                  <Link
                    href="/student/accounts"
                    className="mt-4 inline-flex rounded-lg bg-primary px-4 py-2 text-xs font-medium text-card hover:bg-primary-hover"
                  >
                    Connect LeetCode
                  </Link>
                </div>
              ) : (
                <div className="mt-6 grid gap-6 lg:grid-cols-2">
                  <div className="h-64 rounded-lg border border-border bg-canvas p-4">
                    <p className="mb-2 text-xs font-medium text-muted">Daily Problems Gained</p>
                    <ResponsiveContainer width="100%" height="90%">
                      <BarChart data={stats.daily}>
                        <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" />
                        <XAxis dataKey="date" tick={{ fill: 'var(--color-text-muted)', fontSize: 11 }} />
                        <YAxis tick={{ fill: 'var(--color-text-muted)', fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="gainedToday" fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="h-64 rounded-lg border border-border bg-canvas p-4">
                    <p className="mb-2 text-xs font-medium text-muted">Monthly Activity</p>
                    <ResponsiveContainer width="100%" height="90%">
                      <BarChart data={stats.monthly}>
                        <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" />
                        <XAxis dataKey="month" tick={{ fill: 'var(--color-text-muted)', fontSize: 11 }} />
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
            </section>
          </>
        )}
      </div>
    </ProtectedRoute>
  );
}

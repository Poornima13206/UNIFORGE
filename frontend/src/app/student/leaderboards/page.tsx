'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { ApiError, apiFetch } from '@/lib/api';

interface LeaderboardRow {
  rank: number;
  studentId: string;
  fullName: string;
  usn: string;
  branch: string;
  year: number;
  section: string;
  batch: number;
  score: number;
  easy: number;
  medium: number;
  hard: number;
  currentStreak: number;
}

interface OwnRank {
  hiddenFromLeaderboard: boolean;
  allTimePoints: number;
  monthPoints: number;
  collegeRank: number | null;
  branchRank: number | null;
  sectionRank: number | null;
  batchRank: number | null;
  totalStudents: number;
}

export default function StudentLeaderboardsPage() {
  const [scope, setScope] = useState<'college' | 'branch' | 'section' | 'batch'>('college');
  const [period, setPeriod] = useState<'all_time' | 'month' | 'most_improved'>('all_time');
  const [branch, setBranch] = useState('CSE');
  const [year, setYear] = useState('3');
  const [section, setSection] = useState('A');
  const [batch, setBatch] = useState('2027');

  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [ownRank, setOwnRank] = useState<OwnRank | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ scope });
      if (scope === 'branch' || scope === 'section') qs.set('branch', branch);
      if (scope === 'section') {
        qs.set('year', year);
        qs.set('section', section);
      }
      if (scope === 'batch') qs.set('batch', batch);
      if (period !== 'most_improved') qs.set('period', period);

      const endpoint =
        period === 'most_improved'
          ? `/leaderboards/most-improved?${qs.toString()}`
          : `/leaderboards?${qs.toString()}`;

      const [boardRes, rankRes] = await Promise.all([
        apiFetch<LeaderboardRow[]>(endpoint),
        apiFetch<OwnRank>('/leaderboards/me/rank'),
      ]);
      setRows(boardRes);
      setOwnRank(rankRes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load leaderboards');
    } finally {
      setLoading(false);
    }
  }, [scope, period, branch, year, section, batch]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const toggleVisibility = async () => {
    if (!ownRank) return;
    try {
      await apiFetch('/leaderboards/visibility', {
        method: 'PATCH',
        body: JSON.stringify({ hideFromLeaderboard: !ownRank.hiddenFromLeaderboard }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update visibility');
    }
  };

  return (
    <ProtectedRoute allowedRoles={['student']}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-ink">Leaderboards</h1>
            <p className="mt-1 text-sm text-muted">
              Same-college rankings by Branch, section, batch, and Most Improved.
            </p>
          </div>
          {ownRank && (
            <button
              type="button"
              onClick={() => void toggleVisibility()}
              className="rounded-lg border border-border bg-card px-4 py-2 text-xs font-medium text-ink hover:border-primary"
            >
              {ownRank.hiddenFromLeaderboard
                ? 'Hidden from Public Boards (Click to Show)'
                : 'Visible on Public Boards (Click to Hide)'}
            </button>
          )}
        </div>

        {ownRank && (
          <section className="grid gap-4 sm:grid-cols-4">
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted">Your College Rank</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-primary">
                {ownRank.collegeRank ? `#${ownRank.collegeRank}` : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted">Your Branch Rank</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-ink">
                {ownRank.branchRank ? `#${ownRank.branchRank}` : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted">Your Section Rank</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-ink">
                {ownRank.sectionRank ? `#${ownRank.sectionRank}` : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted">Points (Month / All-Time)</p>
              <p className="mt-1 font-mono text-xl font-semibold text-ink">
                {ownRank.monthPoints} / {ownRank.allTimePoints}
              </p>
            </div>
          </section>
        )}

        <section className="rounded-xl border border-border bg-card p-6">
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label htmlFor="lb-period" className="block text-xs font-medium text-muted">
                Board Type
              </label>
              <select
                id="lb-period"
                value={period}
                onChange={(e) => setPeriod(e.target.value as 'all_time' | 'month' | 'most_improved')}
                className="mt-1 rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
              >
                <option value="all_time">All Time Points</option>
                <option value="month">This Month Points</option>
                <option value="most_improved">Most Improved</option>
              </select>
            </div>

            <div>
              <label htmlFor="lb-scope" className="block text-xs font-medium text-muted">
                Scope
              </label>
              <select
                id="lb-scope"
                value={scope}
                onChange={(e) =>
                  setScope(e.target.value as 'college' | 'branch' | 'section' | 'batch')
                }
                className="mt-1 rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
              >
                <option value="college">Entire College</option>
                <option value="branch">By Branch</option>
                <option value="section">By Section</option>
                <option value="batch">By Batch</option>
              </select>
            </div>

            {(scope === 'branch' || scope === 'section') && (
              <div>
                <label htmlFor="lb-branch" className="block text-xs font-medium text-muted">
                  Branch
                </label>
                <input
                  id="lb-branch"
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  className="mt-1 w-24 rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                />
              </div>
            )}

            {scope === 'section' && (
              <>
                <div>
                  <label htmlFor="lb-year" className="block text-xs font-medium text-muted">
                    Year
                  </label>
                  <input
                    id="lb-year"
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    className="mt-1 w-20 rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                  />
                </div>
                <div>
                  <label htmlFor="lb-section" className="block text-xs font-medium text-muted">
                    Section
                  </label>
                  <input
                    id="lb-section"
                    value={section}
                    onChange={(e) => setSection(e.target.value)}
                    className="mt-1 w-20 rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                  />
                </div>
              </>
            )}

            {scope === 'batch' && (
              <div>
                <label htmlFor="lb-batch" className="block text-xs font-medium text-muted">
                  Batch
                </label>
                <input
                  id="lb-batch"
                  value={batch}
                  onChange={(e) => setBatch(e.target.value)}
                  className="mt-1 w-24 rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                />
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-status-rejected bg-canvas px-4 py-3 text-sm text-status-rejected"
            >
              {error}
            </div>
          )}

          {loading ? (
            <p className="mt-6 text-sm text-muted">Loading rankings...</p>
          ) : rows.length === 0 ? (
            <div className="mt-6 rounded-lg border border-border bg-canvas p-8 text-center">
              <p className="text-sm font-medium text-ink">No matching students on this board yet</p>
              <p className="mt-1 text-xs text-muted">
                Students appear once they sync LeetCode snapshots (or meet Most Improved thresholds).
              </p>
            </div>
          ) : (
            <div className="mt-6 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted">
                    <th className="py-2 pr-4">Rank</th>
                    <th className="py-2 pr-4">Student</th>
                    <th className="py-2 pr-4">Branch / Sec</th>
                    <th className="py-2 pr-4">Solved (E/M/H)</th>
                    <th className="py-2 pr-4">Streak</th>
                    <th className="py-2 text-right">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((r) => (
                    <tr key={r.studentId}>
                      <td className="py-3 pr-4 font-mono font-semibold text-primary">#{r.rank}</td>
                      <td className="py-3 pr-4">
                        <Link
                          href={`/student/peers/${r.studentId}`}
                          className="font-medium text-ink hover:text-primary"
                        >
                          {r.fullName}
                        </Link>
                        <p className="font-mono text-xs text-muted">{r.usn}</p>
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-muted">
                        {r.branch} · Y{r.year}-{r.section}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs">
                        <span className="text-accent-teal">{r.easy}</span> /{' '}
                        <span className="text-status-medium">{r.medium}</span> /{' '}
                        <span className="text-status-hard">{r.hard}</span>
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-status-streak">
                        {r.currentStreak}d
                      </td>
                      <td className="py-3 text-right font-mono font-semibold text-ink">
                        {r.score}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </ProtectedRoute>
  );
}

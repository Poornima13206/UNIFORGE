'use client';

import Link from 'next/link';
import {
  Award,
  Code2,
  Crown,
  Flame,
  FolderGit2,
  GitBranch,
  GraduationCap,
  Layers,
  Medal,
  Shield,
  Trophy,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { CharacterAvatar } from '@/components/rewards/CharacterAvatar';
import {
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  PageHeader,
  SectionCard,
  StatusBadge,
} from '@/components/ui/UniforgeUI';
import { ApiError, apiFetch } from '@/lib/api';

type LeaderboardCategory =
  | 'overall'
  | 'dsa'
  | 'leetcode'
  | 'github'
  | 'quizzes'
  | 'hackathons'
  | 'projects';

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
  progress: number;
  metricLabel: string;
  easy: number;
  medium: number;
  hard: number;
  currentStreak: number;
  equippedCharacter?: { name: string; assetKey: string; rarity: string } | null;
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

const CATEGORIES: Array<{ id: LeaderboardCategory; label: string; icon: typeof Trophy }> = [
  { id: 'overall', label: 'Overall Ranking', icon: Trophy },
  { id: 'dsa', label: 'DSA Progress', icon: Layers },
  { id: 'leetcode', label: 'LeetCode Solved', icon: Code2 },
  { id: 'github', label: 'GitHub Contributions', icon: GitBranch },
  { id: 'quizzes', label: 'Quiz Performance', icon: GraduationCap },
  { id: 'hackathons', label: 'Hackathons', icon: Award },
  { id: 'projects', label: 'Projects', icon: FolderGit2 },
];

export default function LeaderboardsPage() {
  const [category, setCategory] = useState<LeaderboardCategory>('overall');
  const [scope, setScope] = useState<'college' | 'branch' | 'section' | 'batch'>('college');
  const [period, setPeriod] = useState<'all_time' | 'month' | 'most_improved'>('all_time');
  const [branch, setBranch] = useState('ISE');
  const [year, setYear] = useState('3');
  const [section, setSection] = useState('A');
  const [batch, setBatch] = useState('2028');
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [ownRank, setOwnRank] = useState<OwnRank | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ scope, category });
      if (scope === 'branch') qs.set('branch', branch);
      if (scope === 'section') {
        qs.set('branch', branch);
        qs.set('year', year);
        qs.set('section', section);
      }
      if (scope === 'batch') qs.set('batch', batch);
      if (category === 'overall') {
        qs.set('period', period);
      }

      const [boardRes, rankRes] = await Promise.all([
        apiFetch<LeaderboardRow[]>(`/leaderboards?${qs.toString()}`),
        apiFetch<OwnRank>('/leaderboards/me/rank'),
      ]);
      setRows(boardRes);
      setOwnRank(rankRes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load leaderboards');
    } finally {
      setLoading(false);
    }
  }, [scope, period, category, branch, year, section, batch]);

  useEffect(() => {
    void load();
  }, [load]);

  const topThree = rows.slice(0, 3);

  return (
    <ProtectedRoute allowedRoles={['student', 'faculty', 'admin']}>
      <div className="space-y-6">
        <PageHeader
          badge="Verified Campus Standings"
          title="College Leaderboards"
          subtitle="Track rankings across coding, DSA roadmap completion, GitHub repositories, quizzes, hackathons, and projects — while respecting student visibility settings."
          icon={<Trophy className="h-6 w-6 text-white" />}
          actions={
            ownRank && (
              <div className="rounded-xl bg-white/15 px-4 py-2 text-right font-mono text-xs text-white backdrop-blur-sm">
                <p className="text-[10px] uppercase text-white/75">Your Own College Rank</p>
                <p className="text-base font-bold">
                  {ownRank.collegeRank ? `#${ownRank.collegeRank}` : '—'}{' '}
                  <span className="text-xs font-normal">/ {ownRank.totalStudents}</span>
                </p>
              </div>
            )
          }
        />

        {error && <ErrorBanner message={error} onRetry={load} />}

        {/* Own Rank Banner */}
        {ownRank && (
          <SectionCard>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-bold text-ink">Your Standing (Always Visible to You)</h2>
                </div>
                <p className="mt-0.5 text-xs text-muted">
                  {ownRank.hiddenFromLeaderboard
                    ? 'Privacy active: You are hidden from public rankings while keeping your own rank visible.'
                    : 'Your verified profile appears in public college rankings.'}
                </p>
              </div>

              <div className="flex flex-wrap gap-3 font-mono text-xs">
                <div className="rounded-xl border border-border bg-subtle px-3 py-2">
                  <span className="text-muted">College </span>
                  <span className="font-bold text-primary">
                    {ownRank.collegeRank ? `#${ownRank.collegeRank}` : '—'}
                  </span>
                </div>
                <div className="rounded-xl border border-border bg-subtle px-3 py-2">
                  <span className="text-muted">Branch </span>
                  <span className="font-bold text-ink">
                    {ownRank.branchRank ? `#${ownRank.branchRank}` : '—'}
                  </span>
                </div>
                <div className="rounded-xl border border-border bg-subtle px-3 py-2">
                  <span className="text-muted">Section </span>
                  <span className="font-bold text-ink">
                    {ownRank.sectionRank ? `#${ownRank.sectionRank}` : '—'}
                  </span>
                </div>
                <div className="rounded-xl border border-border bg-subtle px-3 py-2">
                  <span className="text-muted">Points </span>
                  <span className="font-bold text-accent-emerald">{ownRank.allTimePoints}</span>
                </div>
              </div>
            </div>
          </SectionCard>
        )}

        {/* Categories & Cohort Filters */}
        <SectionCard>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                    active
                      ? 'border-primary bg-primary text-white shadow-sm'
                      : 'border-border bg-subtle text-ink hover:border-primary/40'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {cat.label}
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-border pt-4 text-sm">
            {category === 'overall' && (
              <div className="flex gap-1 rounded-xl border border-border bg-subtle p-1">
                {(
                  [
                    { id: 'all_time', label: 'All-Time' },
                    { id: 'month', label: 'This Month' },
                    { id: 'most_improved', label: 'Most Improved' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPeriod(p.id)}
                    className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                      period === p.id ? 'bg-primary text-white' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            )}

            <select
              value={scope}
              onChange={(e) =>
                setScope(e.target.value as 'college' | 'branch' | 'section' | 'batch')
              }
              className="rounded-xl border border-border bg-canvas px-3 py-1.5 text-xs font-medium text-ink"
            >
              <option value="college">Entire College</option>
              <option value="branch">By Branch</option>
              <option value="section">By Section</option>
              <option value="batch">By Batch</option>
            </select>

            {(scope === 'branch' || scope === 'section') && (
              <input
                value={branch}
                onChange={(e) => setBranch(e.target.value.toUpperCase())}
                placeholder="Branch"
                className="w-24 rounded-xl border border-border bg-canvas px-3 py-1.5 text-xs text-ink"
              />
            )}
            {scope === 'section' && (
              <>
                <input
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  placeholder="Year"
                  className="w-16 rounded-xl border border-border bg-canvas px-3 py-1.5 text-xs text-ink"
                />
                <input
                  value={section}
                  onChange={(e) => setSection(e.target.value.toUpperCase())}
                  placeholder="Sec"
                  className="w-16 rounded-xl border border-border bg-canvas px-3 py-1.5 text-xs text-ink"
                />
              </>
            )}
            {scope === 'batch' && (
              <input
                value={batch}
                onChange={(e) => setBatch(e.target.value)}
                placeholder="Batch"
                className="w-24 rounded-xl border border-border bg-canvas px-3 py-1.5 text-xs text-ink"
              />
            )}
          </div>
        </SectionCard>

        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : rows.length === 0 ? (
          <SectionCard>
            <EmptyState
              icon={<Trophy className="h-6 w-6" />}
              title="No Visible Rankings Yet"
              description="Students appear here once coding, DSA, quiz, GitHub, or project metrics are recorded and public visibility is enabled."
            />
          </SectionCard>
        ) : (
          <>
            {/* Top 3 Ranking Cards */}
            <div className="grid gap-4 md:grid-cols-3">
              {topThree.map((entry, idx) => {
                const isFirst = idx === 0;
                return (
                  <SectionCard
                    key={entry.studentId}
                    interactive
                    className={
                      isFirst
                        ? 'border-primary/50 bg-gradient-to-br from-primary-tint to-card'
                        : ''
                    }
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div
                          className={`flex h-9 w-9 items-center justify-center rounded-xl font-mono text-sm font-bold ${
                            isFirst
                              ? 'bg-status-coin text-white'
                              : idx === 1
                              ? 'bg-primary text-white'
                              : 'bg-accent-teal text-white'
                          }`}
                        >
                          {isFirst ? <Crown className="h-4 w-4" /> : `#${entry.rank}`}
                        </div>
                        <span className="font-mono text-xs font-bold text-primary">
                          Rank #{entry.rank}
                        </span>
                      </div>
                      <StatusBadge tone={isFirst ? 'streak' : 'info'}>
                        <Flame className="h-3 w-3" />
                        {entry.currentStreak}d streak
                      </StatusBadge>
                    </div>

                    <div className="mt-4 flex items-center gap-3.5">
                      <CharacterAvatar
                        assetKey={entry.equippedCharacter?.assetKey ?? 'byte'}
                        name={entry.equippedCharacter?.name ?? entry.fullName}
                        size={isFirst ? 'md' : 'sm'}
                        spotlight={isFirst}
                      />
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/student/peers/${entry.studentId}`}
                          className="truncate font-bold text-ink hover:text-primary hover:underline"
                        >
                          {entry.fullName}
                        </Link>
                        <p className="font-mono text-xs text-muted">
                          {entry.usn} · {entry.branch} Y{entry.year}-{entry.section}
                        </p>
                        <p className="mt-1 font-mono text-[11px] font-semibold text-primary">
                          {isFirst ? 'Champion: ' : 'Companion: '}
                          {entry.equippedCharacter?.name ?? 'Byte'}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between">
                      <span className="font-mono text-lg font-bold text-primary">
                        {entry.metricLabel}
                      </span>
                      <span className="font-mono text-xs text-muted">{entry.progress}%</span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-border">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-primary to-primary-soft"
                        style={{ width: `${Math.min(100, entry.progress)}%` }}
                      />
                    </div>
                  </SectionCard>
                );
              })}
            </div>

            {/* Full Rankings Table */}
            <SectionCard>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Medal className="h-4 w-4 text-primary" />
                  <h2 className="text-base font-bold text-ink">Full Standings ({rows.length})</h2>
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="min-w-full divide-y divide-border text-sm">
                  <thead className="bg-subtle text-left text-xs uppercase text-muted">
                    <tr>
                      <th className="px-4 py-3">Rank</th>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">Branch / Cohort</th>
                      <th className="px-4 py-3">Metric</th>
                      <th className="px-4 py-3">Progress</th>
                      <th className="px-4 py-3 text-right">Streak</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {rows.map((r) => (
                      <tr key={r.studentId} className="hover:bg-subtle/60">
                        <td className="px-4 py-3 font-mono font-bold text-primary">#{r.rank}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <CharacterAvatar
                              assetKey={r.equippedCharacter?.assetKey ?? 'byte'}
                              name={r.equippedCharacter?.name ?? r.fullName}
                              size="xs"
                            />
                            <div>
                              <Link
                                href={`/student/peers/${r.studentId}`}
                                className="font-semibold text-ink hover:text-primary hover:underline"
                              >
                                {r.fullName}
                              </Link>
                              <p className="font-mono text-xs text-muted">
                                {r.usn} · {r.equippedCharacter?.name ?? 'Byte'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-muted">
                          {r.branch} · Y{r.year}-{r.section}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-bold text-ink">
                          {r.metricLabel}
                        </td>
                        <td className="w-40 px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-border">
                              <div
                                className="h-full rounded-full bg-primary"
                                style={{ width: `${Math.min(100, r.progress)}%` }}
                              />
                            </div>
                            <span className="font-mono text-[11px] text-muted">{r.progress}%</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-status-streak">
                          {r.currentStreak}d
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          </>
        )}
      </div>
    </ProtectedRoute>
  );
}

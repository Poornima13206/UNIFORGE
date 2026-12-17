'use client';

import { Calendar, CheckCircle2, ExternalLink, Swords, Trophy } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import {
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  PageHeader,
  SectionCard,
  StatusBadge,
  SuccessBanner,
} from '@/components/ui/UniforgeUI';
import { ApiError, apiFetch } from '@/lib/api';

interface ContestItem {
  id: string;
  title: string;
  description: string;
  startsAt: string;
  endsAt: string;
  problems: Array<{ title: string; slug: string; link: string; difficulty: string }>;
  joined: boolean;
  problemsSolved: number;
}

interface ContestLeaderboard {
  contest: { id: string; title: string };
  leaderboard: Array<{
    rank: number;
    studentId: string;
    fullName: string;
    usn: string;
    branch: string;
    problemsSolved: number;
    earliestFinishAt: string | null;
  }>;
}

export default function StudentContestsPage() {
  const [contests, setContests] = useState<ContestItem[]>([]);
  const [selectedBoard, setSelectedBoard] = useState<ContestLeaderboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<ContestItem[]>('/contests');
      setContests(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load contests');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onJoin = async (id: string, title: string) => {
    setError(null);
    try {
      await apiFetch(`/contests/${id}/join`, { method: 'POST' });
      setMessage(`Joined "${title}". Good luck!`);
      await load();
      const board = await apiFetch<ContestLeaderboard>(`/contests/${id}/leaderboard`);
      setSelectedBoard(board);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to join contest');
    }
  };

  const onViewBoard = async (id: string) => {
    setError(null);
    try {
      const board = await apiFetch<ContestLeaderboard>(`/contests/${id}/leaderboard`);
      setSelectedBoard(board);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load contest standings');
    }
  };

  return (
    <ProtectedRoute allowedRoles={['student']}>
      <div className="space-y-6">
        <PageHeader
          badge="Campus Coding Contests"
          title="Weekly Coding Contests"
          subtitle="Join timed weekly problem sets curated for your college, solve problems on LeetCode during the window, and climb the live standings."
          icon={<Swords className="h-6 w-6 text-white" />}
        />

        {error && <ErrorBanner message={error} onRetry={load} />}
        {message && <SuccessBanner message={message} />}

        {loading ? (
          <LoadingSkeleton rows={2} />
        ) : contests.length === 0 ? (
          <SectionCard>
            <EmptyState
              icon={<Trophy className="h-6 w-6" />}
              title="No Weekly Contests Scheduled Yet"
              description="Check back soon! College administrators schedule timed weekly contests right here."
            />
          </SectionCard>
        ) : (
          <div className="space-y-4">
            {contests.map((c) => {
              const ended = new Date(c.endsAt).getTime() < Date.now();
              return (
                <SectionCard key={c.id} interactive>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-lg font-bold text-ink">{c.title}</h2>
                        <StatusBadge tone={ended ? 'neutral' : 'approved'}>
                          {ended ? 'Completed' : 'Active Window'}
                        </StatusBadge>
                      </div>
                      {c.description && <p className="mt-1 text-xs text-muted">{c.description}</p>}
                      <p className="mt-1.5 flex items-center gap-1.5 font-mono text-xs text-muted">
                        <Calendar className="h-3.5 w-3.5" />
                        {new Date(c.startsAt).toLocaleString()} → {new Date(c.endsAt).toLocaleString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {!c.joined ? (
                        <button
                          type="button"
                          onClick={() => void onJoin(c.id, c.title)}
                          className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover"
                        >
                          Join Contest
                        </button>
                      ) : (
                        <StatusBadge tone="approved">
                          <CheckCircle2 className="h-3 w-3" />
                          Joined ({c.problemsSolved}/{c.problems.length})
                        </StatusBadge>
                      )}
                      <button
                        type="button"
                        onClick={() => void onViewBoard(c.id)}
                        className="rounded-xl border border-border bg-subtle px-3.5 py-2 text-xs font-semibold text-ink hover:border-primary"
                      >
                        Standings
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {c.problems.map((p) => (
                      <a
                        key={p.slug}
                        href={p.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-subtle px-3 py-1.5 text-xs font-medium text-ink hover:border-primary hover:text-primary"
                      >
                        {p.title}
                        <span className="font-mono text-[10px] text-muted">({p.difficulty})</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ))}
                  </div>
                </SectionCard>
              );
            })}
          </div>
        )}

        {selectedBoard && (
          <SectionCard>
            <h2 className="text-lg font-bold text-ink">
              Standings: {selectedBoard.contest.title}
            </h2>
            {selectedBoard.leaderboard.length === 0 ? (
              <div className="mt-3">
                <EmptyState
                  title="No Participants Yet"
                  description="Join the contest to appear on the standings."
                />
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs uppercase text-muted">
                      <th className="py-2 pr-4">Rank</th>
                      <th className="py-2 pr-4">Student</th>
                      <th className="py-2 pr-4">Solved</th>
                      <th className="py-2 text-right">Earliest Finish</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {selectedBoard.leaderboard.map((row) => (
                      <tr key={row.studentId} className="hover:bg-subtle/60">
                        <td className="py-2.5 pr-4 font-mono font-bold text-primary">
                          #{row.rank}
                        </td>
                        <td className="py-2.5 pr-4 font-medium text-ink">
                          {row.fullName}{' '}
                          <span className="font-mono text-xs text-muted">({row.usn})</span>
                        </td>
                        <td className="py-2.5 pr-4 font-mono">{row.problemsSolved}</td>
                        <td className="py-2.5 text-right font-mono text-xs text-muted">
                          {row.earliestFinishAt
                            ? new Date(row.earliestFinishAt).toLocaleString()
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        )}
      </div>
    </ProtectedRoute>
  );
}

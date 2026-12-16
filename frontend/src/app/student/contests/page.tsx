'use client';

import { useCallback, useEffect, useState } from 'react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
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
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch<ContestItem[]>('/contests');
      setContests(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load contests');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onJoin = async (id: string) => {
    await apiFetch(`/contests/${id}/join`, { method: 'POST' });
    await load();
    const board = await apiFetch<ContestLeaderboard>(`/contests/${id}/leaderboard`);
    setSelectedBoard(board);
  };

  const onViewBoard = async (id: string) => {
    const board = await apiFetch<ContestLeaderboard>(`/contests/${id}/leaderboard`);
    setSelectedBoard(board);
  };

  return (
    <ProtectedRoute allowedRoles={['student']}>
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold text-ink">Weekly Contests</h1>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-status-rejected bg-card px-4 py-3 text-sm text-status-rejected"
          >
            {error}
          </div>
        )}

        {contests.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted">
            No weekly contests scheduled yet.
          </div>
        ) : (
          <div className="space-y-4">
            {contests.map((c) => (
              <section key={c.id} className="rounded-xl border border-border bg-card p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-ink">{c.title}</h2>
                    <p className="font-mono text-xs text-muted">
                      {new Date(c.startsAt).toLocaleString()} →{' '}
                      {new Date(c.endsAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {!c.joined ? (
                      <button
                        type="button"
                        onClick={() => void onJoin(c.id)}
                        className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-card"
                      >
                        Join Contest
                      </button>
                    ) : (
                      <span className="rounded-full bg-primary-tint px-3 py-1 font-mono text-xs text-primary">
                        Joined ({c.problemsSolved}/{c.problems.length})
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => void onViewBoard(c.id)}
                      className="rounded-lg border border-border bg-canvas px-3 py-1.5 text-xs font-medium text-ink"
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
                      className="rounded border border-border bg-canvas px-3 py-1 text-xs text-ink hover:border-primary"
                    >
                      {p.title} ({p.difficulty})
                    </a>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}

        {selectedBoard && (
          <section className="rounded-xl border border-border bg-card p-6">
            <h2 className="text-lg font-semibold text-ink">
              Standings: {selectedBoard.contest.title}
            </h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted">
                    <th className="py-2 pr-4">Rank</th>
                    <th className="py-2 pr-4">Student</th>
                    <th className="py-2 pr-4">Solved</th>
                    <th className="py-2 text-right">Earliest Finish</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {selectedBoard.leaderboard.map((row) => (
                    <tr key={row.studentId}>
                      <td className="py-2 pr-4 font-mono text-primary">#{row.rank}</td>
                      <td className="py-2 pr-4">
                        {row.fullName} ({row.usn})
                      </td>
                      <td className="py-2 pr-4 font-mono">{row.problemsSolved}</td>
                      <td className="py-2 text-right font-mono text-xs text-muted">
                        {row.earliestFinishAt
                          ? new Date(row.earliestFinishAt).toLocaleString()
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </ProtectedRoute>
  );
}

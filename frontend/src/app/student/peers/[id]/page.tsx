'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { ApiError, apiFetch } from '@/lib/api';

interface PublicPeerProfile {
  id: string;
  usn: string;
  fullName: string;
  branch: string;
  branchName: string;
  year: number;
  currentSemester: number;
  section: string;
  batch: number;
  bio: string;
  streak: { currentStreak: number; longestStreak: number };
  rank: { collegeRank: number | null; branchRank: number | null; allTimePoints: number } | null;
  latestStats: { easy: number; medium: number; hard: number; snapshotDate: string } | null;
  accounts: {
    leetcode: { username: string; lastSyncedAt: string | null } | null;
    github: { username: string } | null;
  };
}

export default function PublicPeerProfilePage() {
  const params = useParams<{ id: string }>();
  const [peer, setPeer] = useState<PublicPeerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await apiFetch<PublicPeerProfile>(`/students/${params.id}`);
        setPeer(res);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Could not load student profile');
      } finally {
        setLoading(false);
      }
    }
    if (params.id) void load();
  }, [params.id]);

  return (
    <ProtectedRoute allowedRoles={['student', 'faculty', 'admin']}>
      <div className="space-y-6">
        <Link href="/student/leaderboards" className="text-xs font-medium text-primary">
          ← Back to Leaderboards
        </Link>

        {loading && (
          <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted">
            Loading public profile...
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-status-rejected bg-card p-6 text-sm text-status-rejected"
          >
            {error}
          </div>
        )}

        {!loading && !error && peer && (
          <section className="rounded-xl border border-border bg-card p-6">
            <p className="font-mono text-xs text-muted">
              {peer.usn} · Branch {peer.branch} · Year {peer.year} · Sec {peer.section} · Batch{' '}
              {peer.batch}
            </p>
            <h1 className="mt-1 text-2xl font-semibold text-ink">{peer.fullName}</h1>
            {peer.bio && <p className="mt-2 text-sm text-muted">{peer.bio}</p>}

            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              <div className="rounded-lg border border-border bg-canvas p-4">
                <p className="text-xs text-muted">Streak</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-status-streak">
                  {peer.streak.currentStreak}d
                </p>
                <p className="font-mono text-xs text-muted">
                  Longest: {peer.streak.longestStreak}d
                </p>
              </div>

              <div className="rounded-lg border border-border bg-canvas p-4">
                <p className="text-xs text-muted">College Rank</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-primary">
                  {peer.rank?.collegeRank ? `#${peer.rank.collegeRank}` : 'Hidden'}
                </p>
                {peer.rank && (
                  <p className="font-mono text-xs text-muted">
                    {peer.rank.allTimePoints} pts
                  </p>
                )}
              </div>

              <div className="rounded-lg border border-border bg-canvas p-4">
                <p className="text-xs text-muted">LeetCode Solved</p>
                <div className="mt-1 flex gap-3 font-mono text-base font-semibold">
                  <span className="text-accent-teal">E {peer.latestStats?.easy ?? 0}</span>
                  <span className="text-status-medium">M {peer.latestStats?.medium ?? 0}</span>
                  <span className="text-status-hard">H {peer.latestStats?.hard ?? 0}</span>
                </div>
              </div>
            </div>
          </section>
        )}
      </div>
    </ProtectedRoute>
  );
}

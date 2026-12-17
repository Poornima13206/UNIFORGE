'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Code2, Flame, GitBranch, Trophy, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import {
  ErrorBanner,
  LoadingSkeleton,
  SectionCard,
  StatusBadge,
} from '@/components/ui/UniforgeUI';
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
  headline?: string;
  skills?: string[];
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
        <Link
          href="/student/peers"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Peers & Directory
        </Link>

        {loading && <LoadingSkeleton rows={2} />}
        {error && <ErrorBanner message={error} />}

        {!loading && !error && peer && (
          <div className="space-y-5">
            <SectionCard className="bg-gradient-to-r from-navy via-primary to-primary-soft text-white">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15">
                    <User className="h-7 w-7 text-white" />
                  </div>
                  <div>
                    <p className="font-mono text-xs text-white/80">
                      {peer.usn} · Branch {peer.branch} · Year {peer.year} · Sem{' '}
                      {peer.currentSemester} · Sec {peer.section} · Batch {peer.batch}
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-white">{peer.fullName}</h1>
                    {peer.headline && <p className="mt-1 text-sm text-white/90">{peer.headline}</p>}
                  </div>
                </div>

                {peer.rank && (
                  <div className="rounded-xl bg-white/15 px-4 py-2 text-right font-mono text-xs backdrop-blur-sm">
                    <p className="text-white/75">College Rank</p>
                    <p className="text-lg font-bold">
                      {peer.rank.collegeRank ? `#${peer.rank.collegeRank}` : 'Hidden'}
                    </p>
                  </div>
                )}
              </div>
              {peer.bio && <p className="mt-4 text-sm text-white/85">{peer.bio}</p>}
            </SectionCard>

            <div className="grid gap-4 md:grid-cols-3">
              <SectionCard interactive>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-muted">Coding Streak</span>
                  <Flame className="h-4 w-4 text-status-streak" />
                </div>
                <p className="mt-2 font-mono text-2xl font-bold text-status-streak">
                  {peer.streak.currentStreak}d
                </p>
                <p className="mt-1 text-xs text-muted">
                  Longest streak: {peer.streak.longestStreak} days
                </p>
              </SectionCard>

              <SectionCard interactive>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-muted">LeetCode Solved</span>
                  <Code2 className="h-4 w-4 text-primary" />
                </div>
                {peer.latestStats ? (
                  <>
                    <p className="mt-2 font-mono text-lg font-bold text-ink">
                      E {peer.latestStats.easy} · M {peer.latestStats.medium} · H{' '}
                      {peer.latestStats.hard}
                    </p>
                    <p className="mt-1 font-mono text-xs text-muted">
                      Updated {peer.latestStats.snapshotDate}
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-xs text-muted">No synced stats yet</p>
                )}
              </SectionCard>

              <SectionCard interactive>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-muted">Linked Handles</span>
                  <GitBranch className="h-4 w-4 text-accent-emerald" />
                </div>
                <div className="mt-2 space-y-1.5 text-xs">
                  <p className="font-mono text-ink">
                    LeetCode: {peer.accounts.leetcode?.username ?? 'Not verified'}
                  </p>
                  <p className="font-mono text-ink">
                    GitHub: {peer.accounts.github ? `@${peer.accounts.github.username}` : 'Not linked'}
                  </p>
                </div>
              </SectionCard>
            </div>

            {!peer.rank && (
              <SectionCard>
                <div className="flex items-center gap-2 text-xs text-muted">
                  <Trophy className="h-4 w-4" />
                  <StatusBadge tone="neutral">Private Leaderboard Mode</StatusBadge>
                  <span>This student has chosen to hide their public leaderboard rank.</span>
                </div>
              </SectionCard>
            )}
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}

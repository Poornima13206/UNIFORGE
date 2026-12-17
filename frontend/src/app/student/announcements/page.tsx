'use client';

import {
  Award,
  Calendar,
  Flame,
  Heart,
  Megaphone,
  MessageSquare,
  Send,
  Sparkles,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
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

interface Announcement {
  id: string;
  authorEmail: string;
  title: string;
  body: string;
  type: 'update' | 'event';
  eventDate: string | null;
  targetType: string;
  createdAt: string;
}

interface MilestoneEvent {
  id: string;
  kind: 'milestone';
  eventType: string;
  studentId: string;
  studentName: string;
  studentUsn: string;
  branch: string;
  title: string;
  body: string;
  likesCount: number;
  likedByMe: boolean;
  comments: Array<{ id: string; authorName: string; body: string; createdAt: string }>;
  createdAt: string;
}

export default function StudentFeedPage() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [milestones, setMilestones] = useState<MilestoneEvent[]>([]);
  const [filter, setFilter] = useState<'all' | 'milestones' | 'announcements'>('all');
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{
        announcements: Announcement[];
        milestones: MilestoneEvent[];
      }>(`/feed?filter=${filter}`);
      setAnnouncements(res.announcements);
      setMilestones(res.milestones);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load activity feed');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggleLike(eventId: string) {
    try {
      await apiFetch(`/feed/${eventId}/like`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update like');
    }
  }

  async function submitComment(eventId: string) {
    const text = (commentInputs[eventId] ?? '').trim();
    if (!text) return;
    try {
      await apiFetch(`/feed/${eventId}/comment`, {
        method: 'POST',
        body: JSON.stringify({ body: text }),
      });
      setCommentInputs((prev) => ({ ...prev, [eventId]: '' }));
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not post comment');
    }
  }

  const eventsOnly = announcements.filter((a) => a.type === 'event');
  const updatesOnly = announcements.filter((a) => a.type !== 'event');
  const isEmpty = announcements.length === 0 && milestones.length === 0;

  return (
    <ProtectedRoute allowedRoles={['student', 'faculty', 'admin']}>
      <div className="space-y-6">
        <PageHeader
          badge="Campus Pulse & Announcements"
          title="College Activity Feed"
          subtitle="Celebrate verified student milestones — DSA topics, completed projects, hackathons, certificates, and streaks — alongside official campus events."
          icon={<Megaphone className="h-6 w-6 text-white" />}
          actions={
            <div className="flex gap-1 rounded-xl bg-white/15 p-1 backdrop-blur-sm">
              {(
                [
                  { id: 'all', label: 'All Feed' },
                  { id: 'milestones', label: 'Achievements' },
                  { id: 'announcements', label: 'Updates & Events' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    filter === tab.id ? 'bg-white text-navy' : 'text-white/80 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          }
        />

        {error && <ErrorBanner message={error} onRetry={load} />}

        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : isEmpty ? (
          <SectionCard>
            <EmptyState
              icon={<Sparkles className="h-6 w-6" />}
              title="Feed is Quiet Right Now"
              description="Student milestones (from profiles with public visibility enabled) and faculty/admin announcements appear here automatically."
            />
          </SectionCard>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Main stream: Milestones & Updates */}
            <div className="space-y-4 lg:col-span-8">
              {milestones.map((m) => (
                <SectionCard key={m.id} interactive>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-tint text-primary">
                        {m.eventType.includes('streak') ? (
                          <Flame className="h-5 w-5 text-status-streak" />
                        ) : (
                          <Award className="h-5 w-5" />
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-bold text-ink">
                          {m.studentName}{' '}
                          <span className="font-mono text-xs font-normal text-muted">
                            ({m.studentUsn} · {m.branch})
                          </span>
                        </p>
                        <p className="mt-0.5 text-sm font-semibold text-primary">{m.title}</p>
                        {m.body && <p className="mt-1 text-xs text-muted">{m.body}</p>}
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-muted">
                      {new Date(m.createdAt).toLocaleDateString()}
                    </span>
                  </div>

                  {/* Like & Comment controls */}
                  <div className="mt-4 border-t border-border pt-3">
                    <div className="flex items-center gap-4 text-xs">
                      <button
                        type="button"
                        onClick={() => toggleLike(m.id)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition-colors ${
                          m.likedByMe
                            ? 'bg-status-rejected/10 text-status-rejected'
                            : 'bg-subtle text-muted hover:text-ink'
                        }`}
                      >
                        <Heart className={`h-3.5 w-3.5 ${m.likedByMe ? 'fill-current' : ''}`} />
                        {m.likesCount} Likes
                      </button>
                      <span className="inline-flex items-center gap-1 text-muted">
                        <MessageSquare className="h-3.5 w-3.5" />
                        {m.comments.length} Comments
                      </span>
                    </div>

                    {m.comments.length > 0 && (
                      <div className="mt-3 space-y-1.5">
                        {m.comments.map((c) => (
                          <div
                            key={c.id}
                            className="rounded-lg bg-subtle px-3 py-1.5 text-xs text-ink"
                          >
                            <span className="font-semibold">{c.authorName}: </span>
                            <span className="text-muted">{c.body}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="mt-2.5 flex gap-2">
                      <input
                        value={commentInputs[m.id] ?? ''}
                        onChange={(e) =>
                          setCommentInputs((prev) => ({ ...prev, [m.id]: e.target.value }))
                        }
                        placeholder="Congratulate or leave a comment..."
                        maxLength={500}
                        className="flex-1 rounded-xl border border-border bg-canvas px-3 py-1.5 text-xs text-ink focus:border-primary focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => submitComment(m.id)}
                        className="inline-flex items-center gap-1 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-hover"
                      >
                        <Send className="h-3 w-3" />
                        Post
                      </button>
                    </div>
                  </div>
                </SectionCard>
              ))}

              {updatesOnly.map((a) => (
                <SectionCard key={a.id} interactive>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-bold text-ink">{a.title}</h3>
                    <StatusBadge tone="info">Official Update</StatusBadge>
                  </div>
                  <p className="mt-2 whitespace-pre-line text-sm text-muted">{a.body}</p>
                  <p className="mt-3 font-mono text-[11px] text-muted">
                    {a.authorEmail} · {new Date(a.createdAt).toLocaleString()}
                  </p>
                </SectionCard>
              ))}
            </div>

            {/* Upcoming Events Sidebar */}
            <div className="space-y-4 lg:col-span-4">
              <SectionCard>
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-primary" />
                  <h2 className="text-base font-bold text-ink">Campus Events</h2>
                </div>
                {eventsOnly.length === 0 ? (
                  <p className="mt-3 text-xs text-muted">No upcoming event notices posted yet.</p>
                ) : (
                  <div className="mt-3 space-y-3">
                    {eventsOnly.map((ev) => (
                      <div key={ev.id} className="rounded-xl border border-border bg-subtle p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-semibold text-ink">{ev.title}</h3>
                          {ev.eventDate && (
                            <span className="rounded-full bg-primary-tint px-2 py-0.5 font-mono text-[11px] font-semibold text-primary">
                              {ev.eventDate}
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 text-xs text-muted">{ev.body}</p>
                      </div>
                    ))}
                  </div>
                )}
              </SectionCard>
            </div>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}

'use client';

import {
  AlertTriangle,
  Award,
  Bell,
  Check,
  CheckCheck,
  Coins,
  GraduationCap,
  Map as MapIcon,
  Megaphone,
  Swords,
  Trophy,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { useAuth } from '@/components/AuthProvider';

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

const CATEGORY_GROUPS: Array<{
  id: string;
  label: string;
  matches: (type: string) => boolean;
}> = [
  { id: 'all', label: 'All Alerts', matches: () => true },
  {
    id: 'connections',
    label: 'Connections',
    matches: (t) => t === 'connection_request' || t === 'connection_accepted',
  },
  {
    id: 'quizzes',
    label: 'Quizzes',
    matches: (t) =>
      t === 'quiz_result' ||
      t === 'quiz_published' ||
      t === 'quiz_submitted' ||
      t === 'quiz_results_published',
  },
  {
    id: 'rewards',
    label: 'Coins, Badges & Unlocks',
    matches: (t) =>
      t === 'coin_reward' || t === 'badge_earned' || t === 'achievement_unlocked',
  },
  { id: 'roadmap', label: 'Roadmap Milestones', matches: (t) => t === 'roadmap_milestone' },
  { id: 'contests', label: 'Contests', matches: (t) => t === 'contest_upcoming' },
  {
    id: 'accounts',
    label: 'Academic & Proctor',
    matches: (t) =>
      t === 'proctor_alert' ||
      t === 'placement_status_changed' ||
      t === 'placement_application_received',
  },
  {
    id: 'certificates',
    label: 'Certificates & Campus',
    matches: (t) =>
      t === 'certificate_submitted' ||
      t === 'certificate_decision' ||
      t === 'announcement' ||
      t === 'proctee_message',
  },
];

function iconForType(type: string) {
  switch (type) {
    case 'connection_request':
      return <UserPlus className="h-4 w-4 text-primary" />;
    case 'connection_accepted':
      return <UserCheck className="h-4 w-4 text-accent-emerald" />;
    case 'quiz_result':
      return <GraduationCap className="h-4 w-4 text-primary" />;
    case 'coin_reward':
      return <Coins className="h-4 w-4 text-status-coin" />;
    case 'badge_earned':
    case 'achievement_unlocked':
      return <Trophy className="h-4 w-4 text-status-coin" />;
    case 'roadmap_milestone':
      return <MapIcon className="h-4 w-4 text-accent-emerald" />;
    case 'contest_upcoming':
      return <Swords className="h-4 w-4 text-primary" />;
    case 'account_issue':
    case 'proctor_alert':
      return <AlertTriangle className="h-4 w-4 text-status-rejected" />;
    case 'certificate_submitted':
    case 'certificate_decision':
      return <Award className="h-4 w-4 text-accent-emerald" />;
    default:
      return <Megaphone className="h-4 w-4 text-primary" />;
  }
}

export default function NotificationsPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [category, setCategory] = useState('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<NotificationItem[]>('/notifications');
      setItems(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load notifications');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const markRead = async (id: string) => {
    setError(null);
    try {
      await apiFetch(`/notifications/${id}/read`, { method: 'PATCH' });
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not mark notification as read');
    }
  };

  const markAllRead = async () => {
    setError(null);
    setMessage(null);
    try {
      await apiFetch('/notifications/read-all', { method: 'PATCH' });
      setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setMessage('All notifications marked as read.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not mark all notifications as read');
    }
  };

  const unreadCount = useMemo(() => items.filter((i) => !i.is_read).length, [items]);
  const categoryGroups = useMemo(
    () =>
      user?.role === 'faculty'
        ? CATEGORY_GROUPS.filter((group) => !['rewards', 'roadmap'].includes(group.id))
        : user?.role === 'admin'
          ? CATEGORY_GROUPS.filter(
              (group) =>
                !['rewards', 'roadmap', 'accounts', 'certificates'].includes(group.id),
            )
          : CATEGORY_GROUPS,
    [user?.role],
  );
  const activeGroup =
    categoryGroups.find((g) => g.id === category) ?? categoryGroups[0];
  const filtered = useMemo(
    () =>
      items.filter((n) => {
        if (unreadOnly && n.is_read) return false;
        return activeGroup.matches(n.type);
      }),
    [items, unreadOnly, activeGroup],
  );

  return (
    <ProtectedRoute allowedRoles={['student', 'faculty', 'admin']}>
      <div className="space-y-6">
        <PageHeader
          badge="Real-Time Alerts & Activity"
          title="Notification Centre"
          subtitle="Stay on top of connection invites, quiz evaluations, coin & badge rewards, roadmap milestones, upcoming contests, and account alerts."
          icon={<Bell className="h-6 w-6 text-white" />}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-xl bg-white/15 px-3 py-1.5 font-mono text-xs font-semibold text-white">
                {unreadCount} Unread
              </span>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void markAllRead()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-navy shadow hover:bg-canvas"
                >
                  <CheckCheck className="h-4 w-4" />
                  Mark All Read
                </button>
              )}
            </div>
          }
        />

        {error && <ErrorBanner message={error} onRetry={load} />}
        {message && <SuccessBanner message={message} />}

        <SectionCard>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {categoryGroups.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setCategory(g.id)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    category === g.id
                      ? 'border-primary bg-primary text-white'
                      : 'border-border bg-subtle text-muted hover:text-ink'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-ink">
              <input
                type="checkbox"
                checked={unreadOnly}
                onChange={(e) => setUnreadOnly(e.target.checked)}
              />
              Unread Only
            </label>
          </div>
        </SectionCard>

        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : filtered.length === 0 ? (
          <SectionCard>
            <EmptyState
              icon={<Bell className="h-6 w-6" />}
              title="You Are All Caught Up"
              description={
                unreadOnly
                  ? 'No unread notifications in this category.'
                  : 'Notifications for connections, quizzes, coin rewards, roadmap milestones, and contests will appear here.'
              }
            />
          </SectionCard>
        ) : (
          <div className="space-y-3">
            {filtered.map((n) => (
              <div
                key={n.id}
                className={`uniforge-card uniforge-card-interactive rounded-2xl p-4 ${
                  n.is_read ? '' : 'border-primary/60 bg-primary-tint/40'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-card">
                      {iconForType(n.type)}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-ink">{n.title}</h3>
                        <StatusBadge tone={n.is_read ? 'neutral' : 'info'}>
                          {n.type.replace(/_/g, ' ')}
                        </StatusBadge>
                      </div>
                      <p className="mt-1 text-sm text-muted">{n.body}</p>
                      <p className="mt-1.5 font-mono text-[11px] text-muted">
                        {new Date(n.created_at).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  {!n.is_read && (
                    <button
                      type="button"
                      onClick={() => void markRead(n.id)}
                      className="inline-flex items-center gap-1 rounded-xl border border-primary bg-card px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary hover:text-white"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Mark Read
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}

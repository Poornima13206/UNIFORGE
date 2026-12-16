'use client';

import { useCallback, useEffect, useState } from 'react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { ApiError, apiFetch } from '@/lib/api';

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

export default function NotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<NotificationItem[]>('/notifications');
      setItems(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load notifications');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const markRead = async (id: string) => {
    await apiFetch(`/notifications/${id}/read`, { method: 'PATCH' });
    await load();
  };

  const markAllRead = async () => {
    await apiFetch('/notifications/read-all', { method: 'PATCH' });
    await load();
  };

  return (
    <ProtectedRoute allowedRoles={['student', 'faculty', 'admin']}>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-ink">Notifications</h1>
            <p className="mt-1 text-sm text-muted">In-app updates, reviews, and proctor alerts.</p>
          </div>
          {items.some((n) => !n.is_read) && (
            <button
              type="button"
              onClick={() => void markAllRead()}
              className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-ink hover:border-primary"
            >
              Mark All Read
            </button>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-status-rejected bg-card px-4 py-3 text-sm text-status-rejected"
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted">
            Loading notifications...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted">
            No notifications yet.
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((n) => (
              <div
                key={n.id}
                className={
                  n.is_read
                    ? 'rounded-xl border border-border bg-card p-4'
                    : 'rounded-xl border border-primary bg-primary-tint p-4'
                }
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs text-muted">{n.type}</span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs text-muted">
                      {new Date(n.created_at).toLocaleString()}
                    </span>
                    {!n.is_read && (
                      <button
                        type="button"
                        onClick={() => void markRead(n.id)}
                        className="rounded bg-primary px-2.5 py-1 text-xs font-medium text-card"
                      >
                        Mark Read
                      </button>
                    )}
                  </div>
                </div>
                <p className="mt-1 font-medium text-ink">{n.title}</p>
                <p className="mt-1 text-sm text-muted">{n.body}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}

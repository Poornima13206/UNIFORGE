'use client';

import { useEffect, useState } from 'react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { ApiError, apiFetch } from '@/lib/api';

interface AnnouncementItem {
  id: string;
  authorEmail: string;
  title: string;
  body: string;
  type: 'update' | 'event';
  eventDate: string | null;
  targetType: string;
  targetValue: string | null;
  createdAt: string;
}

export default function StudentAnnouncementsPage() {
  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await apiFetch<AnnouncementItem[]>('/announcements');
        setItems(res);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Failed to load announcements');
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  return (
    <ProtectedRoute allowedRoles={['student']}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Events & Updates</h1>
          <p className="mt-1 text-sm text-muted">
            Announcements, hackathons, and club activities targeted to you.
          </p>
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
            Loading announcements...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted">
            No announcements for your semester or proctee group yet.
          </div>
        ) : (
          <div className="space-y-4">
            {items.map((item) => (
              <article key={item.id} className="rounded-xl border border-border bg-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded bg-primary-tint px-2 py-0.5 font-mono text-xs font-medium text-primary">
                    {item.type.toUpperCase()}
                    {item.eventDate ? ` · ${item.eventDate}` : ''}
                  </span>
                  <span className="font-mono text-xs text-muted">
                    {new Date(item.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <h2 className="mt-2 text-lg font-semibold text-ink">{item.title}</h2>
                <p className="mt-1 whitespace-pre-wrap text-sm text-muted">{item.body}</p>
              </article>
            ))}
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}

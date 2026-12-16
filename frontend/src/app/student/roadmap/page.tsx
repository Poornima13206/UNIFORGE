'use client';

import { useCallback, useEffect, useState } from 'react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { ApiError, apiFetch } from '@/lib/api';

interface RoadmapResponse {
  attribution: { label: string; url: string };
  totalCount: number;
  completedCount: number;
  completionPercent: number;
  topics: Array<{ topic: string; total: number; completed: number }>;
  items: Array<{
    id: string;
    topic: string;
    itemOrder: number;
    problemTitle: string;
    link: string;
    difficulty: 'easy' | 'medium' | 'hard' | 'project';
    sourcePlatform: string;
    tickMode: 'auto_leetcode' | 'github_repo' | 'manual';
    completed: boolean;
    repoUrl: string | null;
  }>;
}

export default function StudentRoadmapPage() {
  const [data, setData] = useState<RoadmapResponse | null>(null);
  const [repoUrls, setRepoUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<RoadmapResponse>('/roadmap');
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load roadmap');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onToggle = async (item: RoadmapResponse['items'][number]) => {
    setError(null);
    try {
      await apiFetch(`/roadmap/items/${item.id}/toggle`, {
        method: 'POST',
        body: JSON.stringify(
          item.tickMode === 'github_repo' && !item.completed
            ? { repoUrl: repoUrls[item.id] ?? '' }
            : {},
        ),
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update roadmap item');
    }
  };

  return (
    <ProtectedRoute allowedRoles={['student']}>
      <div className="space-y-6">
        <section className="rounded-xl border border-border bg-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold text-ink">DSA & Project Roadmap</h1>
              {data && (
                <p className="mt-1 text-xs text-muted">
                  <a
                    href={data.attribution.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary underline"
                  >
                    {data.attribution.label}
                  </a>
                </p>
              )}
            </div>
            {data && (
              <div className="text-right">
                <p className="font-mono text-2xl font-semibold text-primary">
                  {data.completionPercent}%
                </p>
                <p className="font-mono text-xs text-muted">
                  {data.completedCount} / {data.totalCount} completed
                </p>
              </div>
            )}
          </div>
        </section>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-status-rejected bg-card px-4 py-3 text-sm text-status-rejected"
          >
            {error}
          </div>
        )}

        {loading || !data ? (
          <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted">
            Loading roadmap...
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {data.topics.map((t) => (
                <div key={t.topic} className="rounded-lg border border-border bg-card p-3">
                  <p className="text-xs font-medium text-ink">{t.topic}</p>
                  <p className="mt-1 font-mono text-xs text-muted">
                    {t.completed} / {t.total}
                  </p>
                </div>
              ))}
            </div>

            <section className="rounded-xl border border-border bg-card p-6">
              <div className="space-y-3">
                {data.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-canvas px-4 py-3"
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={item.completed}
                        onChange={() => void onToggle(item)}
                        aria-label={`Mark ${item.problemTitle}`}
                        className="mt-1 h-4 w-4"
                      />
                      <div>
                        <a
                          href={item.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm font-medium text-ink hover:text-primary"
                        >
                          {item.itemOrder}. {item.problemTitle}
                        </a>
                        <p className="mt-0.5 font-mono text-xs text-muted">
                          {item.topic} · {item.difficulty} ·{' '}
                          {item.tickMode === 'auto_leetcode'
                            ? 'Auto-ticks on LeetCode sync'
                            : item.tickMode === 'github_repo'
                              ? 'Link GitHub repository'
                              : 'Manual tick'}
                        </p>
                        {item.repoUrl && (
                          <p className="mt-0.5 font-mono text-xs text-primary">{item.repoUrl}</p>
                        )}
                      </div>
                    </div>

                    {item.tickMode === 'github_repo' && !item.completed && (
                      <div className="flex items-center gap-2">
                        <input
                          placeholder="https://github.com/user/repo"
                          value={repoUrls[item.id] ?? ''}
                          onChange={(e) =>
                            setRepoUrls((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          className="w-64 rounded border border-border bg-card px-2 py-1 text-xs text-ink"
                        />
                        <button
                          type="button"
                          onClick={() => void onToggle(item)}
                          className="rounded bg-primary px-2.5 py-1 text-xs text-card"
                        >
                          Link Repo
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}

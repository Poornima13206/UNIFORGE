'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ApiError, apiFetch } from '@/lib/api';

interface PublicResume {
  student: {
    fullName: string;
    usn: string;
    branchName: string;
    batch: number;
    headline: string;
    bio: string;
    email: string | null;
    phone: string | null;
  };
  codingStats: {
    easy: number;
    medium: number;
    hard: number;
    longestStreak: number;
    githubUsername: string | null;
  };
  projects: Array<{ name: string; url: string; description: string | null; language: string | null }>;
  certificates: Array<{ id: string; title: string; category: string; level: string; result: string }>;
}

export default function PublicResumeViewerPage() {
  const params = useParams<{ token: string }>();
  const [data, setData] = useState<PublicResume | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await apiFetch<PublicResume>(`/public/resume/${params.token}`);
        setData(res);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Resume link unavailable');
      }
    }
    if (params.token) void load();
  }, [params.token]);

  if (error) {
    return (
      <div className="mx-auto max-w-2xl rounded-xl border border-status-rejected bg-card p-6 text-sm text-status-rejected">
        {error}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-2xl rounded-xl border border-border bg-card p-6 text-sm text-muted">
        Loading shared resume...
      </div>
    );
  }

  return (
    <article className="mx-auto max-w-3xl space-y-6 rounded-xl border border-border bg-card p-8">
      <header className="border-b border-border pb-4">
        <h1 className="text-2xl font-semibold text-ink">{data.student.fullName}</h1>
        <p className="mt-1 font-mono text-xs text-muted">
          {data.student.usn} · {data.student.branchName} · Batch {data.student.batch}
        </p>
        {data.student.headline && <p className="mt-2 text-sm text-primary">{data.student.headline}</p>}
        <div className="mt-2 flex flex-wrap gap-4 font-mono text-xs text-muted">
          {data.student.email && <span>{data.student.email}</span>}
          {data.student.phone && <span>{data.student.phone}</span>}
        </div>
      </header>

      <section>
        <h2 className="text-sm font-semibold text-ink">Coding Stats</h2>
        <p className="mt-1 font-mono text-xs text-muted">
          Easy {data.codingStats.easy} · Medium {data.codingStats.medium} · Hard{' '}
          {data.codingStats.hard} · Longest Streak {data.codingStats.longestStreak}d
        </p>
      </section>

      <section>
        <h2 className="text-sm font-semibold text-ink">Projects</h2>
        <ul className="mt-2 space-y-2 text-sm">
          {data.projects.map((p) => (
            <li key={p.name} className="rounded border border-border bg-canvas p-3">
              <a href={p.url} target="_blank" rel="noopener noreferrer" className="font-medium text-primary">
                {p.name}
              </a>
              {p.description && <p className="mt-1 text-xs text-muted">{p.description}</p>}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="text-sm font-semibold text-ink">Verified Certificates</h2>
        <ul className="mt-2 space-y-1 text-sm text-muted">
          {data.certificates.map((c) => (
            <li key={c.id}>
              • {c.title} ({c.category} · {c.level} · {c.result})
            </li>
          ))}
        </ul>
      </section>
    </article>
  );
}

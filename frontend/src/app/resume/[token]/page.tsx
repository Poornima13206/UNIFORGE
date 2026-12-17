'use client';

import { ExternalLink, FileText, GitBranch, GraduationCap, ShieldCheck } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { EmptyState, ErrorBanner, StatusBadge } from '@/components/ui/UniforgeUI';
import { ApiError, apiFetch } from '@/lib/api';

interface PublicResume {
  student: {
    fullName: string;
    usn: string;
    branchName: string;
    batch: number;
    headline: string;
    introduction: string;
    bio: string;
    skills: string[];
    githubUrl: string;
    linkedinUrl: string;
    portfolioUrl: string;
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
  certificates: Array<{
    id: string;
    title: string;
    issuing_organization?: string;
    category: string;
    level: string;
    result: string;
    issue_date: string;
  }>;
  portfolioItems?: Array<{
    id: string;
    category: string;
    title: string;
    subtitle: string;
    description: string;
    url: string;
    secondary_url: string;
    item_date: string | null;
  }>;
  template?: 'classic' | 'modern';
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
      <div className="mx-auto max-w-2xl py-8">
        <ErrorBanner message={error} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-3xl animate-pulse rounded-2xl border border-border bg-card p-8">
        <div className="h-6 w-48 rounded bg-primary-tint" />
        <div className="mt-3 h-4 w-72 rounded bg-subtle" />
      </div>
    );
  }

  const portfolio = data.portfolioItems ?? [];

  return (
    <article
      className={`mx-auto max-w-4xl space-y-6 rounded-2xl border border-border bg-card p-8 shadow-card ${
        data.template === 'modern' ? 'border-t-4 border-t-primary' : ''
      }`}
    >
      <header className="border-b border-border pb-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-ink">{data.student.fullName}</h1>
              <StatusBadge tone="approved">
                <ShieldCheck className="h-3 w-3" />
                Verified Student
              </StatusBadge>
            </div>
            <p className="mt-1 font-mono text-xs text-muted">
              {data.student.usn} · {data.student.branchName} · Batch {data.student.batch}
            </p>
            {data.student.headline && (
              <p className="mt-2 text-sm font-semibold text-primary">{data.student.headline}</p>
            )}
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            {data.student.githubUrl && (
              <a
                href={data.student.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-xl border border-border bg-subtle px-3 py-1.5 font-medium text-ink hover:border-primary"
              >
                GitHub <ExternalLink className="h-3 w-3" />
              </a>
            )}
            {data.student.linkedinUrl && (
              <a
                href={data.student.linkedinUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-xl border border-border bg-subtle px-3 py-1.5 font-medium text-ink hover:border-primary"
              >
                LinkedIn <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>

        {(data.student.email || data.student.phone) && (
          <div className="mt-3 flex flex-wrap gap-4 font-mono text-xs text-muted">
            {data.student.email && <span>{data.student.email}</span>}
            {data.student.phone && <span>{data.student.phone}</span>}
          </div>
        )}

        {(data.student.introduction || data.student.bio) && (
          <p className="mt-4 text-sm leading-relaxed text-ink">
            {data.student.introduction || data.student.bio}
          </p>
        )}
      </header>

      <section className="rounded-xl border border-border bg-subtle p-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
          <GraduationCap className="h-4 w-4 text-primary" />
          Coding Performance
        </h2>
        <p className="mt-1.5 font-mono text-xs text-muted">
          LeetCode: Easy {data.codingStats.easy} · Medium {data.codingStats.medium} · Hard{' '}
          {data.codingStats.hard} · Longest Streak {data.codingStats.longestStreak} days
          {data.codingStats.githubUsername ? ` · GitHub @${data.codingStats.githubUsername}` : ''}
        </p>
      </section>

      {data.student.skills?.length > 0 && (
        <section>
          <h2 className="text-sm font-semibold text-ink">Skills</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {data.student.skills.map((skill) => (
              <span
                key={skill}
                className="rounded-lg border border-border bg-subtle px-2.5 py-1 text-xs font-medium text-ink"
              >
                {skill}
              </span>
            ))}
          </div>
        </section>
      )}

      {portfolio.length > 0 && (
        <section>
          <h2 className="text-sm font-semibold text-ink">Portfolio Highlights</h2>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {portfolio.map((item) => (
              <div key={item.id} className="rounded-xl border border-border bg-subtle p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase text-primary">
                    {item.category.replace('_', ' ')}
                  </span>
                  {item.item_date && (
                    <span className="font-mono text-[11px] text-muted">{item.item_date}</span>
                  )}
                </div>
                <p className="mt-1 font-semibold text-ink">{item.title}</p>
                {item.subtitle && <p className="text-xs text-muted">{item.subtitle}</p>}
                {item.description && <p className="mt-1.5 text-xs text-muted">{item.description}</p>}
                {item.url && (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    View <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="text-sm font-semibold text-ink">GitHub Repositories</h2>
        {data.projects.length === 0 ? (
          <div className="mt-2">
            <EmptyState
              icon={<GitBranch className="h-5 w-5" />}
              title="No public repositories included"
              description="This student has not included synced GitHub repositories in this resume view."
            />
          </div>
        ) : (
          <ul className="mt-2 grid gap-3 sm:grid-cols-2">
            {data.projects.map((p) => (
              <li key={p.name} className="rounded-xl border border-border bg-subtle p-3.5 text-sm">
                <a
                  href={p.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"
                >
                  <GitBranch className="h-3.5 w-3.5" />
                  {p.name}
                </a>
                {p.description && <p className="mt-1 text-xs text-muted">{p.description}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
          <FileText className="h-4 w-4 text-primary" />
          Verified Certificates
        </h2>
        {data.certificates.length === 0 ? (
          <p className="mt-2 text-xs text-muted">No certificates shared.</p>
        ) : (
          <ul className="mt-2 space-y-1.5 text-sm text-ink">
            {data.certificates.map((c) => (
              <li key={c.id} className="rounded-lg border border-border bg-subtle px-3 py-2 text-xs">
                <span className="font-semibold">{c.title}</span>
                {c.issuing_organization && (
                  <span className="text-muted"> · {c.issuing_organization}</span>
                )}{' '}
                <span className="font-mono text-muted">
                  ({c.category} · {c.level} · {c.result})
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </article>
  );
}

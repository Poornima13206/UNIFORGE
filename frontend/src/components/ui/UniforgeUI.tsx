'use client';

import type { ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Inbox, RefreshCw } from 'lucide-react';

export function SectionCard({
  children,
  className = '',
  interactive = false,
}: {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
}) {
  return (
    <section
      className={`uniforge-card rounded-2xl p-6 ${interactive ? 'uniforge-card-interactive' : ''} ${className}`}
    >
      {children}
    </section>
  );
}

export function PageHeader({
  title,
  subtitle,
  icon,
  badge,
  actions,
}: {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  badge?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="uniforge-card rounded-2xl bg-gradient-to-r from-navy via-primary to-primary-soft p-6 text-white shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          {icon && (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm">
              {icon}
            </div>
          )}
          <div>
            {badge && (
              <span className="inline-flex items-center rounded-full bg-white/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-white">
                {badge}
              </span>
            )}
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">{title}</h1>
            {subtitle && <p className="mt-1 max-w-2xl text-sm text-white/80">{subtitle}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-subtle px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-tint text-primary">
        {icon ?? <Inbox className="h-6 w-6" />}
      </div>
      <h3 className="mt-3 text-base font-semibold text-ink">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-muted">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-status-rejected/40 bg-card px-4 py-3 text-sm text-status-rejected shadow-card"
    >
      <div className="flex items-center gap-2.5">
        <AlertCircle className="h-4 w-4 shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-subtle px-3 py-1 text-xs font-medium text-ink hover:border-primary"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      )}
    </div>
  );
}

export function SuccessBanner({ message }: { message: string }) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-status-approved/40 bg-card px-4 py-3 text-sm text-status-approved shadow-card">
      <CheckCircle2 className="h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="uniforge-card h-28 animate-pulse rounded-2xl p-5">
            <div className="h-3 w-24 rounded bg-primary-tint" />
            <div className="mt-4 h-7 w-16 rounded bg-primary-tint" />
            <div className="mt-2 h-2.5 w-32 rounded bg-subtle" />
          </div>
        ))}
      </div>
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="uniforge-card h-24 animate-pulse rounded-2xl p-5">
          <div className="h-4 w-48 rounded bg-primary-tint" />
          <div className="mt-3 h-3 w-full max-w-lg rounded bg-subtle" />
        </div>
      ))}
    </div>
  );
}

export function StatusBadge({
  tone = 'neutral',
  children,
}: {
  tone?: 'approved' | 'pending' | 'rejected' | 'info' | 'streak' | 'neutral';
  children: ReactNode;
}) {
  const styles: Record<string, string> = {
    approved: 'border-status-approved/30 bg-status-approved/10 text-status-approved',
    pending: 'border-status-medium/30 bg-status-medium/10 text-status-medium',
    rejected: 'border-status-rejected/30 bg-status-rejected/10 text-status-rejected',
    info: 'border-primary/30 bg-primary-tint text-primary',
    streak: 'border-status-streak/30 bg-status-streak/10 text-status-streak',
    neutral: 'border-border bg-subtle text-muted',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium ${styles[tone]}`}
    >
      {children}
    </span>
  );
}

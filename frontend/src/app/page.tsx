import Link from 'next/link';
import { ArrowRight, Award, Flame, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { DESIGN_TOKENS } from '@/lib/design-tokens';

export default function HomePage() {
  return (
    <div className="space-y-8">
      <section className="uniforge-card rounded-2xl bg-gradient-to-br from-navy via-primary to-primary-soft p-8 text-white">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 font-mono text-xs font-medium text-white">
              <Sparkles className="h-3.5 w-3.5" />
              Uniforge · Single-College Ecosystem
            </span>
            <h1 className="text-3xl font-bold tracking-tight text-white">
              Uniforge — College Competition Platform
            </h1>
            <p className="text-sm leading-relaxed text-white/85">
              Track daily coding streaks, interactive DSA & project roadmaps, core-subject quizzes,
              RAG-grounded AI mock interviews, verified achievements, and placement readiness across
              Student, Faculty, and Admin portals.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-navy shadow-card transition hover:bg-primary-tint"
              >
                Sign In to Portal
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/student"
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-2.5 text-sm font-medium text-white backdrop-blur-sm transition hover:bg-white/20"
              >
                Open Student Dashboard
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          <Link
            href="/student"
            className="rounded-xl border border-white/20 bg-white/10 p-4 backdrop-blur-sm transition hover:bg-white/15"
          >
            <div className="flex items-center gap-2 text-white">
              <Flame className="h-4 w-4" />
              <p className="text-sm font-semibold">Student Portal</p>
            </div>
            <p className="mt-1.5 text-xs text-white/80">
              365-day coding heatmap, roadmaps, quizzes, AI interviews, portfolio & rewards
            </p>
          </Link>
          <Link
            href="/faculty"
            className="rounded-xl border border-white/20 bg-white/10 p-4 backdrop-blur-sm transition hover:bg-white/15"
          >
            <div className="flex items-center gap-2 text-white">
              <Award className="h-4 w-4" />
              <p className="text-sm font-semibold">Faculty Portal</p>
            </div>
            <p className="mt-1.5 text-xs text-white/80">
              Proctee tracking, certificate reviews, cohort analytics & achievers shortlisting
            </p>
          </Link>
          <Link
            href="/admin"
            className="rounded-xl border border-white/20 bg-white/10 p-4 backdrop-blur-sm transition hover:bg-white/15"
          >
            <div className="flex items-center gap-2 text-white">
              <ShieldCheck className="h-4 w-4" />
              <p className="text-sm font-semibold">Admin Portal</p>
            </div>
            <p className="mt-1.5 text-xs text-white/80">
              Allowlist users, proctor assignments, weekly contests & official list locks
            </p>
          </Link>
        </div>
      </section>

      <section className="uniforge-card rounded-2xl p-6">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-semibold text-ink">Typography Specimen</h2>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-border bg-subtle p-4">
            <p className="text-xs font-medium text-muted">UI Font (Inter)</p>
            <p className="mt-1 text-base font-medium text-ink">
              Consistent daily practice builds placement readiness.
            </p>
          </div>
          <div className="rounded-xl border border-border bg-subtle p-4">
            <p className="text-xs font-medium text-muted">Numeric Font (JetBrains Mono)</p>
            <div className="mt-1 flex flex-wrap items-center gap-4 font-mono text-base font-semibold">
              <span className="text-status-streak">Streak: 14d</span>
              <span className="text-primary">Rank: #04</span>
              <span className="text-status-coin">Coins: 250</span>
            </div>
          </div>
        </div>
      </section>

      <section className="uniforge-card rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-ink">CSS Variable Design Tokens</h2>
          <span className="font-mono text-xs text-muted">
            Zero hard-coded colours in components
          </span>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {DESIGN_TOKENS.map((token) => (
            <div
              key={token.cssVar}
              className="flex items-center gap-3 rounded-xl border border-border bg-subtle p-3"
            >
              <div className={`h-10 w-10 shrink-0 rounded-lg ${token.swatchClass}`} />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink">{token.name}</p>
                <p className="truncate font-mono text-xs text-muted">{token.cssVar}</p>
                <p className="truncate text-xs text-muted">{token.usage}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

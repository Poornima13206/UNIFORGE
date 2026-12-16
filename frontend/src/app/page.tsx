import Link from 'next/link';
import { DESIGN_TOKENS } from '@/lib/design-tokens';

export default function HomePage() {
  return (
    <div className="space-y-8">
      <section className="rounded-xl border border-border bg-card p-6">
        <h1 className="text-2xl font-semibold text-ink">College Competition Platform</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted">
          Track coding practice, DSA roadmaps, verified achievements, core-subject quizzes, AI
          mock interviews, and placement readiness across Student, Faculty, and Admin portals.
        </p>

        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <Link
            href="/student"
            className="rounded-lg border border-border bg-canvas p-4 hover:border-primary"
          >
            <p className="text-sm font-semibold text-ink">Student Portal</p>
            <p className="mt-1 text-xs text-muted">
              Coding streaks, roadmap, quizzes, AI interviews, certificates & resume
            </p>
          </Link>
          <Link
            href="/faculty"
            className="rounded-lg border border-border bg-canvas p-4 hover:border-primary"
          >
            <p className="text-sm font-semibold text-ink">Faculty Portal</p>
            <p className="mt-1 text-xs text-muted">
              Proctee tracking, certificate reviews, cohort analytics & achievers
            </p>
          </Link>
          <Link
            href="/admin"
            className="rounded-lg border border-border bg-canvas p-4 hover:border-primary"
          >
            <p className="text-sm font-semibold text-ink">Admin Portal</p>
            <p className="mt-1 text-xs text-muted">
              User management, proctor assignments, contests & official lists
            </p>
          </Link>
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card p-6">
        <h2 className="text-lg font-semibold text-ink">Typography Specimen</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-border bg-canvas p-4">
            <p className="text-xs font-medium text-muted">UI Font (Inter)</p>
            <p className="mt-1 text-base font-medium text-ink">
              Consistent daily practice builds placement readiness.
            </p>
          </div>
          <div className="rounded-lg border border-border bg-canvas p-4">
            <p className="text-xs font-medium text-muted">Numeric Font (JetBrains Mono)</p>
            <div className="mt-1 flex flex-wrap items-center gap-4 font-mono text-base font-semibold">
              <span className="text-status-streak">Streak: 14d</span>
              <span className="text-primary">Rank: #04</span>
              <span className="text-status-coin">Coins: 250</span>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card p-6">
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
              className="flex items-center gap-3 rounded-lg border border-border bg-canvas p-3"
            >
              <div className={`h-10 w-10 shrink-0 rounded-md ${token.swatchClass}`} />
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

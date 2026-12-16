import Link from 'next/link';

interface PortalPlaceholderProps {
  portalName: string;
  roleBadge: string;
  targetPhase: string;
  plannedScope: string[];
}

export function PortalPlaceholder({
  portalName,
  roleBadge,
  targetPhase,
  plannedScope,
}: PortalPlaceholderProps) {
  return (
    <section className="rounded-xl border border-border bg-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <span className="inline-block rounded-md bg-primary-tint px-2.5 py-0.5 font-mono text-xs font-medium text-primary">
            PLACEHOLDER · {roleBadge}
          </span>
          <h1 className="mt-2 text-2xl font-semibold text-ink">{portalName}</h1>
        </div>
        <span className="rounded-full border border-border bg-canvas px-3 py-1 font-mono text-xs text-muted">
          Target: {targetPhase}
        </span>
      </div>

      <p className="mt-4 text-sm text-muted">
        This route is a Phase 0 placeholder shell. Role-based authentication and access control are
        not active yet and will be introduced in Phase 1.
      </p>

      <div className="mt-6">
        <h2 className="text-sm font-semibold text-ink">Planned Portal Scope</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
          {plannedScope.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>

      <div className="mt-6 border-t border-border pt-4">
        <Link
          href="/"
          className="inline-flex items-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-card hover:bg-primary-hover"
        >
          Back to Design Tokens & Overview
        </Link>
      </div>
    </section>
  );
}

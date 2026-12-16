'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useAuth, type UserRole } from './AuthProvider';

export function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles: UserRole[];
  children: ReactNode;
}) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [loading, user, router]);

  if (loading) {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center">
        <p className="text-sm text-muted">Checking session...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center">
        <p className="text-sm text-muted">Redirecting to login...</p>
      </div>
    );
  }

  if (!allowedRoles.includes(user.role)) {
    const homeHref =
      user.role === 'admin' ? '/admin' : user.role === 'faculty' ? '/faculty' : '/student';
    return (
      <div className="rounded-xl border border-status-rejected bg-card p-6">
        <h1 className="text-lg font-semibold text-status-rejected">403 — Role Not Allowed</h1>
        <p className="mt-2 text-sm text-muted">
          Your current role (<span className="font-mono text-ink">{user.role}</span>) does not have
          permission to view this portal.
        </p>
        <Link
          href={homeHref}
          className="mt-4 inline-flex rounded-lg bg-primary px-4 py-2 text-sm font-medium text-card hover:bg-primary-hover"
        >
          Go to My Portal
        </Link>
      </div>
    );
  }

  return <>{children}</>;
}

'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { ShieldAlert } from 'lucide-react';
import { LoadingSkeleton } from '@/components/ui/UniforgeUI';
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
      <div className="space-y-4">
        <p className="text-xs font-medium text-muted">Checking session...</p>
        <LoadingSkeleton rows={2} />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="uniforge-card rounded-2xl p-8 text-center">
        <p className="text-sm text-muted">Redirecting to login...</p>
      </div>
    );
  }

  if (!allowedRoles.includes(user.role)) {
    const homeHref =
      user.role === 'admin' ? '/admin' : user.role === 'faculty' ? '/faculty' : '/student';
    return (
      <div className="uniforge-card rounded-2xl border-status-rejected/40 p-6">
        <div className="flex items-center gap-2 text-status-rejected">
          <ShieldAlert className="h-5 w-5" />
          <h1 className="text-lg font-semibold">403 — Role Not Allowed</h1>
        </div>
        <p className="mt-2 text-sm text-muted">
          Your current role (<span className="font-mono text-ink">{user.role}</span>) does not have
          permission to view this portal.
        </p>
        <Link
          href={homeHref}
          className="mt-4 inline-flex rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-hover"
        >
          Go to My Portal
        </Link>
      </div>
    );
  }

  return <>{children}</>;
}

'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useAuth } from './AuthProvider';
import { useTheme } from './ThemeProvider';

interface NavItem {
  href: string;
  label: string;
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  let navItems: NavItem[] = [
    { href: '/', label: 'Overview & Tokens' },
    { href: '/login', label: 'Sign In' },
  ];

  if (user?.role === 'student') {
    navItems = [
      { href: '/student', label: 'Dashboard' },
      { href: '/student/roadmap', label: 'Roadmap' },
      { href: '/student/quizzes', label: 'Quizzes' },
      { href: '/student/interview', label: 'AI Interview' },
      { href: '/student/resume', label: 'Resume' },
      { href: '/student/rewards', label: 'Rewards' },
      { href: '/student/certificates', label: 'Certificates' },
      { href: '/student/contests', label: 'Contests' },
      { href: '/student/peers', label: 'Peers' },
      { href: '/student/leaderboards', label: 'Leaderboards' },
      { href: '/student/announcements', label: 'Feed' },
      { href: '/student/accounts', label: 'Accounts' },
      { href: '/student/profile', label: 'Profile' },
      { href: '/notifications', label: 'Alerts' },
    ];
  } else if (user?.role === 'faculty') {
    navItems = [
      { href: '/faculty', label: 'Faculty Portal' },
      { href: '/faculty/analytics', label: 'Analytics & Exports' },
      ...(user.hodFlag ? [{ href: '/faculty/achievers', label: 'HOD Achievers' }] : []),
      { href: '/notifications', label: 'Notifications' },
    ];
  } else if (user?.role === 'admin') {
    navItems = [
      { href: '/admin', label: 'Users & Audit' },
      { href: '/admin/engagement', label: 'Overview, Contests & Lists' },
      { href: '/faculty/analytics', label: 'Analytics' },
      { href: '/notifications', label: 'Notifications' },
    ];
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <Link href="/" className="flex items-center gap-3">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary font-mono text-sm font-semibold text-card">
              CC
            </span>
            <div>
              <p className="text-sm font-semibold text-ink">College Competition Platform</p>
              <p className="text-xs text-muted">Single-College Coding & Achievements</p>
            </div>
          </Link>

          <nav aria-label="Portal navigation" className="flex flex-wrap items-center gap-1.5">
            {navItems.map((item) => {
              const isActive =
                item.href === '/' ||
                item.href === '/student' ||
                item.href === '/faculty' ||
                item.href === '/admin'
                  ? pathname === item.href
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={
                    isActive
                      ? 'rounded-lg bg-primary-tint px-2.5 py-1.5 text-xs font-medium text-primary'
                      : 'rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted hover:bg-primary-tint hover:text-primary-hover'
                  }
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="rounded-lg border border-border bg-canvas px-2.5 py-1.5 font-mono text-xs text-muted hover:border-primary hover:text-ink"
            >
              {theme === 'light' ? 'Dark Mode' : 'Light Mode'}
            </button>

            {user ? (
              <>
                <span className="rounded-full border border-border bg-canvas px-3 py-1 text-xs font-medium text-muted">
                  {user.fullName || user.email} ·{' '}
                  <span className="font-mono text-ink">
                    {user.role}
                    {user.hodFlag ? ' · HOD' : ''}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="rounded-lg border border-border bg-canvas px-3 py-1.5 text-xs font-medium text-ink hover:border-primary"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <span className="rounded-full border border-border bg-canvas px-3 py-1 text-xs font-medium text-muted">
                Guest
              </span>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
    </div>
  );
}

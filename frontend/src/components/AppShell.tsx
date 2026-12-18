'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Award,
  BarChart3,
  Bell,
  BookOpenCheck,
  Bot,
  Briefcase,
  FileText,
  Flame,
  LayoutDashboard,
  Link2,
  LogIn,
  LogOut,
  Map as MapIcon,
  Menu,
  Moon,
  Newspaper,
  ShieldCheck,
  Sparkles,
  Sun,
  Swords,
  Trophy,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from './AuthProvider';
import { useTheme } from './ThemeProvider';

interface NavItem {
  href: string;
  label: string;
  icon: ReactNode;
  badgeCount?: number;
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!user) {
      setUnreadCount(0);
      return;
    }
    let active = true;
    apiFetch<Array<{ id: string }>>('/notifications?unreadOnly=true')
      .then((rows) => {
        if (active && Array.isArray(rows)) {
          setUnreadCount(rows.length);
        }
      })
      .catch(() => {
        if (active) setUnreadCount(0);
      });
    return () => {
      active = false;
    };
  }, [user, pathname]);

  let navItems: NavItem[] = [
    { href: '/', label: 'Overview & Tokens', icon: <Sparkles className="h-4 w-4" /> },
    { href: '/login', label: 'Sign In', icon: <LogIn className="h-4 w-4" /> },
  ];

  if (user?.role === 'student') {
    navItems = [
      { href: '/student', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
      { href: '/student/roadmap', label: 'Roadmap', icon: <MapIcon className="h-4 w-4" /> },
      { href: '/student/quizzes', label: 'Quizzes', icon: <BookOpenCheck className="h-4 w-4" /> },
      { href: '/student/interview', label: 'AI Interview', icon: <Bot className="h-4 w-4" /> },
      { href: '/student/resume', label: 'Resume', icon: <FileText className="h-4 w-4" /> },
      { href: '/student/placement', label: 'Placements', icon: <Briefcase className="h-4 w-4" /> },
      { href: '/student/rewards', label: 'Rewards', icon: <Trophy className="h-4 w-4" /> },
      { href: '/student/certificates', label: 'Certificates', icon: <Award className="h-4 w-4" /> },
      { href: '/student/contests', label: 'Contests', icon: <Swords className="h-4 w-4" /> },
      { href: '/student/peers', label: 'Peers', icon: <Users className="h-4 w-4" /> },
      { href: '/student/leaderboards', label: 'Leaderboards', icon: <BarChart3 className="h-4 w-4" /> },
      { href: '/student/announcements', label: 'Feed', icon: <Newspaper className="h-4 w-4" /> },
      { href: '/student/accounts', label: 'Accounts', icon: <Link2 className="h-4 w-4" /> },
      { href: '/student/profile', label: 'Profile', icon: <UserCog className="h-4 w-4" /> },
      {
        href: '/notifications',
        label: 'Alerts',
        icon: <Bell className="h-4 w-4" />,
        badgeCount: unreadCount,
      },
    ];
  } else if (user?.role === 'faculty') {
    navItems = [
      { href: '/faculty', label: 'Faculty Portal', icon: <LayoutDashboard className="h-4 w-4" /> },
      { href: '/faculty/quizzes', label: 'Quiz Management', icon: <BookOpenCheck className="h-4 w-4" /> },
      { href: '/faculty/events', label: 'Event Announcements', icon: <Newspaper className="h-4 w-4" /> },
      { href: '/faculty/certificates', label: 'Certificates', icon: <Award className="h-4 w-4" /> },
      ...(user.permissions?.includes('placement_cell')
        ? [{ href: '/placement', label: 'Placements', icon: <Briefcase className="h-4 w-4" /> }]
        : []),
      {
        href: '/faculty/analytics',
        label: 'Analytics & Exports',
        icon: <BarChart3 className="h-4 w-4" />,
      },
      ...(user.hodFlag
        ? [
            {
              href: '/faculty/achievers',
              label: 'HOD Achievers',
              icon: <Trophy className="h-4 w-4" />,
            },
          ]
        : []),
      {
        href: '/notifications',
        label: 'Notifications',
        icon: <Bell className="h-4 w-4" />,
        badgeCount: unreadCount,
      },
    ];
  } else if (user?.role === 'admin') {
    navItems = [
      { href: '/admin', label: 'Users & Audit', icon: <ShieldCheck className="h-4 w-4" /> },
      { href: '/admin/certificates', label: 'Centralized Certificate Repository', icon: <Award className="h-4 w-4" /> },
      { href: '/placement', label: 'Placements', icon: <Briefcase className="h-4 w-4" /> },
      {
        href: '/admin/engagement',
        label: 'Overview, Contests & Lists',
        icon: <Swords className="h-4 w-4" />,
      },
      { href: '/faculty/analytics', label: 'Analytics', icon: <BarChart3 className="h-4 w-4" /> },
      {
        href: '/notifications',
        label: 'Notifications',
        icon: <Bell className="h-4 w-4" />,
        badgeCount: unreadCount,
      },
    ];
  }

  const initials = (user?.fullName || user?.email || 'G')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const renderNavLinks = () => (
    <nav aria-label="Portal navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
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
            className={`group flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
              isActive
                ? 'bg-gradient-to-r from-primary to-primary-soft text-white shadow-card'
                : 'text-muted hover:bg-primary-tint hover:text-primary'
            }`}
          >
            <span className="flex items-center gap-3">
              <span className={isActive ? 'text-white' : 'text-muted group-hover:text-primary'}>
                {item.icon}
              </span>
              <span>{item.label}</span>
            </span>
            {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                  isActive ? 'bg-white/20 text-white' : 'bg-status-streak/15 text-status-streak'
                }`}
              >
                {item.badgeCount}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  const sidebarContent = (
    <div className="flex h-full flex-col border-r border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-4 py-4">
        <Link href="/" className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-navy via-primary to-primary-soft font-mono text-base font-bold text-white shadow-card">
            <Flame className="h-5 w-5" />
          </span>
          <div>
            <p className="text-base font-bold tracking-tight text-ink">Uniforge</p>
            <p className="text-[11px] text-muted">Student Dev Ecosystem</p>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
          className="rounded-lg p-1.5 text-muted hover:bg-subtle lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {renderNavLinks()}

      <div className="border-t border-border p-3 space-y-2.5">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle color theme"
          className="flex w-full items-center justify-between rounded-xl border border-border bg-subtle px-3 py-2 text-xs font-medium text-ink hover:border-primary"
        >
          <span className="flex items-center gap-2">
            {theme === 'light' ? <Moon className="h-4 w-4 text-primary" /> : <Sun className="h-4 w-4 text-status-medium" />}
            <span>{theme === 'light' ? 'Dark Mode' : 'Light Mode'}</span>
          </span>
          <span className="font-mono text-[10px] uppercase text-muted">{theme}</span>
        </button>

        {user ? (
          <div className="rounded-xl border border-border bg-subtle p-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-tint font-mono text-xs font-bold text-primary">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-ink">
                  {user.fullName || user.email}
                </p>
                <p className="truncate font-mono text-[11px] text-muted">
                  {user.role}
                  {user.hodFlag ? ' · HOD' : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-ink hover:border-status-rejected hover:text-status-rejected"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        ) : (
          <Link
            href="/login"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-primary-hover"
          >
            <LogIn className="h-3.5 w-3.5" />
            Sign In
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Desktop Fixed Vertical Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {sidebarContent}
      </aside>

      {/* Mobile Collapsible Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-navy-deep/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw]">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-border bg-card/85 backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                className="rounded-xl border border-border bg-subtle p-2 text-ink hover:border-primary lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-2 lg:hidden">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-navy to-primary text-white">
                  <Flame className="h-4 w-4" />
                </span>
                <span className="text-sm font-bold text-ink">Uniforge</span>
              </div>
              <p className="hidden text-xs font-medium text-muted lg:block">
                Uniforge · AI-Powered Student Coding & Achievement Ecosystem
              </p>
            </div>

            <div className="flex items-center gap-2">
              {user && (
                <Link
                  href="/notifications"
                  aria-label="Notifications"
                  className="relative inline-flex items-center gap-1.5 rounded-xl border border-border bg-subtle px-3 py-1.5 text-xs font-medium text-ink hover:border-primary"
                >
                  <Bell className="h-4 w-4 text-primary" />
                  <span className="hidden sm:inline">Alerts</span>
                  {unreadCount > 0 && (
                    <span className="rounded-full bg-status-streak px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </Link>
              )}

              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle color theme topbar"
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-subtle px-3 py-1.5 text-xs font-medium text-ink hover:border-primary"
              >
                {theme === 'light' ? (
                  <Moon className="h-4 w-4 text-primary" />
                ) : (
                  <Sun className="h-4 w-4 text-status-medium" />
                )}
                <span className="hidden sm:inline">{theme === 'light' ? 'Dark' : 'Light'}</span>
              </button>

              {user && (
                <Link
                  href={user.role === 'student' ? '/student/profile' : `/${user.role}`}
                  className="hidden items-center gap-2 rounded-xl border border-border bg-subtle px-3 py-1.5 text-xs font-medium text-ink hover:border-primary sm:inline-flex"
                >
                  <span className="font-semibold">{user.fullName || user.email}</span>
                  <span className="rounded bg-primary-tint px-1.5 py-0.5 font-mono text-[10px] uppercase text-primary">
                    {user.role}
                  </span>
                </Link>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}

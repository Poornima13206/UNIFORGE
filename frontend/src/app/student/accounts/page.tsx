'use client';

import {
  Activity,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  ExternalLink,
  GitBranch,
  GitFork,
  Info,
  KeyRound,
  Link2,
  RefreshCw,
  ShieldCheck,
  Star,
  Unlink,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import {
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  PageHeader,
  SectionCard,
  StatusBadge,
  SuccessBanner,
} from '@/components/ui/UniforgeUI';
import { ApiError, apiFetch } from '@/lib/api';

interface AccountsProfile {
  latestStats: {
    easy: number;
    medium: number;
    hard: number;
    totalSolved: number;
    snapshotDate: string;
    source: 'synced' | 'manual';
  } | null;
  githubStats: {
    public_repos: number;
    total_commits: number;
    languages: Array<{ name: string; count: number }>;
    avatar_url: string;
    profile_bio: string;
    repositories: Array<{
      name: string;
      url: string;
      description: string | null;
      language: string | null;
      stars: number;
      forks?: number;
      updatedAt?: string;
    }>;
    recent_activity: Array<{
      repo: string;
      commits: number;
      date: string;
      message?: string;
    }>;
    last_synced_at: string | null;
  } | null;
  accounts: {
    leetcode: {
      username: string;
      verified: boolean;
      verificationCode: string | null;
      verifiedAt: string | null;
      lastSyncedAt: string | null;
    } | null;
    github: {
      username: string;
      accountId?: string | null;
      connected: boolean;
      oauthConnected: boolean;
      verifiedAt: string | null;
      lastSyncedAt: string | null;
    } | null;
  };
}

interface StatsResponse {
  days: Array<{
    date: string;
    total: number;
    gainedToday: number;
    source: 'synced' | 'manual';
  }>;
}

export default function StudentAccountsPage() {
  const [data, setData] = useState<AccountsProfile | null>(null);
  const [recentDays, setRecentDays] = useState<StatsResponse['days']>([]);
  const [leetcodeUsername, setLeetcodeUsername] = useState('');
  const [githubUsername, setGithubUsername] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [profileRes, statsRes] = await Promise.all([
        apiFetch<AccountsProfile>('/student/profile'),
        apiFetch<StatsResponse>('/stats/me?range=30d'),
      ]);
      setData(profileRes);
      setRecentDays(statsRes.days.slice(-7).reverse());
      if (profileRes.accounts.leetcode?.username) {
        setLeetcodeUsername((prev) => prev || profileRes.accounts.leetcode?.username || '');
      }
      if (profileRes.accounts.github?.username) {
        setGithubUsername((prev) => prev || profileRes.accounts.github?.username || '');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load linked coding accounts');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const ghStatus = params.get('github');
      const ghError = params.get('github_error');
      if (ghStatus === 'connected') {
        setMessage('GitHub OAuth connected and synced successfully.');
      } else if (ghError) {
        setError(ghError);
      }
    }
    void loadAccounts();
  }, [loadAccounts]);

  async function onStartLeetCode(e: FormEvent) {
    e.preventDefault();
    if (!leetcodeUsername.trim()) return;
    setBusy('lc-start');
    setMessage(null);
    setError(null);
    try {
      const res = await apiFetch<{ username: string; verificationCode: string }>(
        '/student/accounts/leetcode/start',
        { method: 'POST', body: JSON.stringify({ username: leetcodeUsername.trim() }) },
      );
      setMessage(
        `Paste bio verification code ${res.verificationCode} into your LeetCode profile Summary/About section for "${res.username}", then click Verify Bio.`,
      );
      await loadAccounts();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not start LeetCode verification');
    } finally {
      setBusy(null);
    }
  }

  async function onVerifyLeetCode() {
    setBusy('lc-verify');
    setMessage(null);
    setError(null);
    try {
      const res = await apiFetch<{ verified: boolean; username: string; warning?: string }>(
        '/student/accounts/leetcode/verify',
        { method: 'POST' },
      );
      setMessage(
        res.warning
          ? `LeetCode verified (${res.username}), cached notice: ${res.warning}`
          : `LeetCode verified and synced for ${res.username}!`,
      );
      await loadAccounts();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Bio verification failed');
    } finally {
      setBusy(null);
    }
  }

  async function onSyncLeetCode() {
    setBusy('lc-sync');
    setMessage(null);
    setError(null);
    try {
      const res = await apiFetch<{ stale: boolean; warning?: string }>(
        '/student/accounts/leetcode/sync',
        { method: 'POST' },
      );
      setMessage(
        res.stale
          ? `Using cached snapshot (${res.warning ?? 'LeetCode rate limited'}).`
          : 'LeetCode stats & IST streak synced cleanly.',
      );
      await loadAccounts();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'LeetCode sync failed');
    } finally {
      setBusy(null);
    }
  }

  async function onDisconnectLeetCode() {
    setBusy('lc-disconnect');
    setMessage(null);
    setError(null);
    try {
      await apiFetch('/student/accounts/leetcode', { method: 'DELETE' });
      setLeetcodeUsername('');
      setMessage('LeetCode account disconnected.');
      await loadAccounts();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not disconnect LeetCode');
    } finally {
      setBusy(null);
    }
  }

  async function onConnectGitHubUsername(e: FormEvent) {
    e.preventDefault();
    if (!githubUsername.trim()) return;
    setBusy('gh-username');
    setMessage(null);
    setError(null);
    try {
      const res = await apiFetch<{ username: string; warning?: string }>(
        '/student/accounts/github/username',
        { method: 'POST', body: JSON.stringify({ username: githubUsername.trim() }) },
      );
      setMessage(
        res.warning
          ? `GitHub username @${res.username} saved (${res.warning}).`
          : `GitHub @${res.username} connected and public repositories synced!`,
      );
      await loadAccounts();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not connect GitHub username');
    } finally {
      setBusy(null);
    }
  }

  async function onConnectGitHubOAuth() {
    setBusy('gh-oauth');
    setError(null);
    try {
      const res = await apiFetch<{ url: string }>('/student/accounts/github/connect');
      window.location.href = res.url;
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'GitHub OAuth is not configured on the backend server yet. You can still connect using your public GitHub username.',
      );
      setBusy(null);
    }
  }

  async function onSyncGitHub() {
    setBusy('gh-sync');
    setMessage(null);
    setError(null);
    try {
      await apiFetch('/student/accounts/github/sync', { method: 'POST' });
      setMessage('GitHub repositories, languages, stars, forks, and recent commits updated.');
      await loadAccounts();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'GitHub sync failed');
    } finally {
      setBusy(null);
    }
  }

  async function onDisconnectGitHub() {
    setBusy('gh-disconnect');
    setMessage(null);
    setError(null);
    try {
      await apiFetch('/student/accounts/github', { method: 'DELETE' });
      setGithubUsername('');
      setMessage('GitHub account disconnected.');
      await loadAccounts();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not disconnect GitHub');
    } finally {
      setBusy(null);
    }
  }

  async function copyVerificationCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setMessage(`Verification code: ${code}`);
    }
  }

  const lc = data?.accounts.leetcode ?? null;
  const gh = data?.accounts.github ?? null;
  const ghStats = data?.githubStats ?? null;
  const lcStats = data?.latestStats ?? null;

  return (
    <ProtectedRoute allowedRoles={['student']}>
      <div className="space-y-6">
        <PageHeader
          badge="Coding Platform Integrations"
          title="Linked Coding Accounts"
          subtitle="Verify your LeetCode handle via bio code and connect GitHub via username or official OAuth to power genuine streak tracking, heatmaps, and resume showcases."
          icon={<Link2 className="h-6 w-6 text-white" />}
        />

        {error && <ErrorBanner message={error} onRetry={loadAccounts} />}
        {message && <SuccessBanner message={message} />}

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* GitHub Integration */}
            <SectionCard className="space-y-5 lg:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
                <div className="flex items-center gap-3">
                  {ghStats?.avatar_url ? (
                    <img
                      src={ghStats.avatar_url}
                      alt={gh?.username ?? 'GitHub avatar'}
                      className="h-12 w-12 rounded-xl border border-border object-cover"
                    />
                  ) : (
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-tint text-primary">
                      <GitBranch className="h-6 w-6" />
                    </div>
                  )}
                  <div>
                    <h2 className="text-lg font-bold text-ink">GitHub Integration</h2>
                    <p className="text-xs text-muted">
                      {gh ? `Connected as @${gh.username}` : 'Not linked yet'}
                    </p>
                  </div>
                </div>
                <StatusBadge tone={gh?.connected ? 'approved' : 'neutral'}>
                  {gh?.oauthConnected
                    ? 'OAuth Verified'
                    : gh?.connected
                    ? 'Public Username Linked'
                    : 'Not Linked'}
                </StatusBadge>
              </div>

              {/* OAuth + Privacy Notice */}
              <div className="rounded-xl border border-primary/25 bg-primary-tint p-3.5 text-xs text-ink">
                <p className="flex items-center gap-1.5 font-semibold text-primary">
                  <ShieldCheck className="h-4 w-4" />
                  Permissions & Data Transparency
                </p>
                <p className="mt-1 leading-relaxed text-muted">
                  Connecting via username fetches public profile data, repositories, languages, stars, forks, and recent public push events (subject to GitHub API rate limits). Connecting via official GitHub OAuth uses read-only profile scopes (`read:user`) handled securely server-side — tokens are never exposed in frontend code.
                </p>
              </div>

              {/* Two Connection Options */}
              <div className="grid gap-4 sm:grid-cols-2">
                <form
                  onSubmit={onConnectGitHubUsername}
                  className="space-y-2.5 rounded-xl border border-border bg-subtle p-4"
                >
                  <label className="block text-xs font-semibold text-ink">
                    Option 1: Enter GitHub Username
                  </label>
                  <input
                    value={githubUsername}
                    onChange={(e) => setGithubUsername(e.target.value)}
                    placeholder="e.g. octocat"
                    required
                    className="w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={busy === 'gh-username'}
                    className="w-full rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-50"
                  >
                    {busy === 'gh-username'
                      ? 'Syncing...'
                      : gh
                      ? 'Update & Sync Username'
                      : 'Connect Username'}
                  </button>
                </form>

                <div className="flex flex-col justify-between space-y-2.5 rounded-xl border border-border bg-subtle p-4">
                  <div>
                    <p className="text-xs font-semibold text-ink">Option 2: Official GitHub OAuth</p>
                    <p className="mt-1 text-[11px] text-muted">
                      Higher API rate limits and verified ownership without handling passwords or personal access tokens.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onConnectGitHubOAuth}
                    disabled={busy === 'gh-oauth'}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-primary bg-card px-3.5 py-2 text-xs font-semibold text-primary hover:bg-primary-tint disabled:opacity-50"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    {busy === 'gh-oauth'
                      ? 'Redirecting...'
                      : gh?.oauthConnected
                      ? 'Reconnect GitHub OAuth'
                      : 'Connect GitHub OAuth'}
                  </button>
                </div>
              </div>

              {/* Synced GitHub Data */}
              {gh && ghStats ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-3 font-mono text-xs">
                      <span className="rounded-xl border border-border bg-subtle px-3 py-1.5 font-semibold text-ink">
                        {ghStats.public_repos} Public Repos
                      </span>
                      <span className="rounded-xl border border-border bg-subtle px-3 py-1.5 font-semibold text-primary">
                        {ghStats.total_commits} Recent Commits
                      </span>
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={onSyncGitHub}
                        disabled={busy === 'gh-sync'}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-accent-emerald px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${busy === 'gh-sync' ? 'animate-spin' : ''}`}
                        />
                        Sync GitHub
                      </button>
                      <button
                        type="button"
                        onClick={onDisconnectGitHub}
                        disabled={busy === 'gh-disconnect'}
                        className="inline-flex items-center gap-1 rounded-xl border border-status-rejected px-3 py-1.5 text-xs font-semibold text-status-rejected hover:bg-status-rejected/10"
                      >
                        <Unlink className="h-3.5 w-3.5" />
                        Disconnect
                      </button>
                    </div>
                  </div>

                  {ghStats.profile_bio && (
                    <p className="rounded-xl border border-border bg-subtle px-3 py-2 text-xs text-muted">
                      {ghStats.profile_bio}
                    </p>
                  )}

                  {ghStats.languages?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {ghStats.languages.map((lang) => (
                        <span
                          key={lang.name}
                          className="rounded-lg border border-border bg-subtle px-2.5 py-1 font-mono text-[11px] font-medium text-ink"
                        >
                          {lang.name} ({lang.count})
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Repositories */}
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                      Public Repositories
                    </h3>
                    {ghStats.repositories?.length === 0 ? (
                      <p className="mt-2 text-xs text-muted">No public repositories returned.</p>
                    ) : (
                      <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
                        {ghStats.repositories.slice(0, 6).map((repo) => (
                          <div
                            key={repo.name}
                            className="rounded-xl border border-border bg-subtle p-3"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <a
                                href={repo.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 truncate text-xs font-bold text-primary hover:underline"
                              >
                                {repo.name}
                                <ExternalLink className="h-3 w-3 shrink-0" />
                              </a>
                              <div className="flex items-center gap-2 font-mono text-[10px] text-muted">
                                <span className="inline-flex items-center gap-0.5">
                                  <Star className="h-3 w-3 text-status-coin" />
                                  {repo.stars ?? 0}
                                </span>
                                <span className="inline-flex items-center gap-0.5">
                                  <GitFork className="h-3 w-3" />
                                  {repo.forks ?? 0}
                                </span>
                              </div>
                            </div>
                            {repo.description && (
                              <p className="mt-1 line-clamp-2 text-[11px] text-muted">
                                {repo.description}
                              </p>
                            )}
                            {repo.language && (
                              <span className="mt-2 inline-block rounded bg-card px-1.5 py-0.5 font-mono text-[10px] text-ink">
                                {repo.language}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Recent Public Push Activity */}
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                      Recent Public Commits / Events
                    </h3>
                    {ghStats.recent_activity?.length ? (
                      <ul className="mt-2 space-y-1.5 text-xs">
                        {ghStats.recent_activity.slice(0, 6).map((ev, idx) => (
                          <li
                            key={`${ev.repo}-${ev.date}-${idx}`}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-subtle px-3 py-2"
                          >
                            <div>
                              <span className="font-mono font-semibold text-primary">
                                {ev.repo}
                              </span>{' '}
                              <span className="text-muted">
                                ({ev.commits} commit{ev.commits === 1 ? '' : 's'})
                              </span>
                              {ev.message && <p className="text-[11px] text-muted">{ev.message}</p>}
                            </div>
                            <span className="font-mono text-[11px] text-muted">{ev.date}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1.5 text-xs text-muted">
                        No recent public push events in GitHub&apos;s public events feed. Connect GitHub OAuth if private/extended contribution history is needed.
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <EmptyState
                  icon={<GitBranch className="h-6 w-6" />}
                  title="GitHub Not Connected Yet"
                  description="Link your GitHub username or authorize via GitHub OAuth above to display real repositories and commit activity."
                />
              )}
            </SectionCard>

            {/* LeetCode Integration */}
            <SectionCard className="space-y-5 lg:col-span-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-status-streak/15 text-status-streak">
                    <Code2 className="h-6 w-6" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-ink">LeetCode Integration</h2>
                    <p className="text-xs text-muted">
                      {lc ? `Handle: ${lc.username}` : 'Verify profile via bio code'}
                    </p>
                  </div>
                </div>
                <StatusBadge
                  tone={lc?.verified ? 'approved' : lc ? 'pending' : 'neutral'}
                >
                  {lc?.verified ? 'Verified' : lc ? 'Pending Bio Check' : 'Not Linked'}
                </StatusBadge>
              </div>

              {lc?.verificationCode && !lc.verified && (
                <div className="rounded-xl border border-status-medium/40 bg-subtle p-4 text-xs">
                  <p className="font-semibold text-ink">
                    Step 2: Paste this code into your LeetCode Bio / Summary:
                  </p>
                  <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2">
                    <code className="font-mono text-sm font-bold text-primary">
                      {lc.verificationCode}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyVerificationCode(lc.verificationCode!)}
                      className="inline-flex items-center gap-1 rounded-lg bg-primary-tint px-2.5 py-1 text-[11px] font-semibold text-primary"
                    >
                      {copiedCode ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {copiedCode ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              )}

              <form onSubmit={onStartLeetCode} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-ink">LeetCode Username</label>
                  <input
                    value={leetcodeUsername}
                    onChange={(e) => setLeetcodeUsername(e.target.value)}
                    placeholder="e.g. your_leetcode_username"
                    required
                    className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={busy === 'lc-start'}
                    className="rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-50"
                  >
                    {busy === 'lc-start' ? 'Generating...' : 'Generate Bio Code'}
                  </button>
                  {lc && !lc.verified && (
                    <button
                      type="button"
                      onClick={onVerifyLeetCode}
                      disabled={busy === 'lc-verify'}
                      className="inline-flex items-center gap-1 rounded-xl bg-accent-emerald px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {busy === 'lc-verify' ? 'Verifying...' : 'Verify Bio'}
                    </button>
                  )}
                  {lc?.verified && (
                    <button
                      type="button"
                      onClick={onSyncLeetCode}
                      disabled={busy === 'lc-sync'}
                      className="inline-flex items-center gap-1 rounded-xl bg-accent-emerald px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${busy === 'lc-sync' ? 'animate-spin' : ''}`}
                      />
                      Sync LeetCode
                    </button>
                  )}
                  {lc && (
                    <button
                      type="button"
                      onClick={onDisconnectLeetCode}
                      disabled={busy === 'lc-disconnect'}
                      className="rounded-xl border border-status-rejected px-3 py-2 text-xs font-semibold text-status-rejected hover:bg-status-rejected/10"
                    >
                      Disconnect
                    </button>
                  )}
                </div>
              </form>

              {/* LeetCode Verified Stats */}
              {lcStats ? (
                <div className="space-y-4 border-t border-border pt-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-ink">Verified Problem Breakdown</span>
                    <StatusBadge tone={lcStats.source === 'synced' ? 'approved' : 'pending'}>
                      {lcStats.source === 'synced' ? 'Auto-Synced' : 'Manual Fallback'}
                    </StatusBadge>
                  </div>

                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div className="rounded-xl border border-border bg-subtle p-2.5">
                      <p className="text-[10px] font-semibold uppercase text-muted">Total</p>
                      <p className="mt-1 font-mono text-lg font-bold text-primary">
                        {lcStats.totalSolved}
                      </p>
                    </div>
                    <div className="rounded-xl border border-border bg-subtle p-2.5">
                      <p className="text-[10px] font-semibold uppercase text-status-easy">Easy</p>
                      <p className="mt-1 font-mono text-lg font-bold text-status-easy">
                        {lcStats.easy}
                      </p>
                    </div>
                    <div className="rounded-xl border border-border bg-subtle p-2.5">
                      <p className="text-[10px] font-semibold uppercase text-status-medium">Medium</p>
                      <p className="mt-1 font-mono text-lg font-bold text-status-medium">
                        {lcStats.medium}
                      </p>
                    </div>
                    <div className="rounded-xl border border-border bg-subtle p-2.5">
                      <p className="text-[10px] font-semibold uppercase text-status-hard">Hard</p>
                      <p className="mt-1 font-mono text-lg font-bold text-status-hard">
                        {lcStats.hard}
                      </p>
                    </div>
                  </div>

                  <p className="font-mono text-[11px] text-muted">
                    Last sync:{' '}
                    {lc?.lastSyncedAt
                      ? new Date(lc.lastSyncedAt).toLocaleString()
                      : lcStats.snapshotDate}
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-border bg-subtle p-4 text-xs text-muted">
                  <p className="flex items-center gap-1.5 font-semibold text-ink">
                    <Info className="h-3.5 w-3.5 text-primary" />
                    No LeetCode Stats Synced Yet
                  </p>
                  <p className="mt-1">
                    Only verified and successfully retrieved LeetCode statistics appear here.
                  </p>
                </div>
              )}

              {/* Recent Daily Activity */}
              <div>
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
                  <Activity className="h-3.5 w-3.5 text-primary" />
                  Recent Recorded Snapshots
                </h3>
                {recentDays.length === 0 ? (
                  <p className="mt-2 text-xs text-muted">No snapshot history recorded yet.</p>
                ) : (
                  <ul className="mt-2 space-y-1.5 text-xs">
                    {recentDays.map((day) => (
                      <li
                        key={day.date}
                        className="flex items-center justify-between rounded-lg border border-border bg-subtle px-3 py-1.5 font-mono"
                      >
                        <span className="text-muted">{day.date}</span>
                        <span className="text-ink">
                          Total {day.total}{' '}
                          {day.gainedToday > 0 && (
                            <span className="text-accent-emerald">(+{day.gainedToday})</span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </SectionCard>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}

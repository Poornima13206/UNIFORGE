'use client';

import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { ApiError, apiFetch } from '@/lib/api';

interface AccountsState {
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
      verifiedAt: string | null;
    } | null;
  };
}

export default function StudentAccountsPage() {
  const [data, setData] = useState<AccountsState | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<{ username: string }>();

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<AccountsState>('/student/profile');
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load linked accounts');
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
        setMessage('GitHub account connected and synced successfully.');
      } else if (ghError) {
        setError(ghError);
      }
    }
    void loadAccounts();
  }, [loadAccounts]);

  const onStartLeetCode = async (values: { username: string }) => {
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const res = await apiFetch<{ username: string; verificationCode: string }>(
        '/student/accounts/leetcode/start',
        { method: 'POST', body: JSON.stringify(values) },
      );
      setMessage(
        `Paste code ${res.verificationCode} into your LeetCode profile bio for "${res.username}", then click Verify Bio.`,
      );
      await loadAccounts();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not start LeetCode verification');
    } finally {
      setBusy(false);
    }
  };

  const onVerifyLeetCode = async () => {
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const res = await apiFetch<{ verified: boolean; username: string; warning?: string }>(
        '/student/accounts/leetcode/verify',
        { method: 'POST' },
      );
      setMessage(
        res.warning
          ? `LeetCode verified (${res.username}), cached warning: ${res.warning}`
          : `LeetCode verified and synced for ${res.username}.`,
      );
      await loadAccounts();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Verification failed');
    } finally {
      setBusy(false);
    }
  };

  const onManualSync = async () => {
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const res = await apiFetch<{
        synced: boolean;
        stale: boolean;
        lastUpdated: string | null;
        warning?: string;
      }>('/student/accounts/leetcode/sync', { method: 'POST' });
      if (res.stale) {
        setMessage(
          `LeetCode temporarily unavailable (${res.warning ?? 'cached'}). Showing last updated data from ${
            res.lastUpdated ? new Date(res.lastUpdated).toLocaleString() : 'previous sync'
          }.`,
        );
      } else {
        setMessage('LeetCode stats synced successfully.');
      }
      await loadAccounts();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Manual sync failed');
    } finally {
      setBusy(false);
    }
  };

  const onDisconnect = async (platform: 'leetcode' | 'github') => {
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      await apiFetch(`/student/accounts/${platform}`, { method: 'DELETE' });
      setMessage(`${platform} account disconnected.`);
      await loadAccounts();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : `Failed to disconnect ${platform}`);
    } finally {
      setBusy(false);
    }
  };

  const onConnectGitHub = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ url: string }>('/student/accounts/github/connect');
      window.location.href = res.url;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to initiate GitHub OAuth');
      setBusy(false);
    }
  };

  const lc = data?.accounts.leetcode;
  const gh = data?.accounts.github;

  return (
    <ProtectedRoute allowedRoles={['student']}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Linked Coding Accounts</h1>
          <p className="mt-1 text-sm text-muted">
            Verify ownership of your LeetCode profile via bio code and link GitHub via OAuth.
          </p>
        </div>

        {message && (
          <div className="rounded-lg border border-status-approved bg-card px-4 py-3 text-sm text-status-approved">
            {message}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-status-rejected bg-card px-4 py-3 text-sm text-status-rejected"
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted">
            Loading accounts...
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-border bg-card p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-ink">LeetCode</h2>
                <span className="rounded-full border border-border bg-canvas px-2.5 py-0.5 font-mono text-xs text-muted">
                  {lc?.verified ? 'Verified' : lc ? 'Pending Bio Check' : 'Not Linked'}
                </span>
              </div>

              {lc && (
                <div className="mt-4 rounded-lg border border-border bg-canvas p-4 text-sm">
                  <p className="text-ink">
                    Username: <span className="font-mono font-medium">{lc.username}</span>
                  </p>
                  {lc.verificationCode && !lc.verified && (
                    <p className="mt-2 text-xs text-muted">
                      Bio verification code:{' '}
                      <span className="rounded bg-primary-tint px-2 py-0.5 font-mono font-semibold text-primary">
                        {lc.verificationCode}
                      </span>
                    </p>
                  )}
                  {lc.lastSyncedAt && (
                    <p className="mt-1 text-xs text-muted">
                      Last updated: {new Date(lc.lastSyncedAt).toLocaleString()}
                    </p>
                  )}
                </div>
              )}

              <form onSubmit={handleSubmit(onStartLeetCode)} className="mt-4 space-y-3">
                <div>
                  <label htmlFor="lc-username" className="block text-xs font-medium text-muted">
                    LeetCode Username
                  </label>
                  <input
                    id="lc-username"
                    type="text"
                    placeholder="e.g. your_leetcode_username"
                    className="mt-1 w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                    {...register('username', { required: 'Username is required' })}
                  />
                  {errors.username && (
                    <p className="mt-1 text-xs text-status-rejected">{errors.username.message}</p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-primary px-3 py-2 text-xs font-medium text-card hover:bg-primary-hover disabled:opacity-60"
                  >
                    Generate Bio Code
                  </button>

                  {lc && !lc.verified && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onVerifyLeetCode()}
                      className="rounded-lg border border-primary bg-primary-tint px-3 py-2 text-xs font-medium text-primary"
                    >
                      Verify Bio
                    </button>
                  )}

                  {lc?.verified && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onManualSync()}
                      className="rounded-lg border border-border bg-canvas px-3 py-2 text-xs font-medium text-ink hover:border-primary"
                    >
                      Manual Sync (1/hr)
                    </button>
                  )}

                  {lc && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onDisconnect('leetcode')}
                      className="rounded-lg border border-status-rejected bg-canvas px-3 py-2 text-xs font-medium text-status-rejected"
                    >
                      Disconnect
                    </button>
                  )}
                </div>
              </form>
            </section>

            <section className="rounded-xl border border-border bg-card p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-ink">GitHub</h2>
                <span className="rounded-full border border-border bg-canvas px-2.5 py-0.5 font-mono text-xs text-muted">
                  {gh?.connected ? 'Connected' : 'Not Linked'}
                </span>
              </div>

              <p className="mt-2 text-sm text-muted">
                Link your GitHub account via official GitHub OAuth to sync your public
                repositories, languages, and recent commits.
              </p>

              {gh && (
                <div className="mt-4 rounded-lg border border-border bg-canvas p-4 text-sm">
                  <p className="text-ink">
                    GitHub Handle: <span className="font-mono font-medium">{gh.username}</span>
                  </p>
                  {gh.accountId && (
                    <p className="mt-1 text-xs text-muted">
                      GitHub Account ID: <span className="font-mono">{gh.accountId}</span>
                    </p>
                  )}
                </div>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onConnectGitHub()}
                  className="rounded-lg bg-primary px-4 py-2 text-xs font-medium text-card hover:bg-primary-hover disabled:opacity-60"
                >
                  {gh?.connected ? 'Reconnect GitHub OAuth' : 'Connect GitHub OAuth'}
                </button>
                {gh && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onDisconnect('github')}
                    className="rounded-lg border border-status-rejected bg-canvas px-3 py-2 text-xs font-medium text-status-rejected"
                  >
                    Disconnect
                  </button>
                )}
              </div>
            </section>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}

'use client';

import { useCallback, useEffect, useState } from 'react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { ApiError, apiFetch } from '@/lib/api';

interface RewardsOverview {
  coinBalance: number;
  xp: { totalXp: number; level: number; nextLevelXp: number };
  ledger: Array<{ id: string; amount: number; reason: string; created_at: string }>;
  badges: Array<{ id: string; name: string; description: string; earned: boolean }>;
  characters: Array<{
    id: string;
    name: string;
    rarity: string;
    price: number;
    assetKey: string;
    isPlaceholder: boolean;
    owned: boolean;
    equipped: boolean;
  }>;
}

export default function StudentRewardsPage() {
  const [data, setData] = useState<RewardsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<RewardsOverview>('/rewards/me');
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load rewards');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onUnlock = async (id: string) => {
    setFeedback(null);
    setError(null);
    try {
      await apiFetch(`/rewards/characters/${id}/unlock`, { method: 'POST' });
      setFeedback('Character unlocked!');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unlock failed');
    }
  };

  const onEquip = async (id: string) => {
    setFeedback(null);
    setError(null);
    try {
      await apiFetch(`/rewards/characters/${id}/equip`, { method: 'POST' });
      setFeedback('Character equipped on your profile!');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Equip failed');
    }
  };

  return (
    <ProtectedRoute allowedRoles={['student']}>
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold text-ink">Coins, Characters, Badges & XP</h1>

        {feedback && (
          <div className="rounded-lg border border-status-approved bg-card px-4 py-3 text-sm text-status-approved">
            {feedback}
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

        {loading || !data ? (
          <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted">
            Loading rewards...
          </div>
        ) : (
          <>
            <section className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-border bg-card p-5">
                <p className="text-xs text-muted">Coin Balance</p>
                <p className="mt-2 font-mono text-3xl font-semibold text-status-coin">
                  {data.coinBalance} coins
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card p-5">
                <p className="text-xs text-muted">Level & XP</p>
                <p className="mt-2 font-mono text-3xl font-semibold text-primary">
                  Level {data.xp.level}
                </p>
                <p className="mt-1 font-mono text-xs text-muted">
                  {data.xp.totalXp} / {data.xp.nextLevelXp} XP
                </p>
              </div>
            </section>

            <section className="rounded-xl border border-border bg-card p-6">
              <h2 className="text-lg font-semibold text-ink">Character Store</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {data.characters.map((c) => (
                  <div key={c.id} className="rounded-lg border border-border bg-canvas p-4">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs uppercase text-primary">{c.rarity}</span>
                    </div>
                    <p className="mt-2 text-base font-semibold text-ink">{c.name}</p>
                    <p className="mt-1 font-mono text-sm text-status-coin">{c.price} coins</p>
                    <div className="mt-4">
                      {!c.owned ? (
                        <button
                          type="button"
                          onClick={() => void onUnlock(c.id)}
                          className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-card hover:bg-primary-hover"
                        >
                          Unlock
                        </button>
                      ) : c.equipped ? (
                        <span className="font-mono text-xs font-semibold text-status-approved">
                          Equipped
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void onEquip(c.id)}
                          className="rounded-lg border border-primary bg-primary-tint px-3 py-1.5 text-xs font-medium text-primary"
                        >
                          Equip
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-border bg-card p-6">
              <h2 className="text-lg font-semibold text-ink">Badges</h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {data.badges.map((b) => (
                  <div
                    key={b.id}
                    className={
                      b.earned
                        ? 'rounded-lg border border-status-approved bg-canvas p-3'
                        : 'rounded-lg border border-border bg-canvas p-3 opacity-60'
                    }
                  >
                    <p className="text-sm font-semibold text-ink">{b.name}</p>
                    <p className="mt-1 text-xs text-muted">{b.description}</p>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-border bg-card p-6">
              <h2 className="text-lg font-semibold text-ink">Coin History</h2>
              {data.ledger.length === 0 ? (
                <p className="mt-3 text-sm text-muted">No coin transactions yet.</p>
              ) : (
                <div className="mt-3 space-y-2 text-xs">
                  {data.ledger.map((row) => (
                    <div
                      key={row.id}
                      className="flex items-center justify-between rounded border border-border bg-canvas px-3 py-2"
                    >
                      <span className="text-ink">{row.reason}</span>
                      <span
                        className={
                          row.amount >= 0
                            ? 'font-mono font-semibold text-status-approved'
                            : 'font-mono font-semibold text-status-rejected'
                        }
                      >
                        {row.amount >= 0 ? `+${row.amount}` : row.amount}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </ProtectedRoute>
  );
}

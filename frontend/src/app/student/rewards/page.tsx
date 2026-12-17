'use client';

import Link from 'next/link';
import {
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  Code2,
  Coins,
  Crown,
  Flame,
  Gift,
  History,
  Lock,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  TrendingDown,
  TrendingUp,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { CharacterAvatar } from '@/components/rewards/CharacterAvatar';
import {
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  SectionCard,
  StatusBadge,
  SuccessBanner,
} from '@/components/ui/UniforgeUI';
import { ApiError, apiFetch } from '@/lib/api';

interface CharacterItem {
  id: string;
  name: string;
  rarity: string;
  price: number;
  minLevel: number;
  assetKey: string;
  description: string;
  owned: boolean;
  equipped: boolean;
  eligibleByLevel: boolean;
  canUnlockNow: boolean;
}

interface RewardsOverview {
  coinBalance: number;
  coinsEarned: number;
  coinsSpent: number;
  studentStats: {
    currentStreak: number;
    longestStreak: number;
    collegeRank: number | null;
    totalStudents: number;
    leetcodeSolved: number;
    quizzesCompleted: number;
  };
  rewardRules: Array<{ key: string; activity: string; coins: number }>;
  xp: {
    totalXp: number;
    level: number;
    levelStep: number;
    xpIntoLevel: number;
    xpToNextLevel: number;
    nextLevelXp: number;
  };
  equippedCharacter: CharacterItem | null;
  nextUnlockableCharacter: CharacterItem | null;
  ledger: Array<{ id: string; amount: number; reason: string; created_at: string }>;
  badges: Array<{
    id: string;
    code: string;
    name: string;
    description: string;
    criteria_type: string;
    threshold: number;
    earned: boolean;
    awardedAt: string | null;
  }>;
  characters: CharacterItem[];
}

function BadgeEmblem({ code, earned }: { code: string; earned: boolean }) {
  const tone = !earned
    ? 'border-border bg-subtle text-muted grayscale opacity-70'
    : code.includes('HACKATHON') || code.includes('QUIZ')
    ? 'border-accent-gold/50 bg-gradient-to-br from-accent-gold/25 to-status-streak/20 text-accent-gold'
    : code.includes('STREAK')
    ? 'border-status-streak/50 bg-gradient-to-br from-status-streak/25 to-status-hard/15 text-status-streak'
    : code.includes('PROJECT')
    ? 'border-accent-emerald/50 bg-gradient-to-br from-accent-emerald/25 to-primary-tint text-accent-emerald'
    : 'border-primary/40 bg-gradient-to-br from-primary-tint to-primary-soft/20 text-primary';

  const Icon = code.includes('DSA')
    ? Code2
    : code.includes('STREAK')
    ? Flame
    : code.includes('QUIZ')
    ? Trophy
    : code.includes('PROJECT')
    ? Rocket
    : code.includes('HACKATHON')
    ? Crown
    : Star;

  return (
    <div
      className={`relative flex h-14 w-14 items-center justify-center rounded-2xl border-2 shadow-sm transition-transform duration-200 group-hover:scale-105 ${tone}`}
    >
      <Icon className="h-6 w-6" />
      {!earned && (
        <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border border-border bg-card text-muted">
          <Lock className="h-2.5 w-2.5" />
        </span>
      )}
    </div>
  );
}

function badgeConditionLabel(criteriaType: string, threshold: number): string {
  switch (criteriaType) {
    case 'github_commits':
      return `Sync at least ${threshold} GitHub commit`;
    case 'roadmap_completed':
      return `Complete ${threshold}+ DSA roadmap tasks`;
    case 'longest_streak':
      return `Reach a ${threshold}-day coding streak`;
    case 'quiz_mastery':
      return 'Score 80%+ on a quiz or finish 3 quizzes';
    case 'projects_completed':
      return `Complete ${threshold}+ project`;
    case 'hackathons_participated':
      return `Record ${threshold}+ hackathon achievement`;
    default:
      return 'Complete milestone activity';
  }
}

export default function RewardsPage() {
  const [data, setData] = useState<RewardsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmCharacter, setConfirmCharacter] = useState<CharacterItem | null>(null);
  const [justUnlockedName, setJustUnlockedName] = useState<string | null>(null);
  const [showAllStoreDetails, setShowAllStoreDetails] = useState(false);
  const [showAllBadgesModal, setShowAllBadgesModal] = useState(false);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [txFilter, setTxFilter] = useState<'all' | 'earned' | 'spent'>('all');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const historyRef = useRef<HTMLDivElement | null>(null);
  const storeRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<RewardsOverview>('/rewards/me');
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load Rewards dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function confirmUnlock() {
    if (!confirmCharacter) return;
    const ch = confirmCharacter;
    setConfirmCharacter(null);
    setBusyId(ch.id);
    setError(null);
    setMessage(null);
    try {
      await apiFetch(`/rewards/characters/${ch.id}/unlock`, { method: 'POST' });
      setJustUnlockedName(ch.name);
      setMessage(
        `${ch.name} unlocked! Spendable balance updated and ${ch.name} is permanently yours.`,
      );
      setTimeout(() => setJustUnlockedName(null), 4000);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to unlock character');
    } finally {
      setBusyId(null);
    }
  }

  async function equip(ch: CharacterItem) {
    setBusyId(ch.id);
    setError(null);
    setMessage(null);
    try {
      await apiFetch(`/rewards/characters/${ch.id}/equip`, { method: 'POST' });
      setMessage(`${ch.name} is now equipped as your active UniForge companion!`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to equip character');
    } finally {
      setBusyId(null);
    }
  }

  const activeChar = data?.equippedCharacter ?? data?.characters[0] ?? null;
  const xpProgress = data
    ? Math.min(100, Math.round((data.xp.xpIntoLevel / Math.max(1, data.xp.levelStep)) * 100))
    : 0;

  const filteredLedger = useMemo(() => {
    const items = data?.ledger ?? [];
    if (txFilter === 'earned') return items.filter((tx) => tx.amount > 0);
    if (txFilter === 'spent') return items.filter((tx) => tx.amount < 0);
    return items;
  }, [data?.ledger, txFilter]);

  const visibleLedger = showAllHistory ? filteredLedger : filteredLedger.slice(0, 4);

  return (
    <ProtectedRoute allowedRoles={['student']}>
      <div className="space-y-6">
        {error && <ErrorBanner message={error} onRetry={load} />}
        {message && <SuccessBanner message={message} />}

        {justUnlockedName && (
          <div className="animate-pulse rounded-2xl border border-accent-gold/60 bg-gradient-to-r from-primary via-primary-soft to-accent-gold/40 px-5 py-3 text-sm font-bold text-white shadow-card-hover">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-accent-gold" />
              <span>Character Unlocked: {justUnlockedName}! Click Equip to showcase it on Leaderboards.</span>
            </div>
          </div>
        )}

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : (
          data && (
            <>
              {/* A. Rewards Header Banner */}
              <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-navy via-primary to-primary-soft p-6 text-white shadow-card">
                <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-white/10 blur-2xl" />
                <div className="pointer-events-none absolute bottom-0 left-1/3 h-28 w-28 rounded-full bg-accent-gold/20 blur-2xl" />

                <div className="relative flex flex-wrap items-center justify-between gap-6">
                  <div className="flex items-start gap-4">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 shadow-inner backdrop-blur-sm">
                      <Gift className="h-7 w-7 text-accent-gold" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-0.5 text-[11px] font-semibold text-accent-gold">
                          <Sparkles className="h-3 w-3" />
                          Keep Learning, Keep Growing!
                        </span>
                        <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-[11px]">
                          Level {data.xp.level}
                        </span>
                      </div>
                      <h1 className="mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">
                        Rewards
                      </h1>
                      <p className="mt-1 max-w-xl text-sm text-white/85">
                        Complete activities, earn coins and unlock amazing characters!
                      </p>
                    </div>
                  </div>

                  {/* Equipped Character + Floating Gold Coins */}
                  <div className="flex items-center gap-4">
                    <div className="hidden items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-4 py-2.5 backdrop-blur-sm sm:flex">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-gold text-navy shadow">
                        <Coins className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-white/75">
                          Coin Balance
                        </p>
                        <p className="font-mono text-lg font-bold text-white">
                          {data.coinBalance}
                        </p>
                      </div>
                    </div>

                    {activeChar && (
                      <div className="animate-float-slow flex items-center gap-3 rounded-2xl border border-white/25 bg-white/15 p-2 pr-4 backdrop-blur-sm">
                        <CharacterAvatar
                          assetKey={activeChar.assetKey}
                          name={activeChar.name}
                          size="sm"
                          className="border-white/30"
                        />
                        <div className="hidden text-left sm:block">
                          <p className="text-[10px] uppercase tracking-wider text-white/75">
                            Companion
                          </p>
                          <p className="text-sm font-bold text-white">{activeChar.name}</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </section>

              {/* B. Coin Wallet + C. Student Statistics */}
              <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-12">
                {/* Coin Wallet */}
                <div className="uniforge-card uniforge-card-interactive rounded-2xl bg-gradient-to-br from-accent-gold/15 via-card to-card p-5 lg:col-span-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-accent-gold to-status-streak text-navy shadow-sm">
                        <Coins className="h-7 w-7" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-muted">Your Coin Wallet</p>
                        <p className="font-mono text-3xl font-extrabold text-ink">
                          {data.coinBalance}
                        </p>
                        <div className="mt-1 flex flex-wrap gap-3 font-mono text-[11px]">
                          <span className="inline-flex items-center gap-1 text-accent-emerald">
                            <TrendingUp className="h-3 w-3" /> Earned +{data.coinsEarned}
                          </span>
                          <span className="inline-flex items-center gap-1 text-muted">
                            <TrendingDown className="h-3 w-3" /> Spent {data.coinsSpent}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        historyRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-primary-hover"
                    >
                      View History
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Compact Student Statistics */}
                <div className="grid gap-4 sm:grid-cols-3 lg:col-span-7">
                  <SectionCard interactive className="flex items-center gap-3.5 p-5">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-status-streak/15 text-status-streak">
                      <Flame className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="font-mono text-2xl font-bold text-ink">
                        {data.studentStats.currentStreak} Days
                      </p>
                      <p className="text-xs text-muted">
                        Current Streak · Best {data.studentStats.longestStreak}d
                      </p>
                    </div>
                  </SectionCard>

                  <SectionCard interactive className="flex items-center gap-3.5 p-5">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent-gold/20 text-accent-gold">
                      <Trophy className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="font-mono text-2xl font-bold text-ink">
                        {data.studentStats.collegeRank ? `#${data.studentStats.collegeRank}` : '—'}
                      </p>
                      <p className="text-xs text-muted">
                        College Rank of {data.studentStats.totalStudents}
                      </p>
                    </div>
                  </SectionCard>

                  <SectionCard interactive className="flex items-center gap-3.5 p-5">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary-tint text-primary">
                      <Star className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="font-mono text-2xl font-bold text-ink">
                        {data.studentStats.leetcodeSolved}
                      </p>
                      <p className="text-xs text-muted">
                        LeetCode · {data.studentStats.quizzesCompleted} Quizzes
                      </p>
                    </div>
                  </SectionCard>
                </div>
              </section>

              {/* Section 4 (Your Character) & Section 5 (Character Store) */}
              <section className="grid gap-6 lg:grid-cols-12">
                {/* 4. Your Character */}
                <SectionCard className="relative overflow-hidden bg-gradient-to-br from-navy via-primary to-primary-soft text-white lg:col-span-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Gift className="h-4 w-4 text-accent-gold" />
                      <h2 className="text-base font-bold text-white">Your Character</h2>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-accent-emerald px-2.5 py-0.5 text-[11px] font-semibold text-white">
                      <CheckCircle2 className="h-3 w-3" />
                      Active
                    </span>
                  </div>

                  {activeChar && (
                    <div className="mt-5 grid items-center gap-5 sm:grid-cols-12">
                      <div className="flex flex-col items-center sm:col-span-5">
                        <CharacterAvatar
                          assetKey={activeChar.assetKey}
                          name={activeChar.name}
                          size="xl"
                          spotlight
                          className="border-white/25"
                        />
                        <div className="mt-2 h-3 w-32 rounded-full bg-white/20 blur-sm" />
                      </div>

                      <div className="space-y-3 sm:col-span-7">
                        <div>
                          <h3 className="text-2xl font-extrabold text-white">{activeChar.name}</h3>
                          <p className="mt-1 text-xs leading-relaxed text-white/80">
                            {activeChar.description}
                          </p>
                        </div>

                        <div className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1 font-mono text-xs font-bold text-accent-gold">
                          <Star className="h-3.5 w-3.5 fill-current" />
                          Level {data.xp.level}
                        </div>

                        <div>
                          <div className="flex justify-between font-mono text-xs text-white/90">
                            <span>
                              {data.xp.xpIntoLevel} / {data.xp.levelStep} XP
                            </span>
                            <span>{xpProgress}%</span>
                          </div>
                          <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-white/20">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-accent-gold to-accent-emerald transition-all duration-700"
                              style={{ width: `${xpProgress}%` }}
                            />
                          </div>
                          <p className="mt-1.5 text-[11px] text-white/80">
                            {data.xp.xpToNextLevel} XP to next level ({data.xp.totalXp} total XP)
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            storeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                          }
                          className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/15 px-4 py-2 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-white/25"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Change Character
                        </button>
                      </div>
                    </div>
                  )}
                </SectionCard>

                {/* 5. Character Store */}
                <div ref={storeRef} className="lg:col-span-7">
                  <SectionCard className="h-full">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Store className="h-4 w-4 text-primary" />
                        <h2 className="text-base font-bold text-ink">Character Store</h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAllStoreDetails((prev) => !prev)}
                        className="inline-flex items-center gap-1 rounded-xl border border-border bg-subtle px-3 py-1 text-xs font-semibold text-primary hover:border-primary"
                      >
                        {showAllStoreDetails ? 'Compact View' : 'View All & Coin Rules'}
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>

                    <div className="mt-4 grid gap-3 grid-cols-2 sm:grid-cols-3 xl:grid-cols-5">
                      {data.characters.map((ch) => {
                        const missingCoins = Math.max(0, ch.price - data.coinBalance);
                        return (
                          <div
                            key={ch.id}
                            className={`relative flex flex-col justify-between rounded-2xl border p-3 text-center transition-all duration-200 ${
                              ch.equipped
                                ? 'border-primary bg-primary-tint/50 ring-2 ring-primary/20 shadow-card'
                                : 'border-border bg-card hover:-translate-y-0.5 hover:border-primary-soft hover:shadow-card'
                            }`}
                          >
                            {ch.equipped && (
                              <span className="absolute right-2 top-2 z-10 rounded-full bg-accent-emerald px-2 py-0.5 text-[10px] font-bold text-white">
                                In Use
                              </span>
                            )}

                            <div className="flex flex-col items-center">
                              <CharacterAvatar
                                assetKey={ch.assetKey}
                                name={ch.name}
                                locked={!ch.owned}
                                size="md"
                                className="mx-auto"
                              />
                              <h3 className="mt-2.5 text-sm font-bold text-ink">{ch.name}</h3>
                              <p className="mt-0.5 line-clamp-2 text-[11px] text-muted">
                                {ch.description}
                              </p>
                              <p className="mt-1.5 inline-flex items-center gap-1 font-mono text-xs font-bold text-accent-gold">
                                {ch.price === 0 ? (
                                  <span className="text-accent-emerald">Free</span>
                                ) : (
                                  <>
                                    <Coins className="h-3.5 w-3.5" />
                                    {ch.price}
                                  </>
                                )}
                              </p>
                            </div>

                            <div className="mt-3">
                              {ch.equipped ? (
                                <span className="inline-flex w-full items-center justify-center gap-1 rounded-xl bg-primary-tint py-1.5 text-xs font-bold text-primary">
                                  <Check className="h-3.5 w-3.5" />
                                  Equipped
                                </span>
                              ) : ch.owned ? (
                                <button
                                  type="button"
                                  disabled={busyId === ch.id}
                                  onClick={() => void equip(ch)}
                                  className="w-full rounded-xl bg-primary py-1.5 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-50"
                                >
                                  {busyId === ch.id ? 'Equipping...' : 'Equip'}
                                </button>
                              ) : ch.canUnlockNow ? (
                                <button
                                  type="button"
                                  disabled={busyId === ch.id}
                                  onClick={() => setConfirmCharacter(ch)}
                                  className="w-full rounded-xl bg-gradient-to-r from-primary to-primary-soft py-1.5 text-xs font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
                                >
                                  {busyId === ch.id ? 'Unlocking...' : 'Unlock'}
                                </button>
                              ) : (
                                <div className="space-y-1">
                                  <span className="inline-flex w-full items-center justify-center gap-1 rounded-xl border border-border bg-subtle py-1.5 text-xs font-semibold text-muted">
                                    <Lock className="h-3 w-3" />
                                    Locked
                                  </span>
                                  <p className="text-[10px] font-medium text-muted">
                                    Need +{missingCoins} coins
                                  </p>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Coin Earning Rules Table */}
                    {showAllStoreDetails && (
                      <div className="mt-5 border-t border-border pt-4">
                        <div className="flex items-center justify-between">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-ink">
                            Verified Coin Earning Rules
                          </h3>
                          <StatusBadge tone="approved">
                            <ShieldCheck className="h-3 w-3" />
                            Idempotent & Verified
                          </StatusBadge>
                        </div>
                        <div className="mt-3 grid gap-2 sm:grid-cols-2 md:grid-cols-3">
                          {data.rewardRules.map((rule) => (
                            <div
                              key={rule.key}
                              className="flex items-center justify-between rounded-xl border border-border bg-subtle px-3 py-2 text-xs"
                            >
                              <span className="text-ink">{rule.activity}</span>
                              <span className="font-mono font-bold text-accent-emerald">
                                +{rule.coins}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </SectionCard>
                </div>
              </section>

              {/* Bottom Row: Badges + Coin Transaction History + Level Up CTA */}
              <section className="grid gap-6 lg:grid-cols-12">
                {/* 8. Your Badges */}
                <SectionCard className="lg:col-span-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Award className="h-4 w-4 text-primary" />
                      <h2 className="text-base font-bold text-ink">Your Badges</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAllBadgesModal(true)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                    >
                      View All <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-6 lg:grid-cols-3">
                    {data.badges.map((b) => (
                      <div
                        key={b.id}
                        title={`${b.name}: ${badgeConditionLabel(b.criteria_type, b.threshold)}`}
                        className="group flex flex-col items-center rounded-2xl border border-border bg-subtle p-3 text-center transition hover:border-primary/40"
                      >
                        <BadgeEmblem code={b.code} earned={b.earned} />
                        <p className="mt-2 text-xs font-bold leading-tight text-ink">{b.name}</p>
                        <span
                          className={`mt-1 font-mono text-[10px] font-semibold ${
                            b.earned ? 'text-accent-emerald' : 'text-muted'
                          }`}
                        >
                          {b.earned ? 'Earned' : 'Locked'}
                        </span>
                      </div>
                    ))}
                  </div>
                </SectionCard>

                {/* 9. Coin Transaction History */}
                <div ref={historyRef} className="lg:col-span-4">
                  <SectionCard className="flex h-full flex-col justify-between">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <History className="h-4 w-4 text-primary" />
                          <h2 className="text-base font-bold text-ink">Coin Transaction History</h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowAllHistory((prev) => !prev)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                        >
                          {showAllHistory ? 'Show Less' : 'View All'}
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>

                      <div className="mt-3 flex gap-1.5">
                        {(['all', 'earned', 'spent'] as const).map((tab) => (
                          <button
                            key={tab}
                            type="button"
                            onClick={() => setTxFilter(tab)}
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold capitalize ${
                              txFilter === tab
                                ? 'bg-primary text-white'
                                : 'bg-subtle text-muted hover:text-ink'
                            }`}
                          >
                            {tab}
                          </button>
                        ))}
                      </div>

                      {visibleLedger.length === 0 ? (
                        <div className="mt-4">
                          <EmptyState
                            icon={<Coins className="h-5 w-5" />}
                            title="No Transactions Yet"
                            description="Maintain streaks, pass quizzes, or get certificates approved to earn coins."
                          />
                        </div>
                      ) : (
                        <ul className="mt-3 space-y-2">
                          {visibleLedger.map((tx) => {
                            const positive = tx.amount >= 0;
                            return (
                              <li
                                key={tx.id}
                                className="flex items-center justify-between gap-3 rounded-xl border border-border bg-subtle px-3 py-2.5 text-xs"
                              >
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <span
                                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                                      positive
                                        ? 'bg-accent-emerald/15 text-accent-emerald'
                                        : 'bg-status-rejected/15 text-status-rejected'
                                    }`}
                                  >
                                    {positive ? (
                                      <TrendingUp className="h-3.5 w-3.5" />
                                    ) : (
                                      <TrendingDown className="h-3.5 w-3.5" />
                                    )}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="truncate font-semibold text-ink">{tx.reason}</p>
                                    <p className="font-mono text-[10px] text-muted">
                                      {new Date(tx.created_at).toLocaleString()}
                                    </p>
                                  </div>
                                </div>
                                <span
                                  className={`shrink-0 font-mono text-sm font-bold ${
                                    positive ? 'text-accent-emerald' : 'text-status-rejected'
                                  }`}
                                >
                                  {positive ? `+${tx.amount}` : tx.amount}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  </SectionCard>
                </div>

                {/* Level Up CTA */}
                <SectionCard className="flex flex-col justify-between bg-gradient-to-br from-primary via-primary-soft to-navy text-white lg:col-span-3">
                  <div>
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15">
                      <Trophy className="h-8 w-8 text-accent-gold" />
                    </div>
                    <h2 className="mt-4 text-xl font-bold text-white">Level Up Your Skills!</h2>
                    <p className="mt-2 text-xs leading-relaxed text-white/85">
                      Complete DSA topics, projects, quizzes, and approved certificates to earn
                      coins and showcase top characters on College Leaderboards.
                    </p>
                  </div>

                  <div className="mt-6 space-y-2">
                    <Link
                      href="/student/roadmap"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-navy shadow hover:bg-canvas"
                    >
                      <Zap className="h-3.5 w-3.5 text-primary" />
                      Explore Roadmap →
                    </Link>
                    <Link
                      href="/student/certificates"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20"
                    >
                      Upload Certificates
                    </Link>
                  </div>
                </SectionCard>
              </section>
            </>
          )
        )}

        {/* Unlock Confirmation Modal */}
        {confirmCharacter && data && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/70 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md space-y-4 rounded-3xl border border-border bg-card p-6 shadow-card-hover">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-ink">Confirm Character Purchase</h3>
                <button
                  type="button"
                  onClick={() => setConfirmCharacter(null)}
                  className="rounded-lg p-1 text-muted hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center gap-4 rounded-2xl border border-border bg-subtle p-4">
                <CharacterAvatar
                  assetKey={confirmCharacter.assetKey}
                  name={confirmCharacter.name}
                  size="md"
                />
                <div>
                  <p className="font-bold text-ink">{confirmCharacter.name}</p>
                  <p className="mt-0.5 text-xs text-muted">{confirmCharacter.description}</p>
                  <p className="mt-2 inline-flex items-center gap-1 font-mono text-sm font-bold text-accent-gold">
                    <Coins className="h-4 w-4" />
                    {confirmCharacter.price} coins
                  </p>
                </div>
              </div>

              <p className="text-xs text-muted">
                Current balance:{' '}
                <span className="font-mono font-bold text-ink">{data.coinBalance}</span> →
                Remaining after unlock:{' '}
                <span className="font-mono font-bold text-primary">
                  {data.coinBalance - confirmCharacter.price}
                </span>{' '}
                coins. Your XP, level, and earned badges remain untouched.
              </p>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmCharacter(null)}
                  className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-ink"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void confirmUnlock()}
                  className="rounded-xl bg-primary px-5 py-2 text-xs font-semibold text-white hover:bg-primary-hover"
                >
                  Confirm & Unlock
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Badges Details Modal */}
        {showAllBadgesModal && data && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/70 p-4 backdrop-blur-sm">
            <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-border bg-card p-6 shadow-card-hover">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div>
                  <h3 className="text-lg font-bold text-ink">All Badges & Unlock Conditions</h3>
                  <p className="text-xs text-muted">
                    Permanent milestones earned through real verified coding activity.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAllBadgesModal(false)}
                  className="rounded-lg p-1 text-muted hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {data.badges.map((b) => (
                  <div
                    key={b.id}
                    className={`flex items-start gap-3 rounded-2xl border p-4 ${
                      b.earned
                        ? 'border-accent-emerald/40 bg-subtle'
                        : 'border-border bg-subtle/70 opacity-80'
                    }`}
                  >
                    <BadgeEmblem code={b.code} earned={b.earned} />
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-ink">{b.name}</h4>
                        <StatusBadge tone={b.earned ? 'approved' : 'neutral'}>
                          {b.earned ? 'Unlocked' : 'Locked'}
                        </StatusBadge>
                      </div>
                      <p className="mt-1 text-xs text-muted">{b.description}</p>
                      <p className="mt-1.5 font-mono text-[11px] text-primary">
                        Rule: {badgeConditionLabel(b.criteria_type, b.threshold)}
                      </p>
                      {b.awardedAt && (
                        <p className="mt-1 font-mono text-[10px] text-accent-emerald">
                          Earned {new Date(b.awardedAt).toLocaleDateString()}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}

'use client';

import Link from 'next/link';
import {
  Ban,
  Check,
  Clock,
  Flag,
  Search,
  Send,
  UserCheck,
  UserPlus,
  Users,
  X,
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

interface Peer {
  studentId: string;
  fullName: string;
  usn: string;
  branch: string;
  year: number;
  section: string;
  batch: number;
  bio: string;
  headline: string;
  avatarUrl: string;
  skills: string[];
  connectionId: string | null;
  connectionState: 'none' | 'accepted' | 'pending_outgoing' | 'pending_incoming' | 'rejected';
}

interface ConnectionRow {
  id: string;
  status: 'pending' | 'accepted' | 'rejected';
  direction: 'incoming' | 'outgoing';
  peer: {
    studentId: string;
    fullName: string;
    usn: string;
    branch: string;
    year: number;
    section: string;
    headline: string;
    skills: string[];
  };
  createdAt: string;
}

const REPORT_REASONS = [
  'Spam or fake profile information',
  'Harassment or inappropriate behavior',
  'Misleading academic or achievement claims',
  'Privacy violation / impersonation',
  'Other concern for faculty/admin review',
];

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export default function PeersPage() {
  const [peers, setPeers] = useState<Peer[]>([]);
  const [connections, setConnections] = useState<ConnectionRow[]>([]);
  const [activeTab, setActiveTab] = useState<'directory' | 'incoming' | 'sent' | 'connected'>(
    'directory',
  );
  const [search, setSearch] = useState('');
  const [branch, setBranch] = useState('');
  const [year, setYear] = useState('');
  const [skills, setSkills] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [reportTarget, setReportTarget] = useState<{
    userId: string;
    name: string;
    connectionId?: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [blockTarget, setBlockTarget] = useState<{ userId: string; name: string } | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (branch.trim()) qs.set('branch', branch.trim());
      if (year.trim()) qs.set('year', year.trim());
      if (skills.trim()) qs.set('skills', skills.trim());

      const [peersRes, connRes] = await Promise.all([
        apiFetch<Peer[]>(`/peers?${qs.toString()}`),
        apiFetch<ConnectionRow[]>('/connections'),
      ]);
      setPeers(peersRes);
      setConnections(connRes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load peer directory');
    } finally {
      setLoading(false);
    }
  }, [search, branch, year, skills]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function sendRequest(targetStudentId: string, fullName: string) {
    setBusyId(targetStudentId);
    setError(null);
    setMessage(null);
    try {
      await apiFetch('/connections/request', {
        method: 'POST',
        body: JSON.stringify({ targetStudentId }),
      });
      setMessage(`Connection request sent to ${fullName}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send connection request');
    } finally {
      setBusyId(null);
    }
  }

  async function respond(connectionId: string, decision: 'accepted' | 'rejected') {
    setBusyId(connectionId);
    setError(null);
    setMessage(null);
    try {
      await apiFetch(`/connections/${connectionId}/respond`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      setMessage(
        decision === 'accepted'
          ? 'Connection accepted! Added to My Connections.'
          : 'Connection request declined.',
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update connection request');
    } finally {
      setBusyId(null);
    }
  }

  async function confirmBlock() {
    if (!blockTarget) return;
    setError(null);
    setMessage(null);
    try {
      await apiFetch(`/connections/block/${blockTarget.userId}`, { method: 'POST' });
      setMessage(`${blockTarget.name} has been blocked and removed from discovery.`);
      setBlockTarget(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to block user');
    }
  }

  async function submitReport(e: FormEvent) {
    e.preventDefault();
    if (!reportTarget) return;
    setError(null);
    setMessage(null);
    const fullReason = reportDetails.trim()
      ? `${reportReason}: ${reportDetails.trim()}`
      : reportReason;
    try {
      await apiFetch('/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetUserId: reportTarget.userId,
          connectionId: reportTarget.connectionId,
          reason: fullReason,
        }),
      });
      setMessage('Report submitted to college admin moderation queue.');
      setReportTarget(null);
      setReportDetails('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to submit report');
    }
  }

  const incomingRequests = connections.filter(
    (c) => c.status === 'pending' && c.direction === 'incoming',
  );
  const sentRequests = connections.filter(
    (c) => c.status === 'pending' && c.direction === 'outgoing',
  );
  const myConnections = connections.filter((c) => c.status === 'accepted');
  const suggestedPeers = peers.filter(
    (p) => p.connectionState === 'none' || p.connectionState === 'rejected',
  );

  return (
    <ProtectedRoute allowedRoles={['student']}>
      <div className="space-y-6">
        <PageHeader
          badge="College Student Directory"
          title="Peers, Connections & Safety"
          subtitle="Discover fellow builders across branches and years, grow your peer network, manage incoming invites, or report/block safely."
          icon={<Users className="h-6 w-6 text-white" />}
          actions={
            <div className="flex gap-2 font-mono text-xs text-white">
              <span className="rounded-xl bg-white/15 px-3 py-1.5">
                {myConnections.length} Connected
              </span>
              {incomingRequests.length > 0 && (
                <span className="rounded-xl bg-status-coin px-3 py-1.5 font-bold text-white">
                  {incomingRequests.length} Incoming
                </span>
              )}
            </div>
          }
        />

        {error && <ErrorBanner message={error} onRetry={loadAll} />}
        {message && <SuccessBanner message={message} />}

        {/* Search & Filters */}
        <SectionCard>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadAll();
            }}
            className="grid gap-3 md:grid-cols-5"
          >
            <div className="relative md:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, USN, or headline..."
                className="w-full rounded-xl border border-border bg-canvas py-2 pl-9 pr-3 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>
            <input
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              placeholder="Branch (e.g. CSE, ISE)"
              className="rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
            />
            <select
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
            >
              <option value="">All Years</option>
              <option value="1">Year 1</option>
              <option value="2">Year 2</option>
              <option value="3">Year 3</option>
              <option value="4">Year 4</option>
            </select>
            <input
              value={skills}
              onChange={(e) => setSkills(e.target.value)}
              placeholder="Skill filter (e.g. React, Python)"
              className="rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </form>

          {/* Section Tabs */}
          <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-4">
            {(
              [
                { id: 'directory', label: `Suggested & Directory (${peers.length})`, icon: UserPlus },
                { id: 'incoming', label: `Incoming Requests (${incomingRequests.length})`, icon: Clock },
                { id: 'sent', label: `Sent Requests (${sentRequests.length})`, icon: Send },
                { id: 'connected', label: `My Connections (${myConnections.length})`, icon: UserCheck },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all ${
                    active
                      ? 'border-primary bg-primary text-white shadow-sm'
                      : 'border-border bg-subtle text-ink hover:border-primary/40'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </SectionCard>

        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : (
          <>
            {/* Suggested & Directory */}
            {activeTab === 'directory' && (
              <SectionCard>
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-ink">
                    Suggested Students ({suggestedPeers.length} open · {peers.length} total matching)
                  </h2>
                </div>
                {peers.length === 0 ? (
                  <div className="mt-4">
                    <EmptyState
                      icon={<Users className="h-6 w-6" />}
                      title="No Matching Students Found"
                      description="Try clearing your branch, year, or skill filter to browse more peers in your college."
                    />
                  </div>
                ) : (
                  <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {peers.map((p) => (
                      <div
                        key={p.studentId}
                        className="uniforge-card uniforge-card-interactive flex flex-col justify-between rounded-2xl p-4"
                      >
                        <div>
                          <div className="flex items-start gap-3">
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-primary-soft font-mono text-sm font-bold text-white">
                              {initialsOf(p.fullName)}
                            </div>
                            <div className="min-w-0 flex-1">
                              <Link
                                href={`/student/peers/${p.studentId}`}
                                className="truncate font-bold text-ink hover:text-primary hover:underline"
                              >
                                {p.fullName}
                              </Link>
                              <p className="font-mono text-[11px] text-muted">
                                {p.usn} · {p.branch} · Y{p.year}-{p.section}
                              </p>
                              {p.headline && (
                                <p className="mt-1 line-clamp-1 text-xs font-medium text-primary">
                                  {p.headline}
                                </p>
                              )}
                            </div>
                          </div>

                          {p.bio && (
                            <p className="mt-3 line-clamp-2 text-xs text-muted">{p.bio}</p>
                          )}

                          {p.skills.length > 0 && (
                            <div className="mt-3 flex flex-wrap gap-1.5">
                              {p.skills.slice(0, 4).map((skill) => (
                                <span
                                  key={skill}
                                  className="rounded-md bg-subtle px-2 py-0.5 text-[11px] font-medium text-ink"
                                >
                                  {skill}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                          {p.connectionState === 'accepted' ? (
                            <StatusBadge tone="approved">
                              <Check className="h-3 w-3" />
                              Connected
                            </StatusBadge>
                          ) : p.connectionState === 'pending_outgoing' ? (
                            <StatusBadge tone="pending">
                              <Clock className="h-3 w-3" />
                              Request Sent
                            </StatusBadge>
                          ) : p.connectionState === 'pending_incoming' && p.connectionId ? (
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                disabled={busyId === p.connectionId}
                                onClick={() => respond(p.connectionId!, 'accepted')}
                                className="rounded-lg bg-accent-emerald px-2.5 py-1 text-xs font-semibold text-white"
                              >
                                Accept
                              </button>
                              <button
                                type="button"
                                disabled={busyId === p.connectionId}
                                onClick={() => respond(p.connectionId!, 'rejected')}
                                className="rounded-lg border border-border px-2.5 py-1 text-xs font-semibold text-muted"
                              >
                                Decline
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={busyId === p.studentId}
                              onClick={() => sendRequest(p.studentId, p.fullName)}
                              className="inline-flex items-center gap-1 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-50"
                            >
                              <UserPlus className="h-3.5 w-3.5" />
                              {busyId === p.studentId ? 'Sending...' : 'Connect'}
                            </button>
                          )}

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setReportTarget({ userId: p.studentId, name: p.fullName })
                              }
                              title="Report user"
                              className="rounded-lg border border-border px-2 py-1 text-[11px] font-medium text-muted hover:border-status-medium hover:text-status-medium"
                            >
                              <Flag className="inline h-3 w-3" /> Report
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setBlockTarget({ userId: p.studentId, name: p.fullName })
                              }
                              title="Block user"
                              className="rounded-lg border border-border px-2 py-1 text-[11px] font-medium text-muted hover:border-status-rejected hover:text-status-rejected"
                            >
                              <Ban className="inline h-3 w-3" /> Block
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </SectionCard>
            )}

            {/* Incoming Requests */}
            {activeTab === 'incoming' && (
              <SectionCard>
                <h2 className="text-base font-bold text-ink">Incoming Connection Requests</h2>
                {incomingRequests.length === 0 ? (
                  <div className="mt-4">
                    <EmptyState
                      icon={<Clock className="h-6 w-6" />}
                      title="No Pending Incoming Requests"
                      description="When peers invite you to connect, they will appear here for you to accept or decline."
                    />
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    {incomingRequests.map((c) => (
                      <div
                        key={c.id}
                        className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-subtle p-4"
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-xs font-bold text-white">
                            {initialsOf(c.peer.fullName)}
                          </div>
                          <div>
                            <Link
                              href={`/student/peers/${c.peer.studentId}`}
                              className="font-bold text-ink hover:text-primary hover:underline"
                            >
                              {c.peer.fullName}
                            </Link>
                            <p className="font-mono text-xs text-muted">
                              {c.peer.usn} · {c.peer.branch} · Y{c.peer.year}-{c.peer.section}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={busyId === c.id}
                            onClick={() => respond(c.id, 'accepted')}
                            className="inline-flex items-center gap-1 rounded-xl bg-accent-emerald px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                          >
                            <Check className="h-3.5 w-3.5" /> Accept
                          </button>
                          <button
                            type="button"
                            disabled={busyId === c.id}
                            onClick={() => respond(c.id, 'rejected')}
                            className="inline-flex items-center gap-1 rounded-xl border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-ink hover:border-status-rejected"
                          >
                            <X className="h-3.5 w-3.5" /> Reject
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setReportTarget({
                                userId: c.peer.studentId,
                                name: c.peer.fullName,
                                connectionId: c.id,
                              })
                            }
                            className="rounded-xl border border-border px-2.5 py-1.5 text-xs text-muted hover:text-ink"
                          >
                            Report
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </SectionCard>
            )}

            {/* Sent Requests */}
            {activeTab === 'sent' && (
              <SectionCard>
                <h2 className="text-base font-bold text-ink">Sent Connection Requests</h2>
                {sentRequests.length === 0 ? (
                  <div className="mt-4">
                    <EmptyState
                      icon={<Send className="h-6 w-6" />}
                      title="No Outgoing Requests"
                      description="Explore the Suggested Students tab to send your first peer invite."
                    />
                  </div>
                ) : (
                  <div className="mt-4 grid gap-3 md:grid-cols-2">
                    {sentRequests.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between rounded-2xl border border-border bg-subtle p-4"
                      >
                        <div>
                          <Link
                            href={`/student/peers/${c.peer.studentId}`}
                            className="font-bold text-ink hover:text-primary hover:underline"
                          >
                            {c.peer.fullName}
                          </Link>
                          <p className="font-mono text-xs text-muted">
                            {c.peer.usn} · {c.peer.branch}
                          </p>
                        </div>
                        <StatusBadge tone="pending">Request Sent</StatusBadge>
                      </div>
                    ))}
                  </div>
                )}
              </SectionCard>
            )}

            {/* My Connections */}
            {activeTab === 'connected' && (
              <SectionCard>
                <h2 className="text-base font-bold text-ink">My Connections</h2>
                {myConnections.length === 0 ? (
                  <div className="mt-4">
                    <EmptyState
                      icon={<UserCheck className="h-6 w-6" />}
                      title="No Connections Yet"
                      description="Once you accept or someone accepts your invitation, they appear here in your peer network."
                    />
                  </div>
                ) : (
                  <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {myConnections.map((c) => (
                      <div
                        key={c.id}
                        className="uniforge-card uniforge-card-interactive flex flex-col justify-between rounded-2xl p-4"
                      >
                        <div className="flex items-start gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent-emerald/15 font-mono text-sm font-bold text-accent-emerald">
                            {initialsOf(c.peer.fullName)}
                          </div>
                          <div>
                            <Link
                              href={`/student/peers/${c.peer.studentId}`}
                              className="font-bold text-ink hover:text-primary hover:underline"
                            >
                              {c.peer.fullName}
                            </Link>
                            <p className="font-mono text-[11px] text-muted">
                              {c.peer.usn} · {c.peer.branch} · Y{c.peer.year}-{c.peer.section}
                            </p>
                            {c.peer.headline && (
                              <p className="mt-1 text-xs text-primary">{c.peer.headline}</p>
                            )}
                          </div>
                        </div>

                        <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
                          <StatusBadge tone="approved">Connected</StatusBadge>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setReportTarget({
                                  userId: c.peer.studentId,
                                  name: c.peer.fullName,
                                  connectionId: c.id,
                                })
                              }
                              className="rounded-lg border border-border px-2 py-1 text-[11px] text-muted hover:text-ink"
                            >
                              Report
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setBlockTarget({
                                  userId: c.peer.studentId,
                                  name: c.peer.fullName,
                                })
                              }
                              className="rounded-lg border border-border px-2 py-1 text-[11px] text-status-rejected hover:bg-status-rejected/10"
                            >
                              Block
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </SectionCard>
            )}
          </>
        )}

        {/* Report Modal */}
        {reportTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/70 p-4 backdrop-blur-sm">
            <form
              onSubmit={submitReport}
              className="w-full max-w-md space-y-4 rounded-2xl border border-border bg-card p-6 shadow-card-hover"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-ink">Report {reportTarget.name}</h3>
                <button
                  type="button"
                  onClick={() => setReportTarget(null)}
                  className="rounded-lg p-1 text-muted hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="text-xs text-muted">
                Reports are reviewed privately by college administrators. Select the primary reason:
              </p>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink"
              >
                {REPORT_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <textarea
                rows={3}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                maxLength={400}
                placeholder="Additional context (optional)..."
                className="w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReportTarget(null)}
                  className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-ink"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-status-rejected px-4 py-2 text-xs font-semibold text-white"
                >
                  Submit Report
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Block Confirmation Modal */}
        {blockTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/70 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md space-y-4 rounded-2xl border border-border bg-card p-6 shadow-card-hover">
              <h3 className="text-base font-bold text-ink">Block {blockTarget.name}?</h3>
              <p className="text-xs leading-relaxed text-muted">
                Blocking removes this student from your peer discovery, removes any active or pending connection between you two, and prevents further connection invites.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBlockTarget(null)}
                  className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-ink"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmBlock}
                  className="rounded-xl bg-status-rejected px-4 py-2 text-xs font-semibold text-white"
                >
                  Confirm Block
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}

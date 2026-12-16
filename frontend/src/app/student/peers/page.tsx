'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { ApiError, apiFetch } from '@/lib/api';

interface PeerSearchItem {
  studentId: string;
  fullName: string;
  usn: string;
  branch: string;
  year: number;
  section: string;
}

interface ConnectionItem {
  id: string;
  status: 'pending' | 'accepted' | 'rejected';
  direction: 'incoming' | 'outgoing';
  peer: { studentId: string; fullName: string; usn: string; branch: string };
}

export default function StudentPeersPage() {
  const [search, setSearch] = useState('');
  const [peers, setPeers] = useState<PeerSearchItem[]>([]);
  const [connections, setConnections] = useState<ConnectionItem[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const [pRes, cRes] = await Promise.all([
        apiFetch<PeerSearchItem[]>(`/peers${qs}`),
        apiFetch<ConnectionItem[]>('/connections'),
      ]);
      setPeers(pRes);
      setConnections(cRes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load peers');
    }
  }, [search]);

  useEffect(() => {
    void load();
  }, [load]);

  const onConnect = async (targetStudentId: string) => {
    setFeedback(null);
    setError(null);
    try {
      await apiFetch('/connections/request', {
        method: 'POST',
        body: JSON.stringify({ targetStudentId }),
      });
      setFeedback('Connection request sent.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Request failed');
    }
  };

  const onRespond = async (id: string, decision: 'accepted' | 'rejected') => {
    setFeedback(null);
    setError(null);
    try {
      await apiFetch(`/connections/${id}/respond`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      setFeedback(`Connection ${decision}.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to respond');
    }
  };

  const onBlock = async (targetId: string) => {
    setFeedback(null);
    setError(null);
    try {
      await apiFetch(`/connections/block/${targetId}`, { method: 'POST' });
      setFeedback('User blocked.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Block failed');
    }
  };

  const onReport = async (targetUserId: string) => {
    const reason = window.prompt('Enter reason for reporting this profile/connection:');
    if (!reason || reason.trim().length < 5) return;
    try {
      await apiFetch('/reports', {
        method: 'POST',
        body: JSON.stringify({ targetUserId, reason }),
      });
      setFeedback('Report submitted to Admin.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Report failed');
    }
  };

  return (
    <ProtectedRoute allowedRoles={['student']}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Search & Connect</h1>
          <p className="mt-1 text-sm text-muted">
            Find peers in your college, view profiles, and manage connections.
          </p>
        </div>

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

        <section className="rounded-xl border border-border bg-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-ink">College Directory</h2>
            <input
              type="search"
              placeholder="Search by name or USN..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-64 rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
            />
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {peers.map((p) => (
              <div
                key={p.studentId}
                className="flex items-center justify-between rounded-lg border border-border bg-canvas p-4"
              >
                <div>
                  <Link
                    href={`/student/peers/${p.studentId}`}
                    className="font-medium text-ink hover:text-primary"
                  >
                    {p.fullName}
                  </Link>
                  <p className="font-mono text-xs text-muted">
                    {p.usn} · {p.branch} Y{p.year}-{p.section}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void onConnect(p.studentId)}
                    className="rounded bg-primary px-2.5 py-1 text-xs text-card"
                  >
                    Connect
                  </button>
                  <button
                    type="button"
                    onClick={() => void onReport(p.studentId)}
                    className="rounded border border-border bg-card px-2 py-1 text-xs text-muted"
                  >
                    Report
                  </button>
                  <button
                    type="button"
                    onClick={() => void onBlock(p.studentId)}
                    className="rounded border border-status-rejected bg-card px-2 py-1 text-xs text-status-rejected"
                  >
                    Block
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-6">
          <h2 className="text-lg font-semibold text-ink">My Connections & Requests</h2>
          {connections.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No connections yet.</p>
          ) : (
            <div className="mt-4 space-y-2">
              {connections.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-canvas px-4 py-3 text-sm"
                >
                  <span>
                    {c.peer.fullName} ({c.peer.usn} · {c.peer.branch}) —{' '}
                    <span className="font-mono text-xs text-muted">
                      {c.status} ({c.direction})
                    </span>
                  </span>
                  {c.status === 'pending' && c.direction === 'incoming' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void onRespond(c.id, 'accepted')}
                        className="rounded bg-status-approved px-2.5 py-1 text-xs text-card"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => void onRespond(c.id, 'rejected')}
                        className="rounded bg-status-rejected px-2.5 py-1 text-xs text-card"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </ProtectedRoute>
  );
}

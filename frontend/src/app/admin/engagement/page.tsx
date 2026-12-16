'use client';

import { useCallback, useEffect, useState } from 'react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { ApiError, apiFetch } from '@/lib/api';

interface ReportItem {
  id: string;
  reason: string;
  status: string;
  reporter_email: string;
  target_email: string;
}

interface AlumniPost {
  id: string;
  title: string;
  speaker_name: string;
  company_or_role: string | null;
  summary: string;
}

interface AdminOverview {
  totals: {
    students: number;
    faculty: number;
    admins: number;
    blocked: number;
    pendingCertificates: number;
    approvedCertificates: number;
  };
  topPerformers: Array<{
    studentId: string;
    fullName: string;
    usn: string;
    branch: string;
    points: number;
  }>;
}

export default function AdminEngagementPage() {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [alumni, setAlumni] = useState<AlumniPost[]>([]);
  const [academicYear, setAcademicYear] = useState('2026-27');
  const [cutoffDate, setCutoffDate] = useState('2027-04-30');
  const [contestTitle, setContestTitle] = useState('');
  const [contestSlug, setContestSlug] = useState('two-sum');
  const [alumniTitle, setAlumniTitle] = useState('');
  const [alumniSpeaker, setAlumniSpeaker] = useState('');
  const [alumniSummary, setAlumniSummary] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [ovRes, rRes, aRes] = await Promise.all([
        apiFetch<AdminOverview>('/analytics/admin-overview'),
        apiFetch<ReportItem[]>('/admin/reports'),
        apiFetch<AlumniPost[]>('/alumni'),
      ]);
      setOverview(ovRes);
      setReports(rRes);
      setAlumni(aRes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load admin engagement tools');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onCreateContest = async () => {
    setFeedback(null);
    setError(null);
    const now = new Date();
    const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    try {
      await apiFetch('/contests', {
        method: 'POST',
        body: JSON.stringify({
          title: contestTitle,
          startsAt: now.toISOString(),
          endsAt: nextWeek.toISOString(),
          problems: [
            {
              title: contestSlug,
              slug: contestSlug,
              link: `https://leetcode.com/problems/${contestSlug}/`,
              difficulty: 'medium',
            },
          ],
        }),
      });
      setContestTitle('');
      setFeedback('Weekly contest created.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create contest');
    }
  };

  const onFinalize = async (listType: 'achievers_meet' | 'best_outgoing') => {
    setFeedback(null);
    setError(null);
    try {
      await apiFetch('/achievers/finalize', {
        method: 'POST',
        body: JSON.stringify({ academicYear, listType, cutoffDate }),
      });
      setFeedback(`Finalized and locked ${listType} for ${academicYear}.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Finalization failed');
    }
  };

  const onResolveReport = async (id: string, status: 'resolved' | 'dismissed') => {
    await apiFetch(`/admin/reports/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    setFeedback(`Report marked ${status}.`);
    await load();
  };

  const onPostAlumni = async () => {
    setFeedback(null);
    setError(null);
    try {
      await apiFetch('/alumni', {
        method: 'POST',
        body: JSON.stringify({
          title: alumniTitle,
          speakerName: alumniSpeaker,
          summary: alumniSummary,
        }),
      });
      setAlumniTitle('');
      setAlumniSpeaker('');
      setAlumniSummary('');
      setFeedback('Alumni talk posted.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to post alumni talk');
    }
  };

  return (
    <ProtectedRoute allowedRoles={['admin']}>
      <div className="space-y-8">
        <h1 className="text-2xl font-semibold text-ink">
          Admin — Overview, Contests, Achievers Lock, Reports & Alumni
        </h1>

        {overview && (
          <section className="rounded-xl border border-border bg-card p-6 space-y-4">
            <h2 className="text-lg font-semibold text-ink">Platform Overview</h2>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6 text-xs">
              <div className="rounded border border-border bg-canvas p-3">
                <p className="text-muted">Active Students</p>
                <p className="mt-1 font-mono text-lg font-semibold text-ink">
                  {overview.totals.students}
                </p>
              </div>
              <div className="rounded border border-border bg-canvas p-3">
                <p className="text-muted">Faculty</p>
                <p className="mt-1 font-mono text-lg font-semibold text-ink">
                  {overview.totals.faculty}
                </p>
              </div>
              <div className="rounded border border-border bg-canvas p-3">
                <p className="text-muted">Blocked</p>
                <p className="mt-1 font-mono text-lg font-semibold text-status-rejected">
                  {overview.totals.blocked}
                </p>
              </div>
              <div className="rounded border border-border bg-canvas p-3">
                <p className="text-muted">Pending Certs</p>
                <p className="mt-1 font-mono text-lg font-semibold text-status-streak">
                  {overview.totals.pendingCertificates}
                </p>
              </div>
              <div className="rounded border border-border bg-canvas p-3">
                <p className="text-muted">Approved Certs</p>
                <p className="mt-1 font-mono text-lg font-semibold text-status-approved">
                  {overview.totals.approvedCertificates}
                </p>
              </div>
              <div className="rounded border border-border bg-canvas p-3">
                <p className="text-muted">Admins</p>
                <p className="mt-1 font-mono text-lg font-semibold text-ink">
                  {overview.totals.admins}
                </p>
              </div>
            </div>
            {overview.topPerformers.length > 0 && (
              <div className="text-xs text-muted">
                Top Performers:{' '}
                {overview.topPerformers
                  .map((p) => `${p.fullName} (${p.branch}, ${p.points} pts)`)
                  .join(' · ')}
              </div>
            )}
          </section>
        )}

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

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-border bg-card p-6 space-y-3">
            <h2 className="text-lg font-semibold text-ink">Create Weekly Contest</h2>
            <input
              value={contestTitle}
              onChange={(e) => setContestTitle(e.target.value)}
              placeholder="Contest title (e.g. Week 12 DSA)"
              className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
            />
            <input
              value={contestSlug}
              onChange={(e) => setContestSlug(e.target.value)}
              placeholder="LeetCode problem slug (e.g. two-sum)"
              className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
            />
            <button
              type="button"
              onClick={() => void onCreateContest()}
              className="rounded-lg bg-primary px-4 py-2 text-xs font-medium text-card"
            >
              Create Contest
            </button>
          </section>

          <section className="rounded-xl border border-border bg-card p-6 space-y-3">
            <h2 className="text-lg font-semibold text-ink">Finalize & Lock Official Lists</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                placeholder="2026-27"
                className="rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
              />
              <input
                type="date"
                value={cutoffDate}
                onChange={(e) => setCutoffDate(e.target.value)}
                className="rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void onFinalize('achievers_meet')}
                className="rounded-lg bg-primary px-3 py-2 text-xs font-medium text-card"
              >
                Finalize & Lock Achievers Meet
              </button>
              <button
                type="button"
                onClick={() => void onFinalize('best_outgoing')}
                className="rounded-lg border border-primary bg-primary-tint px-3 py-2 text-xs font-medium text-primary"
              >
                Finalize & Lock Best Outgoing
              </button>
            </div>
          </section>
        </div>

        <section className="rounded-xl border border-border bg-card p-6">
          <h2 className="text-lg font-semibold text-ink">Profile & Connection Reports</h2>
          {reports.length === 0 ? (
            <p className="mt-2 text-sm text-muted">No reports submitted.</p>
          ) : (
            <div className="mt-3 space-y-2 text-xs">
              {reports.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-border bg-canvas px-3 py-2"
                >
                  <span>
                    {r.reporter_email} reported {r.target_email}: {r.reason} [{r.status}]
                  </span>
                  {r.status === 'open' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void onResolveReport(r.id, 'resolved')}
                        className="rounded bg-status-approved px-2 py-1 text-card"
                      >
                        Resolve
                      </button>
                      <button
                        type="button"
                        onClick={() => void onResolveReport(r.id, 'dismissed')}
                        className="rounded border border-border bg-card px-2 py-1 text-ink"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-border bg-card p-6 space-y-3">
          <h2 className="text-lg font-semibold text-ink">Alumni Talks ({alumni.length})</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              value={alumniTitle}
              onChange={(e) => setAlumniTitle(e.target.value)}
              placeholder="Talk title"
              className="rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
            />
            <input
              value={alumniSpeaker}
              onChange={(e) => setAlumniSpeaker(e.target.value)}
              placeholder="Speaker name"
              className="rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
            />
          </div>
          <textarea
            rows={2}
            value={alumniSummary}
            onChange={(e) => setAlumniSummary(e.target.value)}
            placeholder="Talk summary..."
            className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
          />
          <button
            type="button"
            onClick={() => void onPostAlumni()}
            className="rounded-lg bg-primary px-4 py-2 text-xs font-medium text-card"
          >
            Post Alumni Talk
          </button>
        </section>
      </div>
    </ProtectedRoute>
  );
}

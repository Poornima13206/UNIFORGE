'use client';

import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { ApiError, apiFetch } from '@/lib/api';

interface FacultyDashboardData {
  faculty: {
    userId: string;
    fullName: string;
    designation: string;
    hodFlag: boolean;
    departmentCode: string;
    departmentName: string;
  };
  pendingReviewCount: number;
  proctees: Array<{
    userId: string;
    usn: string;
    fullName: string;
    branch: string;
    year: number;
    currentSemester: number;
    section: string;
    currentStreak: number;
    lastActiveDate: string | null;
    points: number;
    pendingCertificates: number;
    approvedCertificates: number;
  }>;
  alerts: Array<{ id: string; title: string; body: string; created_at: string }>;
}

interface CertQueueItem {
  id: string;
  studentName: string;
  studentUsn: string;
  title: string;
  submissionType: 'certificate' | 'leetcode_screenshot';
  category: string;
  level: string;
  result: string;
  academicYear: string;
  status: string;
  reviewerName: string;
}

export default function FacultyPortalPage() {
  const [dashboard, setDashboard] = useState<FacultyDashboardData | null>(null);
  const [queue, setQueue] = useState<CertQueueItem[]>([]);
  const [procteeCerts, setProcteeCerts] = useState<CertQueueItem[]>([]);
  const [comments, setComments] = useState<Record<string, string>>({});
  const [manualCounts, setManualCounts] = useState<
    Record<string, { easy: string; medium: string; hard: string }>
  >({});
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const notifyForm = useForm<{ title: string; body: string }>();
  const annForm = useForm<{
    title: string;
    body: string;
    type: 'update' | 'event';
    eventDate: string;
    targetType: 'everyone' | 'semester' | 'proctee_group';
    targetValue: string;
  }>({
    defaultValues: { type: 'update', targetType: 'proctee_group' },
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dash, q, pc] = await Promise.all([
        apiFetch<FacultyDashboardData>('/faculty/dashboard'),
        apiFetch<CertQueueItem[]>('/certificates/queue'),
        apiFetch<CertQueueItem[]>('/certificates/proctees'),
      ]);
      setDashboard(dash);
      setQueue(q);
      setProcteeCerts(pc);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load faculty portal');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const onReview = async (item: CertQueueItem, decision: 'approved' | 'rejected') => {
    setFeedback(null);
    setError(null);
    const counts = manualCounts[item.id] ?? { easy: '0', medium: '0', hard: '0' };
    try {
      await apiFetch(`/certificates/${item.id}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          comment: comments[item.id] ?? '',
          ...(item.submissionType === 'leetcode_screenshot' && decision === 'approved'
            ? {
                manualEasy: Number(counts.easy || 0),
                manualMedium: Number(counts.medium || 0),
                manualHard: Number(counts.hard || 0),
              }
            : {}),
        }),
      });
      setFeedback(`Marked "${item.title}" as ${decision}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Review failed');
    }
  };

  const onNotifyProctees = async (values: { title: string; body: string }) => {
    setFeedback(null);
    setError(null);
    try {
      const res = await apiFetch<{ sent: number }>('/faculty/proctees/notify', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      notifyForm.reset();
      setFeedback(`Sent notification to ${res.sent} proctee(s).`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to notify proctees');
    }
  };

  const onPostAnnouncement = async (values: {
    title: string;
    body: string;
    type: 'update' | 'event';
    eventDate: string;
    targetType: 'everyone' | 'semester' | 'proctee_group';
    targetValue: string;
  }) => {
    setFeedback(null);
    setError(null);
    try {
      await apiFetch('/announcements', {
        method: 'POST',
        body: JSON.stringify({
          ...values,
          eventDate: values.type === 'event' ? values.eventDate : null,
          targetValue: values.targetType === 'semester' ? values.targetValue : null,
        }),
      });
      annForm.reset({ type: 'update', targetType: 'proctee_group', title: '', body: '' });
      setFeedback('Announcement published.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to publish announcement');
    }
  };

  const onViewFile = async (id: string) => {
    try {
      const res = await apiFetch<{ url: string }>(`/certificates/${id}/download-url`);
      const apiOrigin = (
        process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api/v1'
      ).replace(/\/api\/v1$/, '');
      window.open(`${apiOrigin}${res.url}`, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to open file');
    }
  };

  return (
    <ProtectedRoute allowedRoles={['faculty']}>
      <div className="space-y-8">
        {loading && (
          <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted">
            Loading Faculty Portal...
          </div>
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

        {!loading && dashboard && (
          <>
            <section className="rounded-xl border border-border bg-card p-6">
              <p className="font-mono text-xs text-muted">
                {dashboard.faculty.departmentCode} · {dashboard.faculty.designation}
                {dashboard.faculty.hodFlag ? ' · HOD' : ''}
              </p>
              <h1 className="mt-1 text-2xl font-semibold text-ink">
                {dashboard.faculty.fullName}
              </h1>
              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <div className="rounded-lg border border-border bg-canvas p-4">
                  <p className="text-xs text-muted">Assigned Proctees</p>
                  <p className="mt-1 font-mono text-2xl font-semibold text-ink">
                    {dashboard.proctees.length}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-canvas p-4">
                  <p className="text-xs text-muted">Pending Reviews Assigned to You</p>
                  <p className="mt-1 font-mono text-2xl font-semibold text-primary">
                    {dashboard.pendingReviewCount}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-canvas p-4">
                  <p className="text-xs text-muted">Inactivity Alerts (3+ Weeks)</p>
                  <p className="mt-1 font-mono text-2xl font-semibold text-status-streak">
                    {dashboard.alerts.length}
                  </p>
                </div>
              </div>
            </section>

            <section className="rounded-xl border border-border bg-card p-6">
              <h2 className="text-lg font-semibold text-ink">Pending Certificate Review Queue</h2>
              {queue.length === 0 ? (
                <p className="mt-3 text-sm text-muted">No pending certificates assigned to you.</p>
              ) : (
                <div className="mt-4 space-y-4">
                  {queue.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-lg border border-border bg-canvas p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-medium text-ink">
                            {item.title}{' '}
                            <span className="font-mono text-xs text-primary">
                              ({item.submissionType})
                            </span>
                          </p>
                          <p className="font-mono text-xs text-muted">
                            {item.studentName} ({item.studentUsn}) · {item.category} · {item.level}{' '}
                            · {item.result}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void onViewFile(item.id)}
                          className="rounded border border-border bg-card px-3 py-1 text-xs text-ink"
                        >
                          Open File
                        </button>
                      </div>

                      {item.submissionType === 'leetcode_screenshot' && (
                        <div className="grid gap-2 sm:grid-cols-3">
                          <input
                            type="number"
                            placeholder="Easy count"
                            onChange={(e) =>
                              setManualCounts((prev) => ({
                                ...prev,
                                [item.id]: {
                                  ...(prev[item.id] ?? { easy: '0', medium: '0', hard: '0' }),
                                  easy: e.target.value,
                                },
                              }))
                            }
                            className="rounded border border-border bg-card px-2 py-1 text-xs text-ink"
                          />
                          <input
                            type="number"
                            placeholder="Medium count"
                            onChange={(e) =>
                              setManualCounts((prev) => ({
                                ...prev,
                                [item.id]: {
                                  ...(prev[item.id] ?? { easy: '0', medium: '0', hard: '0' }),
                                  medium: e.target.value,
                                },
                              }))
                            }
                            className="rounded border border-border bg-card px-2 py-1 text-xs text-ink"
                          />
                          <input
                            type="number"
                            placeholder="Hard count"
                            onChange={(e) =>
                              setManualCounts((prev) => ({
                                ...prev,
                                [item.id]: {
                                  ...(prev[item.id] ?? { easy: '0', medium: '0', hard: '0' }),
                                  hard: e.target.value,
                                },
                              }))
                            }
                            className="rounded border border-border bg-card px-2 py-1 text-xs text-ink"
                          />
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          placeholder="Reviewer comment (required on reject)"
                          value={comments[item.id] ?? ''}
                          onChange={(e) =>
                            setComments((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          className="min-w-[240px] flex-1 rounded-lg border border-border bg-card px-3 py-1.5 text-xs text-ink"
                        />
                        <button
                          type="button"
                          onClick={() => void onReview(item, 'approved')}
                          className="rounded-lg bg-status-approved px-3 py-1.5 text-xs font-medium text-card"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => void onReview(item, 'rejected')}
                          className="rounded-lg bg-status-rejected px-3 py-1.5 text-xs font-medium text-card"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-xl border border-border bg-card p-6">
              <h2 className="text-lg font-semibold text-ink">My Proctees</h2>
              {dashboard.proctees.length === 0 ? (
                <p className="mt-3 text-sm text-muted">
                  No proctees assigned to you yet. Ask an Admin to assign students to your group.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-border text-xs text-muted">
                        <th className="py-2 pr-4">Student</th>
                        <th className="py-2 pr-4">Branch / Sem</th>
                        <th className="py-2 pr-4">Streak</th>
                        <th className="py-2 pr-4">Last Active</th>
                        <th className="py-2 pr-4">Points</th>
                        <th className="py-2 text-right">Certs (Pending / Approved)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {dashboard.proctees.map((p) => (
                        <tr key={p.userId}>
                          <td className="py-2 pr-4">
                            <p className="font-medium text-ink">{p.fullName}</p>
                            <p className="font-mono text-xs text-muted">{p.usn}</p>
                          </td>
                          <td className="py-2 pr-4 font-mono text-xs text-muted">
                            {p.branch} · S{p.currentSemester}-{p.section}
                          </td>
                          <td className="py-2 pr-4 font-mono text-xs text-status-streak">
                            {p.currentStreak}d
                          </td>
                          <td className="py-2 pr-4 font-mono text-xs text-muted">
                            {p.lastActiveDate ?? 'Never'}
                          </td>
                          <td className="py-2 pr-4 font-mono text-xs text-ink">{p.points}</td>
                          <td className="py-2 text-right font-mono text-xs text-ink">
                            {p.pendingCertificates} / {p.approvedCertificates}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="rounded-xl border border-border bg-card p-6">
              <h2 className="text-lg font-semibold text-ink">
                Proctee Certificates (Read-Only Proctor Overview)
              </h2>
              {procteeCerts.length === 0 ? (
                <p className="mt-3 text-sm text-muted">No certificates from your proctees yet.</p>
              ) : (
                <div className="mt-4 space-y-2 text-sm">
                  {procteeCerts.map((c) => (
                    <div
                      key={c.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-canvas px-4 py-2"
                    >
                      <span className="text-ink">
                        {c.studentName} — <span className="font-medium">{c.title}</span> (Reviewer:{' '}
                        {c.reviewerName})
                      </span>
                      <span className="font-mono text-xs text-muted">{c.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-xl border border-border bg-card p-6">
                <h2 className="text-lg font-semibold text-ink">Notify Proctee Group</h2>
                <form
                  onSubmit={notifyForm.handleSubmit(onNotifyProctees)}
                  className="mt-4 space-y-3"
                >
                  <input
                    placeholder="Notification title"
                    className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                    {...notifyForm.register('title', { required: true })}
                  />
                  <textarea
                    rows={3}
                    placeholder="Message to your proctees..."
                    className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                    {...notifyForm.register('body', { required: true })}
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-primary px-4 py-2 text-xs font-medium text-card hover:bg-primary-hover"
                  >
                    Send to Proctees
                  </button>
                </form>
              </section>

              <section className="rounded-xl border border-border bg-card p-6">
                <h2 className="text-lg font-semibold text-ink">Post Announcement / Event</h2>
                <form
                  onSubmit={annForm.handleSubmit(onPostAnnouncement)}
                  className="mt-4 space-y-3"
                >
                  <input
                    placeholder="Announcement title"
                    className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                    {...annForm.register('title', { required: true })}
                  />
                  <textarea
                    rows={2}
                    placeholder="Details..."
                    className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                    {...annForm.register('body', { required: true })}
                  />
                  <div className="grid gap-3 sm:grid-cols-3">
                    <select
                      className="rounded-lg border border-border bg-canvas px-2 py-2 text-xs text-ink"
                      {...annForm.register('type')}
                    >
                      <option value="update">Update</option>
                      <option value="event">Event</option>
                    </select>
                    <input
                      type="date"
                      className="rounded-lg border border-border bg-canvas px-2 py-2 text-xs text-ink"
                      {...annForm.register('eventDate')}
                    />
                    <select
                      className="rounded-lg border border-border bg-canvas px-2 py-2 text-xs text-ink"
                      {...annForm.register('targetType')}
                    >
                      <option value="proctee_group">My Proctees</option>
                      <option value="semester">Semester</option>
                      <option value="everyone">Everyone</option>
                    </select>
                  </div>
                  <input
                    placeholder="Semester number (1-8, if targeting semester)"
                    className="w-full rounded-lg border border-border bg-canvas px-3 py-2 text-xs text-ink"
                    {...annForm.register('targetValue')}
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-primary px-4 py-2 text-xs font-medium text-card hover:bg-primary-hover"
                  >
                    Publish Post
                  </button>
                </form>
              </section>
            </div>
          </>
        )}
      </div>
    </ProtectedRoute>
  );
}

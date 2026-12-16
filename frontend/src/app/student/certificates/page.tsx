'use client';

import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { ApiError, apiFetch } from '@/lib/api';

interface ReviewerOption {
  userId: string;
  fullName: string;
  designation: string;
  departmentCode: string;
}

interface CertificateItem {
  id: string;
  title: string;
  submissionType: 'certificate' | 'leetcode_screenshot';
  category: string;
  level: string;
  result: string;
  issueDate: string;
  academicYear: string;
  reviewerName: string;
  status: 'pending' | 'approved' | 'rejected' | 'withdrawn';
  reviewerComment: string | null;
  uploadedAt: string;
}

interface UploadFormValues {
  title: string;
  submissionType: 'certificate' | 'leetcode_screenshot';
  category: 'technical' | 'sports' | 'cultural' | 'research' | 'internship';
  level: 'college' | 'state' | 'national' | 'international';
  result: 'participation' | 'winner' | 'runner-up';
  issueDate: string;
  reviewerId: string;
}

export default function StudentCertificatesPage() {
  const [certs, setCerts] = useState<CertificateItem[]>([]);
  const [reviewers, setReviewers] = useState<ReviewerOption[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<UploadFormValues>({
    defaultValues: {
      submissionType: 'certificate',
      category: 'technical',
      level: 'college',
      result: 'participation',
      issueDate: new Date().toISOString().slice(0, 10),
    },
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const [certRes, revRes] = await Promise.all([
        apiFetch<CertificateItem[]>(`/certificates/me${qs}`),
        apiFetch<{ defaultProctorId: string | null; faculty: ReviewerOption[] }>(
          '/certificates/reviewers',
        ),
      ]);
      setCerts(certRes);
      setReviewers(revRes.faculty);
      if (revRes.defaultProctorId && !form.getValues('reviewerId')) {
        form.setValue('reviewerId', revRes.defaultProctorId);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load certificates');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, form]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const onUpload = async (values: UploadFormValues) => {
    setMessage(null);
    setError(null);
    if (!file) {
      setError('Please select a PDF, PNG, or JPG file');
      return;
    }

    const fd = new FormData();
    fd.append('title', values.title);
    fd.append('submissionType', values.submissionType);
    fd.append('category', values.category);
    fd.append('level', values.level);
    fd.append('result', values.result);
    fd.append('issueDate', values.issueDate);
    if (values.reviewerId) fd.append('reviewerId', values.reviewerId);
    fd.append('file', file);

    try {
      await apiFetch('/certificates', { method: 'POST', body: fd });
      setMessage('Submitted for faculty review.');
      form.reset({
        title: '',
        submissionType: 'certificate',
        category: 'technical',
        level: 'college',
        result: 'participation',
        issueDate: new Date().toISOString().slice(0, 10),
        reviewerId: values.reviewerId,
      });
      setFile(null);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Upload failed');
    }
  };

  const onWithdraw = async (id: string) => {
    setMessage(null);
    setError(null);
    try {
      await apiFetch(`/certificates/${id}/withdraw`, { method: 'POST' });
      setMessage('Certificate withdrawn.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to withdraw');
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
      setError(err instanceof ApiError ? err.message : 'Unable to generate file link');
    }
  };

  return (
    <ProtectedRoute allowedRoles={['student']}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Certificate Vault</h1>
          <p className="mt-1 text-sm text-muted">
            Upload tagged achievements or a manual LeetCode screenshot for faculty verification.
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

        <section className="rounded-xl border border-border bg-card p-6">
          <h2 className="text-lg font-semibold text-ink">Submit Certificate / Proof</h2>
          <form onSubmit={form.handleSubmit(onUpload)} className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="cert-title" className="block text-xs font-medium text-muted">
                Title
              </label>
              <input
                id="cert-title"
                placeholder="e.g. Smart India Hackathon Finalist"
                className="mt-1 w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                {...form.register('title', { required: 'Title is required' })}
              />
            </div>

            <div>
              <label htmlFor="cert-type" className="block text-xs font-medium text-muted">
                Submission Type
              </label>
              <select
                id="cert-type"
                className="mt-1 w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                {...form.register('submissionType')}
              >
                <option value="certificate">Achievement Certificate</option>
                <option value="leetcode_screenshot">LeetCode Manual Screenshot</option>
              </select>
            </div>

            <div>
              <label htmlFor="cert-reviewer" className="block text-xs font-medium text-muted">
                Reviewer (defaults to your Proctor)
              </label>
              <select
                id="cert-reviewer"
                className="mt-1 w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                {...form.register('reviewerId', { required: 'Reviewer is required' })}
              >
                {reviewers.map((r) => (
                  <option key={r.userId} value={r.userId}>
                    {r.fullName} ({r.departmentCode})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="cert-category" className="block text-xs font-medium text-muted">
                Category
              </label>
              <select
                id="cert-category"
                className="mt-1 w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                {...form.register('category')}
              >
                <option value="technical">Technical</option>
                <option value="sports">Sports</option>
                <option value="cultural">Cultural</option>
                <option value="research">Research</option>
                <option value="internship">Internship</option>
              </select>
            </div>

            <div>
              <label htmlFor="cert-level" className="block text-xs font-medium text-muted">
                Level
              </label>
              <select
                id="cert-level"
                className="mt-1 w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                {...form.register('level')}
              >
                <option value="college">College</option>
                <option value="state">State</option>
                <option value="national">National</option>
                <option value="international">International</option>
              </select>
            </div>

            <div>
              <label htmlFor="cert-result" className="block text-xs font-medium text-muted">
                Result
              </label>
              <select
                id="cert-result"
                className="mt-1 w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                {...form.register('result')}
              >
                <option value="participation">Participation</option>
                <option value="winner">Winner</option>
                <option value="runner-up">Runner-up</option>
              </select>
            </div>

            <div>
              <label htmlFor="cert-date" className="block text-xs font-medium text-muted">
                Issue Date
              </label>
              <input
                id="cert-date"
                type="date"
                className="mt-1 w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                {...form.register('issueDate', { required: true })}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="cert-file" className="block text-xs font-medium text-muted">
                File (PDF, PNG, or JPG · max 5 MB)
              </label>
              <input
                id="cert-file"
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="mt-1 block w-full text-sm text-muted"
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-card hover:bg-primary-hover"
              >
                Submit for Approval
              </button>
            </div>
          </form>
        </section>

        <section className="rounded-xl border border-border bg-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-ink">My Submissions</h2>
            <select
              aria-label="Filter submissions by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-border bg-canvas px-3 py-1.5 text-sm text-ink"
            >
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="withdrawn">Withdrawn</option>
            </select>
          </div>

          {loading ? (
            <p className="mt-4 text-sm text-muted">Loading submissions...</p>
          ) : certs.length === 0 ? (
            <p className="mt-4 text-sm text-muted">No certificates submitted yet.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {certs.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-canvas p-4"
                >
                  <div>
                    <p className="font-medium text-ink">{c.title}</p>
                    <p className="mt-1 font-mono text-xs text-muted">
                      {c.category} · {c.level} · {c.result} · AY {c.academicYear} · Reviewer:{' '}
                      {c.reviewerName}
                    </p>
                    {c.reviewerComment && (
                      <p className="mt-1 text-xs text-ink">Comment: {c.reviewerComment}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={
                        c.status === 'approved'
                          ? 'rounded-full bg-card px-2.5 py-0.5 font-mono text-xs text-status-approved'
                          : c.status === 'rejected'
                            ? 'rounded-full bg-card px-2.5 py-0.5 font-mono text-xs text-status-rejected'
                            : 'rounded-full bg-card px-2.5 py-0.5 font-mono text-xs text-muted'
                      }
                    >
                      {c.status}
                    </span>
                    <button
                      type="button"
                      onClick={() => void onViewFile(c.id)}
                      className="rounded border border-border bg-card px-2.5 py-1 text-xs text-ink hover:border-primary"
                    >
                      View File
                    </button>
                    {c.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => void onWithdraw(c.id)}
                        className="rounded border border-status-rejected bg-card px-2.5 py-1 text-xs text-status-rejected"
                      >
                        Withdraw
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </ProtectedRoute>
  );
}

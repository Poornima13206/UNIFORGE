'use client';

import {
  Award,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileCheck2,
  Plus,
  Trash2,
  Undo2,
  Upload,
  UserCheck,
  XCircle,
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
import { API_BASE_URL, ApiError, apiFetch } from '@/lib/api';

interface Reviewer {
  userId: string;
  fullName: string;
  designation: string;
  departmentCode: string;
}

interface Certificate {
  id: string;
  title: string;
  issuingOrganization: string;
  submissionType: 'certificate' | 'leetcode_screenshot';
  category: string;
  level: string;
  result: string;
  issueDate: string;
  academicYear: string;
  reviewerName: string;
  status: 'pending' | 'approved' | 'rejected' | 'withdrawn';
  reviewerComment: string | null;
  fileMime: string;
  uploadedAt: string;
}

export default function StudentCertificatesPage() {
  const [certs, setCerts] = useState<Certificate[]>([]);
  const [reviewers, setReviewers] = useState<Reviewer[]>([]);
  const [reviewerId, setReviewerId] = useState('');
  const [title, setTitle] = useState('');
  const [issuingOrganization, setIssuingOrganization] = useState('');
  const [submissionType, setSubmissionType] = useState<'certificate' | 'leetcode_screenshot'>(
    'certificate',
  );
  const [category, setCategory] = useState('technical');
  const [level, setLevel] = useState('college');
  const [result, setResult] = useState('participation');
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [file, setFile] = useState<File | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [revRes, certRes] = await Promise.all([
        apiFetch<{ defaultProctorId: string | null; faculty: Reviewer[] }>(
          '/certificates/reviewers',
        ),
        apiFetch<Certificate[]>('/certificates/me'),
      ]);
      setReviewers(revRes.faculty);
      setReviewerId((prev) => prev || revRes.defaultProctorId || revRes.faculty[0]?.userId || '');
      setCerts(certRes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load certificates');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!file) {
      setError('Please attach a PDF, JPG, or PNG file.');
      return;
    }

    setUploading(true);
    setError(null);
    setMessage(null);

    const formData = new FormData();
    formData.append('title', title);
    if (issuingOrganization.trim()) {
      formData.append('issuingOrganization', issuingOrganization.trim());
    }
    formData.append('submissionType', submissionType);
    formData.append('category', category);
    formData.append('level', level);
    formData.append('result', result);
    formData.append('issueDate', issueDate);
    if (reviewerId) formData.append('reviewerId', reviewerId);
    formData.append('file', file);

    try {
      await apiFetch('/certificates', {
        method: 'POST',
        body: formData,
      });
      setTitle('');
      setIssuingOrganization('');
      setFile(null);
      setShowUploadForm(false);
      setMessage('Certificate uploaded and routed to your chosen faculty reviewer.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  async function withdraw(id: string) {
    setError(null);
    setMessage(null);
    try {
      await apiFetch(`/certificates/${id}/withdraw`, { method: 'POST' });
      setMessage('Certificate withdrawn.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to withdraw certificate');
    }
  }

  async function removeCertificate(id: string) {
    setError(null);
    setMessage(null);
    try {
      await apiFetch(`/certificates/${id}`, { method: 'DELETE' });
      setMessage('Certificate deleted.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to delete certificate');
    }
  }

  async function openCertificateFile(id: string, mode: 'view' | 'download', titleText: string) {
    setError(null);
    try {
      const res = await apiFetch<{ url: string }>(`/certificates/${id}/download-url`);
      const apiOrigin = API_BASE_URL.replace(/\/api\/v1$/, '');
      const fullUrl = `${apiOrigin}${res.url}`;
      if (mode === 'view') {
        window.open(fullUrl, '_blank', 'noopener,noreferrer');
      } else {
        const fileRes = await fetch(fullUrl);
        const blob = await fileRes.blob();
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = `${titleText.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(blobUrl);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not fetch signed file URL');
    }
  }

  const filteredCerts = certs.filter((c) =>
    statusFilter === 'all' ? true : c.status === statusFilter,
  );
  const approvedCount = certs.filter((c) => c.status === 'approved').length;
  const pendingCount = certs.filter((c) => c.status === 'pending').length;

  return (
    <ProtectedRoute allowedRoles={['student']}>
      <div className="space-y-6">
        <PageHeader
          badge="Verified Credentials & Achievements"
          title="Certificates & Verification Gallery"
          subtitle="Upload achievements for faculty reviewer approval, track status, earn +30 coins per approved certificate, and showcase verified credentials on your resume."
          icon={<Award className="h-6 w-6 text-white" />}
          actions={
            <button
              type="button"
              onClick={() => setShowUploadForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-navy shadow hover:bg-canvas"
            >
              <Plus className="h-4 w-4" />
              {showUploadForm ? 'Hide Upload Form' : 'Upload Certificate'}
            </button>
          }
        />

        {error && <ErrorBanner message={error} onRetry={load} />}
        {message && <SuccessBanner message={message} />}

        {/* Summary Stats */}
        <div className="grid gap-4 sm:grid-cols-3">
          <SectionCard interactive>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted">Total Submissions</span>
              <FileCheck2 className="h-4 w-4 text-primary" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-ink">{certs.length}</p>
          </SectionCard>
          <SectionCard interactive>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted">Verified & Approved</span>
              <CheckCircle2 className="h-4 w-4 text-accent-emerald" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-accent-emerald">{approvedCount}</p>
          </SectionCard>
          <SectionCard interactive>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted">Pending Faculty Review</span>
              <Clock className="h-4 w-4 text-status-medium" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-status-medium">{pendingCount}</p>
          </SectionCard>
        </div>

        {/* Upload Form */}
        {showUploadForm && (
          <SectionCard>
            <div className="flex items-center gap-2 border-b border-border pb-3">
              <Upload className="h-4 w-4 text-primary" />
              <h2 className="text-base font-bold text-ink">Submit Certificate or Verification Proof</h2>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 grid gap-4 md:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-ink">Certificate Title *</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  minLength={2}
                  maxLength={150}
                  placeholder="e.g. Smart India Hackathon Finalist"
                  className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink">
                  Issuing Organization
                </label>
                <input
                  value={issuingOrganization}
                  onChange={(e) => setIssuingOrganization(e.target.value)}
                  maxLength={150}
                  placeholder="e.g. Ministry of Education / Coursera / IEEE"
                  className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink">Submission Type</label>
                <select
                  value={submissionType}
                  onChange={(e) =>
                    setSubmissionType(e.target.value as 'certificate' | 'leetcode_screenshot')
                  }
                  className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                >
                  <option value="certificate">Event / Course / Hackathon Certificate</option>
                  <option value="leetcode_screenshot">Manual LeetCode Screenshot Fallback</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink">Faculty Reviewer *</label>
                <select
                  value={reviewerId}
                  onChange={(e) => setReviewerId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                >
                  {reviewers.map((r) => (
                    <option key={r.userId} value={r.userId}>
                      {r.fullName} ({r.designation} · {r.departmentCode})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2 md:col-span-2">
                <div>
                  <label className="block text-xs font-semibold text-ink">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border bg-canvas px-2.5 py-2 text-sm text-ink"
                  >
                    <option value="technical">Technical (+30 coins)</option>
                    <option value="hackathon">Hackathon (+50 coins)</option>
                    <option value="workshop">Workshop (+20 coins)</option>
                    <option value="department_contribution">Department Contribution (+100 coins)</option>
                    <option value="research">Research</option>
                    <option value="internship">Internship</option>
                    <option value="cultural">Cultural</option>
                    <option value="sports">Sports</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink">Level</label>
                  <select
                    value={level}
                    onChange={(e) => setLevel(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border bg-canvas px-2.5 py-2 text-sm text-ink"
                  >
                    <option value="college">College</option>
                    <option value="state">State</option>
                    <option value="national">National</option>
                    <option value="international">International</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink">Result</label>
                  <select
                    value={result}
                    onChange={(e) => setResult(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border bg-canvas px-2.5 py-2 text-sm text-ink"
                  >
                    <option value="participation">Participation</option>
                    <option value="runner-up">Runner-Up</option>
                    <option value="winner">Winner</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink">Issue Date *</label>
                <input
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  required
                  className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink">
                  Attachment (PDF, JPG, or PNG · max 5 MB) *
                </label>
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="mt-1 block w-full rounded-xl border border-border bg-canvas px-3 py-1.5 text-sm text-muted"
                />
              </div>

              <div className="flex justify-end gap-2 md:col-span-2">
                <button
                  type="button"
                  onClick={() => setShowUploadForm(false)}
                  className="rounded-xl border border-border bg-subtle px-4 py-2 text-xs font-semibold text-ink"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-5 py-2 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {uploading ? 'Uploading...' : 'Submit for Faculty Verification'}
                </button>
              </div>
            </form>
          </SectionCard>
        )}

        {/* Filter Bar & Certificate Gallery */}
        <SectionCard>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-ink">Certificate Gallery</h2>
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'approved', 'pending', 'rejected', 'withdrawn'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`rounded-xl border px-3 py-1 text-xs font-semibold capitalize transition-colors ${
                    statusFilter === status
                      ? 'border-primary bg-primary text-white'
                      : 'border-border bg-subtle text-muted hover:text-ink'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="mt-4">
              <LoadingSkeleton rows={2} />
            </div>
          ) : filteredCerts.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                icon={<Award className="h-6 w-6" />}
                title="No Certificates Found"
                description={
                  statusFilter === 'all'
                    ? 'Upload your hackathon, course, internship, or research certificates to earn coins and showcase verified proof.'
                    : `No ${statusFilter} certificates yet.`
                }
                action={
                  <button
                    type="button"
                    onClick={() => setShowUploadForm(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover"
                  >
                    <Plus className="h-4 w-4" />
                    Upload First Certificate
                  </button>
                }
              />
            </div>
          ) : (
            <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredCerts.map((cert) => {
                const tone =
                  cert.status === 'approved'
                    ? 'approved'
                    : cert.status === 'rejected'
                    ? 'rejected'
                    : cert.status === 'pending'
                    ? 'pending'
                    : 'neutral';
                return (
                  <div
                    key={cert.id}
                    className="uniforge-card uniforge-card-interactive flex flex-col justify-between rounded-2xl p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-tint text-primary">
                          {cert.status === 'approved' ? (
                            <CheckCircle2 className="h-5 w-5 text-accent-emerald" />
                          ) : cert.status === 'rejected' ? (
                            <XCircle className="h-5 w-5 text-status-rejected" />
                          ) : (
                            <Award className="h-5 w-5" />
                          )}
                        </div>
                        <StatusBadge tone={tone}>{cert.status}</StatusBadge>
                      </div>

                      <h3 className="mt-3 line-clamp-2 font-bold text-ink">{cert.title}</h3>

                      <div className="mt-2 space-y-1 text-xs text-muted">
                        {cert.issuingOrganization && (
                          <p className="flex items-center gap-1.5 text-ink">
                            <Building2 className="h-3.5 w-3.5 text-primary" />
                            {cert.issuingOrganization}
                          </p>
                        )}
                        <p className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5" />
                          Issued {cert.issueDate} · AY {cert.academicYear}
                        </p>
                        <p className="flex items-center gap-1.5">
                          <UserCheck className="h-3.5 w-3.5" />
                          Reviewer: {cert.reviewerName}
                        </p>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-1.5 font-mono text-[10px] uppercase">
                        <span className="rounded-md bg-subtle px-2 py-0.5 text-ink">
                          {cert.category}
                        </span>
                        <span className="rounded-md bg-subtle px-2 py-0.5 text-ink">
                          {cert.level}
                        </span>
                        <span className="rounded-md bg-subtle px-2 py-0.5 text-primary">
                          {cert.result}
                        </span>
                      </div>

                      {cert.reviewerComment && (
                        <div className="mt-3 rounded-xl border border-border bg-subtle p-2.5 text-xs text-ink">
                          <span className="font-semibold">Reviewer Note: </span>
                          {cert.reviewerComment}
                        </div>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openCertificateFile(cert.id, 'view', cert.title)}
                          className="inline-flex items-center gap-1 rounded-lg border border-border bg-subtle px-2.5 py-1 text-xs font-medium text-ink hover:border-primary hover:text-primary"
                        >
                          <ExternalLink className="h-3 w-3" />
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => openCertificateFile(cert.id, 'download', cert.title)}
                          className="inline-flex items-center gap-1 rounded-lg border border-border bg-subtle px-2.5 py-1 text-xs font-medium text-ink hover:border-primary hover:text-primary"
                        >
                          <Download className="h-3 w-3" />
                          Save
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        {cert.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => withdraw(cert.id)}
                            title="Withdraw pending certificate"
                            className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs font-medium text-status-medium hover:bg-status-medium/10"
                          >
                            <Undo2 className="h-3 w-3" />
                            Withdraw
                          </button>
                        )}
                        {cert.status !== 'approved' && (
                          <button
                            type="button"
                            onClick={() => removeCertificate(cert.id)}
                            title="Delete submission"
                            className="rounded-lg border border-border p-1.5 text-muted hover:border-status-rejected hover:text-status-rejected"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>
      </div>
    </ProtectedRoute>
  );
}

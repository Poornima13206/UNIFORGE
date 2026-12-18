'use client';

import { useCallback, useEffect, useState } from 'react';
import { Award, Eye } from 'lucide-react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import {
  ErrorBanner,
  LoadingSkeleton,
  PageHeader,
  SectionCard,
  StatusBadge,
  SuccessBanner,
} from '@/components/ui/UniforgeUI';
import { ApiError, apiFetch } from '@/lib/api';

interface CertificateItem {
  id: string;
  studentId: string;
  studentName: string;
  studentUsn: string;
  title: string;
  category: string;
  status: 'pending' | 'approved' | 'rejected' | 'withdrawn';
  reviewerComment: string | null;
  uploadedAt: string;
  branch?: string;
  batch?: number;
}

export default function FacultyCertificatesPage() {
  const [status, setStatus] = useState<'pending' | 'approved' | 'rejected'>('pending');
  const [studentFilter, setStudentFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [items, setItems] = useState<CertificateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [remarks, setRemarks] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<
    'pending' | 'approved' | 'rejected'
  >('pending');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const certs = await apiFetch<CertificateItem[]>('/certificates/proctees');
      setItems(certs);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load certificates');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openFile = async (id: string, download = false) => {
    try {
      const res = await apiFetch<{ url: string }>(`/certificates/${id}/download-url`);
      const apiOrigin = (
        process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api/v1'
      ).replace(/\/api\/v1$/, '');
      const separator = res.url.includes('?') ? '&' : '?';
      const targetUrl = download
        ? `${apiOrigin}${res.url}${separator}download=1`
        : `${apiOrigin}${res.url}`;
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to open certificate');
    }
  };

  const review = async (
    id: string,
    decision: 'approved' | 'rejected',
  ) => {
    setError(null);
    setSuccess(null);
    try {
      await apiFetch(`/certificates/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          comment: remarks[id] ?? '',
        }),
      });
      setSuccess(`Certificate ${decision}.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Certificate review failed');
    }
  };


  const filtered = items.filter((item) => {
    if (item.status !== status) return false;
    if (
      studentFilter &&
      !`${item.studentName} ${item.studentUsn}`.toLowerCase().includes(studentFilter.toLowerCase())
    ) {
      return false;
    }
    if (categoryFilter && item.category !== categoryFilter) return false;
    return true;
  });

  return (
    <ProtectedRoute allowedRoles={['faculty']}>
      <div className="space-y-6">
        <PageHeader
          badge="FACULTY CERTIFICATES"
          title="Assigned Certificate Verification"
          subtitle="Review certificates belonging to your assigned students and manage access requests."
          icon={<Award className="h-6 w-6 text-white" />}
        />
        {error && <ErrorBanner message={error} onRetry={() => void load()} />}
        {success && <SuccessBanner message={success} />}

        <SectionCard>
          <div className="flex flex-wrap gap-2">
            {(['pending', 'approved', 'rejected'] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setTab(value);
                  setStatus(value);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  tab === value
                    ? 'bg-primary text-white'
                    : 'border border-border bg-subtle text-ink'
                }`}
              >
                {value === 'pending'
                  ? 'Pending Certificates'
                  : value === 'approved'
                    ? 'Approved Certificates'
                    : 'Rejected Certificates'}
              </button>
            ))}
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <input
              value={studentFilter}
              onChange={(event) => setStudentFilter(event.target.value)}
              placeholder="Filter by student or USN"
              className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm"
            />
            <select
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm"
            >
              <option value="">All categories</option>
              <option value="technical">Technical</option>
              <option value="sports">Sports</option>
              <option value="cultural">Cultural</option>
              <option value="research">Research</option>
              <option value="internship">Internship</option>
              <option value="workshop">Workshop</option>
              <option value="department_contribution">Department Contribution</option>
            </select>
          </div>

          {loading ? (
            <LoadingSkeleton rows={2} />
          ) : filtered.length === 0 ? (
            <p className="mt-4 text-sm text-muted">No certificates in this view.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {filtered.map((certificate) => (
                <div key={certificate.id} className="rounded-xl border border-border bg-subtle p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-ink">
                        {certificate.studentName} · {certificate.studentUsn}
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        {certificate.title} · {certificate.category}
                      </p>
                      <p className="mt-1 font-mono text-[11px] text-muted">
                        Submitted {new Date(certificate.uploadedAt).toLocaleString()}
                      </p>
                      {certificate.reviewerComment && (
                        <p className="mt-2 text-xs text-status-rejected">
                          Reason: {certificate.reviewerComment}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge tone={certificate.status === 'approved' ? 'approved' : certificate.status === 'rejected' ? 'rejected' : 'pending'}>
                        {certificate.status.toUpperCase()}
                      </StatusBadge>
                      <button type="button" onClick={() => void openFile(certificate.id)} className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold">
                        <Eye className="h-3.5 w-3.5" />
                        View
                      </button>
                      {certificate.status !== 'pending' && (
                        <button type="button" onClick={() => void openFile(certificate.id, true)} className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold">
                          Download
                        </button>
                      )}
                    </div>
                  </div>
                  {certificate.status === 'pending' && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <input
                        value={remarks[certificate.id] ?? ''}
                        onChange={(event) =>
                          setRemarks((current) => ({
                            ...current,
                            [certificate.id]: event.target.value,
                          }))
                        }
                        placeholder="Verification remark / rejection reason"
                        className="min-w-[260px] flex-1 rounded-lg border border-border bg-card px-3 py-1.5 text-xs"
                      />
                      <button type="button" onClick={() => void review(certificate.id, 'approved')} className="rounded-lg bg-status-approved px-3 py-1.5 text-xs font-semibold text-white">Approve</button>
                      <button type="button" onClick={() => void review(certificate.id, 'rejected')} className="rounded-lg bg-status-rejected px-3 py-1.5 text-xs font-semibold text-white">Reject</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    </ProtectedRoute>
  );
}

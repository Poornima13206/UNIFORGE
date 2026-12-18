'use client';

import { useCallback, useEffect, useState } from 'react';
import { Award, Eye } from 'lucide-react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { useAuth } from '@/components/AuthProvider';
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

interface AccessRequest {
  id: string;
  certificateId: string;
  requesterId: string;
  requesterName: string;
  assignedProctorId: string | null;
  assignedProctorName: string | null;
  certificateTitle: string;
  status: 'pending' | 'approved' | 'rejected';
  reason: string;
  responseComment: string;
  requestedAt: string;
}

export default function FacultyCertificatesPage() {
  const { user } = useAuth();
  const [status, setStatus] = useState<'pending' | 'approved' | 'rejected'>('pending');
  const [studentFilter, setStudentFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [items, setItems] = useState<CertificateItem[]>([]);
  const [accessRequests, setAccessRequests] = useState<AccessRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [remarks, setRemarks] = useState<Record<string, string>>({});
  const [accessComments, setAccessComments] = useState<Record<string, string>>({});
  const [accessSearch, setAccessSearch] = useState('');
  const [searchResults, setSearchResults] = useState<CertificateItem[]>([]);
  const [tab, setTab] = useState<
    'pending' | 'approved' | 'rejected' | 'access_requests' | 'my_requests'
  >('pending');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [certs, requests] = await Promise.all([
        apiFetch<CertificateItem[]>('/certificates/proctees'),
        apiFetch<AccessRequest[]>('/certificates/access-requests'),
      ]);
      setItems(certs);
      setAccessRequests(requests);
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

  const decideAccess = async (
    requestId: string,
    decision: 'approved' | 'rejected',
  ) => {
    setError(null);
    setSuccess(null);
    try {
      await apiFetch(`/certificates/access-requests/${requestId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          decision,
          comment: accessComments[requestId] ?? '',
        }),
      });
      setSuccess(`Certificate access ${decision}.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Access decision failed');
    }
  };

  const searchForAccess = async () => {
    if (!accessSearch.trim()) return;
    setError(null);
    try {
      const data = await apiFetch<CertificateItem[]>(
        `/certificates/access-search?search=${encodeURIComponent(accessSearch.trim())}`,
      );
      setSearchResults(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Certificate search failed');
    }
  };

  const requestAccess = async (certificateId: string) => {
    setError(null);
    setSuccess(null);
    try {
      await apiFetch(`/certificates/${certificateId}/access-request`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Faculty certificate access request' }),
      });
      setSuccess('Certificate access request submitted.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Access request failed');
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

        {tab !== 'access_requests' && tab !== 'my_requests' && (
        <SectionCard>
          <div className="flex flex-wrap gap-2">
            {([
              ['pending', 'Pending Certificates'],
              ['approved', 'Approved Certificates'],
              ['rejected', 'Rejected Certificates'],
              ['access_requests', 'Certificate Access Requests'],
              ['my_requests', 'My Access Requests'],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setTab(value);
                  if (value === 'pending' || value === 'approved' || value === 'rejected') {
                    setStatus(value);
                  }
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  tab === value
                    ? 'bg-primary text-white'
                    : 'border border-border bg-subtle text-ink'
                }`}
              >
                {label}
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
        )}

        {tab !== 'access_requests' && tab !== 'my_requests' && (
        <SectionCard>
          <h2 className="text-lg font-bold text-ink">Request Certificate Access</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            <input
              value={accessSearch}
              onChange={(event) => setAccessSearch(event.target.value)}
              placeholder="Search student name, USN or certificate title"
              className="min-w-[260px] flex-1 rounded-xl border border-border bg-subtle px-3 py-2 text-sm"
            />
            <button type="button" onClick={() => void searchForAccess()} className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white">Search</button>
          </div>
          {searchResults.length > 0 && (
            <div className="mt-4 space-y-2">
              {searchResults.map((certificate) => (
                <div key={certificate.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-subtle px-4 py-3">
                  <div>
                    <p className="text-sm font-semibold text-ink">{certificate.studentName} · {certificate.studentUsn}</p>
                    <p className="text-xs text-muted">{certificate.title} · {certificate.category}</p>
                  </div>
                  <button type="button" onClick={() => void requestAccess(certificate.id)} className="rounded-lg border border-primary/30 px-3 py-1.5 text-xs font-semibold text-primary">Request Access</button>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
        )}

        {tab === 'access_requests' && (
        <SectionCard>
          <h2 className="text-lg font-bold text-ink">Certificate Access Requests</h2>
          {accessRequests.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No access requests.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {accessRequests
                .filter((request) => request.assignedProctorId === user?.id)
                .map((request) => (
                <div key={request.id} className="rounded-xl border border-border bg-subtle p-4">
                  <p className="text-sm font-semibold text-ink">
                    {request.requesterName} requested {request.certificateTitle}
                  </p>
                  {request.reason && <p className="mt-1 text-xs text-muted">Reason: {request.reason}</p>}
                  {request.status === 'pending' ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <input
                        value={accessComments[request.id] ?? ''}
                        onChange={(event) =>
                          setAccessComments((current) => ({
                            ...current,
                            [request.id]: event.target.value,
                          }))
                        }
                        placeholder="Response comment"
                        className="min-w-[240px] flex-1 rounded-lg border border-border bg-card px-3 py-1.5 text-xs"
                      />
                      <button type="button" onClick={() => void decideAccess(request.id, 'approved')} className="rounded-lg bg-status-approved px-3 py-1.5 text-xs font-semibold text-white">Approve Access</button>
                      <button type="button" onClick={() => void decideAccess(request.id, 'rejected')} className="rounded-lg bg-status-rejected px-3 py-1.5 text-xs font-semibold text-white">Reject</button>
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-muted">Status: {request.status}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </SectionCard>
        )}

        {tab === 'my_requests' && (
          <SectionCard>
            <h2 className="text-lg font-bold text-ink">My Access Requests</h2>
            {accessRequests.filter((request) => request.requesterId === user?.id).length === 0 ? (
              <p className="mt-3 text-sm text-muted">No access requests submitted.</p>
            ) : (
              <div className="mt-4 space-y-3">
                {accessRequests
                  .filter((request) => request.requesterId === user?.id)
                  .map((request) => (
                    <div key={request.id} className="rounded-xl border border-border bg-subtle p-4">
                      <p className="text-sm font-semibold text-ink">{request.certificateTitle}</p>
                      <p className="mt-1 text-xs text-muted">
                        Assigned Proctor: {request.assignedProctorName ?? 'Not assigned'} · Requested {new Date(request.requestedAt).toLocaleString()}
                      </p>
                      <p className="mt-1 text-xs text-muted">Status: {request.status.toUpperCase()}</p>
                      {request.responseComment && (
                        <p className="mt-1 text-xs text-status-rejected">Response: {request.responseComment}</p>
                      )}
                      {request.status === 'approved' && (
                        <button type="button" onClick={() => void openFile(request.certificateId)} className="mt-3 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold">View Certificate</button>
                      )}
                    </div>
                  ))}
              </div>
            )}
          </SectionCard>
        )}
      </div>
    </ProtectedRoute>
  );
}

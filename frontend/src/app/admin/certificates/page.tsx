'use client';

import { useCallback, useEffect, useState } from 'react';
import { Award, Download, Eye } from 'lucide-react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import {
  ErrorBanner,
  LoadingSkeleton,
  PageHeader,
  SectionCard,
  StatusBadge,
} from '@/components/ui/UniforgeUI';
import { ApiError, apiFetch } from '@/lib/api';

interface RepositoryCertificate {
  id: string;
  studentId: string;
  studentName: string;
  studentUsn: string;
  branch: string;
  batch: number | null;
  semester: number | null;
  reviewerName: string | null;
  title: string;
  category: string;
  status: 'pending' | 'approved' | 'rejected' | 'withdrawn';
  uploadedAt: string;
  approvalDate: string | null;
  reviewerComment: string | null;
}

export default function AdminCertificateRepositoryPage() {
  const [certificates, setCertificates] = useState<RepositoryCertificate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState({
    branch: '',
    batch: '',
    semester: '',
    proctor: '',
    student: '',
    category: '',
    status: '',
    search: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([key, value]) => {
        if (value) params.set(key, value);
      });
      const suffix = params.toString() ? `?${params.toString()}` : '';
      const data = await apiFetch<RepositoryCertificate[]>(
        `/certificates/repository${suffix}`,
      );
      setCertificates(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load certificate repository');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    void load();
  }, [load]);

  const updateFilter = (key: keyof typeof filters, value: string) => {
    setFilters((current) => ({ ...current, [key]: value }));
  };

  const openFile = async (id: string) => {
    try {
      const res = await apiFetch<{ url: string }>(`/certificates/${id}/download-url`);
      const apiOrigin = (
        process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api/v1'
      ).replace(/\/api\/v1$/, '');
      window.open(`${apiOrigin}${res.url}`, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to open certificate');
    }
  };

  const exportRepository = (format: 'xlsx' | 'csv') => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value) params.set(key, value);
    });
    params.set('format', format);
    const apiOrigin = (
      process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api/v1'
    ).replace(/\/api\/v1$/, '');
    window.open(
      `${apiOrigin}/api/v1/certificates/repository/export?${params.toString()}`,
      '_blank',
      'noopener,noreferrer',
    );
  };

  return (
    <ProtectedRoute allowedRoles={['admin']}>
      <div className="space-y-6">
        <PageHeader
          badge="CENTRALIZED CERTIFICATE REPOSITORY"
          title="Certificate Repository"
          subtitle="Search, filter and export certificates across all students and Proctors."
          icon={<Award className="h-6 w-6 text-white" />}
          actions={
            <div className="flex gap-2">
              <button type="button" onClick={() => exportRepository('xlsx')} className="inline-flex items-center gap-1 rounded-xl bg-white/15 px-3 py-2 text-xs font-semibold text-white">
                <Download className="h-3.5 w-3.5" />
                Excel
              </button>
              <button type="button" onClick={() => exportRepository('csv')} className="inline-flex items-center gap-1 rounded-xl bg-white/15 px-3 py-2 text-xs font-semibold text-white">
                <Download className="h-3.5 w-3.5" />
                CSV
              </button>
            </div>
          }
        />
        {error && <ErrorBanner message={error} onRetry={() => void load()} />}

        <SectionCard>
          <div className="grid gap-3 md:grid-cols-4">
            <input value={filters.search} onChange={(e) => updateFilter('search', e.target.value)} placeholder="Search student, USN or title" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
            <input value={filters.branch} onChange={(e) => updateFilter('branch', e.target.value)} placeholder="Branch code" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
            <input value={filters.batch} onChange={(e) => updateFilter('batch', e.target.value)} placeholder="Batch" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
            <input value={filters.semester} onChange={(e) => updateFilter('semester', e.target.value)} placeholder="Semester" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
            <input value={filters.proctor} onChange={(e) => updateFilter('proctor', e.target.value)} placeholder="Proctor name" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
            <input value={filters.student} onChange={(e) => updateFilter('student', e.target.value)} placeholder="Student name / USN" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
            <select value={filters.category} onChange={(e) => updateFilter('category', e.target.value)} className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm">
              <option value="">All categories</option>
              <option value="technical">Technical</option>
              <option value="sports">Sports</option>
              <option value="cultural">Cultural</option>
              <option value="research">Research</option>
              <option value="internship">Internship</option>
              <option value="workshop">Workshop</option>
              <option value="department_contribution">Department Contribution</option>
            </select>
            <select value={filters.status} onChange={(e) => updateFilter('status', e.target.value)} className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm">
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="withdrawn">Withdrawn</option>
            </select>
          </div>
        </SectionCard>

        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : (
          <SectionCard>
            {certificates.length === 0 ? (
              <p className="text-sm text-muted">No certificates match the selected filters.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs text-muted">
                      <th className="py-2">Student</th>
                      <th>Branch / Batch</th>
                      <th>Certificate</th>
                      <th>Assigned Proctor</th>
                      <th>Status</th>
                      <th>Submitted</th>
                      <th>Approved</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {certificates.map((certificate) => (
                      <tr key={certificate.id} className="border-b border-border">
                        <td className="py-3 pr-3"><p className="font-semibold text-ink">{certificate.studentName}</p><p className="font-mono text-xs text-muted">{certificate.studentUsn}</p></td>
                        <td className="pr-3 text-xs">{certificate.branch} · Batch {certificate.batch ?? '—'} · Sem {certificate.semester ?? '—'}</td>
                        <td className="pr-3"><p className="font-medium text-ink">{certificate.title}</p><p className="text-xs text-muted">{certificate.category}</p></td>
                        <td className="pr-3 text-xs">{certificate.reviewerName ?? 'Unassigned'}</td>
                        <td className="pr-3"><StatusBadge tone={certificate.status === 'approved' ? 'approved' : certificate.status === 'rejected' ? 'rejected' : 'pending'}>{certificate.status.toUpperCase()}</StatusBadge></td>
                        <td className="pr-3 text-xs">{new Date(certificate.uploadedAt).toLocaleDateString()}</td>
                        <td className="pr-3 text-xs">{certificate.approvalDate ? new Date(certificate.approvalDate).toLocaleDateString() : '—'}</td>
                        <td><button type="button" onClick={() => void openFile(certificate.id)} className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs font-semibold"><Eye className="h-3.5 w-3.5" />View</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        )}
      </div>
    </ProtectedRoute>
  );
}

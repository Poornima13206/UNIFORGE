'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Briefcase, Download, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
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

interface Opportunity {
  id: string;
  publisherId: string;
  responsiblePublisherId: string;
  responsiblePublisherName: string | null;
  companyName: string;
  companyLogoUrl: string | null;
  jobTitle: string;
  companyDescription: string;
  jobDescription: string;
  eligibleBatches: number[];
  eligibleBranchIds: string[];
  eligibleBranches: Array<{ id: string; code: string; name: string }>;
  minimumCgpa: number | null;
  maximumBacklogs: number | null;
  requiredSkills: string[];
  status: 'upcoming' | 'open' | 'closed' | 'completed';
  applicationOpenDate: string;
  applicationCloseDate: string;
}

interface Application {
  id: string;
  opportunityId: string;
  studentId: string;
  status: string;
  submittedAt: string;
  internalRemarks: string;
  technicalSkills: string[];
  experienceProjects: string;
  additionalInfo: string;
  cgpaSnapshot: number | null;
  activeBacklogsSnapshot: number | null;
  exceptionRequested: boolean;
  companyName: string;
  jobTitle: string;
  studentName: string;
  usn: string;
  email: string;
  branch: string;
  batch: number;
  cgpa: number | null;
  activeBacklogs: number;
  cgpaVerifiedAt: string | null;
  activeBacklogsVerifiedAt: string | null;
  cgpaVerificationStatus: 'not_submitted' | 'pending' | 'verified' | 'rejected' | 'due';
  activeBacklogsVerificationStatus: 'not_submitted' | 'pending' | 'verified' | 'rejected' | 'due';
  cgpaVerificationRemark: string;
  activeBacklogsVerificationRemark: string;
}

interface AcademicVerificationItem {
  id: string;
  studentId: string;
  studentName: string;
  usn: string;
  branch: string;
  batch: number;
  cgpa: number;
  activeBacklogs: number;
  status: 'pending' | 'verified' | 'rejected' | 'due';
  rejectionReason: string;
  submittedAt: string;
  reviewedAt: string | null;
  cgpaVerificationStatus: 'not_submitted' | 'pending' | 'verified' | 'rejected' | 'due';
  activeBacklogsVerificationStatus: 'not_submitted' | 'pending' | 'verified' | 'rejected' | 'due';
  cgpaVerificationRemark: string;
  activeBacklogsVerificationRemark: string;
}

export default function PlacementManagementPage() {
  const { user } = useAuth();
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [academicVerifications, setAcademicVerifications] = useState<
    AcademicVerificationItem[]
  >([]);
  const [departments, setDepartments] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [remarks, setRemarks] = useState<Record<string, string>>({});
  const [cgpaRemarks, setCgpaRemarks] = useState<Record<string, string>>({});
  const [backlogRemarks, setBacklogRemarks] = useState<Record<string, string>>({});
  const [academicRejectReasons, setAcademicRejectReasons] = useState<Record<string, string>>({});

  const [companyName, setCompanyName] = useState('');
  const [companyLogoUrl, setCompanyLogoUrl] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [companyDescription, setCompanyDescription] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [eligibleBatches, setEligibleBatches] = useState('');
  const [eligibleBranchIds, setEligibleBranchIds] = useState<string[]>([]);
  const [minimumCgpa, setMinimumCgpa] = useState('');
  const [maximumBacklogs, setMaximumBacklogs] = useState('');
  const [requiredSkills, setRequiredSkills] = useState('');
  const [otherEligibility, setOtherEligibility] = useState('');
  const [salary, setSalary] = useState('');
  const [visitDate, setVisitDate] = useState('');
  const [openDate, setOpenDate] = useState('');
  const [closeDate, setCloseDate] = useState('');
  const [instructions, setInstructions] = useState('');
  const [officialUrl, setOfficialUrl] = useState('');
  const [allowExceptions, setAllowExceptions] = useState(false);

  const [filters, setFilters] = useState({
    company: '',
    role: '',
    branch: '',
    batch: '',
    status: '',
  });

  const isAuthorized =
    user?.role === 'admin' || user?.permissions?.includes('placement_cell');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([key, value]) => {
        if (value) params.set(key, value);
      });
      const suffix = params.toString() ? `?${params.toString()}` : '';
      const [opportunitiesRes, applicationsRes, departmentsRes, academicRes] = await Promise.all([
        apiFetch<Opportunity[]>('/placements/manage/opportunities'),
        apiFetch<Application[]>(`/placements/manage/applications${suffix}`),
        apiFetch<Array<{ id: string; code: string; name: string }>>('/placements/departments'),
        apiFetch<AcademicVerificationItem[]>('/placements/academic-verifications'),
      ]);
      setOpportunities(opportunitiesRes);
      setApplications(applicationsRes);
      setDepartments(departmentsRes);
      setAcademicVerifications(academicRes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load placement management');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    if (isAuthorized) void load();
  }, [isAuthorized, load]);

  const createOpportunity = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      await apiFetch('/placements/opportunities', {
        method: 'POST',
        body: JSON.stringify({
          companyName,
          companyLogoUrl,
          jobTitle,
          companyDescription,
          jobDescription,
          eligibleBatches: eligibleBatches
            .split(',')
            .map((value) => Number(value.trim()))
            .filter((value) => Number.isInteger(value)),
          eligibleBranchIds,
          minimumCgpa: minimumCgpa ? Number(minimumCgpa) : undefined,
          maximumBacklogs: maximumBacklogs ? Number(maximumBacklogs) : undefined,
          requiredSkills: requiredSkills
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean),
          otherEligibilityRequirements: otherEligibility,
          salaryOrStipend: salary,
          companyVisitDate: visitDate || undefined,
          applicationOpenDate: openDate,
          applicationCloseDate: closeDate,
          additionalInstructions: instructions,
          officialCompanyUrl: officialUrl,
          allowExceptions,
        }),
      });
      setSuccess('Placement opportunity created.');
      setCompanyName('');
      setJobTitle('');
      setJobDescription('');
      setEligibleBatches('');
      setEligibleBranchIds([]);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create opportunity');
    }
  };

  const publishOpportunity = async (id: string) => {
    setError(null);
    try {
      await apiFetch(`/placements/opportunities/${id}/publish`, { method: 'POST' });
      setSuccess('Placement opportunity published.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to publish opportunity');
    }
  };

  const closeOpportunity = async (id: string) => {
    setError(null);
    try {
      await apiFetch(`/placements/opportunities/${id}/close`, { method: 'POST' });
      setSuccess('Placement opportunity closed.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to close opportunity');
    }
  };

  const updateStatus = async (application: Application, status: string) => {
    setError(null);
    try {
      await apiFetch(`/placements/manage/applications/${application.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          internalRemarks: remarks[application.id] ?? application.internalRemarks,
        }),
      });
      setSuccess(`Application status changed to ${status.replace('_', ' ')}.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update application');
    }
  };

  const verifyProfile = async (
    studentId: string,
    cgpaStatus: 'verified' | 'rejected' | undefined,
    activeBacklogsStatus: 'verified' | 'rejected' | undefined,
    cgpaRemark?: string,
    activeBacklogsRemark?: string,
  ) => {
    setError(null);
    try {
      await apiFetch(`/placements/students/${studentId}/profile-verification`, {
        method: 'PATCH',
        body: JSON.stringify({
          cgpaStatus,
          activeBacklogsStatus,
          cgpaRemark,
          activeBacklogsRemark,
        }),
      });
      setSuccess('Student placement profile verification updated.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to verify student profile');
    }
  };

  const reviewAcademicVerification = async (
    item: AcademicVerificationItem,
    decision: 'approved' | 'rejected',
  ) => {
    setError(null);
    try {
      await apiFetch(`/placements/academic-verifications/${item.id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({
          decision,
          rejectionReason: academicRejectReasons[item.id] ?? '',
        }),
      });
      setSuccess(
        decision === 'approved'
          ? 'Academic verification approved.'
          : 'Academic verification rejected with correction requested.',
      );
      await load();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Failed to review academic verification',
      );
    }
  };

  const downloadResume = (applicationId: string) => {
    const apiOrigin = (
      process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api/v1'
    ).replace(/\/api\/v1$/, '');
    window.open(
      `${apiOrigin}/api/v1/placements/manage/applications/${applicationId}/resume`,
      '_blank',
      'noopener,noreferrer',
    );
  };

  const exportApplications = () => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value) params.set(key, value);
    });
    const suffix = params.toString() ? `?${params.toString()}` : '';
    const apiOrigin = (
      process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api/v1'
    ).replace(/\/api\/v1$/, '');
    window.open(
      `${apiOrigin}/api/v1/placements/manage/applications/export${suffix}`,
      '_blank',
      'noopener,noreferrer',
    );
  };

  return (
    <ProtectedRoute allowedRoles={['faculty', 'admin']}>
      {!isAuthorized ? (
        <SectionCard className="border-status-rejected/40">
          <div className="flex items-center gap-2 text-status-rejected">
            <ShieldCheck className="h-5 w-5" />
            <h1 className="text-lg font-semibold">403 — Placement Permission Required</h1>
          </div>
        </SectionCard>
      ) : (
        <div className="space-y-6">
          <PageHeader
            badge="PLACEMENT MANAGEMENT"
            title="Campus Placement Management"
            subtitle="Publish opportunities, verify student placement data and manage applications."
            icon={<Briefcase className="h-6 w-6 text-white" />}
            actions={
              <button
                type="button"
                onClick={exportApplications}
                className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2 text-xs font-semibold text-white"
              >
                <Download className="h-4 w-4" />
                Export Excel
              </button>
            }
          />

          {error && <ErrorBanner message={error} onRetry={() => void load()} />}
          {success && <SuccessBanner message={success} />}

          <SectionCard>
            <h2 className="text-lg font-bold text-ink">Publish Placement Opportunity</h2>
            <form onSubmit={createOpportunity} className="mt-4 grid gap-3 md:grid-cols-2">
              <input required value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Company name" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
              <input value={companyLogoUrl} onChange={(e) => setCompanyLogoUrl(e.target.value)} placeholder="Optional company logo URL" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
              <input required value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="Job title / role" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
              <input value={salary} onChange={(e) => setSalary(e.target.value)} placeholder="Salary / stipend" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
              <textarea required rows={3} value={companyDescription} onChange={(e) => setCompanyDescription(e.target.value)} placeholder="Company description" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm md:col-span-2" />
              <textarea required rows={4} value={jobDescription} onChange={(e) => setJobDescription(e.target.value)} placeholder="Job description" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm md:col-span-2" />
              <input required value={eligibleBatches} onChange={(e) => setEligibleBatches(e.target.value)} placeholder="Eligible batches (comma separated)" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
              <div className="rounded-xl border border-border bg-subtle px-3 py-2">
                <p className="text-xs font-semibold text-muted">Eligible branches</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {departments.map((department) => (
                    <label key={department.id} className="inline-flex items-center gap-1 text-xs">
                      <input
                        type="checkbox"
                        checked={eligibleBranchIds.includes(department.id)}
                        onChange={(event) =>
                          setEligibleBranchIds((current) =>
                            event.target.checked
                              ? [...current, department.id]
                              : current.filter((id) => id !== department.id),
                          )
                        }
                      />
                      {department.code}
                    </label>
                  ))}
                </div>
              </div>
              <input type="number" step="0.01" value={minimumCgpa} onChange={(e) => setMinimumCgpa(e.target.value)} placeholder="Minimum CGPA" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
              <input type="number" value={maximumBacklogs} onChange={(e) => setMaximumBacklogs(e.target.value)} placeholder="Maximum active backlogs" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
              <input value={requiredSkills} onChange={(e) => setRequiredSkills(e.target.value)} placeholder="Required skills (comma separated)" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
              <input value={visitDate} onChange={(e) => setVisitDate(e.target.value)} type="date" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
              <input required value={openDate} onChange={(e) => setOpenDate(e.target.value)} type="date" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
              <input required value={closeDate} onChange={(e) => setCloseDate(e.target.value)} type="date" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
              <textarea rows={2} value={otherEligibility} onChange={(e) => setOtherEligibility(e.target.value)} placeholder="Other eligibility requirements" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
              <textarea rows={2} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Additional instructions" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
              <input value={officialUrl} onChange={(e) => setOfficialUrl(e.target.value)} placeholder="Optional official company link" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
              <label className="flex items-center gap-2 text-xs text-muted">
                <input type="checkbox" checked={allowExceptions} onChange={(e) => setAllowExceptions(e.target.checked)} />
                Allow exceptions with review
              </label>
              <button type="submit" className="rounded-xl bg-primary px-5 py-2 text-xs font-semibold text-white md:col-span-2">
                Create Opportunity
              </button>
            </form>
          </SectionCard>

          {loading ? (
            <LoadingSkeleton rows={2} />
          ) : (
            <>
              {user?.role === 'admin' && (
                <SectionCard>
                  <h2 className="text-lg font-bold text-ink">Academic Verification — Overall View</h2>
                  {academicVerifications.length === 0 ? (
                    <p className="mt-3 text-sm text-muted">No academic verification requests.</p>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {academicVerifications.map((item) => (
                        <div key={item.id} className="rounded-xl border border-border bg-subtle p-4">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <p className="text-sm font-bold text-ink">
                                {item.studentName} · {item.usn}
                              </p>
                              <p className="mt-1 text-xs text-muted">
                                {item.branch} · Batch {item.batch} · CGPA {item.cgpa.toFixed(2)} ·
                                Backlogs {item.activeBacklogs}
                              </p>
                              <p className="mt-1 text-xs text-muted">
                                Submitted {new Date(item.submittedAt).toLocaleString()}
                              </p>
                            </div>
                            <StatusBadge
                              tone={
                                item.status === 'verified'
                                  ? 'approved'
                                  : item.status === 'rejected'
                                  ? 'rejected'
                                  : 'pending'
                              }
                            >
                              {item.status.toUpperCase()}
                            </StatusBadge>
                          </div>
                          {item.status === 'pending' && (
                            <div className="mt-3 flex flex-wrap gap-2">
                              <input
                                value={academicRejectReasons[item.id] ?? ''}
                                onChange={(event) =>
                                  setAcademicRejectReasons((current) => ({
                                    ...current,
                                    [item.id]: event.target.value,
                                  }))
                                }
                                placeholder="Admin override rejection reason"
                                className="min-w-[240px] flex-1 rounded-lg border border-border bg-card px-3 py-1.5 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => void reviewAcademicVerification(item, 'approved')}
                                className="rounded-lg bg-status-approved px-3 py-1.5 text-xs font-semibold text-card"
                              >
                                Approve Override
                              </button>
                              <button
                                type="button"
                                onClick={() => void reviewAcademicVerification(item, 'rejected')}
                                className="rounded-lg bg-status-rejected px-3 py-1.5 text-xs font-semibold text-card"
                              >
                                Reject Override
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </SectionCard>
              )}
              <SectionCard>
                <h2 className="text-lg font-bold text-ink">Placement Opportunities</h2>
                <div className="mt-4 grid gap-3">
                  {opportunities.map((opportunity) => (
                    <div key={opportunity.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-subtle px-4 py-3">
                      <div>
                        <p className="text-sm font-semibold text-ink">{opportunity.companyName} — {opportunity.jobTitle}</p>
                        <p className="mt-1 text-xs text-muted">Deadline {opportunity.applicationCloseDate} · Responsible: {opportunity.responsiblePublisherName || 'Not assigned'}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge tone={opportunity.status === 'open' ? 'approved' : 'neutral'}>{opportunity.status.toUpperCase()}</StatusBadge>
                        {opportunity.status !== 'open' && (
                          <button type="button" onClick={() => void publishOpportunity(opportunity.id)} className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white">Publish</button>
                        )}
                        {opportunity.status === 'open' && (
                          <button type="button" onClick={() => void closeOpportunity(opportunity.id)} className="rounded-lg border border-status-rejected/30 px-3 py-1.5 text-xs font-semibold text-status-rejected">Close</button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </SectionCard>

              <SectionCard>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-bold text-ink">Applications</h2>
                  <div className="grid gap-2 sm:grid-cols-5">
                    {(['company', 'role', 'branch', 'batch', 'status'] as const).map((key) => (
                      <input
                        key={key}
                        value={filters[key]}
                        onChange={(event) => setFilters((current) => ({ ...current, [key]: event.target.value }))}
                        placeholder={key[0].toUpperCase() + key.slice(1)}
                        className="rounded-lg border border-border bg-subtle px-2 py-1.5 text-xs"
                      />
                    ))}
                  </div>
                </div>
                <div className="mt-4 space-y-3">
                  {applications.map((application) => (
                    <div key={application.id} className="rounded-xl border border-border bg-subtle p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-bold text-ink">{application.studentName} · {application.usn}</p>
                          <p className="mt-1 text-xs text-muted">{application.companyName} — {application.jobTitle} · {application.branch} · Batch {application.batch}</p>
                          <p className="mt-1 text-xs text-muted">{application.email} · Submitted {new Date(application.submittedAt).toLocaleString()}</p>
                          <p className="mt-1 text-xs text-muted">CGPA {application.cgpa?.toFixed(2) ?? 'Not verified'} · Backlogs {application.activeBacklogs}</p>
                          {application.exceptionRequested && <p className="mt-1 text-xs font-semibold text-status-medium">Eligibility exception requested</p>}
                        </div>
                        <button type="button" onClick={() => downloadResume(application.id)} className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-ink">
                          <Download className="h-3.5 w-3.5" />
                          Resume
                        </button>
                      </div>
                      <div className="mt-3 grid gap-2 md:grid-cols-[1fr_1fr_180px]">
                        <textarea
                          rows={2}
                          value={remarks[application.id] ?? application.internalRemarks}
                          onChange={(event) => setRemarks((current) => ({ ...current, [application.id]: event.target.value }))}
                          placeholder="Internal remarks"
                          className="rounded-xl border border-border bg-card px-3 py-2 text-xs"
                        />
                        <select
                          value={application.status}
                          onChange={(event) => void updateStatus(application, event.target.value)}
                          className="h-10 rounded-xl border border-border bg-card px-3 py-2 text-xs"
                        >
                          <option value="submitted">Submitted</option>
                          <option value="under_review">Under Review</option>
                          <option value="shortlisted">Shortlisted</option>
                          <option value="rejected">Rejected</option>
                          <option value="selected">Selected</option>
                        </select>
                        <div className="space-y-1">
                          <p className="text-xs text-muted">
                            CGPA: <span className="font-semibold text-ink">{application.cgpa?.toFixed(2) ?? 'Not submitted'}</span>
                            {' · '}
                            <span className="uppercase">{application.cgpaVerificationStatus.replace('_', ' ')}</span>
                          </p>
                          <p className="text-xs text-muted">
                            Backlogs: <span className="font-semibold text-ink">{application.activeBacklogs}</span>
                            {' · '}
                            <span className="uppercase">{application.activeBacklogsVerificationStatus.replace('_', ' ')}</span>
                          </p>
                          <input
                            value={cgpaRemarks[application.id] ?? application.cgpaVerificationRemark ?? ''}
                            onChange={(event) =>
                              setCgpaRemarks((current) => ({
                                ...current,
                                [application.id]: event.target.value,
                              }))
                            }
                            placeholder="CGPA correction remark"
                            className="w-full rounded-lg border border-border bg-card px-2 py-1.5 text-xs"
                          />
                          <div className="grid grid-cols-2 gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                void verifyProfile(application.studentId, 'verified', undefined)
                              }
                              className="rounded-lg border border-status-approved/30 px-2 py-1.5 text-xs font-semibold text-status-approved"
                            >
                              Approve CGPA
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void verifyProfile(
                                  application.studentId,
                                  'rejected',
                                  undefined,
                                  cgpaRemarks[application.id] ?? '',
                                )
                              }
                              className="rounded-lg border border-status-rejected/30 px-2 py-1.5 text-xs font-semibold text-status-rejected"
                            >
                              Reject CGPA
                            </button>
                          </div>
                          <input
                            value={
                              backlogRemarks[application.id] ??
                              application.activeBacklogsVerificationRemark ??
                              ''
                            }
                            onChange={(event) =>
                              setBacklogRemarks((current) => ({
                                ...current,
                                [application.id]: event.target.value,
                              }))
                            }
                            placeholder="Backlog correction remark"
                            className="w-full rounded-lg border border-border bg-card px-2 py-1.5 text-xs"
                          />
                          <div className="grid grid-cols-2 gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                void verifyProfile(application.studentId, undefined, 'verified')
                              }
                              className="rounded-lg border border-status-approved/30 px-2 py-1.5 text-xs font-semibold text-status-approved"
                            >
                              Approve Backlogs
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void verifyProfile(
                                  application.studentId,
                                  undefined,
                                  'rejected',
                                  undefined,
                                  backlogRemarks[application.id] ?? '',
                                )
                              }
                              className="rounded-lg border border-status-rejected/30 px-2 py-1.5 text-xs font-semibold text-status-rejected"
                            >
                              Reject Backlogs
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </SectionCard>
            </>
          )}
        </div>
      )}
    </ProtectedRoute>
  );
}

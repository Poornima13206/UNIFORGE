'use client';

import { useCallback, useEffect, useState } from 'react';
import { Briefcase, CalendarDays, CheckCircle2, Clock3, GraduationCap, Upload } from 'lucide-react';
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

interface Opportunity {
  id: string;
  companyName: string;
  companyLogoUrl: string | null;
  jobTitle: string;
  companyDescription: string;
  jobDescription: string;
  eligibleBatches: number[];
  eligibleBranches: Array<{ id: string; code: string; name: string }>;
  minimumCgpa: number | null;
  maximumBacklogs: number | null;
  requiredSkills: string[];
  otherEligibilityRequirements: string;
  salaryOrStipend: string;
  companyVisitDate: string | null;
  applicationOpenDate: string;
  applicationCloseDate: string;
  additionalInstructions: string;
  officialCompanyUrl: string | null;
  allowExceptions: boolean;
  status: 'upcoming' | 'open' | 'closed' | 'completed';
  applicationStatus: string | null;
  eligibility: { eligible: boolean; reasons: string[] } | null;
}

interface StudentProfile {
  id: string;
  email: string;
  usn: string;
  fullName: string;
  branch: string;
  batch: number;
  skills: string[];
  cgpa: number | null;
  activeBacklogs: number;
  cgpaVerifiedAt: string | null;
  activeBacklogsVerifiedAt: string | null;
}

interface PlacementProfileSubmission {
  cgpa: number | null;
  activeBacklogs: number;
  cgpaStatus: 'not_submitted' | 'pending' | 'verified' | 'rejected' | 'due';
  activeBacklogsStatus: 'not_submitted' | 'pending' | 'verified' | 'rejected' | 'due';
  cgpaSubmittedAt: string | null;
  activeBacklogsSubmittedAt: string | null;
  cgpaRemark: string;
  activeBacklogsRemark: string;
}

interface MyApplication {
  id: string;
  opportunityId: string;
  status: string;
  submittedAt: string;
  reviewedAt: string | null;
  companyName: string;
  jobTitle: string;
  applicationCloseDate: string;
}

export default function StudentPlacementPage() {
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [applications, setApplications] = useState<MyApplication[]>([]);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [selected, setSelected] = useState<Opportunity | null>(null);
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [companyFilter, setCompanyFilter] = useState('');
  const [batchFilter, setBatchFilter] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [technicalSkills, setTechnicalSkills] = useState('');
  const [experienceProjects, setExperienceProjects] = useState('');
  const [additionalInfo, setAdditionalInfo] = useState('');
  const [resume, setResume] = useState<File | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [submission, setSubmission] = useState<PlacementProfileSubmission | null>(null);
  const [submissionCgpa, setSubmissionCgpa] = useState('');
  const [submissionBacklogs, setSubmissionBacklogs] = useState('');
  const [submittingProfile, setSubmittingProfile] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (companyFilter) params.set('company', companyFilter);
      if (batchFilter) params.set('batch', batchFilter);
      if (branchFilter) params.set('branch', branchFilter);
      if (statusFilter) params.set('status', statusFilter);
      const suffix = params.toString() ? `?${params.toString()}` : '';
      const [opportunityRes, applicationRes, profileRes, submissionRes] = await Promise.all([
        apiFetch<Opportunity[]>(`/placements/opportunities${suffix}`),
        apiFetch<MyApplication[]>('/placements/my-applications'),
        apiFetch<StudentProfile>('/student/profile'),
        apiFetch<PlacementProfileSubmission>('/placements/profile-submission'),
      ]);
      setOpportunities(opportunityRes);
      setApplications(applicationRes);
      setProfile(profileRes);
      setSubmission(submissionRes);
      setSubmissionCgpa(
        submissionRes.cgpa !== null ? String(submissionRes.cgpa) : '',
      );
      setSubmissionBacklogs(String(submissionRes.activeBacklogs ?? 0));
      setTechnicalSkills((profileRes.skills ?? []).join(', '));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load placements');
    } finally {
      setLoading(false);
    }
  }, [companyFilter, batchFilter, branchFilter, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const openOpportunity = async (opportunity: Opportunity) => {
    setError(null);
    setSuccess(null);
    setConfirmed(false);
    setResume(null);
    try {
      const detail = await apiFetch<Opportunity>(`/placements/opportunities/${opportunity.id}`);
      setSelected(detail);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load placement details');
    }
  };

  const onApply = async () => {
    if (!selected || !resume || !confirmed) return;
    setApplying(true);
    setError(null);
    setSuccess(null);
    try {
      const form = new FormData();
      form.append('technicalSkills', JSON.stringify(
        technicalSkills.split(',').map((skill) => skill.trim()).filter(Boolean),
      ));
      form.append('experienceProjects', experienceProjects);
      form.append('additionalInfo', additionalInfo);
      form.append('resume', resume);
      const res = await apiFetch<{ id: string; message: string }>(
        `/placements/opportunities/${selected.id}/apply`,
        { method: 'POST', body: form },
      );
      setSuccess(res.message);
      setSelected(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Application submission failed');
    } finally {
      setApplying(false);
    }
  };

  const submitProfileVerification = async () => {
    const cgpa = Number(submissionCgpa);
    const activeBacklogs = Number(submissionBacklogs);
    if (!Number.isFinite(cgpa) || cgpa < 0 || cgpa > 10) {
      setError('CGPA must be between 0 and 10.');
      return;
    }
    if (!Number.isInteger(activeBacklogs) || activeBacklogs < 0) {
      setError('Active backlog count must be 0 or higher.');
      return;
    }
    setSubmittingProfile(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch<{ message: string }>('/placements/profile-submission', {
        method: 'POST',
        body: JSON.stringify({ cgpa, activeBacklogs }),
      });
      setSuccess(
        "Academic details submitted successfully. Waiting for your assigned Proctor's verification.",
      );
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to submit placement profile');
    } finally {
      setSubmittingProfile(false);
    }
  };

  const downloadOwnResume = async (applicationId: string) => {
    const apiOrigin = (
      process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api/v1'
    ).replace(/\/api\/v1$/, '');
    window.open(
      `${apiOrigin}/api/v1/placements/applications/${applicationId}/resume`,
      '_blank',
      'noopener,noreferrer',
    );
  };

  return (
    <ProtectedRoute allowedRoles={['student']}>
      <div className="space-y-6">
        <PageHeader
          badge="INTERNAL CAMPUS OPPORTUNITIES"
          title="Campus Placements"
          subtitle="Explore verified college placement opportunities and track your applications."
          icon={<Briefcase className="h-6 w-6 text-white" />}
        />

        {error && <ErrorBanner message={error} onRetry={() => void load()} />}
        {success && <SuccessBanner message={success} />}

        <SectionCard className="grid gap-3 md:grid-cols-4">
          <input
            value={companyFilter}
            onChange={(event) => setCompanyFilter(event.target.value)}
            placeholder="Company"
            className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm text-ink"
          />
          <input
            value={batchFilter}
            onChange={(event) => setBatchFilter(event.target.value)}
            placeholder="Eligible batch"
            className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm text-ink"
          />
          <input
            value={branchFilter}
            onChange={(event) => setBranchFilter(event.target.value)}
            placeholder="Branch code"
            className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm text-ink"
          />
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm text-ink"
          >
            <option value="">All statuses</option>
            <option value="upcoming">Upcoming</option>
            <option value="open">Open</option>
            <option value="closed">Closed</option>
            <option value="completed">Completed</option>
          </select>
        </SectionCard>

        {submission && (
          <SectionCard>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-ink">Placement Profile Verification</h2>
                <p className="mt-1 text-xs text-muted">
                  Submit or correct your academic details for placement eligibility review.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <StatusBadge
                  tone={
                    submission.cgpaStatus === 'verified'
                      ? 'approved'
                      : submission.cgpaStatus === 'rejected'
                      ? 'rejected'
                      : submission.cgpaStatus === 'pending'
                      ? 'pending'
                      : 'neutral'
                  }
                >
                  CGPA: {submission.cgpaStatus.replace('_', ' ').toUpperCase()}
                </StatusBadge>
                <StatusBadge
                  tone={
                    submission.activeBacklogsStatus === 'verified'
                      ? 'approved'
                      : submission.activeBacklogsStatus === 'rejected'
                      ? 'rejected'
                      : submission.activeBacklogsStatus === 'pending'
                      ? 'pending'
                      : 'neutral'
                  }
                >
                  Backlogs: {submission.activeBacklogsStatus.replace('_', ' ').toUpperCase()}
                </StatusBadge>
              </div>
            </div>

            {submission.cgpaStatus === 'pending' ||
            submission.activeBacklogsStatus === 'pending' ? (
              <p className="mt-3 text-xs font-medium text-status-medium">
                Eligibility cannot be confirmed until pending CGPA or backlog values are verified.
              </p>
            ) : null}
            {submission.cgpaStatus === 'rejected' && submission.cgpaRemark && (
              <p className="mt-2 text-xs text-status-rejected">
                CGPA correction: {submission.cgpaRemark}
              </p>
            )}
            {submission.activeBacklogsStatus === 'rejected' &&
              submission.activeBacklogsRemark && (
                <p className="mt-1 text-xs text-status-rejected">
                  Backlog correction: {submission.activeBacklogsRemark}
                </p>
              )}

            <div className="mt-4 grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
              <label className="text-xs font-semibold text-ink">
                Enter your CGPA (0–10)
                <input
                  type="number"
                  min="0"
                  max="10"
                  step="0.01"
                  value={submissionCgpa}
                  onChange={(event) => setSubmissionCgpa(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-subtle px-3 py-2 text-sm"
                />
              </label>
              <label className="text-xs font-semibold text-ink">
                Enter your current active backlog count (0 or higher)
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={submissionBacklogs}
                  onChange={(event) => setSubmissionBacklogs(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-subtle px-3 py-2 text-sm"
                />
              </label>
              <button
                type="button"
                disabled={
                  submittingProfile ||
                  submission?.cgpaStatus === 'pending' ||
                  submission?.activeBacklogsStatus === 'pending' ||
                  (submission?.cgpaStatus === 'verified' &&
                    submission?.activeBacklogsStatus === 'verified')
                }
                onClick={() => void submitProfileVerification()}
                className="rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submittingProfile
                  ? 'Submitting...'
                  : submission?.cgpaStatus === 'pending' ||
                    submission?.activeBacklogsStatus === 'pending'
                  ? 'Pending Proctor Verification'
                  : submission?.cgpaStatus === 'verified' &&
                    submission?.activeBacklogsStatus === 'verified'
                  ? 'Verified Values Locked'
                  : submission?.cgpaStatus === 'due' ||
                    submission?.activeBacklogsStatus === 'due'
                  ? 'Submit Re-verification'
                  : 'Submit for Verification'}
              </button>
            </div>
          </SectionCard>
        )}

        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : opportunities.length === 0 ? (
          <SectionCard>
            <EmptyState
              icon={<Briefcase className="h-6 w-6" />}
              title="No placement opportunities"
              description="Published campus opportunities will appear here."
            />
          </SectionCard>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {opportunities.map((opportunity) => (
              <SectionCard key={opportunity.id} interactive>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs text-muted">{opportunity.companyName}</p>
                    <h2 className="mt-1 text-lg font-bold text-ink">{opportunity.jobTitle}</h2>
                  </div>
                  <StatusBadge
                    tone={
                      opportunity.status === 'open'
                        ? 'approved'
                        : opportunity.status === 'closed'
                        ? 'rejected'
                        : 'neutral'
                    }
                  >
                    {opportunity.status.toUpperCase()}
                  </StatusBadge>
                </div>
                <div className="mt-4 grid gap-2 text-xs text-muted sm:grid-cols-2">
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays className="h-3.5 w-3.5" />
                    Visit: {opportunity.companyVisitDate || 'To be announced'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock3 className="h-3.5 w-3.5" />
                    Deadline: {opportunity.applicationCloseDate}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <GraduationCap className="h-3.5 w-3.5" />
                    Batch: {opportunity.eligibleBatches.join(', ') || 'All batches'}
                  </span>
                  <span>CGPA: {opportunity.minimumCgpa?.toFixed(2) ?? 'Not specified'}</span>
                </div>
                <p className="mt-3 text-xs text-muted">
                  Branches:{' '}
                  {opportunity.eligibleBranches.map((branch) => branch.code).join(', ') ||
                    'All branches'}
                </p>
                <p className="mt-2 text-xs text-muted">
                  Skills: {opportunity.requiredSkills.join(', ') || 'Not specified'}
                </p>
                {opportunity.applicationStatus && (
                  <p className="mt-3 font-mono text-xs font-semibold text-primary">
                    Your application: {opportunity.applicationStatus.replace('_', ' ').toUpperCase()}
                  </p>
                )}
                {opportunity.eligibility && !opportunity.eligibility.eligible && (
                  <p className="mt-3 text-xs text-status-rejected">
                    {opportunity.eligibility.reasons.join(' · ')}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => void openOpportunity(opportunity)}
                  className="mt-4 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover"
                >
                  View Details
                </button>
              </SectionCard>
            ))}
          </div>
        )}

        <SectionCard>
          <h2 className="text-lg font-bold text-ink">My Applications</h2>
          {applications.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No placement applications submitted yet.</p>
          ) : (
            <div className="mt-4 space-y-2">
              {applications.map((application) => (
                <div
                  key={application.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-subtle px-4 py-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      {application.companyName} — {application.jobTitle}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-muted">
                      Submitted {new Date(application.submittedAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge tone={application.status === 'selected' ? 'approved' : 'info'}>
                      {application.status.replace('_', ' ').toUpperCase()}
                    </StatusBadge>
                    <button
                      type="button"
                      onClick={() => downloadOwnResume(application.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-ink"
                    >
                      <Upload className="h-3 w-3" />
                      Resume
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        {selected && profile && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-deep/60 p-4">
            <SectionCard className="max-h-[90vh] w-full max-w-3xl overflow-y-auto">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs text-primary">{selected.companyName}</p>
                  <h2 className="mt-1 text-xl font-bold text-ink">{selected.jobTitle}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded-lg border border-border px-3 py-1.5 text-xs text-ink"
                >
                  Close
                </button>
              </div>

              <div className="mt-5 grid gap-3 text-sm md:grid-cols-2">
                <div className="rounded-xl bg-subtle p-3">
                  <p className="text-xs text-muted">Name</p>
                  <p className="font-semibold text-ink">{profile.fullName}</p>
                </div>
                <div className="rounded-xl bg-subtle p-3">
                  <p className="text-xs text-muted">USN</p>
                  <p className="font-mono font-semibold text-ink">{profile.usn}</p>
                </div>
                <div className="rounded-xl bg-subtle p-3">
                  <p className="text-xs text-muted">College email</p>
                  <p className="font-semibold text-ink">{profile.email}</p>
                </div>
                <div className="rounded-xl bg-subtle p-3">
                  <p className="text-xs text-muted">Branch / Batch</p>
                  <p className="font-semibold text-ink">{profile.branch} / {profile.batch}</p>
                </div>
                <div className="rounded-xl bg-subtle p-3">
                  <p className="text-xs text-muted">Verified CGPA</p>
                  <p className="font-semibold text-ink">
                    {profile.cgpa?.toFixed(2) ?? 'Not verified'}
                  </p>
                </div>
                <div className="rounded-xl bg-subtle p-3">
                  <p className="text-xs text-muted">Verified active backlogs</p>
                  <p className="font-semibold text-ink">{profile.activeBacklogs}</p>
                </div>
              </div>

              {selected.eligibility?.reasons.length ? (
                <div className="mt-4 rounded-xl border border-status-rejected/30 bg-status-rejected/5 p-3">
                  <p className="text-sm font-semibold text-status-rejected">Eligibility review</p>
                  <ul className="mt-2 list-disc pl-5 text-xs text-muted">
                    {selected.eligibility.reasons.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-status-approved">
                  <CheckCircle2 className="h-4 w-4" />
                  Eligible to apply
                </p>
              )}

              {selected.applicationStatus ? (
                <p className="mt-5 text-sm font-semibold text-primary">
                  Application already submitted: {selected.applicationStatus.replace('_', ' ')}
                </p>
              ) : (
                <div className="mt-5 space-y-3">
                  <label className="block text-xs font-semibold text-ink">Technical skills</label>
                  <input
                    value={technicalSkills}
                    onChange={(event) => setTechnicalSkills(event.target.value)}
                    className="w-full rounded-xl border border-border bg-subtle px-3 py-2 text-sm text-ink"
                  />
                  <label className="block text-xs font-semibold text-ink">Relevant experience/projects</label>
                  <textarea
                    rows={3}
                    value={experienceProjects}
                    onChange={(event) => setExperienceProjects(event.target.value)}
                    className="w-full rounded-xl border border-border bg-subtle px-3 py-2 text-sm text-ink"
                  />
                  <label className="block text-xs font-semibold text-ink">Additional information</label>
                  <textarea
                    rows={2}
                    value={additionalInfo}
                    onChange={(event) => setAdditionalInfo(event.target.value)}
                    className="w-full rounded-xl border border-border bg-subtle px-3 py-2 text-sm text-ink"
                  />
                  <label className="block text-xs font-semibold text-ink">Resume PDF (maximum 5 MB)</label>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={(event) => setResume(event.target.files?.[0] ?? null)}
                    className="block w-full text-xs text-muted"
                  />
                  <label className="flex items-start gap-2 text-xs text-muted">
                    <input
                      type="checkbox"
                      checked={confirmed}
                      onChange={(event) => setConfirmed(event.target.checked)}
                    />
                    I confirm that the information submitted is accurate.
                  </label>
                  <button
                    type="button"
                    disabled={
                      applying ||
                      !resume ||
                      !confirmed ||
                      (!selected.allowExceptions && !selected.eligibility?.eligible)
                    }
                    onClick={() => void onApply()}
                    className="rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {applying ? 'Submitting...' : 'Submit Application'}
                  </button>
                </div>
              )}
            </SectionCard>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}

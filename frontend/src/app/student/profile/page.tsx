'use client';

import {
  Eye,
  Globe,
  GraduationCap,
  KeyRound,
  Lock,
  Save,
  Shield,
  Sparkles,
  User,
} from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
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

interface StudentProfileResponse {
  email: string;
  usn: string;
  fullName: string;
  collegeName?: string;
  branch: string;
  branchName: string;
  year: number;
  currentSemester: number;
  section: string;
  batch: number;
  proctorName: string | null;
  bio: string;
  headline: string;
  avatarUrl: string;
  skills: string[];
  interests: string[];
  githubUrl: string;
  linkedinUrl: string;
  portfolioUrl: string;
  hideFromLeaderboard: boolean;
  profileVisibility: 'college' | 'connections' | 'private';
  portfolioVisibility: boolean;
  contactVisibility: boolean;
  cgpa: number | null;
  activeBacklogs: number;
  cgpaVerifiedAt: string | null;
  activeBacklogsVerifiedAt: string | null;
  cgpaVerificationStatus: 'not_submitted' | 'pending' | 'verified' | 'rejected' | 'due';
  activeBacklogsVerificationStatus: 'not_submitted' | 'pending' | 'verified' | 'rejected' | 'due';
  cgpaVerificationRemark: string;
  activeBacklogsVerificationRemark: string;
}

interface PasswordForm {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export default function StudentProfilePage() {
  const { refreshUser } = useAuth();
  const [meta, setMeta] = useState<StudentProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);

  const [fullName, setFullName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [interestsText, setInterestsText] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [hideFromLeaderboard, setHideFromLeaderboard] = useState(false);
  const [profileVisibility, setProfileVisibility] = useState<'college' | 'connections' | 'private'>(
    'college',
  );
  const [portfolioVisibility, setPortfolioVisibility] = useState(true);
  const [contactVisibility, setContactVisibility] = useState(false);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const passwordForm = useForm<PasswordForm>();

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await apiFetch<StudentProfileResponse>('/student/profile');
        setMeta(res);
        setFullName(res.fullName ?? '');
        setAvatarUrl(res.avatarUrl ?? '');
        setHeadline(res.headline ?? '');
        setBio(res.bio ?? '');
        setSkillsText((res.skills ?? []).join(', '));
        setInterestsText((res.interests ?? []).join(', '));
        setGithubUrl(res.githubUrl ?? '');
        setLinkedinUrl(res.linkedinUrl ?? '');
        setPortfolioUrl(res.portfolioUrl ?? '');
        setHideFromLeaderboard(Boolean(res.hideFromLeaderboard));
        setProfileVisibility(res.profileVisibility ?? 'college');
        setPortfolioVisibility(res.portfolioVisibility ?? true);
        setContactVisibility(res.contactVisibility ?? false);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Failed to load profile');
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  const parsedSkills = skillsText
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const parsedInterests = interestsText
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const onSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setFeedback(null);
    setError(null);
    try {
      await apiFetch('/student/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: fullName.trim(),
          avatarUrl: avatarUrl.trim(),
          headline: headline.trim(),
          bio: bio.trim(),
          skills: parsedSkills,
          interests: parsedInterests,
          githubUrl: githubUrl.trim(),
          linkedinUrl: linkedinUrl.trim(),
          portfolioUrl: portfolioUrl.trim(),
          hideFromLeaderboard,
          profileVisibility,
          portfolioVisibility,
          contactVisibility,
        }),
      });
      await refreshUser();
      setFeedback('Profile and privacy preferences saved.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const onChangePassword = async (values: PasswordForm) => {
    setFeedback(null);
    setError(null);
    if (values.newPassword !== values.confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    try {
      await apiFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: values.currentPassword,
          newPassword: values.newPassword,
        }),
      });
      passwordForm.reset();
      setFeedback('Password updated securely.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to change password');
    }
  };

  const initials = fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <ProtectedRoute allowedRoles={['student']}>
      <div className="space-y-6">
        <PageHeader
          badge="Student Identity & Privacy"
          title="Profile & Settings"
          subtitle="Review admin-managed academic records, customize your engineering profile and social links, control leaderboard/portfolio visibility, and manage account security."
          icon={<User className="h-6 w-6 text-white" />}
        />

        {error && <ErrorBanner message={error} />}
        {feedback && <SuccessBanner message={feedback} />}

        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : (
          meta && (
            <div className="grid gap-6 lg:grid-cols-12">
              {/* Left 7 cols: Academic Info + Editable Profile */}
              <div className="space-y-6 lg:col-span-7">
                {/* A. Academic Information (Read-only) */}
                <SectionCard>
                  <div className="flex items-center justify-between border-b border-border pb-3">
                    <div className="flex items-center gap-2">
                      <GraduationCap className="h-4 w-4 text-primary" />
                      <h2 className="text-base font-bold text-ink">
                        Academic Information (Admin-Managed)
                      </h2>
                    </div>
                    <StatusBadge tone="neutral">
                      <Lock className="h-3 w-3" />
                      Read-Only
                    </StatusBadge>
                  </div>

                  <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
                    <div className="rounded-xl border border-border bg-subtle p-3">
                      <dt className="text-xs text-muted">USN</dt>
                      <dd className="mt-0.5 font-mono font-bold text-ink">{meta.usn}</dd>
                    </div>
                    <div className="rounded-xl border border-border bg-subtle p-3">
                      <dt className="text-xs text-muted">College Email</dt>
                      <dd className="mt-0.5 font-mono text-xs font-semibold text-ink">
                        {meta.email}
                      </dd>
                    </div>
                    <div className="rounded-xl border border-border bg-subtle p-3">
                      <dt className="text-xs text-muted">Branch</dt>
                      <dd className="mt-0.5 font-semibold text-ink">
                        {meta.branch} ({meta.branchName})
                      </dd>
                    </div>
                    <div className="rounded-xl border border-border bg-subtle p-3">
                      <dt className="text-xs text-muted">Year & Semester</dt>
                      <dd className="mt-0.5 font-semibold text-ink">
                        Year {meta.year} · Semester {meta.currentSemester}
                      </dd>
                    </div>
                    <div className="rounded-xl border border-border bg-subtle p-3">
                      <dt className="text-xs text-muted">Section & Batch</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-ink">
                        Section {meta.section} · Batch {meta.batch}
                      </dd>
                    </div>
                    <div className="rounded-xl border border-border bg-subtle p-3">
                      <dt className="text-xs text-muted">Assigned Proctor</dt>
                      <dd className="mt-0.5 font-semibold text-ink">
                        {meta.proctorName ?? 'Not assigned yet'}
                      </dd>
                    </div>
                    <div className="rounded-xl border border-border bg-subtle p-3">
                      <dt className="text-xs text-muted">Verified CGPA</dt>
                      <dd className="mt-0.5 font-mono font-bold text-ink">
                        {meta.cgpa !== null && meta.cgpa !== undefined
                          ? meta.cgpa.toFixed(2)
                          : 'Not verified'}
                      </dd>
                      <dd className="mt-1 text-xs font-semibold text-primary">
                        CGPA Status: {meta.cgpaVerificationStatus?.replace('_', ' ').toUpperCase() ?? 'NOT SUBMITTED'}
                      </dd>
                    </div>
                    <div className="rounded-xl border border-border bg-subtle p-3">
                      <dt className="text-xs text-muted">Verified Active Backlogs</dt>
                      <dd className="mt-0.5 font-mono font-bold text-ink">
                        {meta.activeBacklogs ?? 0}
                      </dd>
                      <dd className="mt-1 text-xs font-semibold text-primary">
                        Backlog Status: {meta.activeBacklogsVerificationStatus?.replace('_', ' ').toUpperCase() ?? 'NOT SUBMITTED'}
                      </dd>
                    </div>
                  </dl>
                </SectionCard>

                {/* B & C: Editable Profile & Privacy */}
                <SectionCard>
                  <form onSubmit={onSaveProfile} className="space-y-4">
                    <div className="flex items-center gap-2 border-b border-border pb-3">
                      <Sparkles className="h-4 w-4 text-primary" />
                      <h2 className="text-base font-bold text-ink">Editable Profile & Privacy</h2>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-ink">Full Name *</label>
                        <input
                          required
                          minLength={2}
                          maxLength={120}
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-ink">
                          Profile Picture URL
                        </label>
                        <input
                          type="url"
                          value={avatarUrl}
                          onChange={(e) => setAvatarUrl(e.target.value)}
                          placeholder="https://.../avatar.png"
                          className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-ink">
                        Professional Headline
                      </label>
                      <input
                        maxLength={160}
                        value={headline}
                        onChange={(e) => setHeadline(e.target.value)}
                        placeholder="e.g. Software Engineering Student · Competitive Programmer"
                        className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-ink">Bio</label>
                      <textarea
                        rows={3}
                        maxLength={500}
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        placeholder="Tell peers and recruiters what you are learning and building..."
                        className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                      />
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-ink">
                          Skills (comma-separated)
                        </label>
                        <input
                          value={skillsText}
                          onChange={(e) => setSkillsText(e.target.value)}
                          placeholder="TypeScript, React, Java, SQL"
                          className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-ink">
                          Interests (comma-separated)
                        </label>
                        <input
                          value={interestsText}
                          onChange={(e) => setInterestsText(e.target.value)}
                          placeholder="Systems, AI Agents, Open Source"
                          className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-3">
                      <div>
                        <label className="block text-xs font-semibold text-ink">GitHub URL</label>
                        <input
                          type="url"
                          value={githubUrl}
                          onChange={(e) => setGithubUrl(e.target.value)}
                          placeholder="https://github.com/..."
                          className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-ink">LinkedIn URL</label>
                        <input
                          type="url"
                          value={linkedinUrl}
                          onChange={(e) => setLinkedinUrl(e.target.value)}
                          placeholder="https://linkedin.com/in/..."
                          className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-ink">Portfolio URL</label>
                        <input
                          type="url"
                          value={portfolioUrl}
                          onChange={(e) => setPortfolioUrl(e.target.value)}
                          placeholder="https://..."
                          className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Privacy Controls */}
                    <div className="space-y-3 rounded-2xl border border-border bg-subtle p-4">
                      <div className="flex items-center gap-2">
                        <Shield className="h-4 w-4 text-primary" />
                        <h3 className="text-xs font-bold uppercase tracking-wider text-ink">
                          Privacy Settings
                        </h3>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-muted">
                          Profile Visibility in Directory & Feed
                        </label>
                        <select
                          value={profileVisibility}
                          onChange={(e) =>
                            setProfileVisibility(
                              e.target.value as 'college' | 'connections' | 'private',
                            )
                          }
                          className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-xs font-medium text-ink"
                        >
                          <option value="college">Visible to College Peers</option>
                          <option value="connections">Visible to Accepted Connections</option>
                          <option value="private">Private (Hidden from Peer Discovery & Feed)</option>
                        </select>
                      </div>

                      <label className="flex items-center gap-2 text-xs text-ink">
                        <input
                          type="checkbox"
                          checked={hideFromLeaderboard}
                          onChange={(e) => setHideFromLeaderboard(e.target.checked)}
                        />
                        Hide me from public leaderboards (own rank always visible to you)
                      </label>

                      <label className="flex items-center gap-2 text-xs text-ink">
                        <input
                          type="checkbox"
                          checked={portfolioVisibility}
                          onChange={(e) => setPortfolioVisibility(e.target.checked)}
                        />
                        Allow shared portfolio entries to appear on verified resume links
                      </label>

                      <label className="flex items-center gap-2 text-xs text-ink">
                        <input
                          type="checkbox"
                          checked={contactVisibility}
                          onChange={(e) => setContactVisibility(e.target.checked)}
                        />
                        Allow accepted peers / recruiters to view shared contact details when enabled
                      </label>
                    </div>

                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
                    >
                      <Save className="h-4 w-4" />
                      {savingProfile ? 'Saving Changes...' : 'Save Profile & Privacy'}
                    </button>
                  </form>
                </SectionCard>
              </div>

              {/* Right 5 cols: Profile Preview + Security */}
              <div className="space-y-6 lg:col-span-5">
                {/* Profile Preview */}
                <SectionCard>
                  <div className="flex items-center justify-between border-b border-border pb-3">
                    <div className="flex items-center gap-2">
                      <Eye className="h-4 w-4 text-primary" />
                      <h2 className="text-base font-bold text-ink">Live Profile Preview</h2>
                    </div>
                    <StatusBadge tone={profileVisibility === 'private' ? 'pending' : 'approved'}>
                      {profileVisibility}
                    </StatusBadge>
                  </div>

                  <div className="mt-4 rounded-2xl border border-border bg-subtle p-5">
                    <div className="flex items-center gap-3.5">
                      {avatarUrl ? (
                        <img
                          src={avatarUrl}
                          alt={fullName}
                          className="h-14 w-14 rounded-2xl border border-border object-cover"
                        />
                      ) : (
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-primary-soft font-mono text-base font-bold text-white">
                          {initials || 'U'}
                        </div>
                      )}
                      <div className="min-w-0">
                        <h3 className="truncate text-lg font-bold text-ink">
                          {fullName || meta.fullName}
                        </h3>
                        <p className="font-mono text-xs text-muted">
                          {meta.usn} · {meta.branch} Y{meta.year}-{meta.section}
                        </p>
                        {headline && (
                          <p className="mt-0.5 truncate text-xs font-semibold text-primary">
                            {headline}
                          </p>
                        )}
                      </div>
                    </div>

                    {bio && <p className="mt-3 text-xs leading-relaxed text-ink">{bio}</p>}

                    {parsedSkills.length > 0 && (
                      <div className="mt-3">
                        <p className="text-[11px] font-semibold uppercase text-muted">Skills</p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {parsedSkills.map((s) => (
                            <span
                              key={s}
                              className="rounded-lg border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-ink"
                            >
                              {s}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {parsedInterests.length > 0 && (
                      <div className="mt-3">
                        <p className="text-[11px] font-semibold uppercase text-muted">Interests</p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {parsedInterests.map((i) => (
                            <span
                              key={i}
                              className="rounded-lg bg-primary-tint px-2 py-0.5 text-[11px] font-medium text-primary"
                            >
                              {i}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {(githubUrl || linkedinUrl || portfolioUrl) && (
                      <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-3 text-xs">
                        {githubUrl && (
                          <a
                            href={githubUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                          >
                            <Globe className="h-3 w-3" /> GitHub
                          </a>
                        )}
                        {linkedinUrl && (
                          <a
                            href={linkedinUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                          >
                            <Globe className="h-3 w-3" /> LinkedIn
                          </a>
                        )}
                        {portfolioUrl && (
                          <a
                            href={portfolioUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                          >
                            <Globe className="h-3 w-3" /> Portfolio
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                </SectionCard>

                {/* D. Security (Change Password) */}
                <SectionCard>
                  <div className="flex items-center gap-2 border-b border-border pb-3">
                    <KeyRound className="h-4 w-4 text-primary" />
                    <h2 className="text-base font-bold text-ink">Security · Change Password</h2>
                  </div>

                  <form
                    onSubmit={passwordForm.handleSubmit(onChangePassword)}
                    className="mt-4 space-y-3"
                  >
                    <div>
                      <label className="block text-xs font-semibold text-ink">
                        Current Password
                      </label>
                      <input
                        type="password"
                        {...passwordForm.register('currentPassword', {
                          required: 'Current password is required',
                        })}
                        className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                      />
                      {passwordForm.formState.errors.currentPassword && (
                        <p className="mt-1 text-xs text-status-rejected">
                          {passwordForm.formState.errors.currentPassword.message}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-ink">
                        New Password (min 8 chars)
                      </label>
                      <input
                        type="password"
                        {...passwordForm.register('newPassword', {
                          required: 'New password is required',
                          minLength: { value: 8, message: 'Minimum 8 characters required' },
                        })}
                        className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                      />
                      {passwordForm.formState.errors.newPassword && (
                        <p className="mt-1 text-xs text-status-rejected">
                          {passwordForm.formState.errors.newPassword.message}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-ink">
                        Confirm New Password
                      </label>
                      <input
                        type="password"
                        {...passwordForm.register('confirmPassword', {
                          required: 'Please confirm your new password',
                        })}
                        className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={passwordForm.formState.isSubmitting}
                      className="w-full rounded-xl border border-primary bg-primary-tint px-4 py-2 text-xs font-semibold text-primary hover:bg-primary hover:text-white disabled:opacity-50"
                    >
                      {passwordForm.formState.isSubmitting ? 'Updating...' : 'Update Password'}
                    </button>
                  </form>
                </SectionCard>
              </div>
            </div>
          )
        )}
      </div>
    </ProtectedRoute>
  );
}

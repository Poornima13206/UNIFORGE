'use client';

import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useAuth } from '@/components/AuthProvider';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { ApiError, apiFetch } from '@/lib/api';

interface ProfileForm {
  fullName: string;
  bio: string;
  hideFromLeaderboard: boolean;
}

interface PasswordForm {
  currentPassword: string;
  newPassword: string;
}

export default function StudentProfilePage() {
  const { refreshUser } = useAuth();
  const [meta, setMeta] = useState<{
    email: string;
    usn: string;
    branch: string;
    branchName: string;
    year: number;
    currentSemester: number;
    section: string;
    batch: number;
    proctorName: string | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const profileForm = useForm<ProfileForm>();
  const passwordForm = useForm<PasswordForm>();

  useEffect(() => {
    async function load() {
      try {
        const res = await apiFetch<{
          email: string;
          usn: string;
          fullName: string;
          branch: string;
          branchName: string;
          year: number;
          currentSemester: number;
          section: string;
          batch: number;
          proctorName: string | null;
          bio: string;
          hideFromLeaderboard: boolean;
        }>('/student/profile');
        setMeta(res);
        profileForm.reset({
          fullName: res.fullName,
          bio: res.bio,
          hideFromLeaderboard: res.hideFromLeaderboard,
        });
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Failed to load profile');
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [profileForm]);

  const onSaveProfile = async (values: ProfileForm) => {
    setFeedback(null);
    setError(null);
    try {
      await apiFetch('/student/profile', {
        method: 'PATCH',
        body: JSON.stringify(values),
      });
      await refreshUser();
      setFeedback('Profile updated.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update profile');
    }
  };

  const onChangePassword = async (values: PasswordForm) => {
    setFeedback(null);
    setError(null);
    try {
      await apiFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      passwordForm.reset();
      setFeedback('Password changed successfully.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to change password');
    }
  };

  return (
    <ProtectedRoute allowedRoles={['student']}>
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold text-ink">Profile & Settings</h1>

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

        {loading || !meta ? (
          <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted">
            Loading profile...
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-border bg-card p-6">
              <h2 className="text-lg font-semibold text-ink">Academic Details (Admin-Managed)</h2>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-xs text-muted">USN</dt>
                  <dd className="font-mono font-medium text-ink">{meta.usn}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Email</dt>
                  <dd className="font-mono text-xs text-ink">{meta.email}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Branch</dt>
                  <dd className="font-medium text-ink">
                    {meta.branch} ({meta.branchName})
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Year / Semester</dt>
                  <dd className="font-mono text-ink">
                    Year {meta.year} · Sem {meta.currentSemester}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Section / Batch</dt>
                  <dd className="font-mono text-ink">
                    {meta.section} · {meta.batch}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Assigned Proctor</dt>
                  <dd className="font-medium text-ink">{meta.proctorName ?? 'Unassigned'}</dd>
                </div>
              </dl>

              <form
                onSubmit={profileForm.handleSubmit(onSaveProfile)}
                className="mt-6 space-y-4 border-t border-border pt-4"
              >
                <h3 className="text-sm font-semibold text-ink">Editable Profile Info</h3>
                <div>
                  <label htmlFor="fullName" className="block text-xs font-medium text-muted">
                    Full Name
                  </label>
                  <input
                    id="fullName"
                    className="mt-1 w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                    {...profileForm.register('fullName', { required: 'Name is required' })}
                  />
                </div>
                <div>
                  <label htmlFor="bio" className="block text-xs font-medium text-muted">
                    Bio
                  </label>
                  <textarea
                    id="bio"
                    rows={3}
                    className="mt-1 w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                    {...profileForm.register('bio')}
                  />
                </div>
                <label className="flex items-center gap-2 text-sm text-ink">
                  <input type="checkbox" {...profileForm.register('hideFromLeaderboard')} />
                  Hide me from public leaderboards (own rank always visible to you)
                </label>
                <button
                  type="submit"
                  className="rounded-lg bg-primary px-4 py-2 text-xs font-medium text-card hover:bg-primary-hover"
                >
                  Save Profile
                </button>
              </form>
            </section>

            <section className="rounded-xl border border-border bg-card p-6">
              <h2 className="text-lg font-semibold text-ink">Change Password</h2>
              <form
                onSubmit={passwordForm.handleSubmit(onChangePassword)}
                className="mt-4 space-y-4"
              >
                <div>
                  <label htmlFor="currentPassword" className="block text-xs font-medium text-muted">
                    Current Password
                  </label>
                  <input
                    id="currentPassword"
                    type="password"
                    className="mt-1 w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                    {...passwordForm.register('currentPassword', { required: true })}
                  />
                </div>
                <div>
                  <label htmlFor="newPassword" className="block text-xs font-medium text-muted">
                    New Password (min 8 chars)
                  </label>
                  <input
                    id="newPassword"
                    type="password"
                    className="mt-1 w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                    {...passwordForm.register('newPassword', { required: true, minLength: 8 })}
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-primary px-4 py-2 text-xs font-medium text-card hover:bg-primary-hover"
                >
                  Update Password
                </button>
              </form>
            </section>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}

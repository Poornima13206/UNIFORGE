'use client';

import { useCallback, useEffect, useState } from 'react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { ApiError, apiFetch } from '@/lib/api';

interface ResumeResponse {
  student: {
    fullName: string;
    usn: string;
    branch: string;
    branchName: string;
    year: number;
    batch: number;
    bio: string;
    headline: string;
    email: string | null;
    phone: string | null;
  };
  codingStats: {
    easy: number;
    medium: number;
    hard: number;
    longestStreak: number;
    githubUsername: string | null;
  };
  allApprovedCertificates: Array<{ id: string; title: string; level: string; result: string }>;
  allRepositories: Array<{ name: string; url: string; language: string | null }>;
  shareSettings: {
    isEnabled: boolean;
    shareToken: string | null;
    showEmail: boolean;
    showPhone: boolean;
    phone: string;
    headline: string;
    excludedCertIds: string[];
    excludedRepoNames: string[];
  };
}

interface ReadinessResponse {
  dsaScore: number;
  interviewScore: number | null;
  projectsScore: number;
  certificatesScore: number;
  totalScore: number;
  provisional: boolean;
  missingComponents: string[];
}

export default function StudentResumePage() {
  const [resume, setResume] = useState<ResumeResponse | null>(null);
  const [readiness, setReadiness] = useState<ReadinessResponse | null>(null);
  const [headline, setHeadline] = useState('');
  const [phone, setPhone] = useState('');
  const [showEmail, setShowEmail] = useState(false);
  const [showPhone, setShowPhone] = useState(false);
  const [excludedCerts, setExcludedCerts] = useState<string[]>([]);
  const [excludedRepos, setExcludedRepos] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [rRes, rdRes] = await Promise.all([
        apiFetch<ResumeResponse>('/resume/me'),
        apiFetch<ReadinessResponse>('/readiness/me'),
      ]);
      setResume(rRes);
      setReadiness(rdRes);
      setHeadline(rRes.shareSettings.headline);
      setPhone(rRes.shareSettings.phone);
      setShowEmail(rRes.shareSettings.showEmail);
      setShowPhone(rRes.shareSettings.showPhone);
      setExcludedCerts(rRes.shareSettings.excludedCertIds);
      setExcludedRepos(rRes.shareSettings.excludedRepoNames);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load resume');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onSaveSettings = async () => {
    setFeedback(null);
    setError(null);
    try {
      await apiFetch('/resume/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          headline,
          phone,
          showEmail,
          showPhone,
          excludedCertIds: excludedCerts,
          excludedRepoNames: excludedRepos,
        }),
      });
      setFeedback('Resume settings saved.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save settings');
    }
  };

  const onEnableLink = async () => {
    await apiFetch('/resume/share-link', { method: 'POST' });
    setFeedback('Shareable link generated.');
    await load();
  };

  const onRevokeLink = async () => {
    await apiFetch('/resume/share-link', { method: 'DELETE' });
    setFeedback('Shareable link revoked.');
    await load();
  };

  const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api/v1';

  return (
    <ProtectedRoute allowedRoles={['student']}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-ink">
              Auto-Generated Resume & Readiness Score
            </h1>
            <p className="mt-1 text-sm text-muted">
              Built from verified certificates, GitHub repositories, and LeetCode snapshots.
            </p>
          </div>
          <a
            href={`${apiBase}/resume/me/pdf`}
            className="rounded-lg bg-primary px-4 py-2 text-xs font-medium text-card hover:bg-primary-hover"
          >
            Download PDF
          </a>
        </div>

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

        {readiness && (
          <section className="rounded-xl border border-border bg-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-ink">Placement Readiness Score</h2>
              <span className="font-mono text-2xl font-semibold text-primary">
                {readiness.totalScore} / 100
                {readiness.provisional ? ' (Provisional)' : ''}
              </span>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-4 text-xs">
              <div className="rounded border border-border bg-canvas p-3">
                <p className="text-muted">DSA (35%)</p>
                <p className="mt-1 font-mono text-base font-semibold text-ink">
                  {readiness.dsaScore}
                </p>
              </div>
              <div className="rounded border border-border bg-canvas p-3">
                <p className="text-muted">Projects (25%)</p>
                <p className="mt-1 font-mono text-base font-semibold text-ink">
                  {readiness.projectsScore}
                </p>
              </div>
              <div className="rounded border border-border bg-canvas p-3">
                <p className="text-muted">Certificates (15%)</p>
                <p className="mt-1 font-mono text-base font-semibold text-ink">
                  {readiness.certificatesScore}
                </p>
              </div>
              <div className="rounded border border-border bg-canvas p-3">
                <p className="text-muted">AI Interview (25%)</p>
                <p className="mt-1 font-mono text-base font-semibold text-muted">
                  {readiness.interviewScore ?? 'Pending'}
                </p>
              </div>
            </div>
          </section>
        )}

        {resume && (
          <section className="rounded-xl border border-border bg-card p-6 space-y-4">
            <h2 className="text-lg font-semibold text-ink">Shareable Link & Visibility</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="Resume headline (e.g. Full-Stack & Competitive Programmer)"
                className="rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
              />
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone (hidden by default)"
                className="rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
              />
            </div>

            <div className="flex flex-wrap gap-4 text-sm text-ink">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={showEmail}
                  onChange={(e) => setShowEmail(e.target.checked)}
                />
                Show email on public resume link
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={showPhone}
                  onChange={(e) => setShowPhone(e.target.checked)}
                />
                Show phone on public resume link
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 text-xs">
              <div>
                <p className="font-semibold text-ink">Include Approved Certificates</p>
                {resume.allApprovedCertificates.map((c) => (
                  <label key={c.id} className="mt-1 flex items-center gap-2 text-muted">
                    <input
                      type="checkbox"
                      checked={!excludedCerts.includes(c.id)}
                      onChange={(e) =>
                        setExcludedCerts((prev) =>
                          e.target.checked ? prev.filter((x) => x !== c.id) : [...prev, c.id],
                        )
                      }
                    />
                    {c.title} ({c.level})
                  </label>
                ))}
              </div>
              <div>
                <p className="font-semibold text-ink">Include GitHub Repositories</p>
                {resume.allRepositories.map((r) => (
                  <label key={r.name} className="mt-1 flex items-center gap-2 text-muted">
                    <input
                      type="checkbox"
                      checked={!excludedRepos.includes(r.name)}
                      onChange={(e) =>
                        setExcludedRepos((prev) =>
                          e.target.checked ? prev.filter((x) => x !== r.name) : [...prev, r.name],
                        )
                      }
                    />
                    {r.name}
                  </label>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void onSaveSettings()}
                className="rounded-lg bg-primary px-4 py-2 text-xs font-medium text-card"
              >
                Save Resume Settings
              </button>
              <button
                type="button"
                onClick={() => void onEnableLink()}
                className="rounded-lg border border-primary bg-primary-tint px-4 py-2 text-xs font-medium text-primary"
              >
                {resume.shareSettings.isEnabled ? 'Regenerate Share Link' : 'Enable Share Link'}
              </button>
              {resume.shareSettings.isEnabled && (
                <button
                  type="button"
                  onClick={() => void onRevokeLink()}
                  className="rounded-lg border border-status-rejected bg-canvas px-4 py-2 text-xs font-medium text-status-rejected"
                >
                  Revoke Share Link
                </button>
              )}
            </div>

            {resume.shareSettings.isEnabled && resume.shareSettings.shareToken && (
              <p className="rounded border border-border bg-canvas px-3 py-2 font-mono text-xs text-primary">
                Public Resume Path: /resume/{resume.shareSettings.shareToken}
              </p>
            )}
          </section>
        )}
      </div>
    </ProtectedRoute>
  );
}

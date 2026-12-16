'use client';

import { useCallback, useEffect, useState } from 'react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { ApiError, apiFetch } from '@/lib/api';

interface VerifiedAchievement {
  id: string;
  title: string;
  category: string;
  level: string;
  result: string;
  academic_year: string;
  student_id: string;
  student_name: string;
  usn: string;
  branch: string;
  shortlisted: boolean;
}

interface BestOutgoingResponse {
  academicYear: string;
  lockState: { isLocked: boolean; cutoffDate: string | null };
  candidates: Array<{
    studentId: string;
    fullName: string;
    usn: string;
    branch: string;
    shortlisted: boolean;
    certificatesScore: number;
    codingScore: number;
    projectsScore: number;
    placementReadinessScore: number | null;
    totalScore: number;
    provisional: boolean;
    missingComponents: string[];
  }>;
}

export default function HodAchieversPage() {
  const [academicYear, setAcademicYear] = useState('2026-27');
  const [category, setCategory] = useState('');
  const [level, setLevel] = useState('');
  const [achievements, setAchievements] = useState<VerifiedAchievement[]>([]);
  const [bestOutgoing, setBestOutgoing] = useState<BestOutgoingResponse | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const qs = new URLSearchParams({ academicYear });
      if (category) qs.set('category', category);
      if (level) qs.set('level', level);

      const [achRes, boRes] = await Promise.all([
        apiFetch<VerifiedAchievement[]>(`/achievers/verified?${qs.toString()}`),
        apiFetch<BestOutgoingResponse>(
          `/achievers/best-outgoing?academicYear=${encodeURIComponent(academicYear)}&includeAllYears=true`,
        ),
      ]);
      setAchievements(achRes);
      setBestOutgoing(boRes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'HOD flag required to view Achievers');
    }
  }, [academicYear, category, level]);

  useEffect(() => {
    void load();
  }, [load]);

  const onShortlist = async (studentId: string, listType: 'achievers_meet' | 'best_outgoing') => {
    setFeedback(null);
    setError(null);
    try {
      await apiFetch('/achievers/shortlist', {
        method: 'POST',
        body: JSON.stringify({ academicYear, listType, studentId }),
      });
      setFeedback(`Student shortlisted for ${listType}.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Shortlist failed');
    }
  };

  const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api/v1';

  return (
    <ProtectedRoute allowedRoles={['faculty', 'admin']}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-ink">
              HOD Achievers Meet & Best Outgoing
            </h1>
            <p className="mt-1 text-sm text-muted">
              Review department verified certificates, shortlist achievers, and export lists.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={`${apiBase}/achievers/export?listType=achievers_meet&format=excel&academicYear=${academicYear}`}
              className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-ink"
            >
              Export Achievers Excel
            </a>
            <a
              href={`${apiBase}/achievers/export?listType=achievers_meet&format=pdf&academicYear=${academicYear}`}
              className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-ink"
            >
              Export Achievers PDF
            </a>
          </div>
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

        <section className="rounded-xl border border-border bg-card p-6">
          <div className="flex flex-wrap gap-3">
            <input
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              placeholder="Academic Year (2026-27)"
              className="rounded border border-border bg-canvas px-3 py-1.5 text-sm text-ink"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded border border-border bg-canvas px-3 py-1.5 text-sm text-ink"
            >
              <option value="">All Categories</option>
              <option value="technical">Technical</option>
              <option value="sports">Sports</option>
              <option value="cultural">Cultural</option>
              <option value="research">Research</option>
              <option value="internship">Internship</option>
            </select>
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              className="rounded border border-border bg-canvas px-3 py-1.5 text-sm text-ink"
            >
              <option value="">All Levels</option>
              <option value="college">College</option>
              <option value="state">State</option>
              <option value="national">National</option>
              <option value="international">International</option>
            </select>
          </div>

          <div className="mt-4 space-y-2 text-sm">
            {achievements.map((a) => (
              <div
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-border bg-canvas px-4 py-2"
              >
                <span>
                  <span className="font-medium text-ink">{a.student_name}</span> ({a.usn}) —{' '}
                  {a.title}{' '}
                  <span className="font-mono text-xs text-muted">
                    [{a.category} / {a.level} / {a.result}]
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => void onShortlist(a.student_id, 'achievers_meet')}
                  className="rounded bg-primary px-3 py-1 text-xs text-card"
                >
                  {a.shortlisted ? 'Shortlisted' : 'Shortlist'}
                </button>
              </div>
            ))}
          </div>
        </section>

        {bestOutgoing && (
          <section className="rounded-xl border border-border bg-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-ink">
                Best Outgoing Student Score Breakdown
              </h2>
              <span className="font-mono text-xs text-muted">
                {bestOutgoing.lockState.isLocked
                  ? `LOCKED (Cut-off: ${bestOutgoing.lockState.cutoffDate})`
                  : 'Open for Shortlisting'}
              </span>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted">
                    <th className="py-2 pr-3">Student</th>
                    <th className="py-2 pr-3">Cert (35%)</th>
                    <th className="py-2 pr-3">Coding (25%)</th>
                    <th className="py-2 pr-3">Projects (20%)</th>
                    <th className="py-2 pr-3">Readiness (20%)</th>
                    <th className="py-2 pr-3">Total</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {bestOutgoing.candidates.map((c) => (
                    <tr key={c.studentId}>
                      <td className="py-2 pr-3 font-medium text-ink">
                        {c.fullName} ({c.usn})
                      </td>
                      <td className="py-2 pr-3 font-mono">{c.certificatesScore}</td>
                      <td className="py-2 pr-3 font-mono">{c.codingScore}</td>
                      <td className="py-2 pr-3 font-mono">{c.projectsScore}</td>
                      <td className="py-2 pr-3 font-mono text-muted">
                        {c.placementReadinessScore ?? 'Pending'}
                      </td>
                      <td className="py-2 pr-3 font-mono font-semibold text-primary">
                        {c.totalScore}
                        {c.provisional ? ' (Provisional)' : ''}
                      </td>
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          onClick={() => void onShortlist(c.studentId, 'best_outgoing')}
                          className="rounded bg-primary px-2.5 py-1 text-card"
                        >
                          {c.shortlisted ? 'Shortlisted' : 'Shortlist'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </ProtectedRoute>
  );
}

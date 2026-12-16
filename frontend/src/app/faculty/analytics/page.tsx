'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { ApiError, apiFetch } from '@/lib/api';

interface CohortMetric {
  branch: string;
  year: number;
  section: string;
  batch: number;
  totalStudents: number;
  activeStudents: number;
  activeSharePercent: number;
  averagePoints: number;
  averageStreak: number;
  approvedCertificates: number;
}

export default function FacultyAnalyticsPage() {
  const [period, setPeriod] = useState<'30d' | 'all'>('30d');
  const [academicYear, setAcademicYear] = useState('2026-27');
  const [cohorts, setCohorts] = useState<CohortMetric[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch<{ cohorts: CohortMetric[] }>(`/analytics/faculty?period=${period}`);
      setCohorts(res.cohorts);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load analytics');
    }
  }, [period]);

  useEffect(() => {
    void load();
  }, [load]);

  const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api/v1';

  return (
    <ProtectedRoute allowedRoles={['faculty', 'admin']}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-ink">
              Cohort Analytics & Accreditation Exports
            </h1>
            <p className="mt-1 text-sm text-muted">
              Identify batches/sections falling behind and export NBA/NAAC reports.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as '30d' | 'all')}
              className="rounded border border-border bg-card px-3 py-1.5 text-xs text-ink"
            >
              <option value="30d">Last 30 Days</option>
              <option value="all">All Time</option>
            </select>
            <input
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              className="w-24 rounded border border-border bg-card px-2 py-1.5 text-xs text-ink"
            />
            <a
              href={`${apiBase}/analytics/accreditation-export?academicYear=${academicYear}&format=excel`}
              className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-ink"
            >
              NBA/NAAC Excel
            </a>
            <a
              href={`${apiBase}/analytics/accreditation-export?academicYear=${academicYear}&format=pdf`}
              className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-card"
            >
              NBA/NAAC PDF
            </a>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-status-rejected bg-card px-4 py-3 text-sm text-status-rejected"
          >
            {error}
          </div>
        )}

        <section className="rounded-xl border border-border bg-card p-6">
          <h2 className="text-lg font-semibold text-ink">Average Points by Section</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={cohorts.map((c) => ({
                  label: `${c.branch} Y${c.year}-${c.section}`,
                  averagePoints: c.averagePoints,
                  activeSharePercent: c.activeSharePercent,
                }))}
              >
                <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" />
                <XAxis dataKey="label" tick={{ fill: 'var(--color-text-muted)', fontSize: 11 }} />
                <YAxis tick={{ fill: 'var(--color-text-muted)', fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="averagePoints" fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-6 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted">
                <th className="py-2 pr-4">Cohort</th>
                <th className="py-2 pr-4">Batch</th>
                <th className="py-2 pr-4">Active Share</th>
                <th className="py-2 pr-4">Avg Points</th>
                <th className="py-2 pr-4">Avg Streak</th>
                <th className="py-2 text-right">Approved Certs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {cohorts.map((c) => (
                <tr key={`${c.branch}-${c.year}-${c.section}-${c.batch}`}>
                  <td className="py-2 pr-4 font-medium text-ink">
                    {c.branch} · Y{c.year}-{c.section}
                  </td>
                  <td className="py-2 pr-4 font-mono text-xs text-muted">{c.batch}</td>
                  <td className="py-2 pr-4 font-mono text-xs">
                    {c.activeStudents}/{c.totalStudents} ({c.activeSharePercent}%)
                  </td>
                  <td className="py-2 pr-4 font-mono text-xs text-primary">{c.averagePoints}</td>
                  <td className="py-2 pr-4 font-mono text-xs text-status-streak">
                    {c.averageStreak}d
                  </td>
                  <td className="py-2 text-right font-mono text-xs">{c.approvedCertificates}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </ProtectedRoute>
  );
}

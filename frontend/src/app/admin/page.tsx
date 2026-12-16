'use client';

import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { ApiError, apiFetch } from '@/lib/api';

interface AdminUserRow {
  id: string;
  email: string;
  role: 'student' | 'faculty' | 'admin';
  status: 'active' | 'blocked';
  fullName: string | null;
  usn: string | null;
  departmentCode: string | null;
  year: number | null;
  currentSemester: number | null;
  section: string | null;
  batch: number | null;
  proctorId: string | null;
  proctorName: string | null;
  designation: string | null;
  hodFlag: boolean;
}

interface FacultyOption {
  userId: string;
  fullName: string;
  departmentCode: string;
}

interface AuditLogItem {
  id: string;
  actor_email: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  created_at: string;
}

interface CreateUserForm {
  email: string;
  password: string;
  role: 'student' | 'faculty' | 'admin';
  fullName: string;
  departmentCode: string;
  usn: string;
  year: number;
  currentSemester: number;
  section: string;
  batch: number;
  designation: string;
  hodFlag: boolean;
}

export default function AdminPortalPage() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [facultyList, setFacultyList] = useState<FacultyOption[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [search, setSearch] = useState('');
  const [csvText, setCsvText] = useState('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const createForm = useForm<CreateUserForm>({
    defaultValues: {
      role: 'student',
      departmentCode: 'CSE',
      year: 1,
      currentSemester: 1,
      section: 'A',
      batch: 2029,
      hodFlag: false,
    },
  });

  const selectedRole = createForm.watch('role');

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const [uRes, fRes, aRes] = await Promise.all([
        apiFetch<AdminUserRow[]>(`/admin/users${qs}`),
        apiFetch<FacultyOption[]>('/admin/faculty'),
        apiFetch<AuditLogItem[]>('/admin/audit-logs?limit=25'),
      ]);
      setUsers(uRes);
      setFacultyList(fRes);
      setAuditLogs(aRes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load admin portal data');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const onCreateUser = async (values: CreateUserForm) => {
    setFeedback(null);
    setError(null);
    try {
      await apiFetch('/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          ...values,
          year: Number(values.year),
          currentSemester: Number(values.currentSemester),
          batch: Number(values.batch),
        }),
      });
      createForm.reset({
        email: '',
        password: '',
        role: 'student',
        fullName: '',
        departmentCode: 'CSE',
        usn: '',
        year: 1,
        currentSemester: 1,
        section: 'A',
        batch: 2029,
        designation: '',
        hodFlag: false,
      });
      setFeedback('User created.');
      await loadAdminData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create user');
    }
  };

  const onToggleStatus = async (u: AdminUserRow) => {
    setFeedback(null);
    setError(null);
    const nextStatus = u.status === 'active' ? 'blocked' : 'active';
    try {
      await apiFetch(`/admin/users/${u.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setFeedback(`Updated ${u.email} status to ${nextStatus}.`);
      await loadAdminData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update status');
    }
  };

  const onAssignProctor = async (studentId: string, proctorId: string) => {
    setFeedback(null);
    setError(null);
    try {
      await apiFetch(`/admin/students/${studentId}/proctor`, {
        method: 'PATCH',
        body: JSON.stringify({ proctorId: proctorId || null }),
      });
      setFeedback('Proctor assignment updated.');
      await loadAdminData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to assign proctor');
    }
  };

  const onBulkUpload = async () => {
    setFeedback(null);
    setError(null);
    try {
      const res = await apiFetch<{
        created: number;
        skipped: number;
        errors: Array<{ row: number; message: string }>;
      }>('/admin/users/bulk-upload', {
        method: 'POST',
        body: JSON.stringify({ csv: csvText }),
      });
      setFeedback(
        `Bulk upload finished: ${res.created} created, ${res.skipped} skipped, ${res.errors.length} errors.`,
      );
      setCsvText('');
      await loadAdminData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Bulk upload failed');
    }
  };

  return (
    <ProtectedRoute allowedRoles={['admin']}>
      <div className="space-y-8">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Admin Portal — Users & Audit</h1>
          <p className="mt-1 text-sm text-muted">
            Manage allowlist accounts, bulk CSV uploads, proctor assignments, and audit logs.
          </p>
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
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-lg font-semibold text-ink">User Directory</h2>
            <input
              type="search"
              placeholder="Search email, name, or USN..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-64 rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
            />
          </div>

          {loading ? (
            <p className="mt-4 text-sm text-muted">Loading users...</p>
          ) : users.length === 0 ? (
            <p className="mt-4 text-sm text-muted">No users found.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted">
                    <th className="py-2 pr-4">User</th>
                    <th className="py-2 pr-4">Role</th>
                    <th className="py-2 pr-4">Branch / Details</th>
                    <th className="py-2 pr-4">Proctor</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-3 pr-4">
                        <p className="font-medium text-ink">{u.fullName || '—'}</p>
                        <p className="font-mono text-xs text-muted">{u.email}</p>
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-ink">
                        {u.role}
                        {u.hodFlag ? ' (HOD)' : ''}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-muted">
                        {u.role === 'student'
                          ? `${u.usn} · ${u.departmentCode} Y${u.year}/S${u.currentSemester}-${u.section}`
                          : u.role === 'faculty'
                            ? `${u.departmentCode} · ${u.designation}`
                            : 'Platform Admin'}
                      </td>
                      <td className="py-3 pr-4">
                        {u.role === 'student' ? (
                          <select
                            aria-label={`Proctor for ${u.email}`}
                            value={u.proctorId ?? ''}
                            onChange={(e) => void onAssignProctor(u.id, e.target.value)}
                            className="rounded border border-border bg-canvas px-2 py-1 text-xs text-ink"
                          >
                            <option value="">Unassigned</option>
                            {facultyList.map((f) => (
                              <option key={f.userId} value={f.userId}>
                                {f.fullName} ({f.departmentCode})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-xs text-muted">—</span>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={
                            u.status === 'active'
                              ? 'font-mono text-xs text-status-approved'
                              : 'font-mono text-xs text-status-rejected'
                          }
                        >
                          {u.status}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => void onToggleStatus(u)}
                          className="rounded border border-border bg-canvas px-2.5 py-1 text-xs text-ink hover:border-primary"
                        >
                          {u.status === 'active' ? 'Block / Soft-Delete' : 'Unblock'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-border bg-card p-6">
            <h2 className="text-lg font-semibold text-ink">Add User</h2>
            <form onSubmit={createForm.handleSubmit(onCreateUser)} className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  placeholder="Email"
                  type="email"
                  className="rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                  {...createForm.register('email', { required: true })}
                />
                <input
                  placeholder="Initial Password (8+ chars)"
                  type="password"
                  className="rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                  {...createForm.register('password', { required: true, minLength: 8 })}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <select
                  className="rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                  {...createForm.register('role')}
                >
                  <option value="student">Student</option>
                  <option value="faculty">Faculty</option>
                  <option value="admin">Admin</option>
                </select>
                <input
                  placeholder="Full Name"
                  className="rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                  {...createForm.register('fullName')}
                />
              </div>

              {selectedRole !== 'admin' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    placeholder="Department Code (e.g. CSE)"
                    className="rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                    {...createForm.register('departmentCode')}
                  />
                  {selectedRole === 'student' ? (
                    <input
                      placeholder="USN"
                      className="rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                      {...createForm.register('usn')}
                    />
                  ) : (
                    <input
                      placeholder="Designation"
                      className="rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                      {...createForm.register('designation')}
                    />
                  )}
                </div>
              )}

              {selectedRole === 'student' && (
                <div className="grid gap-3 sm:grid-cols-4">
                  <input
                    type="number"
                    placeholder="Year"
                    className="rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                    {...createForm.register('year', { valueAsNumber: true })}
                  />
                  <input
                    type="number"
                    placeholder="Sem"
                    className="rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                    {...createForm.register('currentSemester', { valueAsNumber: true })}
                  />
                  <input
                    placeholder="Sec"
                    className="rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                    {...createForm.register('section')}
                  />
                  <input
                    type="number"
                    placeholder="Batch"
                    className="rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink"
                    {...createForm.register('batch', { valueAsNumber: true })}
                  />
                </div>
              )}

              <button
                type="submit"
                className="rounded-lg bg-primary px-4 py-2 text-xs font-medium text-card hover:bg-primary-hover"
              >
                Create User
              </button>
            </form>
          </section>

          <section className="rounded-xl border border-border bg-card p-6">
            <h2 className="text-lg font-semibold text-ink">CSV Bulk Upload</h2>
            <p className="mt-1 font-mono text-xs text-muted">
              Headers: email,role,fullName,password,departmentCode,usn,year,currentSemester,section,batch,proctorEmail
            </p>
            <textarea
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="Paste CSV rows here..."
              className="mt-3 w-full rounded-lg border border-border bg-canvas p-3 font-mono text-xs text-ink"
            />
            <button
              type="button"
              onClick={() => void onBulkUpload()}
              disabled={!csvText.trim()}
              className="mt-3 rounded-lg bg-primary px-4 py-2 text-xs font-medium text-card hover:bg-primary-hover disabled:opacity-60"
            >
              Upload CSV
            </button>
          </section>
        </div>

        <section className="rounded-xl border border-border bg-card p-6">
          <h2 className="text-lg font-semibold text-ink">Recent Audit Logs</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th className="py-2 pr-4">Time</th>
                  <th className="py-2 pr-4">Actor</th>
                  <th className="py-2 pr-4">Action</th>
                  <th className="py-2 pr-4">Entity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 pr-4 font-mono text-muted">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="py-2 pr-4 font-mono text-ink">{log.actor_email || 'System'}</td>
                    <td className="py-2 pr-4 font-mono text-primary">{log.action}</td>
                    <td className="py-2 pr-4 font-mono text-muted">{log.entity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </ProtectedRoute>
  );
}

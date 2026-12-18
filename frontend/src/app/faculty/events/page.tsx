'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { CalendarDays, Megaphone } from 'lucide-react';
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

interface Announcement {
  id: string;
  title: string;
  body: string;
  type: 'update' | 'event';
  eventDate: string | null;
  deadlineDate: string | null;
  category: string;
  targetType: 'everyone' | 'semester' | 'proctee_group';
  targetValue: string | null;
  createdAt: string;
}

interface Department {
  id: string;
  code: string;
  name: string;
}

export default function FacultyEventAnnouncementsPage() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [type, setType] = useState<'update' | 'event'>('update');
  const [category, setCategory] = useState('announcement');
  const [eventDate, setEventDate] = useState('');
  const [deadlineDate, setDeadlineDate] = useState('');
  const [targetType, setTargetType] = useState<'everyone' | 'semester' | 'proctee_group'>(
    'everyone',
  );
  const [targetValue, setTargetValue] = useState('');
  const [targetBatches, setTargetBatches] = useState('');
  const [targetBranchIds, setTargetBranchIds] = useState<string[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [data, departmentData] = await Promise.all([
        apiFetch<Announcement[]>('/announcements'),
        apiFetch<Department[]>('/announcements/departments'),
      ]);
      setItems(data);
      setDepartments(departmentData);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load announcements');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const createAnnouncement = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      await apiFetch('/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title,
          body,
          type,
          category,
          eventDate: type === 'event' ? eventDate : null,
          deadlineDate: deadlineDate || null,
          targetType,
          targetValue:
            targetType === 'semester'
              ? targetValue
              : targetType === 'proctee_group'
                ? undefined
                : null,
          targetBatches: targetBatches
            .split(',')
            .map((value) => Number(value.trim()))
            .filter(Number.isFinite),
          targetBranchIds,
        }),
      });
      setTitle('');
      setBody('');
      setSuccess('Announcement published.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to publish announcement');
    }
  };

  return (
    <ProtectedRoute allowedRoles={['faculty', 'admin']}>
      <div className="space-y-6">
        <PageHeader
          badge="EVENT ANNOUNCEMENTS"
          title="Event Announcements"
          subtitle="Publish campus announcements and events to selected or all students."
          icon={<Megaphone className="h-6 w-6 text-white" />}
        />
        {error && <ErrorBanner message={error} onRetry={() => void load()} />}
        {success && <SuccessBanner message={success} />}

        <SectionCard>
          <h2 className="text-lg font-bold text-ink">Create Announcement or Event</h2>
          <form onSubmit={createAnnouncement} className="mt-4 grid gap-3 md:grid-cols-2">
            <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm">
              <option value="announcement">Announcement</option>
              <option value="event">Event</option>
              <option value="workshop">Workshop</option>
              <option value="placement">Placement</option>
              <option value="deadline">Deadline</option>
            </select>
            <textarea required rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Description" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm md:col-span-2" />
            <select value={type} onChange={(e) => setType(e.target.value as 'update' | 'event')} className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm">
              <option value="update">Announcement</option>
              <option value="event">Event</option>
            </select>
            <input type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} placeholder="Event date" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
            <input type="date" value={deadlineDate} onChange={(e) => setDeadlineDate(e.target.value)} placeholder="Deadline" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
            <select value={targetType} onChange={(e) => setTargetType(e.target.value as typeof targetType)} className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm">
              <option value="everyone">All students / filtered all</option>
              <option value="semester">Selected semester</option>
              <option value="proctee_group">My Proctees</option>
            </select>
            {targetType === 'semester' && (
              <input value={targetValue} onChange={(e) => setTargetValue(e.target.value)} placeholder="Semester number" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
            )}
            <input value={targetBatches} onChange={(e) => setTargetBatches(e.target.value)} placeholder="Target batches, comma separated" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
            <div className="rounded-xl border border-border bg-subtle px-3 py-2 md:col-span-2">
              <p className="text-xs font-semibold text-muted">Target branches</p>
              <div className="mt-2 flex flex-wrap gap-3">
                {departments.map((department) => (
                  <label key={department.id} className="inline-flex items-center gap-1 text-xs">
                    <input
                      type="checkbox"
                      checked={targetBranchIds.includes(department.id)}
                      onChange={(event) =>
                        setTargetBranchIds((current) =>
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
            <button type="submit" className="rounded-xl bg-primary px-5 py-2 text-xs font-semibold text-white md:col-span-2">Publish Announcement</button>
          </form>
        </SectionCard>

        {loading ? (
          <LoadingSkeleton rows={2} />
        ) : (
          <SectionCard>
            <h2 className="text-lg font-bold text-ink">Published Announcements</h2>
            {items.length === 0 ? (
              <p className="mt-3 text-sm text-muted">No announcements published yet.</p>
            ) : (
              <div className="mt-4 space-y-3">
                {items.map((item) => (
                  <div key={item.id} className="rounded-xl border border-border bg-subtle p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-ink">{item.title}</p>
                        <p className="mt-1 text-xs text-muted">{item.body}</p>
                      </div>
                      <StatusBadge tone={item.type === 'event' ? 'info' : 'neutral'}>
                        {item.category.toUpperCase()}
                      </StatusBadge>
                    </div>
                    {(item.eventDate || item.deadlineDate) && (
                      <p className="mt-2 inline-flex items-center gap-1 text-xs text-muted">
                        <CalendarDays className="h-3.5 w-3.5" />
                        {item.eventDate ? `Event ${item.eventDate}` : ''}
                        {item.deadlineDate ? ` · Deadline ${item.deadlineDate}` : ''}
                      </p>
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

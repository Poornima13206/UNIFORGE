'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Code2,
  Edit3,
  ExternalLink,
  FolderGit2,
  Globe,
  Layers,
  Map as MapIcon,
  Plus,
  Rocket,
  Trash2,
} from 'lucide-react';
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

interface RoadmapTopic {
  topic: string;
  total: number;
  completed: number;
  percentage: number;
  status: 'completed' | 'in_progress' | 'not_started';
  lastCompletedAt: string | null;
}

interface RoadmapItem {
  id: string;
  topic: string;
  itemOrder: number;
  problemTitle: string;
  link: string;
  difficulty: 'easy' | 'medium' | 'hard' | 'project';
  sourcePlatform: string;
  tickMode: 'auto_leetcode' | 'github_repo' | 'manual';
  completed: boolean;
  repoUrl: string | null;
  completedAt: string | null;
}

interface RoadmapResponse {
  attribution: { label: string; url: string };
  totalCount: number;
  completedCount: number;
  pendingCount: number;
  completionPercent: number;
  topics: RoadmapTopic[];
  items: RoadmapItem[];
}

interface LearningResource {
  id: string;
  name: string;
  url: string;
  category: string;
  description: string;
  isDefault: boolean;
}

interface ProjectItem {
  id: string;
  title: string;
  category:
    | 'Beginner Projects'
    | 'Intermediate Projects'
    | 'Advanced Projects'
    | 'AI/ML Projects'
    | 'Full Stack Projects';
  status: 'not_started' | 'in_progress' | 'completed';
  githubUrl: string;
  liveUrl: string;
  description: string;
  completedAt: string | null;
}

interface ProjectsResponse {
  categories: string[];
  totalCount: number;
  completedCount: number;
  completionPercent: number;
  items: ProjectItem[];
}

export default function StudentRoadmapPage() {
  const [activeTab, setActiveTab] = useState<'dsa' | 'projects'>('dsa');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'in_progress' | 'not_started'>('all');
  const [expandedTopics, setExpandedTopics] = useState<Record<string, boolean>>({});
  const [roadmap, setRoadmap] = useState<RoadmapResponse | null>(null);
  const [resources, setResources] = useState<{ defaults: LearningResource[]; custom: LearningResource[] }>({
    defaults: [],
    custom: [],
  });
  const [projects, setProjects] = useState<ProjectsResponse | null>(null);
  const [repoUrls, setRepoUrls] = useState<Record<string, string>>({});

  // Resource form state
  const [resFormOpen, setResFormOpen] = useState(false);
  const [editingResId, setEditingResId] = useState<string | null>(null);
  const [resName, setResName] = useState('');
  const [resUrl, setResUrl] = useState('');
  const [resCategory, setResCategory] = useState('DSA');
  const [resDesc, setResDesc] = useState('');

  // Project form state
  const [projFormOpen, setProjFormOpen] = useState(false);
  const [projTitle, setProjTitle] = useState('');
  const [projCategory, setProjCategory] = useState<ProjectItem['category']>('Full Stack Projects');
  const [projStatus, setProjStatus] = useState<ProjectItem['status']>('in_progress');
  const [projGithub, setProjGithub] = useState('');
  const [projLive, setProjLive] = useState('');
  const [projDesc, setProjDesc] = useState('');

  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rmRes, rsRes, pjRes] = await Promise.all([
        apiFetch<RoadmapResponse>('/roadmap'),
        apiFetch<{ defaults: LearningResource[]; custom: LearningResource[] }>('/roadmap/resources'),
        apiFetch<ProjectsResponse>('/roadmap/projects'),
      ]);
      setRoadmap(rmRes);
      setResources(rsRes);
      setProjects(pjRes);

      setExpandedTopics((prev) => {
        if (Object.keys(prev).length > 0) return prev;
        const init: Record<string, boolean> = {};
        rmRes.topics.slice(0, 3).forEach((t) => {
          init[t.topic] = true;
        });
        return init;
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load roadmap data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredTopics = useMemo(() => {
    if (!roadmap) return [];
    if (statusFilter === 'all') return roadmap.topics;
    return roadmap.topics.filter((t) => t.status === statusFilter);
  }, [roadmap, statusFilter]);

  const onToggleTask = async (item: RoadmapItem) => {
    setError(null);
    setFeedback(null);
    try {
      await apiFetch(`/roadmap/items/${item.id}/toggle`, {
        method: 'POST',
        body: JSON.stringify(
          item.tickMode === 'github_repo' && !item.completed
            ? { repoUrl: repoUrls[item.id] ?? '' }
            : {},
        ),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update task');
    }
  };

  const onSaveResource = async () => {
    setError(null);
    setFeedback(null);
    try {
      if (editingResId) {
        await apiFetch(`/roadmap/resources/${editingResId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: resName,
            url: resUrl,
            category: resCategory,
            description: resDesc,
          }),
        });
        setFeedback('Learning resource updated.');
      } else {
        await apiFetch('/roadmap/resources', {
          method: 'POST',
          body: JSON.stringify({
            name: resName,
            url: resUrl,
            category: resCategory,
            description: resDesc,
          }),
        });
        setFeedback('Custom learning resource added.');
      }
      setResFormOpen(false);
      setEditingResId(null);
      setResName('');
      setResUrl('');
      setResDesc('');
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save resource (check URL format)');
    }
  };

  const onDeleteResource = async (id: string) => {
    setError(null);
    try {
      await apiFetch(`/roadmap/resources/${id}`, { method: 'DELETE' });
      setFeedback('Resource deleted.');
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete resource');
    }
  };

  const onCreateProject = async () => {
    setError(null);
    setFeedback(null);
    try {
      await apiFetch('/roadmap/projects', {
        method: 'POST',
        body: JSON.stringify({
          title: projTitle,
          category: projCategory,
          status: projStatus,
          githubUrl: projGithub,
          liveUrl: projLive,
          description: projDesc,
        }),
      });
      setProjFormOpen(false);
      setProjTitle('');
      setProjGithub('');
      setProjLive('');
      setProjDesc('');
      setFeedback('Project added to your Project Roadmap.');
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to add project');
    }
  };

  const onUpdateProjectStatus = async (id: string, status: ProjectItem['status']) => {
    setError(null);
    try {
      await apiFetch(`/roadmap/projects/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setFeedback(`Project marked ${status.replace('_', ' ')}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update project');
    }
  };

  const onDeleteProject = async (id: string) => {
    setError(null);
    try {
      await apiFetch(`/roadmap/projects/${id}`, { method: 'DELETE' });
      setFeedback('Project removed.');
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to remove project');
    }
  };

  return (
    <ProtectedRoute allowedRoles={['student']}>
      <div className="space-y-6">
        <PageHeader
          badge="INTERACTIVE LEARNING TRACKER"
          title="DSA & Project Roadmap"
          subtitle="Master all 17 DSA categories, curate custom learning resources, and ship portfolio-grade engineering projects."
          icon={<MapIcon className="h-6 w-6 text-white" />}
          actions={
            roadmap && (
              <div className="rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-right backdrop-blur-sm">
                <p className="font-mono text-2xl font-bold text-white">
                  {activeTab === 'dsa'
                    ? `${roadmap.completionPercent}%`
                    : `${projects?.completionPercent ?? 0}%`}
                </p>
                <p className="font-mono text-[11px] text-white/80">
                  {activeTab === 'dsa'
                    ? `${roadmap.completedCount}/${roadmap.totalCount} DSA tasks`
                    : `${projects?.completedCount ?? 0}/${projects?.totalCount ?? 0} projects`}
                </p>
              </div>
            )
          }
        />

        {/* Tab Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-border bg-card p-1 shadow-card">
            <button
              type="button"
              onClick={() => setActiveTab('dsa')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                activeTab === 'dsa'
                  ? 'bg-primary text-white'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <Code2 className="h-4 w-4" />
              DSA Roadmap
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('projects')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                activeTab === 'projects'
                  ? 'bg-primary text-white'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <Rocket className="h-4 w-4" />
              Project Roadmap
            </button>
          </div>

          {roadmap && activeTab === 'dsa' && (
            <a
              href={roadmap.attribution.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-medium text-primary hover:border-primary"
            >
              <span>{roadmap.attribution.label}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>

        {feedback && <SuccessBanner message={feedback} />}
        {error && <ErrorBanner message={error} onRetry={() => void loadAll()} />}

        {loading && <LoadingSkeleton rows={4} />}

        {/* TAB 1: DSA ROADMAP */}
        {!loading && activeTab === 'dsa' && roadmap && (
          <div className="space-y-6">
            {/* Overall Progress Card */}
            <SectionCard>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-border bg-subtle p-4">
                  <p className="text-xs font-medium text-muted">Overall DSA Completion</p>
                  <p className="mt-1 font-mono text-3xl font-bold text-primary">
                    {roadmap.completionPercent}%
                  </p>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-primary-tint">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-primary to-primary-soft transition-all"
                      style={{ width: `${roadmap.completionPercent}%` }}
                    />
                  </div>
                </div>
                <div className="rounded-xl border border-border bg-subtle p-4">
                  <p className="text-xs font-medium text-muted">Completed Tasks</p>
                  <p className="mt-1 font-mono text-3xl font-bold text-accent-emerald">
                    {roadmap.completedCount}
                  </p>
                  <p className="mt-1 text-xs text-muted">Saved persistently in PostgreSQL</p>
                </div>
                <div className="rounded-xl border border-border bg-subtle p-4">
                  <p className="text-xs font-medium text-muted">Pending Tasks</p>
                  <p className="mt-1 font-mono text-3xl font-bold text-ink">
                    {roadmap.pendingCount}
                  </p>
                  <p className="mt-1 text-xs text-muted">Across {roadmap.topics.length} topic categories</p>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'all', label: 'All Topics' },
                      { id: 'completed', label: 'Completed' },
                      { id: 'in_progress', label: 'In Progress' },
                      { id: 'not_started', label: 'Not Started' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setStatusFilter(f.id)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                        statusFilter === f.id
                          ? 'bg-primary text-white'
                          : 'border border-border bg-subtle text-muted hover:text-ink'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const all: Record<string, boolean> = {};
                      roadmap.topics.forEach((t) => {
                        all[t.topic] = true;
                      });
                      setExpandedTopics(all);
                    }}
                    className="rounded-xl border border-border bg-subtle px-3 py-1.5 text-xs font-medium text-ink hover:border-primary"
                  >
                    Expand All
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpandedTopics({})}
                    className="rounded-xl border border-border bg-subtle px-3 py-1.5 text-xs font-medium text-ink hover:border-primary"
                  >
                    Collapse All
                  </button>
                </div>
              </div>
            </SectionCard>

            {/* Expandable Topic Accordions */}
            {filteredTopics.length === 0 ? (
              <EmptyState
                title="No DSA topics match this filter"
                description="Switch to All Topics or start checking off tasks in any category."
              />
            ) : (
              <div className="space-y-3">
                {filteredTopics.map((topic) => {
                  const topicItems = roadmap.items.filter((i) => i.topic === topic.topic);
                  const isOpen = Boolean(expandedTopics[topic.topic]);

                  return (
                    <SectionCard key={topic.topic} className="p-0 overflow-hidden">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedTopics((prev) => ({ ...prev, [topic.topic]: !isOpen }))
                        }
                        className="flex w-full flex-wrap items-center justify-between gap-4 px-6 py-4 text-left hover:bg-subtle/60"
                      >
                        <div className="flex items-center gap-3">
                          {isOpen ? (
                            <ChevronDown className="h-4 w-4 text-primary" />
                          ) : (
                            <ChevronRight className="h-4 w-4 text-muted" />
                          )}
                          <div>
                            <h3 className="text-sm font-bold text-ink">{topic.topic}</h3>
                            <p className="font-mono text-xs text-muted">
                              {topic.completed} / {topic.total} completed
                              {topic.lastCompletedAt
                                ? ` · Last updated ${new Date(topic.lastCompletedAt).toLocaleDateString()}`
                                : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <StatusBadge
                            tone={
                              topic.status === 'completed'
                                ? 'approved'
                                : topic.status === 'in_progress'
                                  ? 'info'
                                  : 'neutral'
                            }
                          >
                            {topic.percentage}%
                          </StatusBadge>
                          <div className="hidden h-2 w-28 overflow-hidden rounded-full bg-primary-tint sm:block">
                            <div
                              className="h-full rounded-full bg-primary transition-all"
                              style={{ width: `${topic.percentage}%` }}
                            />
                          </div>
                        </div>
                      </button>

                      {isOpen && (
                        <div className="divide-y divide-border border-t border-border bg-subtle/40 px-6 py-2">
                          {topicItems.map((item) => (
                            <div
                              key={item.id}
                              className="flex flex-wrap items-center justify-between gap-3 py-3"
                            >
                              <div className="flex items-start gap-3">
                                <input
                                  type="checkbox"
                                  checked={item.completed}
                                  onChange={() => void onToggleTask(item)}
                                  aria-label={`Mark ${item.problemTitle}`}
                                  className="mt-1 h-4 w-4 cursor-pointer accent-primary"
                                />
                                <div>
                                  <a
                                    href={item.link}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={`inline-flex items-center gap-1.5 text-sm font-medium hover:text-primary ${
                                      item.completed ? 'line-through text-muted' : 'text-ink'
                                    }`}
                                  >
                                    <span>
                                      {item.itemOrder}. {item.problemTitle}
                                    </span>
                                    <ExternalLink className="h-3.5 w-3.5 text-muted" />
                                  </a>
                                  <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted">
                                    <span
                                      className={
                                        item.difficulty === 'easy'
                                          ? 'text-status-easy'
                                          : item.difficulty === 'medium'
                                            ? 'text-status-medium'
                                            : 'text-status-hard'
                                      }
                                    >
                                      {item.difficulty}
                                    </span>
                                    <span>·</span>
                                    <span>
                                      {item.tickMode === 'auto_leetcode'
                                        ? 'Auto-ticks on LeetCode sync'
                                        : item.tickMode === 'github_repo'
                                          ? 'Link GitHub repo'
                                          : 'Manual checkbox'}
                                    </span>
                                    {item.completedAt && (
                                      <>
                                        <span>·</span>
                                        <span className="text-accent-emerald">
                                          Done {new Date(item.completedAt).toLocaleDateString()}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {item.tickMode === 'github_repo' && !item.completed && (
                                <div className="flex items-center gap-2">
                                  <input
                                    placeholder="https://github.com/user/repo"
                                    value={repoUrls[item.id] ?? ''}
                                    onChange={(e) =>
                                      setRepoUrls((prev) => ({
                                        ...prev,
                                        [item.id]: e.target.value,
                                      }))
                                    }
                                    className="w-60 rounded-lg border border-border bg-card px-2.5 py-1 text-xs text-ink"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => void onToggleTask(item)}
                                    className="rounded-lg bg-primary px-3 py-1 text-xs font-medium text-white"
                                  >
                                    Link Repo
                                  </button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </SectionCard>
                  );
                })}
              </div>
            )}

            {/* Dedicated DSA Learning Resources */}
            <SectionCard>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <BookOpen className="h-5 w-5 text-primary" />
                  <div>
                    <h2 className="text-lg font-bold text-ink">DSA Learning Resources</h2>
                    <p className="text-xs text-muted">
                      Curated sheets & platforms plus your own custom study links
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingResId(null);
                    setResName('');
                    setResUrl('');
                    setResCategory('DSA');
                    setResDesc('');
                    setResFormOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-primary-hover"
                >
                  <Plus className="h-4 w-4" />
                  Add Resource
                </button>
              </div>

              {resFormOpen && (
                <div className="mt-4 rounded-xl border border-primary/30 bg-subtle p-4 space-y-3">
                  <h3 className="text-sm font-semibold text-ink">
                    {editingResId ? 'Edit Learning Resource' : 'Add Custom Resource'}
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <input
                      value={resName}
                      onChange={(e) => setResName(e.target.value)}
                      placeholder="Resource Name"
                      className="rounded-xl border border-border bg-card px-3 py-2 text-xs text-ink"
                    />
                    <input
                      value={resUrl}
                      onChange={(e) => setResUrl(e.target.value)}
                      placeholder="https://..."
                      className="rounded-xl border border-border bg-card px-3 py-2 text-xs text-ink"
                    />
                    <input
                      value={resCategory}
                      onChange={(e) => setResCategory(e.target.value)}
                      placeholder="Category (e.g. Graphs, DP)"
                      className="rounded-xl border border-border bg-card px-3 py-2 text-xs text-ink"
                    />
                  </div>
                  <input
                    value={resDesc}
                    onChange={(e) => setResDesc(e.target.value)}
                    placeholder="Short description..."
                    className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-ink"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void onSaveResource()}
                      className="rounded-xl bg-primary px-4 py-1.5 text-xs font-semibold text-white"
                    >
                      Save Resource
                    </button>
                    <button
                      type="button"
                      onClick={() => setResFormOpen(false)}
                      className="rounded-xl border border-border bg-card px-4 py-1.5 text-xs font-medium text-ink"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[...resources.defaults, ...resources.custom].map((res) => (
                  <div
                    key={res.id}
                    className="uniforge-card uniforge-card-interactive flex flex-col justify-between rounded-xl p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-primary-tint text-primary">
                          <Globe className="h-4 w-4" />
                        </span>
                        <StatusBadge tone={res.isDefault ? 'info' : 'approved'}>
                          {res.category}
                        </StatusBadge>
                      </div>
                      <h3 className="mt-3 text-sm font-bold text-ink">{res.name}</h3>
                      <p className="mt-1 text-xs text-muted">{res.description}</p>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3">
                      <a
                        href={res.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                      >
                        Open Resource
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      {!res.isDefault && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label={`Edit ${res.name}`}
                            onClick={() => {
                              setEditingResId(res.id);
                              setResName(res.name);
                              setResUrl(res.url);
                              setResCategory(res.category);
                              setResDesc(res.description);
                              setResFormOpen(true);
                            }}
                            className="rounded-lg border border-border bg-subtle p-1.5 text-muted hover:text-primary"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${res.name}`}
                            onClick={() => void onDeleteResource(res.id)}
                            className="rounded-lg border border-border bg-subtle p-1.5 text-muted hover:text-status-rejected"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </SectionCard>
          </div>
        )}

        {/* TAB 2: PROJECT ROADMAP */}
        {!loading && activeTab === 'projects' && projects && (
          <div className="space-y-6">
            <SectionCard>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-tint text-primary">
                    <Layers className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="text-lg font-bold text-ink">Project Learning Tracker</h2>
                    <p className="text-xs text-muted">
                      Track Beginner, Intermediate, Advanced, AI/ML & Full Stack builds (+50 coins on completion)
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setProjFormOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover"
                >
                  <Plus className="h-4 w-4" />
                  Add Project
                </button>
              </div>

              {projFormOpen && (
                <div className="mt-4 rounded-xl border border-primary/30 bg-subtle p-4 space-y-3">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <input
                      value={projTitle}
                      onChange={(e) => setProjTitle(e.target.value)}
                      placeholder="Project title"
                      className="rounded-xl border border-border bg-card px-3 py-2 text-xs text-ink"
                    />
                    <select
                      value={projCategory}
                      onChange={(e) => setProjCategory(e.target.value as ProjectItem['category'])}
                      className="rounded-xl border border-border bg-card px-3 py-2 text-xs text-ink"
                    >
                      {projects.categories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <select
                      value={projStatus}
                      onChange={(e) => setProjStatus(e.target.value as ProjectItem['status'])}
                      className="rounded-xl border border-border bg-card px-3 py-2 text-xs text-ink"
                    >
                      <option value="not_started">Not Started</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                    </select>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      value={projGithub}
                      onChange={(e) => setProjGithub(e.target.value)}
                      placeholder="GitHub repo URL (https://github.com/...)"
                      className="rounded-xl border border-border bg-card px-3 py-2 text-xs text-ink"
                    />
                    <input
                      value={projLive}
                      onChange={(e) => setProjLive(e.target.value)}
                      placeholder="Live deployment URL (https://...)"
                      className="rounded-xl border border-border bg-card px-3 py-2 text-xs text-ink"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={projDesc}
                    onChange={(e) => setProjDesc(e.target.value)}
                    placeholder="Architecture, stack, and key features..."
                    className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-ink"
                  />
                  <button
                    type="button"
                    onClick={() => void onCreateProject()}
                    className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white"
                  >
                    Save Project
                  </button>
                </div>
              )}
            </SectionCard>

            {projects.items.length === 0 ? (
              <EmptyState
                icon={<FolderGit2 className="h-6 w-6" />}
                title="No projects in your roadmap yet"
                description="Add your first Beginner, AI/ML, or Full Stack project to track milestones, GitHub repos, and live deployments."
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {projects.items.map((p) => (
                  <SectionCard key={p.id} interactive className="flex flex-col justify-between p-5">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <StatusBadge tone="info">{p.category}</StatusBadge>
                        <StatusBadge
                          tone={
                            p.status === 'completed'
                              ? 'approved'
                              : p.status === 'in_progress'
                                ? 'pending'
                                : 'neutral'
                          }
                        >
                          {p.status === 'completed' ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <Circle className="h-3 w-3" />
                          )}
                          {p.status.replace('_', ' ')}
                        </StatusBadge>
                      </div>
                      <h3 className="mt-3 text-base font-bold text-ink">{p.title}</h3>
                      {p.description && <p className="mt-1 text-xs text-muted">{p.description}</p>}
                      <div className="mt-3 flex flex-wrap gap-3 text-xs">
                        {p.githubUrl && (
                          <a
                            href={p.githubUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                          >
                            <FolderGit2 className="h-3.5 w-3.5" />
                            GitHub Repo
                          </a>
                        )}
                        {p.liveUrl && (
                          <a
                            href={p.liveUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-accent-emerald hover:underline"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Live Demo
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3">
                      <select
                        aria-label={`Status for ${p.title}`}
                        value={p.status}
                        onChange={(e) =>
                          void onUpdateProjectStatus(p.id, e.target.value as ProjectItem['status'])
                        }
                        className="rounded-lg border border-border bg-subtle px-2.5 py-1 text-xs text-ink"
                      >
                        <option value="not_started">Not Started</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => void onDeleteProject(p.id)}
                        className="rounded-lg border border-border bg-subtle p-1.5 text-muted hover:text-status-rejected"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </SectionCard>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}

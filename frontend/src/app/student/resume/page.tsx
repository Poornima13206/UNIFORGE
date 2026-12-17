'use client';

import {
  Award,
  BookOpen,
  Briefcase,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FolderGit2,
  GitBranch,
  Globe,
  GraduationCap,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  Share2,
  Sparkles,
  Trash2,
  Trophy,
  Wrench,
  X,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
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
import { API_BASE_URL, ApiError, apiFetch } from '@/lib/api';

type PortfolioCategory =
  | 'project'
  | 'github_repo'
  | 'research_paper'
  | 'skill'
  | 'certification'
  | 'internship'
  | 'hackathon'
  | 'achievement'
  | 'workshop'
  | 'publication'
  | 'extracurricular';

interface PortfolioItem {
  id: string;
  category: PortfolioCategory;
  title: string;
  subtitle: string;
  description: string;
  url: string;
  secondary_url: string;
  item_date: string | null;
  metadata: Record<string, unknown>;
}

interface ReadinessData {
  dsaScore: number;
  interviewScore: number | null;
  projectsScore: number;
  certificatesScore: number;
  totalScore: number;
  provisional: boolean;
  missingComponents: string[];
}

interface ResumePayload {
  student: {
    fullName: string;
    usn: string;
    branch: string;
    branchName: string;
    year: number;
    currentSemester: number;
    batch: number;
    bio: string;
    headline: string;
    introduction: string;
    skills: string[];
    interests: string[];
    githubUrl: string;
    linkedinUrl: string;
    portfolioUrl: string;
    email: string | null;
    phone: string | null;
  };
  codingStats: {
    easy: number;
    medium: number;
    hard: number;
    longestStreak: number;
    githubUsername: string | null;
    languages: Array<{ name: string; count: number }>;
  };
  projects: Array<{ name: string; url: string; description: string | null; language: string | null }>;
  certificates: Array<{
    id: string;
    title: string;
    issuing_organization?: string;
    category: string;
    level: string;
    result: string;
    issue_date: string;
  }>;
  portfolioItems: PortfolioItem[];
  template: 'classic' | 'modern';
  allApprovedCertificates: Array<{
    id: string;
    title: string;
    issuing_organization?: string;
    category: string;
    level: string;
    result: string;
    issue_date: string;
  }>;
  allRepositories: Array<{
    name: string;
    url: string;
    description: string | null;
    language: string | null;
  }>;
  allPortfolioItems: PortfolioItem[];
  shareSettings: {
    isEnabled: boolean;
    shareToken: string | null;
    showEmail: boolean;
    showPhone: boolean;
    phone: string;
    headline: string;
    introduction: string;
    publicProfileVisible: boolean;
    template: 'classic' | 'modern';
    excludedCertIds: string[];
    excludedRepoNames: string[];
    excludedPortfolioIds: string[];
  };
}

interface CategoryConfig {
  id: PortfolioCategory;
  label: string;
  singular: string;
  icon: typeof Code2;
  titleLabel: string;
  titlePlaceholder: string;
  subtitleLabel: string;
  subtitlePlaceholder: string;
  urlLabel: string;
  urlPlaceholder: string;
  secondaryUrlLabel?: string;
  secondaryUrlPlaceholder?: string;
  dateLabel?: string;
  extraFieldLabel?: string;
  extraFieldKey?: 'technologies' | 'authors' | 'imageUrl' | 'group';
  extraPlaceholder?: string;
}

const CATEGORY_CONFIGS: CategoryConfig[] = [
  {
    id: 'project',
    label: 'Projects',
    singular: 'Project',
    icon: Layers,
    titleLabel: 'Project Name',
    titlePlaceholder: 'e.g. Distributed Task Scheduler',
    subtitleLabel: 'Role / Stack Highlight',
    subtitlePlaceholder: 'e.g. Next.js, NestJS, PostgreSQL',
    urlLabel: 'GitHub Repository URL',
    urlPlaceholder: 'https://github.com/username/project',
    secondaryUrlLabel: 'Live Deployment URL',
    secondaryUrlPlaceholder: 'https://myproject.vercel.app',
    dateLabel: 'Completion Date',
    extraFieldLabel: 'Technologies (comma-separated)',
    extraFieldKey: 'technologies',
    extraPlaceholder: 'React, TypeScript, Redis, Docker',
  },
  {
    id: 'github_repo',
    label: 'GitHub Repositories',
    singular: 'Repository',
    icon: FolderGit2,
    titleLabel: 'Repository Name',
    titlePlaceholder: 'e.g. open-dsa-visualizer',
    subtitleLabel: 'Primary Language & Stars',
    subtitlePlaceholder: 'e.g. TypeScript · 24 stars',
    urlLabel: 'Repository URL',
    urlPlaceholder: 'https://github.com/username/repo',
    dateLabel: 'Last Updated Date',
  },
  {
    id: 'research_paper',
    label: 'Research Papers',
    singular: 'Research Paper',
    icon: BookOpen,
    titleLabel: 'Paper Title',
    titlePlaceholder: 'e.g. Adaptive Scheduling in Edge Clusters',
    subtitleLabel: 'Publication / Conference / Journal',
    subtitlePlaceholder: 'e.g. IEEE Access / ICML Workshop',
    urlLabel: 'Research Paper URL',
    urlPlaceholder: 'https://ieeexplore.ieee.org/...',
    secondaryUrlLabel: 'PDF Attachment URL',
    secondaryUrlPlaceholder: 'https://arxiv.org/pdf/...',
    dateLabel: 'Publication Date',
    extraFieldLabel: 'Authors',
    extraFieldKey: 'authors',
    extraPlaceholder: 'A. Sharma, P. N., Dr. R. Rao',
  },
  {
    id: 'skill',
    label: 'Technical Skills',
    singular: 'Technical Skill',
    icon: Wrench,
    titleLabel: 'Skill Name',
    titlePlaceholder: 'e.g. TypeScript / Distributed Systems',
    subtitleLabel: 'Proficiency Level',
    subtitlePlaceholder: 'e.g. Advanced / Intermediate',
    urlLabel: 'Reference / Credential URL (optional)',
    urlPlaceholder: 'https://...',
    extraFieldLabel: 'Skill Category',
    extraFieldKey: 'group',
    extraPlaceholder: 'Languages, Frameworks, Cloud, Databases',
  },
  {
    id: 'certification',
    label: 'Certifications',
    singular: 'Certification',
    icon: Award,
    titleLabel: 'Certification Title',
    titlePlaceholder: 'e.g. AWS Certified Cloud Practitioner',
    subtitleLabel: 'Issuing Organization',
    subtitlePlaceholder: 'e.g. Amazon Web Services',
    urlLabel: 'Credential URL',
    urlPlaceholder: 'https://www.credly.com/...',
    dateLabel: 'Issue Date',
  },
  {
    id: 'internship',
    label: 'Internships',
    singular: 'Internship',
    icon: Briefcase,
    titleLabel: 'Role & Company',
    titlePlaceholder: 'e.g. Software Engineer Intern — Acme Labs',
    subtitleLabel: 'Duration & Location',
    subtitlePlaceholder: 'e.g. May 2026 – Jul 2026 · Bengaluru',
    urlLabel: 'Company / Verification URL',
    urlPlaceholder: 'https://...',
    dateLabel: 'End / Completion Date',
  },
  {
    id: 'hackathon',
    label: 'Hackathons',
    singular: 'Hackathon',
    icon: Trophy,
    titleLabel: 'Hackathon & Project Name',
    titlePlaceholder: 'e.g. Smart India Hackathon — FinGuard',
    subtitleLabel: 'Placement / Outcome',
    subtitlePlaceholder: 'e.g. National Finalist / 1st Runner-Up',
    urlLabel: 'Submission / Devpost URL',
    urlPlaceholder: 'https://devpost.com/...',
    dateLabel: 'Event Date',
  },
  {
    id: 'achievement',
    label: 'Achievements',
    singular: 'Achievement',
    icon: Sparkles,
    titleLabel: 'Achievement Title',
    titlePlaceholder: 'e.g. ICPC Regionalist / LeetCode Knight',
    subtitleLabel: 'Organizer / Scope',
    subtitlePlaceholder: 'e.g. Top 3% National Rating',
    urlLabel: 'Verification Link',
    urlPlaceholder: 'https://...',
    dateLabel: 'Achievement Date',
  },
  {
    id: 'workshop',
    label: 'Workshops',
    singular: 'Workshop',
    icon: GraduationCap,
    titleLabel: 'Workshop Title',
    titlePlaceholder: 'e.g. Kubernetes Production Bootcamp',
    subtitleLabel: 'Conducted By',
    subtitlePlaceholder: 'e.g. CNCF Student Chapter',
    urlLabel: 'Material / Certificate URL',
    urlPlaceholder: 'https://...',
    dateLabel: 'Workshop Date',
  },
  {
    id: 'publication',
    label: 'Publications',
    singular: 'Publication',
    icon: FileText,
    titleLabel: 'Article / Publication Title',
    titlePlaceholder: 'e.g. Deep Dive into Lock-Free Queues',
    subtitleLabel: 'Publisher / Platform',
    subtitlePlaceholder: 'e.g. Medium Engineering / ACM Student',
    urlLabel: 'Publication URL',
    urlPlaceholder: 'https://...',
    dateLabel: 'Published Date',
  },
  {
    id: 'extracurricular',
    label: 'Extracurriculars',
    singular: 'Extracurricular Activity',
    icon: Globe,
    titleLabel: 'Role & Club / Activity',
    titlePlaceholder: 'e.g. Technical Lead — Coding Club',
    subtitleLabel: 'Tenure / Organization',
    subtitlePlaceholder: 'e.g. 2025 – 2026',
    urlLabel: 'Reference Link',
    urlPlaceholder: 'https://...',
    dateLabel: 'Activity Date',
  },
];

export default function ResumePage() {
  const [data, setData] = useState<ResumePayload | null>(null);
  const [readiness, setReadiness] = useState<ReadinessData | null>(null);
  const [loading, setLoading] = useState(true);
  const [recomputing, setRecomputing] = useState(false);

  const [headline, setHeadline] = useState('');
  const [introduction, setIntroduction] = useState('');
  const [phone, setPhone] = useState('');
  const [showEmail, setShowEmail] = useState(false);
  const [showPhone, setShowPhone] = useState(false);
  const [publicProfileVisible, setPublicProfileVisible] = useState(false);
  const [template, setTemplate] = useState<'classic' | 'modern'>('classic');
  const [excludedCerts, setExcludedCerts] = useState<string[]>([]);
  const [excludedRepos, setExcludedRepos] = useState<string[]>([]);
  const [excludedPortfolio, setExcludedPortfolio] = useState<string[]>([]);

  const [activeCategory, setActiveCategory] = useState<PortfolioCategory>('project');
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemTitle, setItemTitle] = useState('');
  const [itemSubtitle, setItemSubtitle] = useState('');
  const [itemDescription, setItemDescription] = useState('');
  const [itemUrl, setItemUrl] = useState('');
  const [itemSecondaryUrl, setItemSecondaryUrl] = useState('');
  const [itemDate, setItemDate] = useState('');
  const [itemExtra, setItemExtra] = useState('');
  const [itemImageUrl, setItemImageUrl] = useState('');
  const [savingItem, setSavingItem] = useState(false);

  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [resume, ready] = await Promise.all([
        apiFetch<ResumePayload>('/resume/me'),
        apiFetch<ReadinessData>('/readiness/me'),
      ]);
      setData(resume);
      setReadiness(ready);
      setHeadline(resume.shareSettings.headline ?? '');
      setIntroduction(resume.shareSettings.introduction ?? resume.student.bio ?? '');
      setPhone(resume.shareSettings.phone ?? '');
      setShowEmail(resume.shareSettings.showEmail);
      setShowPhone(resume.shareSettings.showPhone);
      setPublicProfileVisible(resume.shareSettings.publicProfileVisible);
      setTemplate(resume.shareSettings.template ?? 'classic');
      setExcludedCerts(resume.shareSettings.excludedCertIds ?? []);
      setExcludedRepos(resume.shareSettings.excludedRepoNames ?? []);
      setExcludedPortfolio(resume.shareSettings.excludedPortfolioIds ?? []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load resume & readiness centre');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const activeConfig = useMemo(
    () => CATEGORY_CONFIGS.find((c) => c.id === activeCategory) ?? CATEGORY_CONFIGS[0],
    [activeCategory],
  );

  const categoryItems = useMemo(
    () => (data?.allPortfolioItems ?? []).filter((item) => item.category === activeCategory),
    [data?.allPortfolioItems, activeCategory],
  );

  function resetPortfolioForm() {
    setEditingItemId(null);
    setItemTitle('');
    setItemSubtitle('');
    setItemDescription('');
    setItemUrl('');
    setItemSecondaryUrl('');
    setItemDate('');
    setItemExtra('');
    setItemImageUrl('');
  }

  function startEditItem(item: PortfolioItem) {
    setActiveCategory(item.category);
    setEditingItemId(item.id);
    setItemTitle(item.title);
    setItemSubtitle(item.subtitle ?? '');
    setItemDescription(item.description ?? '');
    setItemUrl(item.url ?? '');
    setItemSecondaryUrl(item.secondary_url ?? '');
    setItemDate(item.item_date ?? '');
    const meta = item.metadata ?? {};
    setItemExtra(String(meta.technologies ?? meta.authors ?? meta.group ?? ''));
    setItemImageUrl(String(meta.imageUrl ?? ''));
  }

  async function savePortfolioItem(e: FormEvent) {
    e.preventDefault();
    setSavingItem(true);
    setError(null);
    setMessage(null);

    const metadata: Record<string, unknown> = {};
    if (activeConfig.extraFieldKey && itemExtra.trim()) {
      metadata[activeConfig.extraFieldKey] = itemExtra.trim();
    }
    if (activeCategory === 'project' && itemImageUrl.trim()) {
      metadata.imageUrl = itemImageUrl.trim();
    }

    const payload = {
      category: activeCategory,
      title: itemTitle.trim(),
      subtitle: itemSubtitle.trim(),
      description: itemDescription.trim(),
      url: itemUrl.trim(),
      secondaryUrl: itemSecondaryUrl.trim(),
      itemDate: itemDate.trim(),
      metadata,
    };

    try {
      if (editingItemId) {
        await apiFetch(`/resume/portfolio/${editingItemId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setMessage(`${activeConfig.singular} updated in your portfolio.`);
      } else {
        await apiFetch('/resume/portfolio', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setMessage(`${activeConfig.singular} added to your portfolio.`);
      }
      resetPortfolioForm();
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save portfolio entry');
    } finally {
      setSavingItem(false);
    }
  }

  async function deletePortfolioItem(id: string) {
    setError(null);
    setMessage(null);
    try {
      await apiFetch(`/resume/portfolio/${id}`, { method: 'DELETE' });
      if (editingItemId === id) resetPortfolioForm();
      setMessage('Portfolio entry deleted.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to delete portfolio entry');
    }
  }

  async function saveSettings(e: FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setError(null);
    setMessage(null);
    try {
      await apiFetch('/resume/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          headline,
          introduction,
          phone,
          showEmail,
          showPhone,
          publicProfileVisible,
          template,
          excludedCertIds: excludedCerts,
          excludedRepoNames: excludedRepos,
          excludedPortfolioIds: excludedPortfolio,
        }),
      });
      setMessage('Resume settings & visibility preferences saved.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save resume settings');
    } finally {
      setSavingSettings(false);
    }
  }

  async function toggleShare(enable: boolean) {
    setError(null);
    setMessage(null);
    try {
      if (enable) {
        await apiFetch('/resume/share-link', { method: 'POST' });
        setMessage('Shareable portfolio & resume link generated.');
      } else {
        await apiFetch('/resume/share-link', { method: 'DELETE' });
        setMessage('Shareable portfolio link revoked.');
      }
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update shareable link');
    }
  }

  async function recomputeReadiness() {
    setRecomputing(true);
    setError(null);
    try {
      const updated = await apiFetch<ReadinessData>('/readiness/recompute', { method: 'POST' });
      setReadiness(updated);
      setMessage('Placement Readiness Score refreshed from live data.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not recompute score');
    } finally {
      setRecomputing(false);
    }
  }

  async function downloadPdf() {
    setDownloadingPdf(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/resume/me/pdf`, {
        credentials: 'include',
      });
      if (!res.ok) {
        throw new Error('Could not generate resume PDF.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${data?.student.usn ?? 'uniforge'}-resume.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Resume PDF download failed');
    } finally {
      setDownloadingPdf(false);
    }
  }

  async function copyShareUrl() {
    if (!data?.shareSettings.shareToken) return;
    const shareUrl = `${window.location.origin}/resume/${data.shareSettings.shareToken}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setMessage(`Share URL: ${shareUrl}`);
    }
  }

  function toggleValue(list: string[], value: string): string[] {
    return list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
  }

  const sharePath =
    data?.shareSettings.isEnabled && data.shareSettings.shareToken
      ? `/resume/${data.shareSettings.shareToken}`
      : null;

  const readinessBars = readiness
    ? [
        {
          label: 'DSA Progress',
          weight: '35%',
          value: readiness.dsaScore,
          hint: 'Striver roadmap & LeetCode solved',
        },
        {
          label: 'Projects',
          weight: '25%',
          value: readiness.projectsScore,
          hint: 'GitHub repos, commits & portfolio projects',
        },
        {
          label: 'Certificates',
          weight: '15%',
          value: readiness.certificatesScore,
          hint: 'Approved certificates & credentials',
        },
        {
          label: 'AI Interview',
          weight: '25%',
          value: readiness.interviewScore ?? 0,
          pending: readiness.interviewScore === null,
          hint: 'Mock interview evaluation score',
        },
      ]
    : [];

  return (
    <ProtectedRoute allowedRoles={['student']}>
      <div className="space-y-6">
        <PageHeader
          badge="Portfolio & Placement Readiness"
          title="Resume, Portfolio & Readiness Centre"
          subtitle="Build your verified student portfolio across 11 achievement categories, track placement readiness out of 100, preview clean templates, and export or share safely."
          icon={<FileText className="h-6 w-6 text-white" />}
          actions={
            <>
              <button
                type="button"
                onClick={() => setShowPreviewModal(true)}
                disabled={!data}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-sm hover:bg-white/25 disabled:opacity-50"
              >
                <Eye className="h-4 w-4" />
                Preview Resume
              </button>
              <button
                type="button"
                onClick={downloadPdf}
                disabled={!data || downloadingPdf}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-navy shadow hover:bg-canvas disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                {downloadingPdf ? 'Generating PDF...' : 'Download PDF'}
              </button>
              {sharePath && (
                <a
                  href={sharePath}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-accent-emerald px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90"
                >
                  <Share2 className="h-4 w-4" />
                  Share Portfolio
                </a>
              )}
            </>
          }
        />

        {error && <ErrorBanner message={error} onRetry={load} />}
        {message && <SuccessBanner message={message} />}

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : (
          data &&
          readiness && (
            <>
              {/* A. Placement Readiness Score */}
              <SectionCard>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold text-ink">Placement Readiness Score</h2>
                      <StatusBadge tone={readiness.provisional ? 'pending' : 'approved'}>
                        {readiness.provisional ? 'Provisional Score' : 'Complete Profile'}
                      </StatusBadge>
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      Weighted from your real DSA completion, GitHub & portfolio projects, verified certificates, and AI interviews.
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <span className="font-mono text-3xl font-bold text-primary">
                        {Math.round(readiness.totalScore)}
                      </span>
                      <span className="font-mono text-sm text-muted"> / 100</span>
                    </div>
                    <button
                      type="button"
                      onClick={recomputeReadiness}
                      disabled={recomputing}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-subtle px-3 py-2 text-xs font-semibold text-ink hover:border-primary disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${recomputing ? 'animate-spin' : ''}`} />
                      Recalculate
                    </button>
                  </div>
                </div>

                <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {readinessBars.map((bar) => (
                    <div
                      key={bar.label}
                      className="rounded-xl border border-border bg-subtle p-4 transition-all hover:border-primary/40"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-ink">{bar.label}</span>
                        <span className="rounded-full bg-primary-tint px-2 py-0.5 font-mono text-[11px] font-semibold text-primary">
                          {bar.weight}
                        </span>
                      </div>
                      <p className="mt-2 font-mono text-2xl font-bold text-ink">
                        {bar.pending ? 'Pending' : `${Math.round(bar.value)}%`}
                      </p>
                      <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-border">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-primary to-primary-soft transition-all duration-500"
                          style={{ width: `${Math.min(100, Math.max(0, bar.value))}%` }}
                        />
                      </div>
                      <p className="mt-2 text-[11px] text-muted">{bar.hint}</p>
                    </div>
                  ))}
                </div>
              </SectionCard>

              {/* B. Student Portfolio */}
              <SectionCard>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-ink">Student Portfolio Manager</h2>
                    <p className="mt-0.5 text-xs text-muted">
                      Add and curate projects, research papers, skills, internships, hackathons, workshops, publications, and activities.
                    </p>
                  </div>
                  <StatusBadge tone="info">
                    {data.allPortfolioItems.length} Total Entries
                  </StatusBadge>
                </div>

                {/* Category Tabs */}
                <div className="mt-4 flex flex-wrap gap-2">
                  {CATEGORY_CONFIGS.map((cat) => {
                    const Icon = cat.icon;
                    const count = data.allPortfolioItems.filter((i) => i.category === cat.id).length;
                    const active = activeCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setActiveCategory(cat.id);
                          resetPortfolioForm();
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-all ${
                          active
                            ? 'border-primary bg-primary text-white shadow-sm'
                            : 'border-border bg-subtle text-ink hover:border-primary/40 hover:bg-primary-tint/50'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {cat.label}
                        {count > 0 && (
                          <span
                            className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] ${
                              active ? 'bg-white/20 text-white' : 'bg-card text-primary'
                            }`}
                          >
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-6 grid gap-6 lg:grid-cols-12">
                  {/* Form */}
                  <form
                    onSubmit={savePortfolioItem}
                    className="space-y-3 rounded-2xl border border-border bg-subtle p-4 lg:col-span-5"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-ink">
                        {editingItemId ? `Edit ${activeConfig.singular}` : `Add ${activeConfig.singular}`}
                      </h3>
                      {editingItemId && (
                        <button
                          type="button"
                          onClick={resetPortfolioForm}
                          className="text-xs font-medium text-muted hover:text-ink"
                        >
                          Cancel edit
                        </button>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-muted">
                        {activeConfig.titleLabel} *
                      </label>
                      <input
                        required
                        minLength={2}
                        maxLength={180}
                        value={itemTitle}
                        onChange={(e) => setItemTitle(e.target.value)}
                        placeholder={activeConfig.titlePlaceholder}
                        className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-muted">
                        {activeConfig.subtitleLabel}
                      </label>
                      <input
                        maxLength={240}
                        value={itemSubtitle}
                        onChange={(e) => setItemSubtitle(e.target.value)}
                        placeholder={activeConfig.subtitlePlaceholder}
                        className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                      />
                    </div>

                    {activeConfig.extraFieldLabel && (
                      <div>
                        <label className="block text-xs font-medium text-muted">
                          {activeConfig.extraFieldLabel}
                        </label>
                        <input
                          value={itemExtra}
                          onChange={(e) => setItemExtra(e.target.value)}
                          placeholder={activeConfig.extraPlaceholder}
                          className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-medium text-muted">
                        {activeConfig.id === 'research_paper' ? 'Abstract / Description' : 'Description'}
                      </label>
                      <textarea
                        rows={3}
                        maxLength={3000}
                        value={itemDescription}
                        onChange={(e) => setItemDescription(e.target.value)}
                        placeholder="Summarize impact, outcomes, metrics, or key contributions..."
                        className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                      />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-medium text-muted">
                          {activeConfig.urlLabel}
                        </label>
                        <input
                          type="url"
                          value={itemUrl}
                          onChange={(e) => setItemUrl(e.target.value)}
                          placeholder={activeConfig.urlPlaceholder}
                          className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                        />
                      </div>

                      {activeConfig.dateLabel && (
                        <div>
                          <label className="block text-xs font-medium text-muted">
                            {activeConfig.dateLabel}
                          </label>
                          <input
                            type="date"
                            value={itemDate}
                            onChange={(e) => setItemDate(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                          />
                        </div>
                      )}
                    </div>

                    {activeConfig.secondaryUrlLabel && (
                      <div>
                        <label className="block text-xs font-medium text-muted">
                          {activeConfig.secondaryUrlLabel}
                        </label>
                        <input
                          type="url"
                          value={itemSecondaryUrl}
                          onChange={(e) => setItemSecondaryUrl(e.target.value)}
                          placeholder={activeConfig.secondaryUrlPlaceholder}
                          className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                        />
                      </div>
                    )}

                    {activeCategory === 'project' && (
                      <div>
                        <label className="block text-xs font-medium text-muted">
                          Project Preview Image URL (optional)
                        </label>
                        <input
                          type="url"
                          value={itemImageUrl}
                          onChange={(e) => setItemImageUrl(e.target.value)}
                          placeholder="https://.../screenshot.png"
                          className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                        />
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={savingItem}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
                    >
                      <Plus className="h-4 w-4" />
                      {savingItem
                        ? 'Saving...'
                        : editingItemId
                        ? `Update ${activeConfig.singular}`
                        : `Add ${activeConfig.singular}`}
                    </button>
                  </form>

                  {/* List */}
                  <div className="space-y-3 lg:col-span-7">
                    {categoryItems.length === 0 ? (
                      <EmptyState
                        icon={<activeConfig.icon className="h-6 w-6" />}
                        title={`No ${activeConfig.label} Added Yet`}
                        description={`Use the form on the left to add your first ${activeConfig.singular.toLowerCase()} to your verified student portfolio.`}
                      />
                    ) : (
                      categoryItems.map((item) => {
                        const included = !excludedPortfolio.includes(item.id);
                        const techOrAuthors = String(
                          item.metadata?.technologies ?? item.metadata?.authors ?? item.metadata?.group ?? '',
                        );
                        return (
                          <div
                            key={item.id}
                            className="uniforge-card uniforge-card-interactive rounded-2xl p-4"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h4 className="font-semibold text-ink">{item.title}</h4>
                                  {item.item_date && (
                                    <span className="rounded-full bg-subtle px-2 py-0.5 font-mono text-[11px] text-muted">
                                      {item.item_date}
                                    </span>
                                  )}
                                  <StatusBadge tone={included ? 'approved' : 'neutral'}>
                                    {included ? 'Included in Resume' : 'Hidden from Resume'}
                                  </StatusBadge>
                                </div>
                                {item.subtitle && (
                                  <p className="mt-1 text-xs font-medium text-primary">{item.subtitle}</p>
                                )}
                                {techOrAuthors && (
                                  <p className="mt-1 font-mono text-[11px] text-muted">
                                    {activeCategory === 'research_paper' ? 'Authors: ' : ''}
                                    {techOrAuthors}
                                  </p>
                                )}
                                {item.description && (
                                  <p className="mt-2 text-xs leading-relaxed text-muted">{item.description}</p>
                                )}
                                <div className="mt-3 flex flex-wrap gap-3 text-xs">
                                  {item.url && (
                                    <a
                                      href={item.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                                    >
                                      <ExternalLink className="h-3.5 w-3.5" />
                                      Primary Link
                                    </a>
                                  )}
                                  {item.secondary_url && (
                                    <a
                                      href={item.secondary_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 font-medium text-accent-emerald hover:underline"
                                    >
                                      <ExternalLink className="h-3.5 w-3.5" />
                                      {activeCategory === 'research_paper' ? 'PDF Attachment' : 'Live Demo'}
                                    </a>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => startEditItem(item)}
                                  title="Edit entry"
                                  className="rounded-lg border border-border bg-subtle p-1.5 text-muted hover:border-primary hover:text-primary"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deletePortfolioItem(item.id)}
                                  title="Delete entry"
                                  className="rounded-lg border border-border bg-subtle p-1.5 text-muted hover:border-status-rejected hover:text-status-rejected"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </SectionCard>

              {/* C. Resume Settings & Share Portfolio */}
              <SectionCard>
                <form onSubmit={saveSettings} className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
                    <div>
                      <h2 className="text-lg font-bold text-ink">Resume Settings, Templates & Privacy</h2>
                      <p className="mt-0.5 text-xs text-muted">
                        Choose what appears in your downloadable PDF and unguessable share link. Private contact info stays hidden unless enabled.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {!data.shareSettings.isEnabled ? (
                        <button
                          type="button"
                          onClick={() => toggleShare(true)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-accent-emerald px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                          Enable Public Share Link
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={copyShareUrl}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-subtle px-3.5 py-2 text-xs font-semibold text-ink hover:border-primary"
                          >
                            {copiedLink ? <Check className="h-3.5 w-3.5 text-accent-emerald" /> : <Copy className="h-3.5 w-3.5" />}
                            {copiedLink ? 'Copied!' : 'Copy Share Link'}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleShare(false)}
                            className="rounded-xl border border-status-rejected px-3.5 py-2 text-xs font-semibold text-status-rejected hover:bg-status-rejected/10"
                          >
                            Revoke Link
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {sharePath && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-status-approved/40 bg-subtle px-4 py-3 text-xs">
                      <div>
                        <span className="font-semibold text-ink">Active Portfolio URL: </span>
                        <a
                          href={sharePath}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-mono text-primary underline"
                        >
                          {sharePath}
                        </a>
                      </div>
                      <StatusBadge tone={publicProfileVisible ? 'approved' : 'pending'}>
                        {publicProfileVisible ? 'Public Visible' : 'Share Only'}
                      </StatusBadge>
                    </div>
                  )}

                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-ink">Professional Headline</label>
                      <input
                        value={headline}
                        onChange={(e) => setHeadline(e.target.value)}
                        maxLength={150}
                        placeholder="e.g. Final Year CSE · Full-Stack & Distributed Systems"
                        className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-ink">
                        Contact Phone (Hidden by default)
                      </label>
                      <input
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        maxLength={30}
                        placeholder="+91 98XXXXXXXX"
                        className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-ink">
                      Introduction / Career Objective
                    </label>
                    <textarea
                      rows={3}
                      maxLength={2000}
                      value={introduction}
                      onChange={(e) => setIntroduction(e.target.value)}
                      placeholder="Concise 2-3 sentence summary highlighting your engineering strengths, stack, and goals..."
                      className="mt-1 w-full rounded-xl border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                    />
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2 rounded-xl border border-border bg-subtle p-4">
                      <p className="text-xs font-semibold text-ink">Visibility Controls</p>
                      <label className="flex items-center gap-2 text-xs text-ink">
                        <input
                          type="checkbox"
                          checked={publicProfileVisible}
                          onChange={(e) => setPublicProfileVisible(e.target.checked)}
                        />
                        Allow shared portfolio profile visibility when link is active
                      </label>
                      <label className="flex items-center gap-2 text-xs text-ink">
                        <input
                          type="checkbox"
                          checked={showEmail}
                          onChange={(e) => setShowEmail(e.target.checked)}
                        />
                        Show college email on public shareable portfolio
                      </label>
                      <label className="flex items-center gap-2 text-xs text-ink">
                        <input
                          type="checkbox"
                          checked={showPhone}
                          onChange={(e) => setShowPhone(e.target.checked)}
                        />
                        Show phone number on public shareable portfolio
                      </label>
                    </div>

                    <div className="space-y-2 rounded-xl border border-border bg-subtle p-4">
                      <p className="text-xs font-semibold text-ink">Resume Preview Template</p>
                      <div className="grid grid-cols-2 gap-3 pt-1">
                        {(['classic', 'modern'] as const).map((tpl) => (
                          <button
                            key={tpl}
                            type="button"
                            onClick={() => setTemplate(tpl)}
                            className={`rounded-xl border px-3 py-2.5 text-left text-xs transition-all ${
                              template === tpl
                                ? 'border-primary bg-primary-tint text-primary'
                                : 'border-border bg-card text-muted hover:text-ink'
                            }`}
                          >
                            <p className="font-semibold capitalize">{tpl} Layout</p>
                            <p className="mt-0.5 text-[11px]">
                              {tpl === 'classic'
                                ? 'Clean structured single-column ATS style'
                                : 'Accent header with two-column skills highlight'}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Selection Toggles */}
                  <div className="grid gap-6 md:grid-cols-3">
                    <div className="rounded-xl border border-border bg-subtle p-4">
                      <p className="text-xs font-semibold text-ink">Verified Certificates</p>
                      <div className="mt-2.5 max-h-48 space-y-2 overflow-y-auto">
                        {data.allApprovedCertificates.length === 0 ? (
                          <p className="text-xs text-muted">No approved certificates yet.</p>
                        ) : (
                          data.allApprovedCertificates.map((c) => (
                            <label key={c.id} className="flex items-start gap-2 text-xs text-ink">
                              <input
                                type="checkbox"
                                checked={!excludedCerts.includes(c.id)}
                                onChange={() => setExcludedCerts((prev) => toggleValue(prev, c.id))}
                              />
                              <span>{c.title}</span>
                            </label>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-border bg-subtle p-4">
                      <p className="text-xs font-semibold text-ink">Synced GitHub Repositories</p>
                      <div className="mt-2.5 max-h-48 space-y-2 overflow-y-auto">
                        {data.allRepositories.length === 0 ? (
                          <p className="text-xs text-muted">Sync GitHub under Accounts to list repos.</p>
                        ) : (
                          data.allRepositories.map((r) => (
                            <label key={r.name} className="flex items-start gap-2 text-xs text-ink">
                              <input
                                type="checkbox"
                                checked={!excludedRepos.includes(r.name)}
                                onChange={() => setExcludedRepos((prev) => toggleValue(prev, r.name))}
                              />
                              <span>
                                {r.name}{' '}
                                {r.language && (
                                  <span className="font-mono text-muted">({r.language})</span>
                                )}
                              </span>
                            </label>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-border bg-subtle p-4">
                      <p className="text-xs font-semibold text-ink">Portfolio Items</p>
                      <div className="mt-2.5 max-h-48 space-y-2 overflow-y-auto">
                        {data.allPortfolioItems.length === 0 ? (
                          <p className="text-xs text-muted">Add portfolio items above to toggle them.</p>
                        ) : (
                          data.allPortfolioItems.map((item) => (
                            <label key={item.id} className="flex items-start gap-2 text-xs text-ink">
                              <input
                                type="checkbox"
                                checked={!excludedPortfolio.includes(item.id)}
                                onChange={() =>
                                  setExcludedPortfolio((prev) => toggleValue(prev, item.id))
                                }
                              />
                              <span>
                                {item.title}{' '}
                                <span className="font-mono text-[10px] text-muted">
                                  ({item.category.replace('_', ' ')})
                                </span>
                              </span>
                            </label>
                          ))
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setShowPreviewModal(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-subtle px-4 py-2 text-xs font-semibold text-ink hover:border-primary"
                    >
                      <Eye className="h-4 w-4" />
                      Preview Resume
                    </button>
                    <button
                      type="submit"
                      disabled={savingSettings}
                      className="rounded-xl bg-primary px-5 py-2 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-50"
                    >
                      {savingSettings ? 'Saving...' : 'Save Settings'}
                    </button>
                  </div>
                </form>
              </SectionCard>
            </>
          )
        )}

        {/* D. Resume Preview Modal */}
        {showPreviewModal && data && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/70 p-4 backdrop-blur-sm">
            <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-card-hover">
              <div className="flex items-center justify-between border-b border-border pb-4">
                <div>
                  <h3 className="text-base font-bold text-ink">
                    Resume Preview ({template === 'modern' ? 'Modern Tech' : 'Classic Executive'})
                  </h3>
                  <p className="text-xs text-muted">
                    Privacy preview checks your chosen email/phone visibility settings.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={downloadPdf}
                    disabled={downloadingPdf}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-hover"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPreviewModal(false)}
                    className="rounded-lg border border-border bg-subtle p-1.5 text-muted hover:text-ink"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div
                className={`mt-6 rounded-2xl border border-border bg-card p-8 ${
                  template === 'modern' ? 'border-t-4 border-t-primary' : ''
                }`}
              >
                <div
                  className={
                    template === 'modern'
                      ? 'rounded-xl bg-primary-tint p-5'
                      : 'border-b border-border pb-4'
                  }
                >
                  <h1 className="text-2xl font-bold text-ink">{data.student.fullName}</h1>
                  {headline && <p className="mt-1 text-sm font-semibold text-primary">{headline}</p>}
                  <p className="mt-1 font-mono text-xs text-muted">
                    {data.student.usn} · {data.student.branchName} · Batch {data.student.batch}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-4 font-mono text-xs text-muted">
                    {showEmail && data.student.email && <span>{data.student.email}</span>}
                    {showPhone && phone && <span>{phone}</span>}
                    {data.codingStats.githubUsername && (
                      <span>GitHub: @{data.codingStats.githubUsername}</span>
                    )}
                  </div>
                </div>

                {introduction && (
                  <div className="mt-5">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-primary">Summary</h4>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink">{introduction}</p>
                  </div>
                )}

                <div className="mt-5 grid gap-5 md:grid-cols-2">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
                      Coding & DSA Profile
                    </h4>
                    <p className="mt-1.5 font-mono text-xs text-ink">
                      LeetCode Easy {data.codingStats.easy} · Medium {data.codingStats.medium} · Hard{' '}
                      {data.codingStats.hard}
                    </p>
                    <p className="mt-1 font-mono text-xs text-muted">
                      Longest Streak: {data.codingStats.longestStreak} days
                    </p>
                  </div>

                  {(data.student.skills.length > 0 ||
                    data.allPortfolioItems.some(
                      (i) => i.category === 'skill' && !excludedPortfolio.includes(i.id),
                    )) && (
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
                        Technical Skills
                      </h4>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {data.student.skills.map((s) => (
                          <span
                            key={s}
                            className="rounded-md border border-border bg-subtle px-2 py-0.5 text-xs text-ink"
                          >
                            {s}
                          </span>
                        ))}
                        {data.allPortfolioItems
                          .filter((i) => i.category === 'skill' && !excludedPortfolio.includes(i.id))
                          .map((i) => (
                            <span
                              key={i.id}
                              className="rounded-md border border-border bg-subtle px-2 py-0.5 text-xs text-ink"
                            >
                              {i.title}
                            </span>
                          ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Included Portfolio & Projects */}
                <div className="mt-5 space-y-4">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
                      Projects & Repositories
                    </h4>
                    <div className="mt-2 space-y-2">
                      {data.allPortfolioItems
                        .filter(
                          (i) =>
                            (i.category === 'project' || i.category === 'github_repo') &&
                            !excludedPortfolio.includes(i.id),
                        )
                        .map((i) => (
                          <div key={i.id} className="rounded-xl border border-border bg-subtle p-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-ink">{i.title}</span>
                              {i.item_date && (
                                <span className="font-mono text-[11px] text-muted">{i.item_date}</span>
                              )}
                            </div>
                            {i.subtitle && <p className="text-xs text-primary">{i.subtitle}</p>}
                            {i.description && <p className="mt-1 text-xs text-muted">{i.description}</p>}
                          </div>
                        ))}
                      {data.allRepositories
                        .filter((r) => !excludedRepos.includes(r.name))
                        .map((r) => (
                          <div key={r.name} className="rounded-xl border border-border bg-subtle p-3">
                            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                              <GitBranch className="h-3.5 w-3.5 text-primary" />
                              {r.name}
                            </span>
                            {r.language && (
                              <span className="ml-2 font-mono text-[11px] text-muted">
                                [{r.language}]
                              </span>
                            )}
                            {r.description && <p className="mt-1 text-xs text-muted">{r.description}</p>}
                          </div>
                        ))}
                    </div>
                  </div>

                  {/* Other portfolio entries */}
                  {CATEGORY_CONFIGS.filter(
                    (c) => !['project', 'github_repo', 'skill'].includes(c.id),
                  ).map((cat) => {
                    const items = data.allPortfolioItems.filter(
                      (i) => i.category === cat.id && !excludedPortfolio.includes(i.id),
                    );
                    if (items.length === 0) return null;
                    return (
                      <div key={cat.id}>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
                          {cat.label}
                        </h4>
                        <ul className="mt-1.5 space-y-1.5 text-xs text-ink">
                          {items.map((item) => (
                            <li key={item.id} className="rounded-lg border border-border bg-subtle px-3 py-2">
                              <span className="font-semibold">{item.title}</span>
                              {item.subtitle && (
                                <span className="text-muted"> — {item.subtitle}</span>
                              )}
                              {item.description && (
                                <p className="mt-0.5 text-muted">{item.description}</p>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}

                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
                      Verified Certificates
                    </h4>
                    <ul className="mt-1.5 space-y-1 text-xs text-ink">
                      {data.allApprovedCertificates
                        .filter((c) => !excludedCerts.includes(c.id))
                        .map((c) => (
                          <li key={c.id}>
                            • <span className="font-medium">{c.title}</span>{' '}
                            <span className="text-muted">
                              ({c.category} · {c.level} · {c.result} · {c.issue_date})
                            </span>
                          </li>
                        ))}
                      {data.allApprovedCertificates.filter((c) => !excludedCerts.includes(c.id))
                        .length === 0 && (
                        <li className="text-muted">No verified certificates selected.</li>
                      )}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}

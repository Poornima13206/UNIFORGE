import {
  Injectable,
  NotFoundException,
  Optional,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { PLATFORM_CONFIG } from '../config/platform.config';
import { DatabaseService } from '../database/database.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RewardsService } from '../rewards/rewards.service';

export class ToggleRoadmapItemDto {
  @IsOptional()
  @IsUrl()
  repoUrl?: string;
}

export class CreateRoadmapItemDto {
  @IsOptional()
  @IsString()
  track?: string;

  @IsString()
  @MinLength(2)
  topic!: string;

  @IsInt()
  @Min(1)
  itemOrder!: number;

  @IsString()
  @MinLength(2)
  problemTitle!: string;

  @IsUrl()
  link!: string;

  @IsIn(['easy', 'medium', 'hard', 'project'])
  difficulty!: 'easy' | 'medium' | 'hard' | 'project';

  @IsIn(['leetcode', 'gfg', 'coding_ninjas', 'github', 'other'])
  sourcePlatform!: 'leetcode' | 'gfg' | 'coding_ninjas' | 'github' | 'other';
}

export class CreateLearningResourceDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsUrl({ require_protocol: true })
  url!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(60)
  category!: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  description?: string;
}

export class UpdateLearningResourceDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsUrl({ require_protocol: true })
  url?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  description?: string;
}

export const PROJECT_CATEGORIES = [
  'Beginner Projects',
  'Intermediate Projects',
  'Advanced Projects',
  'AI/ML Projects',
  'Full Stack Projects',
] as const;

export class CreateProjectRoadmapDto {
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  title!: string;

  @IsIn(PROJECT_CATEGORIES)
  category!: (typeof PROJECT_CATEGORIES)[number];

  @IsOptional()
  @IsIn(['not_started', 'in_progress', 'completed'])
  status?: 'not_started' | 'in_progress' | 'completed';

  @IsOptional()
  @IsString()
  @MaxLength(300)
  githubUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  liveUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(800)
  description?: string;
}

export class UpdateProjectRoadmapDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  title?: string;

  @IsOptional()
  @IsIn(PROJECT_CATEGORIES)
  category?: (typeof PROJECT_CATEGORIES)[number];

  @IsOptional()
  @IsIn(['not_started', 'in_progress', 'completed'])
  status?: 'not_started' | 'in_progress' | 'completed';

  @IsOptional()
  @IsString()
  @MaxLength(300)
  githubUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  liveUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(800)
  description?: string;
}

export interface RoadmapItemView {
  id: string;
  track: string;
  topic: string;
  itemOrder: number;
  problemTitle: string;
  problemSlug: string | null;
  link: string;
  difficulty: 'easy' | 'medium' | 'hard' | 'project';
  sourcePlatform: 'leetcode' | 'gfg' | 'coding_ninjas' | 'github' | 'other';
  tickMode: 'auto_leetcode' | 'github_repo' | 'manual';
  completed: boolean;
  completedVia: string | null;
  repoUrl: string | null;
  completedAt: string | null;
}

export const DEFAULT_LEARNING_RESOURCES = [
  {
    id: 'default-striver-a2z',
    name: "Striver's A2Z DSA Sheet",
    url: 'https://takeuforward.org/strivers-a2z-dsa-course/strivers-a2z-dsa-course-sheet-2/',
    category: 'DSA Sheet',
    description: 'Comprehensive step-by-step DSA curriculum covering basics to advanced topics.',
    isDefault: true,
  },
  {
    id: 'default-striver-sde',
    name: "Striver's SDE Sheet",
    url: 'https://takeuforward.org/interviews/strivers-sde-sheet-top-coding-interview-problems/',
    category: 'Interview Prep',
    description: 'Curated top coding interview problems for product-based engineering roles.',
    isDefault: true,
  },
  {
    id: 'default-neetcode',
    name: 'NeetCode Roadmap',
    url: 'https://neetcode.io/roadmap',
    category: 'Visual Roadmap',
    description: 'Visual dependency tree of essential coding patterns and LeetCode problems.',
    isDefault: true,
  },
  {
    id: 'default-blind75',
    name: 'Blind 75',
    url: 'https://leetcode.com/discuss/general-discussion/460599/blind-75-leetcode-questions',
    category: 'Core 75',
    description: 'Classic high-yield 75 interview problems across all core data structures.',
    isDefault: true,
  },
  {
    id: 'default-leetcode',
    name: 'LeetCode',
    url: 'https://leetcode.com/problemset/',
    category: 'Practice Platform',
    description: 'Primary problem-solving arena synced directly with your Uniforge profile.',
    isDefault: true,
  },
  {
    id: 'default-gfg',
    name: 'GeeksforGeeks',
    url: 'https://www.geeksforgeeks.org/',
    category: 'CS & Practice',
    description: 'Articles, practice problems, and core CS fundamentals reference.',
    isDefault: true,
  },
] as const;

function assertValidOptionalUrl(raw: string | undefined, label: string): string {
  if (!raw || !raw.trim()) return '';
  const trimmed = raw.trim();
  if (!/^https?:\/\/.+/i.test(trimmed)) {
    throw new UnprocessableEntityException(`${label} must be a valid http:// or https:// URL`);
  }
  return trimmed;
}

@Injectable()
export class RoadmapService {
  constructor(
    private readonly db: DatabaseService,
    @Optional() private readonly rewardsService?: RewardsService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  private async ensureDefaultRoadmapSeeded(track: string): Promise<void> {
    if (track !== 'dsa_sde') return;
    const countRes = await this.db.query<{ cnt: string }>(
      `SELECT COUNT(*) AS cnt FROM roadmap_items WHERE track = 'dsa_sde'`,
    );
    const existingCount = Number(countRes.rows[0]?.cnt ?? 0);
    if (existingCount > 0) return;

    const candidates = [
      path.resolve(process.cwd(), '../database/seeds/striver_sde_sheet.csv'),
      path.resolve(process.cwd(), 'database/seeds/striver_sde_sheet.csv'),
    ];
    const csvPath = candidates.find((p) => fs.existsSync(p));
    if (!csvPath) return;

    const lines = fs
      .readFileSync(csvPath, 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    for (let i = 1; i < lines.length; i++) {
      const [topic, orderStr, title, link, difficulty, platform] = lines[i]
        .split(',')
        .map((s) => s.trim());
      if (!topic || !title || !link) continue;
      const match = link.match(/leetcode\.com\/problems\/([a-z0-9-]+)/i);
      const slug = platform === 'leetcode' && match ? match[1].toLowerCase() : null;
      await this.db.query(
        `INSERT INTO roadmap_items (track, topic, item_order, problem_title, problem_slug, link, difficulty, source_platform)
         VALUES ('dsa_sde', $1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (track, item_order, problem_title) DO NOTHING`,
        [
          topic,
          Number(orderStr) || i,
          title,
          slug,
          link,
          difficulty || 'medium',
          platform || 'other',
        ],
      );
    }
  }

  async getStudentRoadmap(studentId: string, track = 'dsa_sde') {
    await this.ensureDefaultRoadmapSeeded(track);

    const res = await this.db.query<{
      id: string;
      track: string;
      topic: string;
      item_order: number;
      problem_title: string;
      problem_slug: string | null;
      link: string;
      difficulty: 'easy' | 'medium' | 'hard' | 'project';
      source_platform: 'leetcode' | 'gfg' | 'coding_ninjas' | 'github' | 'other';
      completed_via: string | null;
      repo_url: string | null;
      completed_at: string | null;
    }>(
      `SELECT r.id, r.track, r.topic, r.item_order, r.problem_title, r.problem_slug,
              r.link, r.difficulty, r.source_platform,
              p.completed_via, p.repo_url, p.completed_at
       FROM roadmap_items r
       LEFT JOIN student_roadmap_progress p
         ON p.roadmap_item_id = r.id AND p.student_id = $1
       WHERE r.track = $2
       ORDER BY r.item_order ASC`,
      [studentId, track],
    );

    const items: RoadmapItemView[] = res.rows.map((r) => ({
      id: r.id,
      track: r.track,
      topic: r.topic,
      itemOrder: r.item_order,
      problemTitle: r.problem_title,
      problemSlug: r.problem_slug,
      link: r.link,
      difficulty: r.difficulty,
      sourcePlatform: r.source_platform,
      tickMode:
        r.source_platform === 'leetcode'
          ? 'auto_leetcode'
          : r.source_platform === 'github'
            ? 'github_repo'
            : 'manual',
      completed: Boolean(r.completed_at),
      completedVia: r.completed_via,
      repoUrl: r.repo_url,
      completedAt: r.completed_at,
    }));

    const topicSummary = new Map<
      string,
      {
        topic: string;
        total: number;
        completed: number;
        percentage: number;
        status: 'completed' | 'in_progress' | 'not_started';
        lastCompletedAt: string | null;
      }
    >();

    for (const item of items) {
      const entry = topicSummary.get(item.topic) ?? {
        topic: item.topic,
        total: 0,
        completed: 0,
        percentage: 0,
        status: 'not_started' as const,
        lastCompletedAt: null as string | null,
      };
      entry.total += 1;
      if (item.completed) {
        entry.completed += 1;
        if (
          item.completedAt &&
          (!entry.lastCompletedAt || item.completedAt > entry.lastCompletedAt)
        ) {
          entry.lastCompletedAt = item.completedAt;
        }
      }
      entry.percentage = entry.total > 0 ? Math.round((entry.completed / entry.total) * 100) : 0;
      entry.status =
        entry.completed === 0
          ? 'not_started'
          : entry.completed >= entry.total
            ? 'completed'
            : 'in_progress';
      topicSummary.set(item.topic, entry);
    }

    const totalCount = items.length;
    const completedCount = items.filter((i) => i.completed).length;

    return {
      attribution: {
        label: "Based on Striver's sheet (takeuforward)",
        url: 'https://takeuforward.org/interviews/strivers-sde-sheet-top-coding-interview-problems/',
      },
      track,
      totalCount,
      completedCount,
      pendingCount: Math.max(0, totalCount - completedCount),
      completionPercent: totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0,
      topics: Array.from(topicSummary.values()),
      items,
    };
  }

  async toggleItem(studentId: string, itemId: string, dto: ToggleRoadmapItemDto) {
    const itemRes = await this.db.query<{
      id: string;
      topic: string;
      track: string;
      source_platform: string;
      difficulty: string;
    }>(`SELECT id, topic, track, source_platform, difficulty FROM roadmap_items WHERE id = $1`, [
      itemId,
    ]);
    const item = itemRes.rows[0];
    if (!item) {
      throw new NotFoundException('Roadmap item not found');
    }

    let result: { completed: boolean; completedVia?: string; repoUrl?: string };

    if (item.source_platform === 'github' || item.difficulty === 'project') {
      if (!dto.repoUrl) {
        const existing = await this.db.query(
          `SELECT 1 FROM student_roadmap_progress WHERE student_id = $1 AND roadmap_item_id = $2`,
          [studentId, itemId],
        );
        if (existing.rows.length > 0) {
          await this.db.query(
            `DELETE FROM student_roadmap_progress WHERE student_id = $1 AND roadmap_item_id = $2`,
            [studentId, itemId],
          );
          return { completed: false };
        }
        throw new UnprocessableEntityException(
          'Project roadmap items require a valid GitHub repository URL to mark done',
        );
      }

      if (!/^https:\/\/github\.com\/[^/]+\/[^/]+/i.test(dto.repoUrl)) {
        throw new UnprocessableEntityException(
          'repoUrl must be a valid https://github.com/owner/repo link',
        );
      }

      await this.db.query(
        `INSERT INTO student_roadmap_progress (student_id, roadmap_item_id, completed_via, repo_url)
         VALUES ($1, $2, 'github_repo', $3)
         ON CONFLICT (student_id, roadmap_item_id)
         DO UPDATE SET repo_url = EXCLUDED.repo_url, completed_via = 'github_repo', completed_at = NOW()`,
        [studentId, itemId, dto.repoUrl],
      );
      result = { completed: true, completedVia: 'github_repo', repoUrl: dto.repoUrl };
    } else {
      const existing = await this.db.query(
        `SELECT 1 FROM student_roadmap_progress WHERE student_id = $1 AND roadmap_item_id = $2`,
        [studentId, itemId],
      );

      if (existing.rows.length > 0) {
        await this.db.query(
          `DELETE FROM student_roadmap_progress WHERE student_id = $1 AND roadmap_item_id = $2`,
          [studentId, itemId],
        );
        return { completed: false };
      }

      await this.db.query(
        `INSERT INTO student_roadmap_progress (student_id, roadmap_item_id, completed_via)
         VALUES ($1, $2, 'manual')`,
        [studentId, itemId],
      );
      result = { completed: true, completedVia: 'manual' };
    }

    // Check if the entire DSA topic is now completed and award idempotent coins/notification
    const topicCheck = await this.db.query<{ total: string; done: string }>(
      `SELECT COUNT(*) AS total, COUNT(p.roadmap_item_id) AS done
       FROM roadmap_items r
       LEFT JOIN student_roadmap_progress p ON p.roadmap_item_id = r.id AND p.student_id = $1
       WHERE r.track = $2 AND r.topic = $3`,
      [studentId, item.track, item.topic],
    );
    const total = Number(topicCheck.rows[0]?.total ?? 0);
    const done = Number(topicCheck.rows[0]?.done ?? 0);
    if (total > 0 && done >= total && this.rewardsService) {
      const awarded = await this.rewardsService.awardIdempotentCoins({
        studentId,
        amount: PLATFORM_CONFIG.coins.dsaTopicComplete,
        reason: `Completed DSA topic: ${item.topic}`,
        idempotencyKey: `dsa_topic_complete:${studentId}:${item.track}:${item.topic}`,
      });
      await this.rewardsService.awardIdempotentXp({
        studentId,
        amount: 40,
        reason: `DSA topic mastery: ${item.topic}`,
        idempotencyKey: `dsa_topic_xp:${studentId}:${item.track}:${item.topic}`,
      });
      await this.rewardsService.evaluateBadges(studentId);
      if (awarded && this.notifications) {
        await this.notifications.create({
          recipientId: studentId,
          type: 'roadmap_milestone',
          title: `DSA Topic Completed: ${item.topic}`,
          body: `You completed all ${total} tasks in ${item.topic} and earned +${PLATFORM_CONFIG.coins.dsaTopicComplete} coins!`,
        });
      }
    }

    return result;
  }

  async addItem(dto: CreateRoadmapItemDto) {
    const match = dto.link.match(/leetcode\.com\/problems\/([a-z0-9-]+)/i);
    const slug = dto.sourcePlatform === 'leetcode' && match ? match[1].toLowerCase() : null;

    const res = await this.db.query<{ id: string }>(
      `INSERT INTO roadmap_items (track, topic, item_order, problem_title, problem_slug, link, difficulty, source_platform)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [
        dto.track || 'dsa_sde',
        dto.topic.trim(),
        dto.itemOrder,
        dto.problemTitle.trim(),
        slug,
        dto.link.trim(),
        dto.difficulty,
        dto.sourcePlatform,
      ],
    );
    return { id: res.rows[0].id };
  }

  // Learning Resources
  async listResources(studentId: string) {
    const customRes = await this.db.query<{
      id: string;
      name: string;
      url: string;
      category: string;
      description: string;
      created_at: string;
    }>(
      `SELECT id, name, url, category, description, created_at
       FROM student_learning_resources
       WHERE student_id = $1
       ORDER BY created_at DESC`,
      [studentId],
    );

    return {
      defaults: DEFAULT_LEARNING_RESOURCES,
      custom: customRes.rows.map((r) => ({
        id: r.id,
        name: r.name,
        url: r.url,
        category: r.category,
        description: r.description,
        createdAt: r.created_at,
        isDefault: false,
      })),
    };
  }

  async createResource(studentId: string, dto: CreateLearningResourceDto) {
    const url = assertValidOptionalUrl(dto.url, 'Resource URL');
    const res = await this.db.query<{ id: string }>(
      `INSERT INTO student_learning_resources (student_id, name, url, category, description)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [studentId, dto.name.trim(), url, dto.category.trim(), dto.description?.trim() ?? ''],
    );
    return { id: res.rows[0].id };
  }

  async updateResource(studentId: string, id: string, dto: UpdateLearningResourceDto) {
    const url = dto.url !== undefined ? assertValidOptionalUrl(dto.url, 'Resource URL') : null;
    const res = await this.db.query(
      `UPDATE student_learning_resources
       SET name = COALESCE($1, name),
           url = COALESCE($2, url),
           category = COALESCE($3, category),
           description = COALESCE($4, description),
           updated_at = NOW()
       WHERE id = $5 AND student_id = $6
       RETURNING id`,
      [
        dto.name?.trim() ?? null,
        url,
        dto.category?.trim() ?? null,
        dto.description !== undefined ? dto.description.trim() : null,
        id,
        studentId,
      ],
    );
    if (res.rows.length === 0) {
      throw new NotFoundException('Learning resource not found');
    }
    return { updated: true };
  }

  async deleteResource(studentId: string, id: string) {
    const res = await this.db.query(
      `DELETE FROM student_learning_resources WHERE id = $1 AND student_id = $2 RETURNING id`,
      [id, studentId],
    );
    if (res.rows.length === 0) {
      throw new NotFoundException('Learning resource not found');
    }
    return { deleted: true };
  }

  // Project Roadmap
  async listProjects(studentId: string) {
    const res = await this.db.query<{
      id: string;
      title: string;
      category: string;
      status: 'not_started' | 'in_progress' | 'completed';
      github_url: string;
      live_url: string;
      description: string;
      completed_at: string | null;
      created_at: string;
    }>(
      `SELECT id, title, category, status, github_url, live_url, description, completed_at, created_at
       FROM student_project_roadmap
       WHERE student_id = $1
       ORDER BY created_at DESC`,
      [studentId],
    );

    const items = res.rows.map((r) => ({
      id: r.id,
      title: r.title,
      category: r.category,
      status: r.status,
      githubUrl: r.github_url,
      liveUrl: r.live_url,
      description: r.description,
      completedAt: r.completed_at,
      createdAt: r.created_at,
    }));

    const total = items.length;
    const completed = items.filter((p) => p.status === 'completed').length;

    return {
      categories: PROJECT_CATEGORIES,
      totalCount: total,
      completedCount: completed,
      completionPercent: total > 0 ? Math.round((completed / total) * 100) : 0,
      items,
    };
  }

  async createProject(studentId: string, dto: CreateProjectRoadmapDto) {
    const githubUrl = assertValidOptionalUrl(dto.githubUrl, 'GitHub URL');
    const liveUrl = assertValidOptionalUrl(dto.liveUrl, 'Live URL');
    const status = dto.status ?? 'not_started';

    const res = await this.db.query<{ id: string }>(
      `INSERT INTO student_project_roadmap (
         student_id, title, category, status, github_url, live_url, description, completed_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [
        studentId,
        dto.title.trim(),
        dto.category,
        status,
        githubUrl,
        liveUrl,
        dto.description?.trim() ?? '',
        status === 'completed' ? new Date().toISOString() : null,
      ],
    );

    const projectId = res.rows[0].id;
    if (status === 'completed') {
      await this.rewardCompletedProject(studentId, projectId, dto.title.trim());
    }

    return { id: projectId };
  }

  async updateProject(studentId: string, id: string, dto: UpdateProjectRoadmapDto) {
    const githubUrl =
      dto.githubUrl !== undefined ? assertValidOptionalUrl(dto.githubUrl, 'GitHub URL') : null;
    const liveUrl =
      dto.liveUrl !== undefined ? assertValidOptionalUrl(dto.liveUrl, 'Live URL') : null;

    const existing = await this.db.query<{ title: string; status: string }>(
      `SELECT title, status FROM student_project_roadmap WHERE id = $1 AND student_id = $2`,
      [id, studentId],
    );
    if (existing.rows.length === 0) {
      throw new NotFoundException('Project roadmap item not found');
    }

    const nextStatus = dto.status ?? existing.rows[0].status;
    await this.db.query(
      `UPDATE student_project_roadmap
       SET title = COALESCE($1, title),
           category = COALESCE($2, category),
           status = COALESCE($3, status),
           github_url = COALESCE($4, github_url),
           live_url = COALESCE($5, live_url),
           description = COALESCE($6, description),
           completed_at = CASE WHEN $3 = 'completed' AND completed_at IS NULL THEN NOW() ELSE completed_at END,
           updated_at = NOW()
       WHERE id = $7 AND student_id = $8`,
      [
        dto.title?.trim() ?? null,
        dto.category ?? null,
        dto.status ?? null,
        githubUrl,
        liveUrl,
        dto.description !== undefined ? dto.description.trim() : null,
        id,
        studentId,
      ],
    );

    if (nextStatus === 'completed') {
      await this.rewardCompletedProject(studentId, id, dto.title?.trim() ?? existing.rows[0].title);
    }

    return { updated: true };
  }

  async deleteProject(studentId: string, id: string) {
    const res = await this.db.query(
      `DELETE FROM student_project_roadmap WHERE id = $1 AND student_id = $2 RETURNING id`,
      [id, studentId],
    );
    if (res.rows.length === 0) {
      throw new NotFoundException('Project roadmap item not found');
    }
    return { deleted: true };
  }

  private async rewardCompletedProject(studentId: string, projectId: string, title: string) {
    if (!this.rewardsService) return;
    const awarded = await this.rewardsService.awardIdempotentCoins({
      studentId,
      amount: PLATFORM_CONFIG.coins.projectComplete,
      reason: `Completed project: ${title}`,
      idempotencyKey: `project_complete:${studentId}:${projectId}`,
    });
    await this.rewardsService.awardIdempotentXp({
      studentId,
      amount: 100,
      reason: `Project shipped: ${title}`,
      idempotencyKey: `project_xp:${studentId}:${projectId}`,
    });
    await this.rewardsService.evaluateBadges(studentId);
    if (awarded && this.notifications) {
      await this.notifications.create({
        recipientId: studentId,
        type: 'achievement_unlocked',
        title: `Project Completed: ${title}`,
        body: `Awesome! You earned +${PLATFORM_CONFIG.coins.projectComplete} coins for completing "${title}".`,
        referenceId: projectId,
      });
    }
  }
}

import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { IsIn, IsInt, IsOptional, IsString, IsUrl, Min, MinLength } from 'class-validator';
import { DatabaseService } from '../database/database.service';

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

@Injectable()
export class RoadmapService {
  constructor(private readonly db: DatabaseService) {}

  async getStudentRoadmap(studentId: string, track = 'dsa_sde') {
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

    const topicSummary = new Map<string, { topic: string; total: number; completed: number }>();
    for (const item of items) {
      const entry = topicSummary.get(item.topic) ?? { topic: item.topic, total: 0, completed: 0 };
      entry.total += 1;
      if (item.completed) entry.completed += 1;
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
      completionPercent: totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0,
      topics: Array.from(topicSummary.values()),
      items,
    };
  }

  async toggleItem(studentId: string, itemId: string, dto: ToggleRoadmapItemDto) {
    const itemRes = await this.db.query<{
      id: string;
      source_platform: string;
      difficulty: string;
    }>(`SELECT id, source_platform, difficulty FROM roadmap_items WHERE id = $1`, [itemId]);
    const item = itemRes.rows[0];
    if (!item) {
      throw new NotFoundException('Roadmap item not found');
    }

    if (item.source_platform === 'github' || item.difficulty === 'project') {
      if (!dto.repoUrl) {
        // Check if already completed -> allow unchecking if toggled without repoUrl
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
      return { completed: true, completedVia: 'github_repo', repoUrl: dto.repoUrl };
    }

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
    return { completed: true, completedVia: 'manual' };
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
}

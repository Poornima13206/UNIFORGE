import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUrl,
  MinLength,
  ValidateNested,
  IsInt,
  IsUUID,
} from 'class-validator';
import { AuditService } from '../audit/audit.service';
import { DatabaseService } from '../database/database.service';
import { NotificationsService } from '../notifications/notifications.service';

export class ContestProblemDto {
  @IsString()
  @MinLength(2)
  title!: string;

  @IsString()
  @MinLength(1)
  slug!: string;

  @IsUrl()
  link!: string;

  @IsIn(['easy', 'medium', 'hard'])
  difficulty!: 'easy' | 'medium' | 'hard';
}

export class CreateContestDto {
  @IsString()
  @MinLength(2)
  title!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsDateString()
  startsAt!: string;

  @IsDateString()
  endsAt!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ContestProblemDto)
  problems!: ContestProblemDto[];

  @IsOptional()
  @IsString()
  contestType?: string;

  @IsOptional()
  @IsString()
  instructions?: string;

  @IsOptional()
  @IsUrl()
  contestUrl?: string;

  @IsOptional()
  @IsDateString()
  contestDate?: string;

  @IsOptional()
  @IsDateString()
  registrationDeadline?: string;

  @IsOptional()
  @IsInt()
  durationMinutes?: number;

  @IsOptional()
  @IsArray()
  targetBatches?: number[];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  targetBranchIds?: string[];

  @IsOptional()
  @IsArray()
  targetSemesters?: number[];

  @IsOptional()
  @IsIn(['draft', 'published'])
  status?: 'draft' | 'published';
}

export function scoreContestSubmissions(params: {
  problemSlugs: string[];
  submissions: Array<{ titleSlug: string; solvedAtMs: number }>;
  startsAtMs: number;
  endsAtMs: number;
}): { problemsSolved: number; solvedSlugs: string[]; earliestFinishAt: Date | null } {
  const allowed = new Set(params.problemSlugs.map((s) => s.toLowerCase()));
  const earliestBySlug = new Map<string, number>();

  for (const sub of params.submissions) {
    const slug = sub.titleSlug.toLowerCase();
    if (!allowed.has(slug)) continue;
    if (sub.solvedAtMs < params.startsAtMs || sub.solvedAtMs > params.endsAtMs) continue;
    const prev = earliestBySlug.get(slug);
    if (prev === undefined || sub.solvedAtMs < prev) {
      earliestBySlug.set(slug, sub.solvedAtMs);
    }
  }

  const solvedSlugs = Array.from(earliestBySlug.keys());
  let maxFinishMs = 0;
  for (const ms of earliestBySlug.values()) {
    if (ms > maxFinishMs) maxFinishMs = ms;
  }

  return {
    problemsSolved: solvedSlugs.length,
    solvedSlugs,
    earliestFinishAt: solvedSlugs.length > 0 ? new Date(maxFinishMs) : null,
  };
}

@Injectable()
export class ContestsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly auditService: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async createContest(adminId: string, dto: CreateContestDto) {
    const start = new Date(dto.startsAt);
    const end = new Date(dto.endsAt);
    if (end <= start) {
      throw new UnprocessableEntityException('endsAt must be after startsAt');
    }

    const normalizedProblems = dto.problems.map((p) => ({
      ...p,
      slug: p.slug.trim().toLowerCase(),
    }));
    const durationMinutes =
      dto.durationMinutes ??
      Math.max(1, Math.ceil((end.getTime() - start.getTime()) / 60000));
    if (dto.registrationDeadline) {
      const registrationDeadline = new Date(dto.registrationDeadline);
      if (registrationDeadline > start) {
        throw new UnprocessableEntityException(
          'Registration deadline must be before contest start',
        );
      }
    }

    const res = await this.db.query<{ id: string }>(
      `INSERT INTO contests (
        title, description, starts_at, ends_at, problems, created_by,
        contest_type, instructions, contest_url, contest_date,
        registration_deadline, duration_minutes, target_batches,
        target_branch_ids, target_semesters, status
      )
       VALUES ($1,$2,$3::timestamptz,$4::timestamptz,$5,$6,$7,$8,$9,$10::date,$11::timestamptz,$12,$13::jsonb,$14::uuid[],$15::jsonb,$16)
       RETURNING id`,
      [
        dto.title.trim(),
        dto.description?.trim() ?? '',
        start.toISOString(),
        end.toISOString(),
        JSON.stringify(normalizedProblems),
        adminId,
        dto.contestType?.trim() || 'weekly',
        dto.instructions?.trim() || '',
        dto.contestUrl?.trim() || '',
        dto.contestDate ? dto.contestDate.slice(0, 10) : start.toISOString().slice(0, 10),
        dto.registrationDeadline?.toString() ?? null,
        durationMinutes,
        JSON.stringify(dto.targetBatches ?? []),
        dto.targetBranchIds ?? [],
        JSON.stringify(dto.targetSemesters ?? []),
        dto.status ?? 'draft',
      ],
    );

    await this.auditService.log({
      actorId: adminId,
      action: 'create_contest',
      entity: 'contests',
      entityId: res.rows[0].id,
      metadata: { title: dto.title.trim(), problemCount: normalizedProblems.length },
    });

    return { id: res.rows[0].id };
  }

  async publishContest(adminId: string, contestId: string) {
    const res = await this.db.query<{
      id: string;
      title: string;
      description: string;
      starts_at: string;
      ends_at: string;
      duration_minutes: number | null;
      contest_url: string;
      target_batches: number[];
      target_branch_ids: string[];
      target_semesters: number[];
      status: string;
    }>(`SELECT * FROM contests WHERE id=$1`, [contestId]);
    const contest = res.rows[0];
    if (!contest) throw new NotFoundException('Contest not found');
    if (contest.status === 'published') {
      return { message: 'Contest is already published', id: contestId };
    }
    await this.db.query(
      `UPDATE contests SET status='published', updated_at=NOW() WHERE id=$1`,
      [contestId],
    );

    const studentRes = await this.db.query<{ user_id: string }>(
      `SELECT s.user_id
       FROM students s
       JOIN users u ON u.id=s.user_id
       WHERE u.status='active'
         AND (
           COALESCE($1::jsonb,'[]'::jsonb)='[]'::jsonb
           OR $1::jsonb @> to_jsonb(s.batch)
         )
         AND (
           COALESCE($2::uuid[],'{}'::uuid[])='{}'::uuid[]
           OR s.department_id=ANY($2::uuid[])
         )
         AND (
           COALESCE($3::jsonb,'[]'::jsonb)='[]'::jsonb
           OR $3::jsonb @> to_jsonb(s.current_semester)
         )`,
      [
        JSON.stringify(contest.target_batches ?? []),
        contest.target_branch_ids ?? [],
        JSON.stringify(contest.target_semesters ?? []),
      ],
    );
    const facultyRes = await this.db.query<{ id: string }>(
      `SELECT id FROM users WHERE role='faculty' AND status='active'`,
    );
    const recipientIds = [
      ...studentRes.rows.map((r) => r.user_id),
      ...facultyRes.rows.map((r) => r.id),
    ];
    await this.notifications.createMany(recipientIds, {
      type: 'contest_upcoming',
      title: `Contest published: ${contest.title}`,
      body: `${contest.description || contest.title}. Starts ${new Date(contest.starts_at).toLocaleString()}, duration ${contest.duration_minutes ?? 0} minutes.${contest.contest_url ? ` ${contest.contest_url}` : ''}`,
      referenceId: contestId,
    });
    await this.auditService.log({
      actorId: adminId,
      action: 'publish_contest',
      entity: 'contests',
      entityId: contestId,
    });
    return { message: 'Contest published', id: contestId };
  }

  async listContests(studentId?: string) {
    const res = await this.db.query<{
      id: string;
      title: string;
      description: string;
      starts_at: string;
      ends_at: string;
      problems: ContestProblemDto[];
      joined: boolean;
      problems_solved: number | null;
    }>(
      `SELECT c.id, c.title, c.description, c.starts_at, c.ends_at, c.problems,
              (cs.student_id IS NOT NULL) AS joined,
              cs.problems_solved
       FROM contests c
       LEFT JOIN contest_scores cs ON cs.contest_id = c.id AND cs.student_id = $1
       ORDER BY c.starts_at DESC`,
      [studentId ?? null],
    );

    return res.rows.map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      startsAt: r.starts_at,
      endsAt: r.ends_at,
      problems: r.problems,
      joined: r.joined,
      problemsSolved: r.problems_solved ?? 0,
    }));
  }

  async joinContest(contestId: string, studentId: string) {
    const cRes = await this.db.query(`SELECT id FROM contests WHERE id = $1`, [contestId]);
    if (cRes.rows.length === 0) {
      throw new NotFoundException('Contest not found');
    }

    await this.db.query(
      `INSERT INTO contest_scores (contest_id, student_id)
       VALUES ($1, $2)
       ON CONFLICT (contest_id, student_id) DO NOTHING`,
      [contestId, studentId],
    );

    await this.refreshContestScores(contestId);
    return { joined: true };
  }

  async getContestLeaderboard(contestId: string) {
    const cRes = await this.db.query<{
      id: string;
      title: string;
      starts_at: string;
      ends_at: string;
      problems: ContestProblemDto[];
    }>(`SELECT id, title, starts_at, ends_at, problems FROM contests WHERE id = $1`, [contestId]);
    const contest = cRes.rows[0];
    if (!contest) {
      throw new NotFoundException('Contest not found');
    }

    const boardRes = await this.db.query<{
      student_id: string;
      full_name: string;
      usn: string;
      branch: string;
      problems_solved: number;
      earliest_finish_at: string | null;
    }>(
      `SELECT cs.student_id, s.full_name, s.usn, d.code AS branch, cs.problems_solved, cs.earliest_finish_at
       FROM contest_scores cs
       JOIN students s ON s.user_id = cs.student_id
       JOIN users u ON u.id = s.user_id
       JOIN departments d ON d.id = s.department_id
       WHERE cs.contest_id = $1 AND u.status = 'active'
       ORDER BY cs.problems_solved DESC, cs.earliest_finish_at ASC NULLS LAST, s.usn ASC`,
      [contestId],
    );

    return {
      contest: {
        id: contest.id,
        title: contest.title,
        startsAt: contest.starts_at,
        endsAt: contest.ends_at,
        problems: contest.problems,
      },
      leaderboard: boardRes.rows.map((r, idx) => ({
        rank: idx + 1,
        studentId: r.student_id,
        fullName: r.full_name,
        usn: r.usn,
        branch: r.branch,
        problemsSolved: r.problems_solved,
        earliestFinishAt: r.earliest_finish_at,
      })),
    };
  }

  async refreshContestScores(contestId: string): Promise<void> {
    const cRes = await this.db.query<{
      id: string;
      starts_at: string;
      ends_at: string;
      problems: ContestProblemDto[];
    }>(`SELECT id, starts_at, ends_at, problems FROM contests WHERE id = $1`, [contestId]);
    const contest = cRes.rows[0];
    if (!contest) return;

    const participants = await this.db.query<{ student_id: string }>(
      `SELECT student_id FROM contest_scores WHERE contest_id = $1`,
      [contestId],
    );

    const problemSlugs = (contest.problems || []).map((p) => p.slug);
    const startsAtMs = new Date(contest.starts_at).getTime();
    const endsAtMs = new Date(contest.ends_at).getTime();

    for (const part of participants.rows) {
      const slugsRes = await this.db.query<{ problem_slug: string; solved_at: string }>(
        `SELECT problem_slug, solved_at FROM solved_leetcode_slugs WHERE student_id = $1`,
        [part.student_id],
      );

      const scored = scoreContestSubmissions({
        problemSlugs,
        submissions: slugsRes.rows.map((s) => ({
          titleSlug: s.problem_slug,
          solvedAtMs: new Date(s.solved_at).getTime(),
        })),
        startsAtMs,
        endsAtMs,
      });

      await this.db.query(
        `UPDATE contest_scores
         SET problems_solved = $1,
             solved_slugs = $2,
             earliest_finish_at = $3,
             updated_at = NOW()
         WHERE contest_id = $4 AND student_id = $5`,
        [
          scored.problemsSolved,
          JSON.stringify(scored.solvedSlugs),
          scored.earliestFinishAt,
          contestId,
          part.student_id,
        ],
      );
    }
  }

  async refreshActiveContests(): Promise<number> {
    const res = await this.db.query<{ id: string }>(
      `SELECT id FROM contests WHERE ends_at >= NOW() - INTERVAL '1 day'`,
    );
    for (const c of res.rows) {
      await this.refreshContestScores(c.id);
    }
    return res.rows.length;
  }
}

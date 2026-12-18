import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AuthUser } from '../auth/auth.types';
import { DatabaseService } from '../database/database.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateAnnouncementDto, UpdateAnnouncementDto } from './dto/announcements.dto';

export function sanitizeAnnouncementText(raw: string): string {
  return raw
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<[^>]+>/g, '')
    .trim();
}

export interface AnnouncementItem {
  id: string;
  authorId: string;
  authorEmail: string;
  title: string;
  body: string;
  type: 'update' | 'event';
  eventDate: string | null;
  targetType: 'everyone' | 'semester' | 'proctee_group';
  targetValue: string | null;
  createdAt: string;
  category: string;
  deadlineDate: string | null;
  targetBatches: number[];
  targetBranchIds: string[];
}

@Injectable()
export class AnnouncementsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly notifications: NotificationsService,
  ) {}

  async listDepartments() {
    const res = await this.db.query<{ id: string; code: string; name: string }>(
      `SELECT id, code, name FROM departments ORDER BY code ASC`,
    );
    return res.rows.map((r) => ({ id: r.id, code: r.code, name: r.name }));
  }

  async create(actor: AuthUser, dto: CreateAnnouncementDto): Promise<{ id: string }> {
    const title = sanitizeAnnouncementText(dto.title);
    const body = sanitizeAnnouncementText(dto.body);
    if (!title || !body) {
      throw new UnprocessableEntityException('Title and body must contain readable text');
    }

    if (dto.type === 'event' && !dto.eventDate) {
      throw new UnprocessableEntityException('Event announcements require an eventDate');
    }

    let targetValue: string | null = null;
    if (dto.targetType === 'semester') {
      const sem = Number(dto.targetValue);
      if (!Number.isInteger(sem) || sem < 1 || sem > 8) {
        throw new UnprocessableEntityException('Semester targetValue must be between 1 and 8');
      }
      targetValue = String(sem);
    } else if (dto.targetType === 'proctee_group') {
      targetValue = actor.role === 'faculty' ? actor.userId : (dto.targetValue ?? null);
      if (!targetValue) {
        throw new UnprocessableEntityException(
          'proctee_group target requires a faculty targetValue',
        );
      }
    }

    const res = await this.db.query<{ id: string }>(
      `INSERT INTO announcements (
        author_id, title, body, type, event_date, target_type, target_value,
        category, deadline_date, target_batches, target_branch_ids
      )
       VALUES ($1, $2, $3, $4, $5::date, $6, $7, $8, $9::date, $10::jsonb, $11::uuid[])
       RETURNING id`,
      [
        actor.userId,
        title,
        body,
        dto.type,
        dto.type === 'event' ? dto.eventDate!.slice(0, 10) : null,
        dto.targetType,
        targetValue,
        dto.category?.trim() || 'announcement',
        dto.deadlineDate ? dto.deadlineDate.slice(0, 10) : null,
        JSON.stringify(dto.targetBatches ?? []),
        dto.targetBranchIds ?? [],
      ],
    );

    const announcementId = res.rows[0].id;
    const recipientIds = await this.resolveTargetStudentIds(
      dto.targetType,
      targetValue,
      dto.targetBatches ?? [],
      dto.targetBranchIds ?? [],
    );
    await this.notifications.createMany(recipientIds, {
      type: 'announcement',
      title: dto.type === 'event' ? `Event: ${title}` : `Update: ${title}`,
      body: body.slice(0, 200),
      referenceId: announcementId,
    });

    return { id: announcementId };
  }

  async listForUser(actor: AuthUser): Promise<AnnouncementItem[]> {
    if (actor.role === 'student') {
      const stuRes = await this.db.query<{
        current_semester: number;
        proctor_id: string | null;
        batch: number;
        department_id: string;
      }>(
        `SELECT current_semester, proctor_id, batch, department_id
         FROM students WHERE user_id = $1`,
        [actor.userId],
      );
      const stu = stuRes.rows[0];
      if (!stu) return [];

      return this.queryAnnouncements(
        `WHERE a.target_type = 'everyone'
            AND (
              COALESCE(jsonb_array_length(a.target_batches), 0) = 0
              OR a.target_batches @> to_jsonb($2::int)
            )
            AND (
              COALESCE(array_length(a.target_branch_ids, 1), 0) = 0
              OR a.target_branch_ids @> ARRAY[$3::uuid]
            )
            OR (a.target_type = 'semester' AND a.target_value = $1)
            OR (a.target_type = 'proctee_group' AND a.target_value = $4)`,
        [String(stu.current_semester), stu.batch, stu.department_id, stu.proctor_id ?? ''],
      );
    }

    if (actor.role === 'faculty') {
      return this.queryAnnouncements(`WHERE a.author_id = $1 OR a.target_type = 'everyone'`, [
        actor.userId,
      ]);
    }

    return this.queryAnnouncements('', []);
  }

  async update(id: string, actor: AuthUser, dto: UpdateAnnouncementDto): Promise<void> {
    const existing = await this.db.query<{ author_id: string; type: 'update' | 'event' }>(
      `SELECT author_id, type FROM announcements WHERE id = $1`,
      [id],
    );
    const row = existing.rows[0];
    if (!row) {
      throw new NotFoundException('Announcement not found');
    }
    if (row.author_id !== actor.userId && actor.role !== 'admin') {
      throw new ForbiddenException('Only the author or an admin can edit this announcement');
    }

    const title = dto.title !== undefined ? sanitizeAnnouncementText(dto.title) : null;
    const body = dto.body !== undefined ? sanitizeAnnouncementText(dto.body) : null;

    await this.db.query(
      `UPDATE announcements
       SET title = COALESCE($1, title),
           body = COALESCE($2, body),
           type = COALESCE($3, type),
           event_date = COALESCE($4::date, event_date),
           category = COALESCE($5, category),
           deadline_date = COALESCE($6::date, deadline_date),
           updated_at = NOW()
       WHERE id = $7`,
      [
        title,
        body,
        dto.type ?? null,
        dto.eventDate ? dto.eventDate.slice(0, 10) : null,
        dto.category?.trim() ?? null,
        dto.deadlineDate ? dto.deadlineDate.slice(0, 10) : null,
        id,
      ],
    );
  }

  async remove(id: string, actor: AuthUser): Promise<void> {
    const existing = await this.db.query<{ author_id: string }>(
      `SELECT author_id FROM announcements WHERE id = $1`,
      [id],
    );
    const row = existing.rows[0];
    if (!row) {
      throw new NotFoundException('Announcement not found');
    }
    if (row.author_id !== actor.userId && actor.role !== 'admin') {
      throw new ForbiddenException('Only the author or an admin can delete this announcement');
    }

    await this.db.query(`DELETE FROM announcements WHERE id = $1`, [id]);
  }

  private async resolveTargetStudentIds(
    targetType: 'everyone' | 'semester' | 'proctee_group',
    targetValue: string | null,
    targetBatches: number[] = [],
    targetBranchIds: string[] = [],
  ): Promise<string[]> {
    if (targetType === 'everyone') {
      if (targetBatches.length > 0 || targetBranchIds.length > 0) {
        const conditions: string[] = [`u.status = 'active'`];
        const params: unknown[] = [];
        if (targetBatches.length > 0) {
          params.push(targetBatches);
          conditions.push(`s.batch = ANY($${params.length})`);
        }
        if (targetBranchIds.length > 0) {
          params.push(targetBranchIds);
          conditions.push(`s.department_id = ANY($${params.length}::uuid[])`);
        }
        const res = await this.db.query<{ user_id: string }>(
          `SELECT s.user_id
           FROM students s
           JOIN users u ON u.id = s.user_id
           WHERE ${conditions.join(' AND ')}`,
          params,
        );
        return res.rows.map((r) => r.user_id);
      }
      const res = await this.db.query<{ user_id: string }>(
        `SELECT s.user_id FROM students s JOIN users u ON u.id = s.user_id WHERE u.status = 'active'`,
      );
      return res.rows.map((r) => r.user_id);
    }

    if (targetType === 'semester' && targetValue) {
      const res = await this.db.query<{ user_id: string }>(
        `SELECT s.user_id FROM students s JOIN users u ON u.id = s.user_id WHERE u.status = 'active' AND s.current_semester = $1`,
        [Number(targetValue)],
      );
      return res.rows.map((r) => r.user_id);
    }

    if (targetType === 'proctee_group' && targetValue) {
      const res = await this.db.query<{ user_id: string }>(
        `SELECT s.user_id FROM students s JOIN users u ON u.id = s.user_id WHERE u.status = 'active' AND s.proctor_id = $1`,
        [targetValue],
      );
      return res.rows.map((r) => r.user_id);
    }

    return [];
  }

  private async queryAnnouncements(
    whereClause: string,
    params: unknown[],
  ): Promise<AnnouncementItem[]> {
    const res = await this.db.query<{
      id: string;
      author_id: string;
      author_email: string;
      title: string;
      body: string;
      type: 'update' | 'event';
      event_date: string | null;
      target_type: 'everyone' | 'semester' | 'proctee_group';
      target_value: string | null;
      created_at: string;
      category: string;
      deadline_date: string | null;
      target_batches: number[];
      target_branch_ids: string[];
    }>(
      `SELECT a.id, a.author_id, u.email AS author_email, a.title, a.body, a.type,
              TO_CHAR(a.event_date, 'YYYY-MM-DD') AS event_date,
              a.target_type, a.target_value, a.created_at,
              a.category, TO_CHAR(a.deadline_date, 'YYYY-MM-DD') AS deadline_date,
              a.target_batches, a.target_branch_ids
       FROM announcements a
       JOIN users u ON u.id = a.author_id
       ${whereClause}
       ORDER BY a.created_at DESC`,
      params,
    );

    return res.rows.map((r) => ({
      id: r.id,
      authorId: r.author_id,
      authorEmail: r.author_email,
      title: r.title,
      body: r.body,
      type: r.type,
      eventDate: r.event_date,
      targetType: r.target_type,
      targetValue: r.target_value,
      createdAt: r.created_at,
      category: r.category ?? 'announcement',
      deadlineDate: r.deadline_date,
      targetBatches: Array.isArray(r.target_batches) ? r.target_batches : [],
      targetBranchIds: Array.isArray(r.target_branch_ids) ? r.target_branch_ids : [],
    }));
  }

  async getCollegeActivityFeed(
    actor: AuthUser,
    filter: 'all' | 'milestones' | 'announcements' = 'all',
  ) {
    const announcements = filter === 'milestones' ? [] : await this.listForUser(actor);

    const eventsRes =
      filter === 'announcements'
        ? { rows: [] }
        : await this.db.query<{
            id: string;
            student_id: string;
            student_name: string;
            student_usn: string;
            branch: string;
            event_type: string;
            title: string;
            description: string;
            created_at: string;
            likes_count: string;
            liked_by_me: boolean;
          }>(
            `SELECT e.id, e.student_id, s.full_name AS student_name, s.usn AS student_usn,
                    d.code AS branch, e.event_type, e.title, e.description, e.created_at,
                    (SELECT COUNT(*)::text FROM activity_feed_likes l WHERE l.event_id = e.id) AS likes_count,
                    EXISTS (
                      SELECT 1 FROM activity_feed_likes l WHERE l.event_id = e.id AND l.user_id = $1
                    ) AS liked_by_me
             FROM activity_feed_events e
             JOIN students s ON s.user_id = e.student_id
             JOIN users u ON u.id = s.user_id
             JOIN departments d ON d.id = s.department_id
             WHERE u.status = 'active'
               AND e.is_public = TRUE
               AND COALESCE(s.profile_visibility, 'college') <> 'private'
               AND NOT EXISTS (
                 SELECT 1 FROM blocks b
                 WHERE (b.blocker_id = $1 AND b.blocked_id = e.student_id)
                    OR (b.blocker_id = e.student_id AND b.blocked_id = $1)
               )
             ORDER BY e.created_at DESC
             LIMIT 40`,
            [actor.userId],
          );

    const eventIds = eventsRes.rows.map((e) => e.id);
    const commentsRes =
      eventIds.length === 0
        ? { rows: [] }
        : await this.db.query<{
            id: string;
            event_id: string;
            user_id: string;
            author_name: string;
            body: string;
            created_at: string;
          }>(
            `SELECT c.id, c.event_id, c.user_id,
                    COALESCE(s.full_name, f.full_name, u.email) AS author_name,
                    c.body, c.created_at
             FROM activity_feed_comments c
             JOIN users u ON u.id = c.user_id
             LEFT JOIN students s ON s.user_id = c.user_id
             LEFT JOIN faculty f ON f.user_id = c.user_id
             WHERE c.event_id = ANY($1::uuid[])
             ORDER BY c.created_at ASC`,
            [eventIds],
          );

    const commentsByEvent = new Map<
      string,
      Array<{ id: string; authorName: string; body: string; createdAt: string }>
    >();
    for (const c of commentsRes.rows) {
      const list = commentsByEvent.get(c.event_id) ?? [];
      list.push({
        id: c.id,
        authorName: c.author_name,
        body: c.body,
        createdAt: c.created_at,
      });
      commentsByEvent.set(c.event_id, list);
    }

    const milestones = eventsRes.rows.map((e) => ({
      id: e.id,
      kind: 'milestone' as const,
      eventType: e.event_type,
      studentId: e.student_id,
      studentName: e.student_name,
      studentUsn: e.student_usn,
      branch: e.branch,
      title: e.title,
      body: e.description,
      likesCount: Number(e.likes_count ?? 0),
      likedByMe: Boolean(e.liked_by_me),
      comments: commentsByEvent.get(e.id) ?? [],
      createdAt: e.created_at,
    }));

    return { announcements, milestones };
  }

  async toggleFeedLike(eventId: string, userId: string): Promise<{ liked: boolean }> {
    const exists = await this.db.query<{ event_id: string }>(
      `SELECT event_id FROM activity_feed_likes WHERE event_id = $1 AND user_id = $2`,
      [eventId, userId],
    );
    if (exists.rows[0]) {
      await this.db.query(`DELETE FROM activity_feed_likes WHERE event_id = $1 AND user_id = $2`, [
        eventId,
        userId,
      ]);
      return { liked: false };
    }
    await this.db.query(
      `INSERT INTO activity_feed_likes (event_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [eventId, userId],
    );
    return { liked: true };
  }

  async addFeedComment(eventId: string, userId: string, rawBody: string) {
    const body = sanitizeAnnouncementText(rawBody);
    if (!body) {
      throw new UnprocessableEntityException('Comment cannot be empty');
    }
    const res = await this.db.query<{ id: string; created_at: string }>(
      `INSERT INTO activity_feed_comments (event_id, user_id, body)
       VALUES ($1, $2, $3)
       RETURNING id, created_at`,
      [eventId, userId, body.slice(0, 500)],
    );
    return { id: res.rows[0].id, body: body.slice(0, 500), createdAt: res.rows[0].created_at };
  }
}

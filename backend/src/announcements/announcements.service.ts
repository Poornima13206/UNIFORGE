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
}

@Injectable()
export class AnnouncementsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly notifications: NotificationsService,
  ) {}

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
      `INSERT INTO announcements (author_id, title, body, type, event_date, target_type, target_value)
       VALUES ($1, $2, $3, $4, $5::date, $6, $7)
       RETURNING id`,
      [
        actor.userId,
        title,
        body,
        dto.type,
        dto.type === 'event' ? dto.eventDate!.slice(0, 10) : null,
        dto.targetType,
        targetValue,
      ],
    );

    const announcementId = res.rows[0].id;
    const recipientIds = await this.resolveTargetStudentIds(dto.targetType, targetValue);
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
      const stuRes = await this.db.query<{ current_semester: number; proctor_id: string | null }>(
        `SELECT current_semester, proctor_id FROM students WHERE user_id = $1`,
        [actor.userId],
      );
      const stu = stuRes.rows[0];
      if (!stu) return [];

      return this.queryAnnouncements(
        `WHERE a.target_type = 'everyone'
            OR (a.target_type = 'semester' AND a.target_value = $1)
            OR (a.target_type = 'proctee_group' AND a.target_value = $2)`,
        [String(stu.current_semester), stu.proctor_id ?? ''],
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
           updated_at = NOW()
       WHERE id = $5`,
      [title, body, dto.type ?? null, dto.eventDate ? dto.eventDate.slice(0, 10) : null, id],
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
  ): Promise<string[]> {
    if (targetType === 'everyone') {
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
    }>(
      `SELECT a.id, a.author_id, u.email AS author_email, a.title, a.body, a.type,
              TO_CHAR(a.event_date, 'YYYY-MM-DD') AS event_date,
              a.target_type, a.target_value, a.created_at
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
    }));
  }
}

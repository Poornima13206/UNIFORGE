import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

export type NotificationType =
  | 'certificate_submitted'
  | 'certificate_decision'
  | 'announcement'
  | 'proctor_alert'
  | 'proctee_message'
  | 'connection_request'
  | 'connection_accepted'
  | 'quiz_result'
  | 'achievement_unlocked'
  | 'coin_reward'
  | 'badge_earned'
  | 'roadmap_milestone'
  | 'contest_upcoming'
  | 'account_issue'
  | 'placement_published'
  | 'placement_application_received'
  | 'placement_status_changed'
  | 'quiz_published'
  | 'quiz_submitted'
  | 'quiz_results_published'
  | 'certificate_access_requested'
  | 'certificate_access_decision';

export interface NotificationRow {
  id: string;
  recipient_id: string;
  type: NotificationType;
  title: string;
  body: string;
  reference_id: string | null;
  is_read: boolean;
  created_at: string;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly db: DatabaseService) {}

  async create(input: {
    recipientId: string;
    type: NotificationType;
    title: string;
    body: string;
    referenceId?: string | null;
    inactivityPeriodKey?: string | null;
  }): Promise<boolean> {
    const res = await this.db.query<{ id: string }>(
      `INSERT INTO notifications (recipient_id, type, title, body, reference_id, inactivity_period_key)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (recipient_id, reference_id, inactivity_period_key)
       WHERE inactivity_period_key IS NOT NULL
       DO NOTHING
       RETURNING id`,
      [
        input.recipientId,
        input.type,
        input.title,
        input.body,
        input.referenceId ?? null,
        input.inactivityPeriodKey ?? null,
      ],
    );
    return res.rows.length > 0;
  }

  async createMany(
    recipientIds: string[],
    input: {
      type: NotificationType;
      title: string;
      body: string;
      referenceId?: string | null;
      inactivityPeriodKey?: string | null;
    },
  ): Promise<void> {
    for (const recipientId of recipientIds) {
      await this.create({
        ...input,
        recipientId,
        inactivityPeriodKey: input.inactivityPeriodKey ?? null,
      });
    }
  }

  async listForUser(
    userId: string,
    unreadOnly = false,
    category?: string,
  ): Promise<NotificationRow[]> {
    const conditions = ['recipient_id = $1'];
    const params: unknown[] = [userId];
    if (unreadOnly) {
      conditions.push('is_read = FALSE');
    }
    if (category && category !== 'all') {
      params.push(category);
      conditions.push(`type = $${params.length}`);
    }
    const res = await this.db.query<NotificationRow>(
      `SELECT id, recipient_id, type, title, body, reference_id, is_read, created_at
       FROM notifications
       WHERE ${conditions.join(' AND ')}
       ORDER BY created_at DESC
       LIMIT 100`,
      params,
    );
    return res.rows;
  }

  async getUnreadCount(userId: string): Promise<number> {
    const res = await this.db.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM notifications
       WHERE recipient_id = $1 AND is_read = FALSE`,
      [userId],
    );
    return Number(res.rows[0]?.count ?? 0);
  }

  async markRead(userId: string, notificationId: string): Promise<void> {
    const res = await this.db.query(
      `UPDATE notifications SET is_read = TRUE WHERE id = $1 AND recipient_id = $2 RETURNING id`,
      [notificationId, userId],
    );
    if (res.rows.length === 0) {
      throw new NotFoundException('Notification not found');
    }
  }

  async markAllRead(userId: string): Promise<void> {
    await this.db.query(`UPDATE notifications SET is_read = TRUE WHERE recipient_id = $1`, [
      userId,
    ]);
  }
}

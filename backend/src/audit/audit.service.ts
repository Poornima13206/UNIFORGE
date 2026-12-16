import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

export interface AuditLogInput {
  actorId: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
}

export interface AuditLogRow {
  id: string;
  actor_id: string | null;
  actor_email: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

@Injectable()
export class AuditService {
  constructor(private readonly db: DatabaseService) {}

  async log(input: AuditLogInput): Promise<void> {
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, entity, entity_id, metadata)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        input.actorId,
        input.action,
        input.entity,
        input.entityId ?? null,
        input.metadata ? JSON.stringify(input.metadata) : null,
      ],
    );
  }

  async listLogs(limit = 50, offset = 0, entity?: string): Promise<AuditLogRow[]> {
    const params: unknown[] = [limit, offset];
    let whereClause = '';
    if (entity) {
      params.push(entity);
      whereClause = `WHERE a.entity = $3`;
    }

    const res = await this.db.query<AuditLogRow>(
      `SELECT a.id, a.actor_id, u.email AS actor_email, a.action, a.entity, a.entity_id, a.metadata, a.created_at
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.actor_id
       ${whereClause}
       ORDER BY a.created_at DESC
       LIMIT $1 OFFSET $2`,
      params,
    );
    return res.rows;
  }
}

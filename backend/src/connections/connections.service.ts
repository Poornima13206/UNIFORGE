import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { RateLimiterService } from '../common/services/rate-limiter.service';
import { PLATFORM_CONFIG } from '../config/platform.config';
import { DatabaseService } from '../database/database.service';
import { CreateReportDto, ResolveReportDto } from './dto/connections.dto';

@Injectable()
export class ConnectionsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly rateLimiter: RateLimiterService,
    private readonly auditService: AuditService,
  ) {}

  async searchPeers(
    viewerId: string,
    filters: { search?: string; branch?: string; year?: number },
  ) {
    const rate = await this.rateLimiter.consume(
      `peer_search:${viewerId}`,
      PLATFORM_CONFIG.rateLimits.searchMaxPerWindow,
      PLATFORM_CONFIG.rateLimits.searchWindowSeconds,
    );
    if (!rate.allowed) {
      throw new HttpException('Search rate limit exceeded', HttpStatus.TOO_MANY_REQUESTS);
    }

    const params: unknown[] = [viewerId];
    const conditions = [
      `u.status = 'active'`,
      `s.user_id <> $1`,
      `NOT EXISTS (
         SELECT 1 FROM blocks b
         WHERE (b.blocker_id = $1 AND b.blocked_id = s.user_id)
            OR (b.blocker_id = s.user_id AND b.blocked_id = $1)
       )`,
    ];

    if (filters.branch) {
      params.push(filters.branch.toUpperCase());
      conditions.push(`UPPER(d.code) = $${params.length}`);
    }
    if (filters.year) {
      params.push(filters.year);
      conditions.push(`s.year = $${params.length}`);
    }
    if (filters.search && filters.search.trim().length > 0) {
      params.push(`%${filters.search.trim()}%`);
      const p = `$${params.length}`;
      conditions.push(`(s.full_name ILIKE ${p} OR s.usn ILIKE ${p})`);
    }

    const res = await this.db.query<{
      user_id: string;
      full_name: string;
      usn: string;
      branch: string;
      year: number;
      section: string;
      batch: number;
    }>(
      `SELECT s.user_id, s.full_name, s.usn, d.code AS branch, s.year, s.section, s.batch
       FROM students s
       JOIN users u ON u.id = s.user_id
       JOIN departments d ON d.id = s.department_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY s.full_name ASC
       LIMIT 50`,
      params,
    );

    return res.rows.map((r) => ({
      studentId: r.user_id,
      fullName: r.full_name,
      usn: r.usn,
      branch: r.branch,
      year: r.year,
      section: r.section,
      batch: r.batch,
    }));
  }

  async sendRequest(requesterId: string, targetStudentId: string) {
    if (requesterId === targetStudentId) {
      throw new UnprocessableEntityException('Cannot connect with yourself');
    }

    const target = await this.db.query(
      `SELECT s.user_id FROM students s JOIN users u ON u.id = s.user_id WHERE s.user_id = $1 AND u.status = 'active'`,
      [targetStudentId],
    );
    if (target.rows.length === 0) {
      throw new NotFoundException('Target student not found');
    }

    const blocked = await this.db.query(
      `SELECT 1 FROM blocks
       WHERE (blocker_id = $1 AND blocked_id = $2)
          OR (blocker_id = $2 AND blocked_id = $1)`,
      [requesterId, targetStudentId],
    );
    if (blocked.rows.length > 0) {
      throw new ForbiddenException('Cannot connect because one user has blocked the other');
    }

    const existing = await this.db.query(
      `SELECT id, status FROM connections
       WHERE (requester_id = $1 AND addressee_id = $2)
          OR (requester_id = $2 AND addressee_id = $1)`,
      [requesterId, targetStudentId],
    );
    if (existing.rows.length > 0) {
      throw new ConflictException('A connection or pending request already exists');
    }

    const res = await this.db.query<{ id: string }>(
      `INSERT INTO connections (requester_id, addressee_id, status)
       VALUES ($1, $2, 'pending')
       RETURNING id`,
      [requesterId, targetStudentId],
    );
    return { id: res.rows[0].id, status: 'pending' };
  }

  async respondToRequest(
    connectionId: string,
    studentId: string,
    decision: 'accepted' | 'rejected',
  ) {
    const res = await this.db.query<{ addressee_id: string; status: string }>(
      `SELECT addressee_id, status FROM connections WHERE id = $1`,
      [connectionId],
    );
    const conn = res.rows[0];
    if (!conn) {
      throw new NotFoundException('Connection request not found');
    }
    if (conn.addressee_id !== studentId) {
      throw new ForbiddenException('Only the recipient can respond to a connection request');
    }
    if (conn.status !== 'pending') {
      throw new UnprocessableEntityException('Connection request is no longer pending');
    }

    await this.db.query(`UPDATE connections SET status = $1, updated_at = NOW() WHERE id = $2`, [
      decision,
      connectionId,
    ]);
    return { status: decision };
  }

  async listConnections(studentId: string) {
    const res = await this.db.query<{
      id: string;
      requester_id: string;
      addressee_id: string;
      status: string;
      peer_id: string;
      peer_name: string;
      peer_usn: string;
      peer_branch: string;
      created_at: string;
    }>(
      `SELECT c.id, c.requester_id, c.addressee_id, c.status,
              CASE WHEN c.requester_id = $1 THEN c.addressee_id ELSE c.requester_id END AS peer_id,
              s.full_name AS peer_name, s.usn AS peer_usn, d.code AS peer_branch, c.created_at
       FROM connections c
       JOIN students s ON s.user_id = (CASE WHEN c.requester_id = $1 THEN c.addressee_id ELSE c.requester_id END)
       JOIN users u ON u.id = s.user_id
       JOIN departments d ON d.id = s.department_id
       WHERE (c.requester_id = $1 OR c.addressee_id = $1)
         AND u.status = 'active'
         AND NOT EXISTS (
           SELECT 1 FROM blocks b
           WHERE (b.blocker_id = $1 AND b.blocked_id = s.user_id)
              OR (b.blocker_id = s.user_id AND b.blocked_id = $1)
         )
       ORDER BY c.created_at DESC`,
      [studentId],
    );

    return res.rows.map((r) => ({
      id: r.id,
      status: r.status,
      direction: r.requester_id === studentId ? 'outgoing' : 'incoming',
      peer: {
        studentId: r.peer_id,
        fullName: r.peer_name,
        usn: r.peer_usn,
        branch: r.peer_branch,
      },
      createdAt: r.created_at,
    }));
  }

  async blockStudent(blockerId: string, blockedId: string) {
    if (blockerId === blockedId) {
      throw new UnprocessableEntityException('Cannot block yourself');
    }

    await this.db.withTransaction(async (client) => {
      await client.query(
        `INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [blockerId, blockedId],
      );
      await client.query(
        `DELETE FROM connections
         WHERE (requester_id = $1 AND addressee_id = $2)
            OR (requester_id = $2 AND addressee_id = $1)`,
        [blockerId, blockedId],
      );
    });
  }

  async submitReport(reporterId: string, dto: CreateReportDto) {
    const rate = await this.rateLimiter.consume(
      `report:${reporterId}`,
      PLATFORM_CONFIG.rateLimits.reportMaxPerWindow,
      PLATFORM_CONFIG.rateLimits.reportWindowSeconds,
    );
    if (!rate.allowed) {
      throw new HttpException(
        'Report submission rate limit exceeded',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const res = await this.db.query<{ id: string }>(
      `INSERT INTO reports (reporter_id, target_user_id, connection_id, reason, status)
       VALUES ($1, $2, $3, $4, 'open')
       RETURNING id`,
      [reporterId, dto.targetUserId, dto.connectionId ?? null, dto.reason.trim()],
    );
    return { id: res.rows[0].id, status: 'open' };
  }

  async listReportsForAdmin(status?: string) {
    const params: unknown[] = [];
    const where = status ? (params.push(status), `WHERE r.status = $1`) : '';
    const res = await this.db.query(
      `SELECT r.id, r.reason, r.status, r.resolution_note, r.created_at, r.resolved_at,
              rep.email AS reporter_email, tgt.email AS target_email, tgt.id AS target_user_id
       FROM reports r
       JOIN users rep ON rep.id = r.reporter_id
       JOIN users tgt ON tgt.id = r.target_user_id
       ${where}
       ORDER BY r.created_at DESC`,
      params,
    );
    return res.rows;
  }

  async resolveReport(reportId: string, adminId: string, dto: ResolveReportDto) {
    const res = await this.db.query(
      `UPDATE reports
       SET status = $1, resolution_note = $2, resolved_by = $3, resolved_at = NOW()
       WHERE id = $4
       RETURNING id`,
      [dto.status, dto.resolutionNote?.trim() ?? null, adminId, reportId],
    );
    if (res.rows.length === 0) {
      throw new NotFoundException('Report not found');
    }

    await this.auditService.log({
      actorId: adminId,
      action: `report_${dto.status}`,
      entity: 'reports',
      entityId: reportId,
    });
  }
}

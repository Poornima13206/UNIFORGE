import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  Optional,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../auth/auth.types';
import { RateLimiterService } from '../common/services/rate-limiter.service';
import { PLATFORM_CONFIG } from '../config/platform.config';
import { DatabaseService } from '../database/database.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RewardsService } from '../rewards/rewards.service';
import { StorageService } from '../storage/storage.service';
import { toIstDateString } from '../streaks/streak.calculator';
import { ExportsService } from '../common/services/exports.service';
import { CreateCertificateDto, ReviewCertificateDto } from './dto/certificates.dto';

export function deriveAcademicYear(issueDate: string): string {
  const [yStr, mStr] = issueDate.slice(0, 10).split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const startYear = month >= 6 ? year : year - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endShort}`;
}

export interface CertificateListRow {
  id: string;
  studentId: string;
  studentName: string;
  studentUsn: string;
  proctorId: string | null;
  reviewerId: string | null;
  reviewerName: string | null;
  title: string;
  issuingOrganization: string;
  submissionType: 'certificate' | 'leetcode_screenshot';
  category: string;
  level: string;
  result: string;
  issueDate: string;
  academicYear: string;
  fileMime: string;
  fileSize: number;
  status: 'pending' | 'approved' | 'rejected' | 'withdrawn';
  reviewerComment: string | null;
  reviewTime: string | null;
  uploadedAt: string;
  ownedByProctorId: string | null;
  assignedProctorAtSubmission: string | null;
  semester: number | null;
  approvalDate: string | null;
  branch: string;
  batch: number | null;
}

@Injectable()
export class CertificatesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly storage: StorageService,
    private readonly notifications: NotificationsService,
    private readonly auditService: AuditService,
    private readonly rateLimiter: RateLimiterService,
    @Optional() private readonly rewards?: RewardsService,
    @Optional() private readonly exports?: ExportsService,
  ) {}

  async listFacultyReviewers(studentId: string) {
    const stuRes = await this.db.query<{ proctor_id: string | null }>(
      `SELECT proctor_id FROM students WHERE user_id = $1`,
      [studentId],
    );
    const defaultProctorId = stuRes.rows[0]?.proctor_id ?? null;

    const facRes = await this.db.query<{
      user_id: string;
      full_name: string;
      designation: string;
      department_code: string;
    }>(
      `SELECT f.user_id, f.full_name, f.designation, d.code AS department_code
       FROM faculty f
       JOIN users u ON u.id = f.user_id
       JOIN departments d ON d.id = f.department_id
       WHERE u.status = 'active'
       ORDER BY f.full_name ASC`,
    );

    return {
      defaultProctorId,
      faculty: facRes.rows.map((r) => ({
        userId: r.user_id,
        fullName: r.full_name,
        designation: r.designation,
        departmentCode: r.department_code,
      })),
    };
  }

  async uploadCertificate(
    studentId: string,
    dto: CreateCertificateDto,
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
  ) {
    const limit = await this.rateLimiter.consume(
      `cert_upload:${studentId}`,
      PLATFORM_CONFIG.rateLimits.certificateUploadMaxPerWindow,
      PLATFORM_CONFIG.rateLimits.certificateUploadWindowSeconds,
    );
    if (!limit.allowed) {
      throw new HttpException(
        `Upload rate limit exceeded. Try again in ${limit.retryAfterSeconds} seconds.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const stuRes = await this.db.query<{
      full_name: string;
      proctor_id: string | null;
      current_semester: number;
    }>(
      `SELECT full_name, proctor_id, current_semester
       FROM students WHERE user_id = $1`,
      [studentId],
    );
    const student = stuRes.rows[0];
    if (!student) {
      throw new NotFoundException('Student not found');
    }

    const reviewerId = student.proctor_id;
    if (reviewerId) {
      const facCheck = await this.db.query<{ user_id: string }>(
        `SELECT f.user_id FROM faculty f
         JOIN users u ON u.id = f.user_id
         WHERE f.user_id = $1 AND u.status = 'active'`,
        [reviewerId],
      );
      if (facCheck.rows.length === 0) {
        throw new UnprocessableEntityException(
          'The assigned Proctor is not an active faculty member',
        );
      }
    }

    const stored = await this.storage.savePrivateFile(studentId, file);
    const academicYear = deriveAcademicYear(dto.issueDate);
    const submissionType = dto.submissionType ?? 'certificate';

    const insertRes = await this.db.query<{ id: string }>(
      `INSERT INTO certificates (
         student_id, reviewer_id, title, issuing_organization, submission_type, category, level, result,
         issue_date, academic_year, file_key, file_mime, file_size, status,
         owned_by_proctor_id, assigned_proctor_at_submission, semester
       )
       VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9::date, $10,
         $11, $12, $13, 'pending', $2, $2, $14
       )
       RETURNING id`,
      [
        studentId,
        reviewerId,
        dto.title.trim(),
        (dto.issuingOrganization ?? '').trim(),
        submissionType,
        dto.category,
        dto.level,
        dto.result,
        dto.issueDate.slice(0, 10),
        academicYear,
        stored.fileKey,
        stored.mimeType,
        stored.sizeBytes,
        student.current_semester,
      ],
    );

    const certId = insertRes.rows[0].id;

    if (reviewerId) {
      await this.notifications.create({
        recipientId: reviewerId,
        type: 'certificate_submitted',
        title: 'New certificate pending review',
        body: `${student.full_name} submitted "${dto.title.trim()}" for your approval.`,
        referenceId: certId,
      });
    } else {
      const admins = await this.db.query<{ id: string }>(
        `SELECT id FROM users WHERE role = 'admin' AND status = 'active'`,
      );
      await this.notifications.createMany(
        admins.rows.map((r) => r.id),
        {
          type: 'certificate_submitted',
          title: 'Certificate submitted without an assigned Proctor',
          body: `${student.full_name} submitted "${dto.title.trim()}". Assign or override ownership for review.`,
          referenceId: certId,
        },
      );
    }

    return { id: certId, status: 'pending', academicYear };
  }

  async listOwnCertificates(studentId: string, status?: string): Promise<CertificateListRow[]> {
    const params: unknown[] = [studentId];
    let filter = '';
    if (status) {
      params.push(status);
      filter = `AND c.status = $2`;
    }

    return this.queryCertificates(`WHERE c.student_id = $1 ${filter}`, params);
  }

  async listPendingQueue(actor: AuthUser): Promise<CertificateListRow[]> {
    if (actor.role === 'admin') {
      return this.queryCertificates(`WHERE c.status = 'pending'`, []);
    }
    return this.queryCertificates(
      `WHERE COALESCE(c.owned_by_proctor_id,c.reviewer_id) = $1
       AND c.status = 'pending'`,
      [actor.userId],
    );
  }

  async listProcteesCertificates(facultyId: string): Promise<CertificateListRow[]> {
    return this.queryCertificates(
      `WHERE COALESCE(c.owned_by_proctor_id,c.assigned_proctor_at_submission,c.reviewer_id) = $1
       AND c.status <> 'withdrawn'`,
      [facultyId],
    );
  }

  async getCertificateDetails(certId: string, actor: AuthUser): Promise<CertificateListRow> {
    const rows = await this.queryCertificates(`WHERE c.id = $1`, [certId]);
    const cert = rows[0];
    if (!cert) {
      throw new NotFoundException('Certificate not found');
    }

    const canView =
      actor.role === 'admin' ||
      cert.studentId === actor.userId ||
      cert.reviewerId === actor.userId ||
      cert.proctorId === actor.userId ||
      cert.ownedByProctorId === actor.userId;

    let grantedAccess = false;
    if (!canView && actor.role === 'faculty') {
      const accessRes = await this.db.query<{ id: string }>(
        `SELECT id FROM certificate_access_requests
         WHERE certificate_id = $1
           AND requester_id = $2
           AND status = 'approved'`,
        [certId, actor.userId],
      );
      grantedAccess = Boolean(accessRes.rows[0]);
    }

    if (!canView && !grantedAccess) {
      throw new ForbiddenException('You do not have permission to view this certificate');
    }

    return cert;
  }

  async withdrawCertificate(certId: string, studentId: string): Promise<void> {
    const res = await this.db.query<{ student_id: string; status: string }>(
      `SELECT student_id, status FROM certificates WHERE id = $1`,
      [certId],
    );
    const cert = res.rows[0];
    if (!cert) {
      throw new NotFoundException('Certificate not found');
    }
    if (cert.student_id !== studentId) {
      throw new ForbiddenException('You can only withdraw your own certificates');
    }
    if (cert.status !== 'pending') {
      throw new UnprocessableEntityException('Only pending certificates can be withdrawn');
    }

    await this.db.query(
      `UPDATE certificates SET status = 'withdrawn', updated_at = NOW() WHERE id = $1`,
      [certId],
    );
  }

  async deleteOwnCertificate(certId: string, studentId: string): Promise<void> {
    const res = await this.db.query<{ student_id: string; status: string }>(
      `SELECT student_id, status FROM certificates WHERE id = $1`,
      [certId],
    );
    const cert = res.rows[0];
    if (!cert) {
      throw new NotFoundException('Certificate not found');
    }
    if (cert.student_id !== studentId) {
      throw new ForbiddenException('You can only delete your own certificates');
    }
    if (cert.status === 'approved') {
      throw new UnprocessableEntityException('Approved certificates cannot be deleted');
    }

    await this.db.query(`DELETE FROM certificates WHERE id = $1 AND student_id = $2`, [
      certId,
      studentId,
    ]);
  }

  async reviewCertificate(
    certId: string,
    actor: AuthUser,
    dto: ReviewCertificateDto,
  ): Promise<void> {
    const res = await this.db.query<{
      id: string;
      student_id: string;
      reviewer_id: string | null;
      owned_by_proctor_id: string | null;
      title: string;
      category: string;
      submission_type: 'certificate' | 'leetcode_screenshot';
      status: string;
    }>(
      `SELECT id, student_id, reviewer_id, owned_by_proctor_id,
              title, category, submission_type, status
       FROM certificates
       WHERE id = $1`,
      [certId],
    );

    const cert = res.rows[0];
    if (!cert) {
      throw new NotFoundException('Certificate not found');
    }

    const ownedBy = cert.owned_by_proctor_id ?? cert.reviewer_id;
    const isChosenReviewer = ownedBy === actor.userId;
    const isAdmin = actor.role === 'admin';
    if (!isChosenReviewer && !isAdmin) {
      throw new ForbiddenException(
        'Only the chosen faculty reviewer or an admin can approve or reject this certificate',
      );
    }

    if (cert.status === 'withdrawn') {
      throw new UnprocessableEntityException('Withdrawn certificates cannot be reviewed');
    }

    if (!isAdmin && cert.status !== 'pending') {
      throw new UnprocessableEntityException('Only pending certificates can be reviewed');
    }

    const comment = dto.comment?.trim() ?? '';
    if (dto.decision === 'rejected' && comment.length === 0) {
      throw new UnprocessableEntityException('A reviewer comment is required when rejecting');
    }

    if (cert.submission_type === 'leetcode_screenshot' && dto.decision === 'approved') {
      if (
        dto.manualEasy === undefined ||
        dto.manualMedium === undefined ||
        dto.manualHard === undefined
      ) {
        throw new UnprocessableEntityException(
          'manualEasy, manualMedium, and manualHard counts are required to approve a manual LeetCode screenshot',
        );
      }
    }

    await this.db.withTransaction(async (client) => {
      await client.query(
        `UPDATE certificates
         SET status = $1,
             reviewer_comment = $2,
             reviewed_by = $3,
             review_time = NOW(),
             approval_date = CASE WHEN $1 = 'approved' THEN NOW() ELSE approval_date END,
             updated_at = NOW()
         WHERE id = $4`,
        [dto.decision, comment || null, actor.userId, certId],
      );
      await client.query(
        `INSERT INTO certificate_verification_history (
          certificate_id, previous_status, new_status, action_by, comment, admin_override
        ) VALUES ($1,$2,$3,$4,$5,$6)`,
        [
          certId,
          cert.status,
          dto.decision,
          actor.userId,
          comment,
          isAdmin,
        ],
      );

      if (cert.submission_type === 'leetcode_screenshot' && dto.decision === 'approved') {
        const todayIst = toIstDateString(new Date());
        await client.query(
          `INSERT INTO leetcode_snapshots (student_id, snapshot_date, easy_count, medium_count, hard_count, source)
           VALUES ($1, $2::date, $3, $4, $5, 'manual')
           ON CONFLICT (student_id, snapshot_date)
           DO UPDATE SET easy_count = EXCLUDED.easy_count,
                         medium_count = EXCLUDED.medium_count,
                         hard_count = EXCLUDED.hard_count,
                         source = 'manual'`,
          [cert.student_id, todayIst, dto.manualEasy, dto.manualMedium, dto.manualHard],
        );
      }
    });

    const isOverride = isAdmin && (cert.status !== 'pending' || !isChosenReviewer);
    await this.auditService
      .log({
        actorId: actor.userId,
        action: isOverride ? 'admin_override_certificate' : `certificate_${dto.decision}`,
        entity: 'certificates',
        entityId: certId,
        metadata: {
          previousStatus: cert.status,
          newStatus: dto.decision,
          submissionType: cert.submission_type,
        },
      })
      .catch(() => undefined);

    await this.notifications
      .create({
        recipientId: cert.student_id,
        type: 'certificate_decision',
        title: `Certificate ${dto.decision}`,
        body: comment
          ? `"${cert.title}" was ${dto.decision}: ${comment}`
          : `"${cert.title}" was ${dto.decision}.`,
        referenceId: certId,
      })
      .catch(() => false);

    if (dto.decision === 'approved' && cert.submission_type === 'certificate' && this.rewards) {
      let coinAmount: number = PLATFORM_CONFIG.coins.approvedCert;
      let rewardLabel = 'Approved certificate';
      if (cert.category === 'department_contribution' || /\bdepartment\b/i.test(cert.title)) {
        coinAmount = PLATFORM_CONFIG.coins.approvedDepartmentContribution;
        rewardLabel = 'Approved department contribution';
      } else if (cert.category === 'hackathon' || /\bhackathon\b/i.test(cert.title)) {
        coinAmount = PLATFORM_CONFIG.coins.approvedHackathonCert;
        rewardLabel = 'Approved hackathon certificate';
      } else if (cert.category === 'workshop' || /\bworkshop\b/i.test(cert.title)) {
        coinAmount = PLATFORM_CONFIG.coins.approvedWorkshopCert;
        rewardLabel = 'Approved workshop certificate';
      } else if (cert.category === 'technical') {
        coinAmount = PLATFORM_CONFIG.coins.approvedTechnicalCert;
        rewardLabel = 'Approved technical certificate';
      }

      const normalizedTitle = cert.title.trim().toLowerCase().replace(/\s+/g, ' ');
      const awarded = await this.rewards
        .awardIdempotentCoins({
          studentId: cert.student_id,
          amount: coinAmount,
          reason: `${rewardLabel}: ${cert.title}`,
          idempotencyKey: `approved_cert_coins:${cert.student_id}:${cert.category}:${normalizedTitle}`,
        })
        .catch(() => false);

      await this.rewards
        .awardIdempotentXp({
          studentId: cert.student_id,
          amount: PLATFORM_CONFIG.xp.approvedCert,
          reason: `Approved certificate XP: ${cert.title}`,
          idempotencyKey: `approved_cert_xp:${cert.student_id}:${cert.category}:${normalizedTitle}`,
        })
        .catch(() => false);

      await this.rewards.evaluateBadges(cert.student_id).catch(() => undefined);

      if (awarded) {
        await this.notifications
          .create({
            recipientId: cert.student_id,
            type: 'coin_reward',
            title: `+${coinAmount} Coins Earned!`,
            body: `Your certificate "${cert.title}" was approved.`,
            referenceId: certId,
          })
          .catch(() => undefined);

        await this.db
          .query(
            `INSERT INTO activity_feed_events (student_id, event_type, title, description, is_public)
             SELECT user_id, 'certificate_approved', $2, $3, (profile_visibility <> 'private')
             FROM students WHERE user_id = $1`,
            [
              cert.student_id,
              `Earned a verified certificate: ${cert.title}`,
              'Approved by faculty reviewer on Uniforge.',
            ],
          )
          .catch(() => undefined);
      }
    }
  }

  async searchCertificatesForAccess(actor: AuthUser, search: string) {
    if (actor.role !== 'faculty') {
      throw new ForbiddenException('Only faculty may search for certificate access');
    }
    const term = `%${search.trim()}%`;
    return this.queryCertificates(
      `WHERE c.status <> 'withdrawn'
       AND (
         s.full_name ILIKE $1
         OR s.usn ILIKE $1
         OR c.title ILIKE $1
       )
       AND COALESCE(c.owned_by_proctor_id,c.reviewer_id) <> $2
      `,
      [term, actor.userId],
    );
  }

  async requestCertificateAccess(
    requester: AuthUser,
    certificateId: string,
    reason: string,
  ) {
    if (requester.role !== 'faculty') {
      throw new ForbiddenException('Only faculty members can request certificate access');
    }
    const certRes = await this.db.query<{
      id: string;
      reviewer_id: string | null;
      owned_by_proctor_id: string | null;
      title: string;
    }>(
      `SELECT id, reviewer_id, owned_by_proctor_id, title
       FROM certificates WHERE id = $1`,
      [certificateId],
    );
    const cert = certRes.rows[0];
    if (!cert) throw new NotFoundException('Certificate not found');
    const ownerId = cert.owned_by_proctor_id ?? cert.reviewer_id;
    if (!ownerId) throw new UnprocessableEntityException('Certificate has no assigned Proctor');
    if (ownerId === requester.userId) {
      throw new UnprocessableEntityException('You already own or can access this certificate');
    }
    await this.db.query(
      `INSERT INTO certificate_access_requests (
        certificate_id, requester_id, assigned_proctor_id, status, reason
      ) VALUES ($1,$2,$3,'pending',$4)
      ON CONFLICT (certificate_id, requester_id)
      DO UPDATE SET status='pending', reason=EXCLUDED.reason,
                    response_comment='', reviewed_by=NULL,
                    reviewed_at=NULL, requested_at=NOW()`,
      [certificateId, requester.userId, ownerId, reason.trim()],
    );
    await this.notifications.create({
      recipientId: ownerId,
      type: 'certificate_access_requested',
      title: 'Certificate access request',
      body: `A faculty member requested access to "${cert.title}".`,
      referenceId: certificateId,
    });
    await this.auditService.log({
      actorId: requester.userId,
      action: 'certificate_access_requested',
      entity: 'certificates',
      entityId: certificateId,
      metadata: { assignedProctorId: ownerId },
    });
    return { message: 'Certificate access request submitted' };
  }

  async listCertificateAccessRequests(actor: AuthUser) {
    const where =
      actor.role === 'admin'
        ? ''
        : actor.role === 'faculty'
          ? `WHERE r.assigned_proctor_id = $1 OR r.requester_id = $1`
          : `WHERE r.requester_id = $1`;
    const params =
      actor.role === 'student' || actor.role === 'faculty'
        ? [actor.userId]
        : [];
    const res = await this.db.query<{
      id: string;
      certificate_id: string;
      requester_id: string;
      assigned_proctor_id: string | null;
      status: string;
      reason: string;
      response_comment: string;
      requested_at: string;
      reviewed_at: string | null;
      certificate_title: string;
      requester_name: string;
      student_id: string;
      student_name: string;
      usn: string;
      assigned_proctor_name: string | null;
    }>(
      `SELECT r.*, c.title AS certificate_title,
             COALESCE(f.full_name,u.email) AS requester_name,
             s.user_id AS student_id, s.full_name AS student_name, s.usn,
             pf.full_name AS assigned_proctor_name
       FROM certificate_access_requests r
       JOIN certificates c ON c.id=r.certificate_id
      JOIN students s ON s.user_id=c.student_id
       JOIN users u ON u.id=r.requester_id
       LEFT JOIN faculty f ON f.user_id=r.requester_id
      LEFT JOIN faculty pf ON pf.user_id=r.assigned_proctor_id
       ${where}
       ORDER BY r.requested_at DESC`,
      params,
    );
    return res.rows.map((r) => ({
      id: r.id,
      certificateId: r.certificate_id,
      requesterId: r.requester_id,
      requesterName: r.requester_name,
      assignedProctorId: r.assigned_proctor_id,
      certificateTitle: r.certificate_title,
      status: r.status,
      reason: r.reason,
      responseComment: r.response_comment,
      requestedAt: r.requested_at,
      reviewedAt: r.reviewed_at,
      studentId: r.student_id,
      studentName: r.student_name,
      usn: r.usn,
      assignedProctorName: r.assigned_proctor_name,
    }));
  }

  async decideCertificateAccess(
    actor: AuthUser,
    requestId: string,
    decision: 'approved' | 'rejected',
    comment: string,
  ) {
    const res = await this.db.query<{
      id: string;
      certificate_id: string;
      requester_id: string;
      assigned_proctor_id: string | null;
      status: string;
    }>(
      `SELECT * FROM certificate_access_requests WHERE id=$1`,
      [requestId],
    );
    const request = res.rows[0];
    if (!request) throw new NotFoundException('Certificate access request not found');
    if (actor.role !== 'admin' && request.assigned_proctor_id !== actor.userId) {
      throw new ForbiddenException('Only the assigned Proctor or Admin can decide this request');
    }
    if (request.status !== 'pending') {
      throw new UnprocessableEntityException('This access request was already reviewed');
    }
    await this.db.query(
      `UPDATE certificate_access_requests
       SET status=$1,response_comment=$2,reviewed_by=$3,reviewed_at=NOW()
       WHERE id=$4`,
      [decision, comment.trim(), actor.userId, requestId],
    );
    await this.notifications.create({
      recipientId: request.requester_id,
      type: 'certificate_access_decision',
      title: `Certificate access ${decision}`,
      body: comment.trim()
        ? `Your certificate access request was ${decision}: ${comment.trim()}`
        : `Your certificate access request was ${decision}.`,
      referenceId: request.certificate_id,
    });
    await this.auditService.log({
      actorId: actor.userId,
      action: `certificate_access_${decision}`,
      entity: 'certificate_access_requests',
      entityId: requestId,
      metadata: {
        certificateId: request.certificate_id,
        requesterId: request.requester_id,
        adminOverride: actor.role === 'admin',
      },
    });
    return { message: `Certificate access ${decision}` };
  }

  async listAdminCertificateRepository(filters: {
    branch?: string;
    batch?: string;
    semester?: string;
    proctor?: string;
    student?: string;
    category?: string;
    status?: string;
    search?: string;
  }) {
    const conditions: string[] = [];
    const params: unknown[] = [];
    if (filters.branch) {
      params.push(filters.branch);
      conditions.push(`d.code = $${params.length}`);
    }
    if (filters.batch) {
      params.push(Number(filters.batch));
      conditions.push(`s.batch = $${params.length}`);
    }
    if (filters.semester) {
      params.push(Number(filters.semester));
      conditions.push(`c.semester = $${params.length}`);
    }
    if (filters.proctor) {
      params.push(`%${filters.proctor}%`);
      const p = `$${params.length}`;
      conditions.push(
        `(pf.full_name ILIKE ${p} OR COALESCE(c.owned_by_proctor_id::text,'') ILIKE ${p})`,
      );
    }
    if (filters.student) {
      params.push(`%${filters.student}%`);
      const p = `$${params.length}`;
      conditions.push(`(s.full_name ILIKE ${p} OR s.usn ILIKE ${p})`);
    }
    if (filters.category) {
      params.push(filters.category);
      conditions.push(`c.category = $${params.length}`);
    }
    if (filters.status) {
      params.push(filters.status);
      conditions.push(`c.status = $${params.length}`);
    }
    if (filters.search) {
      params.push(`%${filters.search}%`);
      const p = `$${params.length}`;
      conditions.push(
        `(s.full_name ILIKE ${p} OR s.usn ILIKE ${p} OR c.title ILIKE ${p} OR pf.full_name ILIKE ${p})`,
      );
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    return this.queryCertificates(where, params);
  }

  async getCertificateVerificationHistory(certId: string, actor: AuthUser) {
    await this.getCertificateDetails(certId, actor);
    const res = await this.db.query<{
      id: string;
      previous_status: string | null;
      new_status: string;
      action_by: string | null;
      comment: string;
      admin_override: boolean;
      created_at: string;
      actor_name: string | null;
    }>(
      `SELECT h.*, COALESCE(u.email,f.full_name) AS actor_name
       FROM certificate_verification_history h
       LEFT JOIN users u ON u.id=h.action_by
       LEFT JOIN faculty f ON f.user_id=h.action_by
       WHERE h.certificate_id=$1
       ORDER BY h.created_at ASC`,
      [certId],
    );
    return res.rows.map((r) => ({
      id: r.id,
      previousStatus: r.previous_status,
      newStatus: r.new_status,
      actionBy: r.action_by,
      actorName: r.actor_name,
      comment: r.comment,
      adminOverride: r.admin_override,
      createdAt: r.created_at,
    }));
  }

  async exportAdminCertificateRepository(
    filters: {
      branch?: string;
      batch?: string;
      semester?: string;
      proctor?: string;
      student?: string;
      category?: string;
      status?: string;
      search?: string;
    },
    format: 'xlsx' | 'csv',
  ) {
    const certificates = await this.listAdminCertificateRepository(filters);
    const rows = certificates.map((c) => ({
      studentName: c.studentName,
      usn: c.studentUsn,
      branch: c.branch,
      batch: c.batch,
      semester: c.semester,
      proctorName: c.reviewerName,
      title: c.title,
      category: c.category,
      status: c.status,
      submittedAt: c.uploadedAt,
      approvalDate: c.approvalDate,
    }));
    if (format === 'xlsx' && this.exports) {
      const buffer = await this.exports.buildExcelBuffer(
        'Certificate Repository',
        [
          { header: 'Student Name', key: 'studentName', width: 24 },
          { header: 'USN', key: 'usn', width: 16 },
          { header: 'Branch', key: 'branch', width: 16 },
          { header: 'Batch', key: 'batch', width: 12 },
          { header: 'Semester', key: 'semester', width: 12 },
          { header: 'Assigned Proctor', key: 'proctorName', width: 24 },
          { header: 'Certificate', key: 'title', width: 24 },
          { header: 'Category', key: 'category', width: 18 },
          { header: 'Status', key: 'status', width: 14 },
          { header: 'Submission Date', key: 'submittedAt', width: 22 },
          { header: 'Approval Date', key: 'approvalDate', width: 22 },
        ],
        rows,
      );
      return {
        buffer,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: 'certificate-repository.xlsx',
      };
    }
    const keys = [
      'studentName',
      'usn',
      'branch',
      'batch',
      'semester',
      'proctorName',
      'title',
      'category',
      'status',
      'submittedAt',
      'approvalDate',
    ];
    const headers = [
      'Student Name',
      'USN',
      'Branch',
      'Batch',
      'Semester',
      'Assigned Proctor',
      'Certificate',
      'Category',
      'Status',
      'Submission Date',
      'Approval Date',
    ];
    const escape = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const csv = [
      headers.map(escape).join(','),
      ...rows.map((row) =>
        keys.map((key) => escape((row as Record<string, unknown>)[key])).join(','),
      ),
    ].join('\n');
    return { buffer: Buffer.from(csv), mimeType: 'text/csv', filename: 'certificate-repository.csv' };
  }

  async getSignedDownloadUrl(
    certId: string,
    actor: AuthUser,
  ): Promise<{ url: string; expiresInSeconds: number }> {
    const res = await this.db.query<{
      id: string;
      student_id: string;
      reviewer_id: string | null;
      proctor_id: string | null;
      owned_by_proctor_id: string | null;
      file_key: string;
    }>(
      `SELECT c.id, c.student_id, c.reviewer_id, s.proctor_id,
              c.owned_by_proctor_id, c.file_key
       FROM certificates c
       JOIN students s ON s.user_id = c.student_id
       WHERE c.id = $1`,
      [certId],
    );
    const cert = res.rows[0];
    if (!cert) {
      throw new NotFoundException('Certificate not found');
    }

    const allowed =
      actor.role === 'admin' ||
      cert.student_id === actor.userId ||
      cert.reviewer_id === actor.userId ||
      cert.proctor_id === actor.userId ||
      cert.owned_by_proctor_id === actor.userId;

    let grantedAccess = false;
    if (!allowed && actor.role === 'faculty') {
      const accessRes = await this.db.query<{ id: string }>(
        `SELECT id FROM certificate_access_requests
         WHERE certificate_id = $1
           AND requester_id = $2
           AND status = 'approved'`,
        [certId, actor.userId],
      );
      grantedAccess = Boolean(accessRes.rows[0]);
    }
    if (!allowed && !grantedAccess) {
      throw new ForbiddenException('You do not have access to this certificate file');
    }

    const token = this.storage.createSignedToken(cert.id, cert.file_key);
    return {
      url: `/api/v1/certificates/${cert.id}/file?token=${encodeURIComponent(token)}`,
      expiresInSeconds: PLATFORM_CONFIG.storage.signedUrlTtlSeconds,
    };
  }

  async getFileBySignedToken(
    certId: string,
    token: string,
  ): Promise<{ buffer: Buffer; mime: string }> {
    const verified = this.storage.verifySignedToken(token, certId);
    if (!verified) {
      throw new ForbiddenException('Signed file link is invalid or expired');
    }

    const res = await this.db.query<{ file_key: string; file_mime: string }>(
      `SELECT file_key, file_mime FROM certificates WHERE id = $1`,
      [certId],
    );
    const row = res.rows[0];
    if (!row || row.file_key !== verified.fileKey) {
      throw new NotFoundException('Certificate file not found');
    }

    const buffer = await this.storage.readPrivateFile(row.file_key);
    return { buffer, mime: row.file_mime };
  }

  private async queryCertificates(
    whereClause: string,
    params: unknown[],
  ): Promise<CertificateListRow[]> {
    const res = await this.db.query<{
      id: string;
      student_id: string;
      student_name: string;
      student_usn: string;
      proctor_id: string | null;
      reviewer_id: string | null;
      reviewer_name: string | null;
      title: string;
      issuing_organization: string;
      submission_type: 'certificate' | 'leetcode_screenshot';
      category: string;
      level: string;
      result: string;
      issue_date: string;
      academic_year: string;
      file_mime: string;
      file_size: number;
      status: 'pending' | 'approved' | 'rejected' | 'withdrawn';
      reviewer_comment: string | null;
      review_time: string | null;
      uploaded_at: string;
      owned_by_proctor_id: string | null;
      assigned_proctor_at_submission: string | null;
      semester: number | null;
      approval_date: string | null;
      branch: string;
      batch: number | null;
    }>(
      `SELECT c.id, c.student_id, s.full_name AS student_name, s.usn AS student_usn, s.proctor_id,
              c.reviewer_id, rf.full_name AS reviewer_name, c.title,
              COALESCE(c.issuing_organization, '') AS issuing_organization, c.submission_type,
              c.category, c.level, c.result, TO_CHAR(c.issue_date, 'YYYY-MM-DD') AS issue_date,
              c.academic_year, c.file_mime, c.file_size, c.status, c.reviewer_comment,
              c.review_time, c.uploaded_at,
              c.owned_by_proctor_id, c.assigned_proctor_at_submission, c.semester,
              c.approval_date, d.code AS branch, s.batch
       FROM certificates c
       JOIN students s ON s.user_id = c.student_id
       JOIN departments d ON d.id = s.department_id
       LEFT JOIN faculty rf ON rf.user_id = c.reviewer_id
       LEFT JOIN faculty pf ON pf.user_id = COALESCE(c.owned_by_proctor_id,c.reviewer_id)
       ${whereClause}
       ORDER BY c.uploaded_at DESC`,
      params,
    );

    return res.rows.map((r) => ({
      id: r.id,
      studentId: r.student_id,
      studentName: r.student_name,
      studentUsn: r.student_usn,
      proctorId: r.proctor_id,
      reviewerId: r.reviewer_id,
      reviewerName: r.reviewer_name ?? null,
      title: r.title,
      issuingOrganization: r.issuing_organization,
      submissionType: r.submission_type,
      category: r.category,
      level: r.level,
      result: r.result,
      issueDate: r.issue_date,
      academicYear: r.academic_year,
      fileMime: r.file_mime,
      fileSize: r.file_size,
      status: r.status,
      reviewerComment: r.reviewer_comment,
      reviewTime: r.review_time,
      uploadedAt: r.uploaded_at,
      ownedByProctorId: r.owned_by_proctor_id,
      assignedProctorAtSubmission: r.assigned_proctor_at_submission,
      semester: r.semester,
      approvalDate: r.approval_date,
      branch: r.branch,
      batch: r.batch,
    }));
  }
}

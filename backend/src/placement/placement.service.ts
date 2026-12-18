import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AuthUser } from '../auth/auth.types';
import { AuditService } from '../audit/audit.service';
import { ExportsService } from '../common/services/exports.service';
import { DatabaseService } from '../database/database.service';
import { NotificationsService, NotificationType } from '../notifications/notifications.service';
import { StorageService } from '../storage/storage.service';
import {
  ApplyPlacementDto,
  CreatePlacementOpportunityDto,
  SubmitStudentPlacementProfileDto,
  ReviewAcademicVerificationDto,
  UpdatePlacementApplicationStatusDto,
  UpdatePlacementOpportunityDto,
  VerifyStudentPlacementProfileDto,
} from './dto/placement.dto';

export interface PlacementOpportunityRow {
  id: string;
  publisher_id: string;
  responsible_publisher_id: string;
  company_name: string;
  company_logo_url: string;
  job_title: string;
  company_description: string;
  job_description: string;
  eligible_batches: number[];
  eligible_branch_ids: string[];
  minimum_cgpa: string | null;
  maximum_backlogs: number | null;
  required_skills: string[];
  other_eligibility_requirements: string;
  salary_or_stipend: string;
  company_visit_date: string | null;
  application_open_date: string;
  application_close_date: string;
  additional_instructions: string;
  official_company_url: string;
  allow_exceptions: boolean;
  status: 'upcoming' | 'open' | 'closed' | 'completed';
  created_at: string;
  updated_at: string;
  eligible_branches?: Array<{ id: string; code: string; name: string }>;
  responsible_publisher_name?: string;
  application_status?: string | null;
  eligibility?: { eligible: boolean; reasons: string[] };
}

@Injectable()
export class PlacementService {
  constructor(
    private readonly db: DatabaseService,
    private readonly notifications: NotificationsService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly exports: ExportsService,
  ) {}

  private assertPlacementPublisher(actor: AuthUser): void {
    if (actor.role === 'admin') return;
    if (actor.role === 'faculty' && actor.permissions.includes('placement_cell')) return;
    throw new ForbiddenException('Placement management permission is required');
  }

  private assertManageOpportunity(actor: AuthUser, row: PlacementOpportunityRow): void {
    if (actor.role === 'admin') return;
    if (
      actor.role === 'faculty' &&
      actor.permissions.includes('placement_cell') &&
      (row.publisher_id === actor.userId ||
        row.responsible_publisher_id === actor.userId)
    ) {
      return;
    }
    throw new ForbiddenException('You can manage only placement opportunities assigned to you');
  }

  private mapOpportunity(
    row: PlacementOpportunityRow,
    branchRows: Array<{ id: string; code: string; name: string }> = [],
  ) {
    return {
      id: row.id,
      publisherId: row.publisher_id,
      responsiblePublisherId: row.responsible_publisher_id,
      responsiblePublisherName: row.responsible_publisher_name ?? null,
      companyName: row.company_name,
      companyLogoUrl: row.company_logo_url || null,
      jobTitle: row.job_title,
      companyDescription: row.company_description,
      jobDescription: row.job_description,
      eligibleBatches: Array.isArray(row.eligible_batches) ? row.eligible_batches : [],
      eligibleBranchIds: Array.isArray(row.eligible_branch_ids) ? row.eligible_branch_ids : [],
      eligibleBranches: branchRows,
      minimumCgpa: row.minimum_cgpa !== null ? Number(row.minimum_cgpa) : null,
      maximumBacklogs: row.maximum_backlogs,
      requiredSkills: Array.isArray(row.required_skills) ? row.required_skills : [],
      otherEligibilityRequirements: row.other_eligibility_requirements,
      salaryOrStipend: row.salary_or_stipend,
      companyVisitDate: row.company_visit_date,
      applicationOpenDate: row.application_open_date,
      applicationCloseDate: row.application_close_date,
      additionalInstructions: row.additional_instructions,
      officialCompanyUrl: row.official_company_url || null,
      allowExceptions: row.allow_exceptions,
      status: row.status,
      applicationStatus: row.application_status ?? null,
      eligibility: row.eligibility ?? null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private async hydrateBranches(rows: PlacementOpportunityRow[]) {
    const ids = Array.from(
      new Set(rows.flatMap((r) => (Array.isArray(r.eligible_branch_ids) ? r.eligible_branch_ids : []))),
    );
    if (ids.length === 0) return new Map<string, { id: string; code: string; name: string }>();
    const branchRes = await this.db.query<{ id: string; code: string; name: string }>(
      `SELECT id, code, name FROM departments WHERE id = ANY($1::uuid[])`,
      [ids],
    );
    return new Map(branchRes.rows.map((r) => [r.id, r]));
  }

  async createOpportunity(actor: AuthUser, dto: CreatePlacementOpportunityDto) {
    this.assertPlacementPublisher(actor);
    if (dto.applicationOpenDate > dto.applicationCloseDate) {
      throw new UnprocessableEntityException(
        'Application opening date cannot be after the application closing date',
      );
    }

    const responsibleId = dto.responsiblePublisherId ?? actor.userId;
    if (responsibleId !== actor.userId && actor.role !== 'admin') {
      throw new ForbiddenException('A faculty member cannot assign a different responsible publisher');
    }
    const responsibleRes = await this.db.query<{ id: string }>(
      `SELECT u.id FROM users u
       LEFT JOIN faculty f ON f.user_id = u.id
       WHERE u.id = $1 AND u.status = 'active'
         AND (u.role = 'admin' OR (u.role = 'faculty' AND
           EXISTS (SELECT 1 FROM users au WHERE au.id = u.id AND au.permissions @> '["placement_cell"]'::jsonb)))`,
      [responsibleId],
    );
    if (!responsibleRes.rows[0]) {
      throw new UnprocessableEntityException('Responsible publisher must be an authorized placement user');
    }

    const res = await this.db.query<{ id: string }>(
      `INSERT INTO placement_opportunities (
        publisher_id, responsible_publisher_id, company_name, company_logo_url, job_title,
        company_description, job_description, eligible_batches, eligible_branch_ids,
        minimum_cgpa, maximum_backlogs, required_skills, other_eligibility_requirements,
        salary_or_stipend, company_visit_date, application_open_date, application_close_date,
        additional_instructions, official_company_url, allow_exceptions, status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::uuid[],$10,$11,$12::jsonb,$13,$14,$15::date,$16::date,$17::date,$18,$19,$20,'upcoming')
      RETURNING id`,
      [
        actor.userId,
        responsibleId,
        dto.companyName.trim(),
        dto.companyLogoUrl?.trim() || '',
        dto.jobTitle.trim(),
        dto.companyDescription?.trim() || '',
        dto.jobDescription.trim(),
        JSON.stringify(Array.from(new Set(dto.eligibleBatches))),
        dto.eligibleBranchIds,
        dto.minimumCgpa ?? null,
        dto.maximumBacklogs ?? null,
        JSON.stringify(dto.requiredSkills ?? []),
        dto.otherEligibilityRequirements?.trim() || '',
        dto.salaryOrStipend?.trim() || '',
        dto.companyVisitDate || null,
        dto.applicationOpenDate,
        dto.applicationCloseDate,
        dto.additionalInstructions?.trim() || '',
        dto.officialCompanyUrl?.trim() || '',
        dto.allowExceptions ?? false,
      ],
    );

    await this.audit.log({
      actorId: actor.userId,
      action: 'placement_opportunity_created',
      entity: 'placement_opportunities',
      entityId: res.rows[0].id,
    });
    return { id: res.rows[0].id };
  }

  private async getOpportunityRow(id: string) {
    const res = await this.db.query<PlacementOpportunityRow>(
      `SELECT o.*, u.email AS responsible_publisher_name
       FROM placement_opportunities o
       JOIN users u ON u.id = o.responsible_publisher_id
       WHERE o.id = $1`,
      [id],
    );
    if (!res.rows[0]) throw new NotFoundException('Placement opportunity not found');
    return res.rows[0];
  }

  async updateOpportunity(actor: AuthUser, id: string, dto: UpdatePlacementOpportunityDto) {
    const row = await this.getOpportunityRow(id);
    this.assertManageOpportunity(actor, row);

    if (
      dto.applicationOpenDate &&
      dto.applicationCloseDate &&
      dto.applicationOpenDate > dto.applicationCloseDate
    ) {
      throw new UnprocessableEntityException(
        'Application opening date cannot be after the application closing date',
      );
    }

    await this.db.query(
      `UPDATE placement_opportunities SET
        company_name = COALESCE($1, company_name),
        company_logo_url = COALESCE($2, company_logo_url),
        job_title = COALESCE($3, job_title),
        company_description = COALESCE($4, company_description),
        job_description = COALESCE($5, job_description),
        eligible_batches = COALESCE($6::jsonb, eligible_batches),
        eligible_branch_ids = COALESCE($7::uuid[], eligible_branch_ids),
        minimum_cgpa = COALESCE($8, minimum_cgpa),
        maximum_backlogs = COALESCE($9, maximum_backlogs),
        required_skills = COALESCE($10::jsonb, required_skills),
        other_eligibility_requirements = COALESCE($11, other_eligibility_requirements),
        salary_or_stipend = COALESCE($12, salary_or_stipend),
        company_visit_date = COALESCE($13::date, company_visit_date),
        application_open_date = COALESCE($14::date, application_open_date),
        application_close_date = COALESCE($15::date, application_close_date),
        additional_instructions = COALESCE($16, additional_instructions),
        official_company_url = COALESCE($17, official_company_url),
        allow_exceptions = COALESCE($18, allow_exceptions),
        status = COALESCE($19, status),
        updated_at = NOW()
       WHERE id = $20`,
      [
        dto.companyName?.trim() ?? null,
        dto.companyLogoUrl?.trim() ?? null,
        dto.jobTitle?.trim() ?? null,
        dto.companyDescription?.trim() ?? null,
        dto.jobDescription?.trim() ?? null,
        dto.eligibleBatches ? JSON.stringify(dto.eligibleBatches) : null,
        dto.eligibleBranchIds ?? null,
        dto.minimumCgpa ?? null,
        dto.maximumBacklogs ?? null,
        dto.requiredSkills ? JSON.stringify(dto.requiredSkills) : null,
        dto.otherEligibilityRequirements?.trim() ?? null,
        dto.salaryOrStipend?.trim() ?? null,
        dto.companyVisitDate ?? null,
        dto.applicationOpenDate ?? null,
        dto.applicationCloseDate ?? null,
        dto.additionalInstructions?.trim() ?? null,
        dto.officialCompanyUrl?.trim() ?? null,
        dto.allowExceptions ?? null,
        dto.status ?? null,
        id,
      ],
    );
    await this.audit.log({
      actorId: actor.userId,
      action: 'placement_opportunity_updated',
      entity: 'placement_opportunities',
      entityId: id,
    });
    return { message: 'Placement opportunity updated' };
  }

  async setResponsiblePublisher(actor: AuthUser, id: string, responsiblePublisherId: string) {
    if (actor.role !== 'admin') {
      throw new ForbiddenException('Only an admin can reassign the responsible publisher');
    }
    await this.getOpportunityRow(id);
    const authorizedRes = await this.db.query<{ id: string }>(
      `SELECT u.id FROM users u
       WHERE u.id = $1 AND u.status = 'active'
         AND (u.role = 'admin' OR
           (u.role = 'faculty' AND EXISTS (
             SELECT 1 FROM users au WHERE au.id = u.id
             AND au.permissions @> '["placement_cell"]'::jsonb
           )))`,
      [responsiblePublisherId],
    );
    if (!authorizedRes.rows[0]) {
      throw new UnprocessableEntityException('Responsible publisher must be authorized');
    }
    await this.db.query(
      `UPDATE placement_opportunities
       SET responsible_publisher_id = $1, updated_at = NOW() WHERE id = $2`,
      [responsiblePublisherId, id],
    );
    await this.audit.log({
      actorId: actor.userId,
      action: 'placement_responsible_publisher_changed',
      entity: 'placement_opportunities',
      entityId: id,
      metadata: { responsiblePublisherId },
    });
    return { message: 'Responsible publisher updated' };
  }

  async publishOpportunity(actor: AuthUser, id: string) {
    const row = await this.getOpportunityRow(id);
    this.assertManageOpportunity(actor, row);
    await this.db.query(
      `UPDATE placement_opportunities SET status = 'open', updated_at = NOW() WHERE id = $1`,
      [id],
    );

    const studentsRes = await this.db.query<{ user_id: string }>(
      `SELECT s.user_id
       FROM students s
       JOIN users u ON u.id = s.user_id
       JOIN departments d ON d.id = s.department_id
       WHERE u.status = 'active'
         AND (COALESCE($1::int[], '{}'::int[]) = '{}'::int[] OR s.batch = ANY($1::int[]))
         AND (COALESCE($2::uuid[], '{}'::uuid[]) = '{}'::uuid[] OR s.department_id = ANY($2::uuid[]))`,
      [row.eligible_batches, row.eligible_branch_ids],
    );
    await this.notifications.createMany(
      studentsRes.rows.map((r) => r.user_id),
      {
        type: 'placement_published',
        title: `New placement: ${row.company_name}`,
        body: `${row.job_title} applications are now open. Deadline: ${row.application_close_date}.`,
        referenceId: id,
        inactivityPeriodKey: `placement_published:${id}`,
      },
    );
    await this.audit.log({
      actorId: actor.userId,
      action: 'placement_opportunity_published',
      entity: 'placement_opportunities',
      entityId: id,
    });
    return { message: 'Placement opportunity published' };
  }

  async closeOpportunity(actor: AuthUser, id: string) {
    const row = await this.getOpportunityRow(id);
    this.assertManageOpportunity(actor, row);
    await this.db.query(
      `UPDATE placement_opportunities SET status = 'closed', updated_at = NOW() WHERE id = $1`,
      [id],
    );
    await this.audit.log({
      actorId: actor.userId,
      action: 'placement_opportunity_closed',
      entity: 'placement_opportunities',
      entityId: id,
    });
    return { message: 'Placement opportunity closed' };
  }

  async listManageOpportunities(actor: AuthUser) {
    this.assertPlacementPublisher(actor);
    const clause =
      actor.role === 'admin'
        ? ''
        : `WHERE o.publisher_id = $1 OR o.responsible_publisher_id = $1`;
    const params = actor.role === 'admin' ? [] : [actor.userId];
    const res = await this.db.query<PlacementOpportunityRow>(
      `SELECT o.*, COALESCE(u.email, '') AS responsible_publisher_name
       FROM placement_opportunities o
       JOIN users u ON u.id = o.responsible_publisher_id
       ${clause}
       ORDER BY o.created_at DESC`,
      params,
    );
    const branches = await this.hydrateBranches(res.rows);
    return res.rows.map((row) =>
      this.mapOpportunity(
        row,
        (row.eligible_branch_ids ?? []).map((id) => branches.get(id)).filter(Boolean) as Array<{
          id: string;
          code: string;
          name: string;
        }>,
      ),
    );
  }

  async listDepartments(actor: AuthUser) {
    this.assertPlacementPublisher(actor);
    const res = await this.db.query<{ id: string; code: string; name: string }>(
      `SELECT id, code, name FROM departments ORDER BY code ASC`,
    );
    return res.rows.map((r) => ({ id: r.id, code: r.code, name: r.name }));
  }

  async listStudentOpportunities(
    studentId: string,
    filters: { company?: string; batch?: string; branch?: string; status?: string },
  ) {
    const studentRes = await this.db.query<{
      batch: number;
      department_id: string;
      cgpa: string | null;
      active_backlogs: number;
      cgpa_verification_status: 'not_submitted' | 'pending' | 'verified' | 'rejected' | 'due';
      active_backlogs_verification_status: 'not_submitted' | 'pending' | 'verified' | 'rejected' | 'due';
      cgpa_verification_remark: string;
      active_backlogs_verification_remark: string;
    }>(
      `SELECT batch, department_id, cgpa, active_backlogs,
              cgpa_verification_status, active_backlogs_verification_status,
              cgpa_verification_remark, active_backlogs_verification_remark
       FROM students WHERE user_id = $1`,
      [studentId],
    );
    const student = studentRes.rows[0];
    if (!student) throw new NotFoundException('Student profile not found');

    const conditions = [`o.status IN ('upcoming','open','closed','completed')`];
    const params: unknown[] = [];
    if (filters.company) {
      params.push(`%${filters.company}%`);
      conditions.push(`o.company_name ILIKE $${params.length}`);
    }
    if (filters.batch) {
      params.push(Number(filters.batch));
      conditions.push(`o.eligible_batches @> to_jsonb($${params.length}::int)`);
    }
    if (filters.branch) {
      params.push(filters.branch);
      conditions.push(`EXISTS (
        SELECT 1 FROM departments d
        WHERE d.id = ANY(o.eligible_branch_ids) AND d.code ILIKE $${params.length}
      )`);
    }
    if (filters.status) {
      params.push(filters.status);
      conditions.push(`o.status = $${params.length}`);
    }

    const res = await this.db.query<PlacementOpportunityRow>(
      `SELECT o.*, COALESCE(u.email, '') AS responsible_publisher_name,
              a.status AS application_status
       FROM placement_opportunities o
       JOIN users u ON u.id = o.responsible_publisher_id
       LEFT JOIN placement_applications a
         ON a.opportunity_id = o.id AND a.student_id = $${params.length + 1}
       WHERE ${conditions.join(' AND ')}
       ORDER BY o.application_close_date ASC, o.created_at DESC`,
      [...params, studentId],
    );
    const branches = await this.hydrateBranches(res.rows);
    return res.rows.map((row) => {
      const eligibility = this.evaluateEligibility(row, student);
      return this.mapOpportunity(
        row,
        (row.eligible_branch_ids ?? []).map((id) => branches.get(id)).filter(Boolean) as Array<{
          id: string;
          code: string;
          name: string;
        }>,
      );
    }).map((opportunity, index) => ({
      ...opportunity,
      eligibility: this.evaluateEligibility(res.rows[index], student),
    }));
  }

  private evaluateEligibility(
    row: PlacementOpportunityRow,
    student: {
      batch: number;
      department_id: string;
      cgpa: string | null;
      active_backlogs: number;
      cgpa_verification_status: 'not_submitted' | 'pending' | 'verified' | 'rejected' | 'due';
      active_backlogs_verification_status: 'not_submitted' | 'pending' | 'verified' | 'rejected' | 'due';
      cgpa_verification_remark?: string;
      active_backlogs_verification_remark?: string;
    },
  ) {
    const reasons: string[] = [];
    if (row.minimum_cgpa !== null) {
      if (student.cgpa_verification_status === 'not_submitted') {
        reasons.push('CGPA has not been submitted for placement verification');
      } else if (student.cgpa_verification_status === 'pending') {
        reasons.push('CGPA verification is pending; placement eligibility cannot be confirmed');
      } else if (student.cgpa_verification_status === 'rejected') {
        reasons.push(
          `CGPA needs correction${student.cgpa_verification_remark ? `: ${student.cgpa_verification_remark}` : ''}`,
        );
      } else if (student.cgpa_verification_status === 'due') {
        reasons.push('CGPA verification is due for six-month re-verification');
      }
    }
    if (row.maximum_backlogs !== null) {
      if (student.active_backlogs_verification_status === 'not_submitted') {
        reasons.push('Active backlog count has not been submitted for placement verification');
      } else if (student.active_backlogs_verification_status === 'pending') {
        reasons.push('Active backlog verification is pending; placement eligibility cannot be confirmed');
      } else if (student.active_backlogs_verification_status === 'rejected') {
        reasons.push(
          `Active backlog count needs correction${student.active_backlogs_verification_remark ? `: ${student.active_backlogs_verification_remark}` : ''}`,
        );
      } else if (student.active_backlogs_verification_status === 'due') {
        reasons.push('Active backlog verification is due for six-month re-verification');
      }
    }
    const batches = Array.isArray(row.eligible_batches) ? row.eligible_batches : [];
    if (batches.length > 0 && !batches.includes(Number(student.batch))) {
      reasons.push(`Graduation batch ${student.batch} is not eligible`);
    }
    const branches = Array.isArray(row.eligible_branch_ids) ? row.eligible_branch_ids : [];
    if (branches.length > 0 && !branches.includes(student.department_id)) {
      reasons.push('Your branch is not eligible');
    }
    if (
      row.minimum_cgpa !== null &&
      student.cgpa_verification_status === 'verified' &&
      (student.cgpa === null || Number(student.cgpa) < Number(row.minimum_cgpa))
    ) {
      reasons.push(
        `Minimum CGPA is ${Number(row.minimum_cgpa).toFixed(2)}; verified CGPA is ${
          student.cgpa === null ? 'not available' : Number(student.cgpa).toFixed(2)
        }`,
      );
    }
    if (
      row.maximum_backlogs !== null &&
      student.active_backlogs_verification_status === 'verified' &&
      Number(student.active_backlogs) > Number(row.maximum_backlogs)
    ) {
      reasons.push(
        `Maximum active backlogs is ${row.maximum_backlogs}; your count is ${student.active_backlogs}`,
      );
    }
    const today = new Date().toISOString().slice(0, 10);
    if (row.status !== 'open' || today < row.application_open_date) {
      reasons.push('Applications are not open');
    }
    if (today > row.application_close_date) {
      reasons.push('Application deadline has passed');
    }
    return { eligible: reasons.length === 0, reasons };
  }

  async getStudentOpportunity(studentId: string, id: string) {
    const row = await this.getOpportunityRow(id);
    const studentRes = await this.db.query<{
      batch: number;
      department_id: string;
      cgpa: string | null;
      active_backlogs: number;
      cgpa_verification_status: 'not_submitted' | 'pending' | 'verified' | 'rejected' | 'due';
      active_backlogs_verification_status: 'not_submitted' | 'pending' | 'verified' | 'rejected' | 'due';
      cgpa_verification_remark: string;
      active_backlogs_verification_remark: string;
    }>(
      `SELECT batch, department_id, cgpa, active_backlogs,
              cgpa_verification_status, active_backlogs_verification_status,
              cgpa_verification_remark, active_backlogs_verification_remark
       FROM students WHERE user_id = $1`,
      [studentId],
    );
    const student = studentRes.rows[0];
    if (!student) throw new NotFoundException('Student profile not found');
    const applicationRes = await this.db.query<{ status: string }>(
      `SELECT status FROM placement_applications WHERE opportunity_id = $1 AND student_id = $2`,
      [id, studentId],
    );
    row.application_status = applicationRes.rows[0]?.status ?? null;
    row.eligibility = this.evaluateEligibility(row, student);
    const branches = await this.hydrateBranches([row]);
    return this.mapOpportunity(
      row,
      (row.eligible_branch_ids ?? []).map((branchId) => branches.get(branchId)).filter(Boolean) as Array<{
        id: string;
        code: string;
        name: string;
      }>,
    );
  }

  async apply(
    studentId: string,
    opportunityId: string,
    dto: ApplyPlacementDto,
    resumeFile: Express.Multer.File,
  ) {
    if (!resumeFile) throw new UnprocessableEntityException('Resume PDF is required');

    const row = await this.getOpportunityRow(opportunityId);
    const studentRes = await this.db.query<{
      email: string;
      usn: string;
      full_name: string;
      batch: number;
      department_id: string;
      branch: string;
      cgpa: string | null;
      active_backlogs: number;
      skills: string[];
      cgpa_verification_status: 'not_submitted' | 'pending' | 'verified' | 'rejected' | 'due';
      active_backlogs_verification_status: 'not_submitted' | 'pending' | 'verified' | 'rejected' | 'due';
      cgpa_verification_remark: string;
      active_backlogs_verification_remark: string;
    }>(
      `SELECT u.email, s.usn, s.full_name, s.batch, s.department_id, d.code AS branch,
              s.cgpa, s.active_backlogs, s.skills,
              s.cgpa_verification_status, s.active_backlogs_verification_status,
              s.cgpa_verification_remark, s.active_backlogs_verification_remark
       FROM students s
       JOIN users u ON u.id = s.user_id
       JOIN departments d ON d.id = s.department_id
       WHERE s.user_id = $1`,
      [studentId],
    );
    const student = studentRes.rows[0];
    if (!student) throw new NotFoundException('Student profile not found');

    const duplicate = await this.db.query<{ id: string }>(
      `SELECT id FROM placement_applications
       WHERE opportunity_id = $1 AND student_id = $2`,
      [opportunityId, studentId],
    );
    if (duplicate.rows[0]) {
      throw new ConflictException('You have already applied for this placement opportunity');
    }

    const eligibility = this.evaluateEligibility(row, student);
    if (!eligibility.eligible && !row.allow_exceptions) {
      throw new UnprocessableEntityException({
        message: 'You are not eligible to apply',
        reasons: eligibility.reasons,
      });
    }

    const stored = await this.storage.savePlacementResume(studentId, resumeFile);
    try {
      const res = await this.db.withTransaction(async (client) => {
        const applicationRes = await client.query<{ id: string }>(
          `INSERT INTO placement_applications (
            opportunity_id, student_id, technical_skills, experience_projects,
            resume_file_key, resume_mime_type, resume_size_bytes, additional_info,
            cgpa_snapshot, active_backlogs_snapshot, eligibility_snapshot,
            exception_requested
          ) VALUES ($1,$2,$3::jsonb,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12)
          RETURNING id`,
          [
            opportunityId,
            studentId,
            JSON.stringify(dto.technicalSkills ?? student.skills ?? []),
            dto.experienceProjects?.trim() || '',
            stored.fileKey,
            stored.mimeType,
            stored.sizeBytes,
            dto.additionalInfo?.trim() || '',
            student.cgpa,
            student.active_backlogs,
            JSON.stringify({
              ...eligibility,
              name: student.full_name,
              usn: student.usn,
              email: student.email,
              branch: student.branch,
              batch: student.batch,
            }),
            !eligibility.eligible && row.allow_exceptions,
          ],
        );
        return applicationRes.rows[0];
      });

      await this.notifications.create({
        recipientId: row.responsible_publisher_id,
        type: 'placement_application_received',
        title: `New application: ${row.company_name}`,
        body: `${student.full_name} applied for ${row.job_title}.`,
        referenceId: res.id,
      });
      await this.audit.log({
        actorId: studentId,
        action: 'placement_application_submitted',
        entity: 'placement_applications',
        entityId: res.id,
        metadata: { opportunityId, exceptionRequested: !eligibility.eligible },
      });
      return { id: res.id, message: 'Application submitted successfully' };
    } catch (error) {
      await this.storage.deletePrivateFile(stored.fileKey);
      throw error;
    }
  }

  async listMyApplications(studentId: string) {
    const res = await this.db.query<{
      id: string;
      opportunity_id: string;
      status: string;
      internal_remarks: string;
      submitted_at: string;
      reviewed_at: string | null;
      company_name: string;
      job_title: string;
      application_close_date: string;
    }>(
      `SELECT a.id, a.opportunity_id, a.status, a.submitted_at, a.reviewed_at,
              o.company_name, o.job_title, o.application_close_date
       FROM placement_applications a
       JOIN placement_opportunities o ON o.id = a.opportunity_id
       WHERE a.student_id = $1
       ORDER BY a.submitted_at DESC`,
      [studentId],
    );
    return res.rows.map((r) => ({
      id: r.id,
      opportunityId: r.opportunity_id,
      status: r.status,
      submittedAt: r.submitted_at,
      reviewedAt: r.reviewed_at,
      companyName: r.company_name,
      jobTitle: r.job_title,
      applicationCloseDate: r.application_close_date,
      // Internal remarks are intentionally excluded from student responses.
    }));
  }

  async listManageApplications(
    actor: AuthUser,
    filters: { company?: string; role?: string; branch?: string; batch?: string; status?: string },
  ) {
    this.assertPlacementPublisher(actor);
    const conditions: string[] = [];
    const params: unknown[] = [];
    if (actor.role !== 'admin') {
      params.push(actor.userId);
      conditions.push(
        `(o.publisher_id = $${params.length} OR o.responsible_publisher_id = $${params.length})`,
      );
    }
    if (filters.company) {
      params.push(`%${filters.company}%`);
      conditions.push(`o.company_name ILIKE $${params.length}`);
    }
    if (filters.role) {
      params.push(`%${filters.role}%`);
      conditions.push(`o.job_title ILIKE $${params.length}`);
    }
    if (filters.branch) {
      params.push(filters.branch);
      conditions.push(`d.code ILIKE $${params.length}`);
    }
    if (filters.batch) {
      params.push(Number(filters.batch));
      conditions.push(`s.batch = $${params.length}`);
    }
    if (filters.status) {
      params.push(filters.status);
      conditions.push(`a.status = $${params.length}`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await this.db.query<{
      id: string;
      opportunity_id: string;
      student_id: string;
      status: string;
      submitted_at: string;
      reviewed_at: string | null;
      internal_remarks: string;
      technical_skills: string[];
      experience_projects: string;
      additional_info: string;
      cgpa_snapshot: string | null;
      active_backlogs_snapshot: number | null;
      eligibility_snapshot: Record<string, unknown>;
      exception_requested: boolean;
      company_name: string;
      job_title: string;
      student_name: string;
      usn: string;
      email: string;
      branch: string;
      batch: number;
      cgpa: string | null;
      active_backlogs: number;
      cgpa_verified_at: string | null;
      active_backlogs_verified_at: string | null;
      cgpa_verification_status: 'not_submitted' | 'pending' | 'verified' | 'rejected' | 'due';
      active_backlogs_verification_status: 'not_submitted' | 'pending' | 'verified' | 'rejected' | 'due';
      cgpa_verification_remark: string;
      active_backlogs_verification_remark: string;
    }>(
      `SELECT a.id, a.opportunity_id, a.student_id, a.status, a.submitted_at, a.reviewed_at,
              a.internal_remarks, a.technical_skills, a.experience_projects,
              a.additional_info, a.cgpa_snapshot, a.active_backlogs_snapshot,
              a.eligibility_snapshot, a.exception_requested,
              o.company_name, o.job_title,
              s.full_name AS student_name, s.usn, u.email, d.code AS branch, s.batch,
              s.cgpa, s.active_backlogs, s.cgpa_verified_at, s.active_backlogs_verified_at,
              s.cgpa_verification_status, s.active_backlogs_verification_status,
              s.cgpa_verification_remark, s.active_backlogs_verification_remark
       FROM placement_applications a
       JOIN placement_opportunities o ON o.id = a.opportunity_id
       JOIN students s ON s.user_id = a.student_id
       JOIN users u ON u.id = s.user_id
       JOIN departments d ON d.id = s.department_id
       ${where}
       ORDER BY a.submitted_at DESC`,
      params,
    );
    return res.rows.map((r) => ({
      id: r.id,
      opportunityId: r.opportunity_id,
      studentId: r.student_id,
      status: r.status,
      submittedAt: r.submitted_at,
      reviewedAt: r.reviewed_at,
      internalRemarks: r.internal_remarks,
      technicalSkills: r.technical_skills,
      experienceProjects: r.experience_projects,
      additionalInfo: r.additional_info,
      cgpaSnapshot: r.cgpa_snapshot !== null ? Number(r.cgpa_snapshot) : null,
      activeBacklogsSnapshot: r.active_backlogs_snapshot,
      eligibilitySnapshot: r.eligibility_snapshot,
      exceptionRequested: r.exception_requested,
      companyName: r.company_name,
      jobTitle: r.job_title,
      studentName: r.student_name,
      usn: r.usn,
      email: r.email,
      branch: r.branch,
      batch: r.batch,
      cgpa: r.cgpa !== null ? Number(r.cgpa) : null,
      activeBacklogs: r.active_backlogs,
      cgpaVerifiedAt: r.cgpa_verified_at,
      activeBacklogsVerifiedAt: r.active_backlogs_verified_at,
      cgpaVerificationStatus: r.cgpa_verification_status,
      activeBacklogsVerificationStatus: r.active_backlogs_verification_status,
      cgpaVerificationRemark: r.cgpa_verification_remark,
      activeBacklogsVerificationRemark: r.active_backlogs_verification_remark,
    }));
  }

  private async getManagedApplication(actor: AuthUser, applicationId: string) {
    const res = await this.db.query<{
      id: string;
      opportunity_id: string;
      student_id: string;
      status: string;
      resume_file_key: string;
      resume_mime_type: string;
      resume_size_bytes: number;
      publisher_id: string;
      responsible_publisher_id: string;
    }>(
      `SELECT a.id, a.opportunity_id, a.student_id, a.status,
              a.resume_file_key, a.resume_mime_type, a.resume_size_bytes,
              o.publisher_id, o.responsible_publisher_id
       FROM placement_applications a
       JOIN placement_opportunities o ON o.id = a.opportunity_id
       WHERE a.id = $1`,
      [applicationId],
    );
    const row = res.rows[0];
    if (!row) throw new NotFoundException('Placement application not found');
    this.assertPlacementPublisher(actor);
    if (
      actor.role !== 'admin' &&
      row.publisher_id !== actor.userId &&
      row.responsible_publisher_id !== actor.userId
    ) {
      throw new ForbiddenException('You cannot manage this placement application');
    }
    return row;
  }

  async updateApplicationStatus(
    actor: AuthUser,
    applicationId: string,
    dto: UpdatePlacementApplicationStatusDto,
  ) {
    const application = await this.getManagedApplication(actor, applicationId);
    await this.db.query(
      `UPDATE placement_applications
       SET status = $1,
           internal_remarks = COALESCE($2, internal_remarks),
           reviewed_by = $3,
           reviewed_at = NOW()
       WHERE id = $4`,
      [dto.status, dto.internalRemarks?.trim() ?? null, actor.userId, applicationId],
    );

    const opportunityRes = await this.db.query<{ company_name: string; job_title: string }>(
      `SELECT company_name, job_title
       FROM placement_opportunities WHERE id = $1`,
      [application.opportunity_id],
    );
    const opportunity = opportunityRes.rows[0];
    await this.notifications.create({
      recipientId: application.student_id,
      type: 'placement_status_changed',
      title: `Application status updated: ${opportunity?.company_name ?? 'Placement'}`,
      body: `Your application for ${opportunity?.job_title ?? 'the opportunity'} is now ${dto.status.replace('_', ' ')}.`,
      referenceId: applicationId,
      inactivityPeriodKey: `placement_status:${applicationId}:${dto.status}`,
    });
    await this.audit.log({
      actorId: actor.userId,
      action: 'placement_application_status_changed',
      entity: 'placement_applications',
      entityId: applicationId,
      metadata: { status: dto.status },
    });
    return { message: 'Application status updated' };
  }

  async verifyStudentProfile(
    actor: AuthUser,
    studentId: string,
    dto: VerifyStudentPlacementProfileDto,
  ) {
    if (actor.role !== 'admin') {
      throw new ForbiddenException('Only an Admin or the assigned Proctor can override verification');
    }
    const studentRes = await this.db.query<{ user_id: string }>(
      `SELECT user_id FROM students WHERE user_id = $1`,
      [studentId],
    );
    if (!studentRes.rows[0]) throw new NotFoundException('Student profile not found');

    const cgpaStatus = dto.cgpaStatus ?? null;
    const backlogStatus = dto.activeBacklogsStatus ?? null;
    await this.db.query(
      `UPDATE students SET
        cgpa_verification_status = COALESCE($1, cgpa_verification_status),
        active_backlogs_verification_status = COALESCE($2, active_backlogs_verification_status),
        cgpa_verification_remark = CASE WHEN $1 = 'rejected' THEN COALESCE($3, '') ELSE '' END,
        active_backlogs_verification_remark = CASE WHEN $2 = 'rejected' THEN COALESCE($4, '') ELSE '' END,
        cgpa_verified_at = CASE WHEN $1 = 'verified' THEN NOW() ELSE NULL END,
        cgpa_verified_by = CASE WHEN $1 = 'verified' THEN $5 ELSE NULL END,
        active_backlogs_verified_at = CASE WHEN $2 = 'verified' THEN NOW() ELSE NULL END,
        active_backlogs_verified_by = CASE WHEN $2 = 'verified' THEN $5 ELSE NULL END,
        cgpa_reviewed_at = CASE WHEN $1 IS NULL THEN cgpa_reviewed_at ELSE NOW() END,
        active_backlogs_reviewed_at = CASE WHEN $2 IS NULL THEN active_backlogs_reviewed_at ELSE NOW() END,
        cgpa_reviewed_by = CASE WHEN $1 IS NULL THEN cgpa_reviewed_by ELSE $5 END,
        active_backlogs_reviewed_by = CASE WHEN $2 IS NULL THEN active_backlogs_reviewed_by ELSE $5 END,
        updated_at = NOW()
       WHERE user_id = $6`,
      [
        cgpaStatus,
        backlogStatus,
        dto.cgpaRemark?.trim() ?? '',
        dto.activeBacklogsRemark?.trim() ?? '',
        actor.userId,
        studentId,
      ],
    );
    await this.audit.log({
      actorId: actor.userId,
      action: 'placement_student_profile_verified',
      entity: 'students',
      entityId: studentId,
      metadata: {
        cgpaStatus,
        activeBacklogsStatus: backlogStatus,
      },
    });
    if (cgpaStatus === 'verified') {
      await this.notifications.create({
        recipientId: studentId,
        type: 'placement_status_changed',
        title: 'CGPA verification approved',
        body: 'Your submitted CGPA has been verified.',
        referenceId: studentId,
      });
    } else if (cgpaStatus === 'rejected') {
      await this.notifications.create({
        recipientId: studentId,
        type: 'placement_status_changed',
        title: 'CGPA needs correction',
        body: dto.cgpaRemark?.trim() || 'Please review and resubmit your CGPA.',
        referenceId: studentId,
      });
    }
    if (backlogStatus === 'verified') {
      await this.notifications.create({
        recipientId: studentId,
        type: 'placement_status_changed',
        title: 'Active backlog verification approved',
        body: 'Your submitted active backlog count has been verified.',
        referenceId: studentId,
      });
    } else if (backlogStatus === 'rejected') {
      await this.notifications.create({
        recipientId: studentId,
        type: 'placement_status_changed',
        title: 'Active backlog count needs correction',
        body: dto.activeBacklogsRemark?.trim() || 'Please review and resubmit your active backlog count.',
        referenceId: studentId,
      });
    }
    return { message: 'Student placement profile review updated' };
  }

  async getMyProfileSubmission(studentId: string) {
    const res = await this.db.query<{
      cgpa: string | null;
      active_backlogs: number;
      cgpa_verification_status: 'not_submitted' | 'pending' | 'verified' | 'rejected' | 'due';
      active_backlogs_verification_status: 'not_submitted' | 'pending' | 'verified' | 'rejected' | 'due';
      cgpa_submitted_at: string | null;
      active_backlogs_submitted_at: string | null;
      cgpa_reviewed_at: string | null;
      active_backlogs_reviewed_at: string | null;
      cgpa_verification_remark: string;
      active_backlogs_verification_remark: string;
    }>(
      `SELECT cgpa, active_backlogs,
              cgpa_verification_status, active_backlogs_verification_status,
              cgpa_submitted_at, active_backlogs_submitted_at,
              cgpa_reviewed_at, active_backlogs_reviewed_at,
              cgpa_verification_remark, active_backlogs_verification_remark
       FROM students WHERE user_id = $1`,
      [studentId],
    );
    const row = res.rows[0];
    if (!row) throw new NotFoundException('Student profile not found');
    return {
      cgpa: row.cgpa !== null ? Number(row.cgpa) : null,
      activeBacklogs: row.active_backlogs,
      cgpaStatus: row.cgpa_verification_status,
      activeBacklogsStatus: row.active_backlogs_verification_status,
      cgpaSubmittedAt: row.cgpa_submitted_at,
      activeBacklogsSubmittedAt: row.active_backlogs_submitted_at,
      cgpaReviewedAt: row.cgpa_reviewed_at,
      activeBacklogsReviewedAt: row.active_backlogs_reviewed_at,
      cgpaRemark: row.cgpa_verification_remark,
      activeBacklogsRemark: row.active_backlogs_verification_remark,
    };
  }

  async ensurePendingAcademicVerificationRequests(): Promise<number> {
    const res = await this.db.query<{
      id: string;
      student_id: string;
      proctor_id: string;
      student_name: string;
    }>(
      `WITH inserted AS (
        INSERT INTO academic_verification_requests (
          student_id, proctor_id, cgpa, active_backlogs, status, submitted_at
        )
        SELECT s.user_id, s.proctor_id, s.cgpa, s.active_backlogs, 'pending', NOW()
        FROM students s
        WHERE s.proctor_id IS NOT NULL
          AND s.cgpa IS NOT NULL
          AND (
            s.cgpa_verification_status = 'pending'
            OR s.active_backlogs_verification_status = 'pending'
          )
          AND NOT EXISTS (
            SELECT 1 FROM academic_verification_requests r
            WHERE r.student_id = s.user_id AND r.status = 'pending'
          )
        RETURNING id, student_id, proctor_id
      )
      SELECT i.id, i.student_id, i.proctor_id, s.full_name AS student_name
      FROM inserted i
      JOIN students s ON s.user_id = i.student_id`,
    );
    for (const row of res.rows) {
      await this.notifications.create({
        recipientId: row.proctor_id,
        type: 'placement_status_changed',
        title: 'Academic verification request',
        body: `${row.student_name} submitted CGPA and active backlog details for verification.`,
        referenceId: row.id,
      });
    }
    return res.rows.length;
  }

  async submitMyProfile(studentId: string, dto: SubmitStudentPlacementProfileDto) {
    await this.ensurePendingAcademicVerificationRequests();
    const studentRes = await this.db.query<{
      proctor_id: string | null;
      full_name: string;
      cgpa_verification_status: string;
      active_backlogs_verification_status: string;
    }>(
      `SELECT proctor_id, full_name, cgpa_verification_status,
              active_backlogs_verification_status
       FROM students WHERE user_id = $1`,
      [studentId],
    );
    const student = studentRes.rows[0];
    if (!student) throw new NotFoundException('Student profile not found');
    if (
      student.cgpa_verification_status === 'pending' ||
      student.active_backlogs_verification_status === 'pending'
    ) {
      throw new ForbiddenException('Academic details are already pending Proctor verification');
    }
    if (
      student.cgpa_verification_status === 'verified' &&
      student.active_backlogs_verification_status === 'verified'
    ) {
      const now = new Date();
      const datesRes = await this.db.query<{ latest_verification: string | null }>(
        `SELECT MAX(valid_until) AS latest_verification
         FROM academic_verification_history
         WHERE student_id = $1 AND action = 'approved'`,
        [studentId],
      );
      const validUntil = datesRes.rows[0]?.latest_verification
        ? new Date(datesRes.rows[0].latest_verification)
        : null;
      if (validUntil && validUntil.getTime() > now.getTime()) {
        throw new ForbiddenException(
          'Verified academic values are locked until re-verification becomes due',
        );
      }
    }
    if (!student.proctor_id) {
      throw new UnprocessableEntityException(
        'No Proctor is assigned. Contact the college administrator before submitting academic details.',
      );
    }

    const requestRes = await this.db.withTransaction(async (client) => {
      await client.query(
        `SELECT user_id FROM students WHERE user_id = $1 FOR UPDATE`,
        [studentId],
      );
      const duplicateRes = await client.query<{ id: string }>(
        `SELECT id FROM academic_verification_requests
         WHERE student_id = $1 AND status = 'pending'
         LIMIT 1`,
        [studentId],
      );
      if (duplicateRes.rows[0]) {
        throw new ConflictException(
          'Academic details are already pending verification by your assigned Proctor',
        );
      }
      await client.query(
        `UPDATE students SET
          cgpa = $1,
          active_backlogs = $2,
          cgpa_verification_status = 'pending',
          active_backlogs_verification_status = 'pending',
          cgpa_submitted_at = NOW(),
          active_backlogs_submitted_at = NOW(),
          cgpa_reviewed_at = NULL,
          active_backlogs_reviewed_at = NULL,
          cgpa_reviewed_by = NULL,
          active_backlogs_reviewed_by = NULL,
          cgpa_verified_at = NULL,
          cgpa_verified_by = NULL,
          active_backlogs_verified_at = NULL,
          active_backlogs_verified_by = NULL,
          cgpa_verification_remark = '',
          active_backlogs_verification_remark = '',
          updated_at = NOW()
         WHERE user_id = $3`,
        [dto.cgpa, dto.activeBacklogs, studentId],
      );
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO academic_verification_requests (
          student_id, proctor_id, cgpa, active_backlogs, status, submitted_at
        ) VALUES ($1,$2,$3,$4,'pending',NOW())
        RETURNING id`,
        [studentId, student.proctor_id, dto.cgpa, dto.activeBacklogs],
      );
      return inserted.rows[0];
    });
    await this.notifications.create({
      recipientId: student.proctor_id,
      type: 'placement_status_changed',
      title: 'Academic verification request',
      body: `${student.full_name} submitted CGPA and active backlog details for verification.`,
      referenceId: requestRes.id,
    });
    await this.audit.log({
      actorId: studentId,
      action: 'placement_profile_verification_submitted',
      entity: 'students',
      entityId: studentId,
      metadata: { cgpa: dto.cgpa, activeBacklogs: dto.activeBacklogs },
    });
    return {
      message:
        "Academic details submitted successfully. Waiting for your assigned Proctor's verification.",
    };
  }

  async listAcademicVerifications(actor: AuthUser) {
    if (actor.role !== 'admin' && actor.role !== 'faculty') {
      throw new ForbiddenException('Only Proctors and Admins can review academic verification');
    }
    await this.ensurePendingAcademicVerificationRequests();
    const where =
      actor.role === 'admin'
        ? ''
        : `WHERE r.status = 'pending'
           AND r.proctor_id = $1
           AND s.proctor_id = $1`;
    const params = actor.role === 'admin' ? [] : [actor.userId];
    const res = await this.db.query<{
      id: string;
      student_id: string;
      proctor_id: string | null;
      cgpa: string;
      active_backlogs: number;
      status: string;
      rejection_reason: string;
      submitted_at: string;
      reviewed_at: string | null;
      student_name: string;
      usn: string;
      branch: string;
      batch: number;
      cgpa_status: string;
      backlog_status: string;
    }>(
      `SELECT r.id, r.student_id, r.proctor_id, r.cgpa, r.active_backlogs,
              r.status, r.rejection_reason, r.submitted_at, r.reviewed_at,
              s.full_name AS student_name, s.usn, d.code AS branch, s.batch,
              s.cgpa_verification_status AS cgpa_status,
              s.active_backlogs_verification_status AS backlog_status
       FROM academic_verification_requests r
       JOIN students s ON s.user_id = r.student_id
       JOIN departments d ON d.id = s.department_id
       ${where}
       ORDER BY
         CASE r.status WHEN 'pending' THEN 0 WHEN 'due' THEN 1 ELSE 2 END,
         r.submitted_at DESC`,
      params,
    );
    return res.rows.map((r) => ({
      id: r.id,
      studentId: r.student_id,
      proctorId: r.proctor_id,
      studentName: r.student_name,
      usn: r.usn,
      branch: r.branch,
      batch: r.batch,
      cgpa: Number(r.cgpa),
      activeBacklogs: r.active_backlogs,
      status: r.status,
      rejectionReason: r.rejection_reason,
      submittedAt: r.submitted_at,
      reviewedAt: r.reviewed_at,
      cgpaStatus: r.cgpa_status,
      backlogStatus: r.backlog_status,
    }));
  }

  async reviewAcademicVerification(
    actor: AuthUser,
    requestId: string,
    dto: ReviewAcademicVerificationDto,
  ) {
    const res = await this.db.query<{
      id: string;
      student_id: string;
      proctor_id: string | null;
      cgpa: string;
      active_backlogs: number;
      status: string;
    }>(
      `SELECT id, student_id, proctor_id, cgpa, active_backlogs, status
       FROM academic_verification_requests WHERE id = $1`,
      [requestId],
    );
    const request = res.rows[0];
    if (!request) throw new NotFoundException('Academic verification request not found');
    if (request.status !== 'pending') {
      throw new UnprocessableEntityException('This academic verification request was already reviewed');
    }
    if (actor.role === 'faculty') {
      const assignedRes = await this.db.query<{ user_id: string }>(
        `SELECT user_id FROM students
         WHERE user_id = $1 AND proctor_id = $2`,
        [request.student_id, actor.userId],
      );
      if (!assignedRes.rows[0]) {
        throw new ForbiddenException(
          'Only the assigned Proctor can approve or reject this student',
        );
      }
    } else if (actor.role !== 'admin') {
      throw new ForbiddenException('Academic verification review is restricted');
    }

    if (dto.decision === 'rejected' && !dto.rejectionReason?.trim()) {
      throw new UnprocessableEntityException('A rejection reason is required');
    }

    await this.db.withTransaction(async (client) => {
      const now = new Date();
      const validUntil = new Date(now);
      validUntil.setMonth(validUntil.getMonth() + 6);

      await client.query(
        `UPDATE academic_verification_requests SET
          status = $1,
          rejection_reason = $2,
          reviewed_at = NOW(),
          reviewed_by = $3,
          due_at = CASE WHEN $1 = 'verified' THEN $4::timestamptz ELSE NULL END,
          updated_at = NOW()
         WHERE id = $5`,
        [
          dto.decision === 'approved' ? 'verified' : 'rejected',
          dto.rejectionReason?.trim() ?? '',
          actor.userId,
          dto.decision === 'approved' ? validUntil.toISOString() : null,
          requestId,
        ],
      );

      if (dto.decision === 'approved') {
        await client.query(
          `UPDATE students SET
            cgpa = $1,
            active_backlogs = $2,
            cgpa_verification_status = 'verified',
            active_backlogs_verification_status = 'verified',
            cgpa_verified_at = NOW(),
            cgpa_verified_by = $3,
            active_backlogs_verified_at = NOW(),
            active_backlogs_verified_by = $3,
            cgpa_reviewed_at = NOW(),
            active_backlogs_reviewed_at = NOW(),
            cgpa_reviewed_by = $3,
            active_backlogs_reviewed_by = $3,
            cgpa_verification_remark = '',
            active_backlogs_verification_remark = '',
            updated_at = NOW()
           WHERE user_id = $4`,
          [Number(request.cgpa), request.active_backlogs, actor.userId, request.student_id],
        );
        await client.query(
          `INSERT INTO academic_verification_history (
            student_id, request_id, cgpa, active_backlogs, verifier_id,
            action, rejection_reason, verified_at, valid_until
          ) VALUES ($1,$2,$3,$4,$5,'approved','',NOW(),$6::timestamptz)`,
          [
            request.student_id,
            requestId,
            Number(request.cgpa),
            request.active_backlogs,
            actor.userId,
            validUntil.toISOString(),
          ],
        );
      } else {
        await client.query(
          `UPDATE students SET
            cgpa_verification_status = 'rejected',
            active_backlogs_verification_status = 'rejected',
            cgpa_verification_remark = $1,
            active_backlogs_verification_remark = $1,
            cgpa_reviewed_at = NOW(),
            active_backlogs_reviewed_at = NOW(),
            cgpa_reviewed_by = $2,
            active_backlogs_reviewed_by = $2,
            updated_at = NOW()
           WHERE user_id = $3`,
          [dto.rejectionReason!.trim(), actor.userId, request.student_id],
        );
        await client.query(
          `INSERT INTO academic_verification_history (
            student_id, request_id, cgpa, active_backlogs, verifier_id,
            action, rejection_reason, verified_at
          ) VALUES ($1,$2,$3,$4,$5,'rejected',$6,NOW())`,
          [
            request.student_id,
            requestId,
            Number(request.cgpa),
            request.active_backlogs,
            actor.userId,
            dto.rejectionReason!.trim(),
          ],
        );
      }
    });

    await this.notifications.create({
      recipientId: request.student_id,
      type: 'placement_status_changed',
      title:
        dto.decision === 'approved'
          ? 'Academic verification approved'
          : 'Academic verification needs correction',
      body:
        dto.decision === 'approved'
          ? 'Your CGPA and active backlog values are now verified for six months.'
          : dto.rejectionReason?.trim() || 'Please correct and resubmit your academic details.',
      referenceId: requestId,
    });
    await this.audit.log({
      actorId: actor.userId,
      action:
        dto.decision === 'approved'
          ? 'academic_verification_approved'
          : 'academic_verification_rejected',
      entity: 'academic_verification_requests',
      entityId: requestId,
      metadata: {
        studentId: request.student_id,
        cgpa: Number(request.cgpa),
        activeBacklogs: request.active_backlogs,
        rejectionReason: dto.rejectionReason?.trim() ?? '',
        adminOverride: actor.role === 'admin',
      },
    });
    return {
      message:
        dto.decision === 'approved'
          ? 'Academic verification approved'
          : 'Academic verification rejected',
    };
  }

  async expireAcademicVerifications(now = new Date()) {
    const res = await this.db.query<{
      student_id: string;
      proctor_id: string | null;
      cgpa: string;
      active_backlogs: number;
      request_id: string | null;
      verifier_id: string;
    }>(
      `SELECT s.user_id AS student_id, s.proctor_id,
              s.cgpa, s.active_backlogs,
              h.request_id, h.verifier_id
       FROM students s
       JOIN LATERAL (
         SELECT request_id, verifier_id, valid_until
         FROM academic_verification_history
         WHERE student_id = s.user_id AND action = 'approved'
         ORDER BY verified_at DESC
         LIMIT 1
       ) h ON TRUE
       WHERE h.valid_until IS NOT NULL
         AND h.valid_until <= $1::timestamptz
         AND s.cgpa_verification_status = 'verified'
         AND s.active_backlogs_verification_status = 'verified'`,
      [now.toISOString()],
    );

    let marked = 0;
    for (const row of res.rows) {
      await this.db.withTransaction(async (client) => {
        await client.query(
          `UPDATE students SET
            cgpa_verification_status = 'due',
            active_backlogs_verification_status = 'due',
            cgpa_verification_remark = 'Six-month verification period has expired',
            active_backlogs_verification_remark = 'Six-month verification period has expired',
            updated_at = NOW()
           WHERE user_id = $1`,
          [row.student_id],
        );
        await client.query(
          `INSERT INTO academic_verification_history (
            student_id, request_id, cgpa, active_backlogs, verifier_id,
            action, rejection_reason, verified_at
          )
          SELECT $1,$2,$3,$4,$5,
                 'expired','Six-month verification period has expired',NOW()
          WHERE NOT EXISTS (
            SELECT 1 FROM academic_verification_history
            WHERE student_id = $1 AND action = 'expired' AND request_id = $2
          )`,
          [
            row.student_id,
            row.request_id,
            Number(row.cgpa),
            row.active_backlogs,
            row.verifier_id,
          ],
        );
      });
      await this.notifications.create({
        recipientId: row.student_id,
        type: 'placement_status_changed',
        title: 'Academic verification due',
        body: 'Your CGPA and backlog verification has expired. Submit updated values for your Proctor.',
        referenceId: row.request_id,
      });
      if (row.proctor_id) {
        await this.notifications.create({
          recipientId: row.proctor_id,
          type: 'proctor_alert',
          title: 'Assigned student verification due',
          body: 'One of your assigned students has academic details due for re-verification.',
          referenceId: row.student_id,
        });
      }
      marked += 1;
    }
    return marked;
  }

  async getAcademicVerificationHistory(studentId: string) {
    const res = await this.db.query<{
      id: string;
      cgpa: string;
      active_backlogs: number;
      verifier_id: string;
      action: string;
      rejection_reason: string;
      verified_at: string;
      valid_until: string | null;
    }>(
      `SELECT id, cgpa, active_backlogs, verifier_id, action,
              rejection_reason, verified_at, valid_until
       FROM academic_verification_history
       WHERE student_id = $1
       ORDER BY verified_at DESC`,
      [studentId],
    );
    return res.rows;
  }

  async getApplicationResume(actor: AuthUser, applicationId: string) {
    const res = await this.db.query<{
      student_id: string;
      resume_file_key: string;
      resume_mime_type: string;
      student_name: string;
      usn: string;
    }>(
      `SELECT a.student_id, a.resume_file_key, a.resume_mime_type,
              s.full_name AS student_name, s.usn
       FROM placement_applications a
       JOIN students s ON s.user_id = a.student_id
       WHERE a.id = $1`,
      [applicationId],
    );
    const row = res.rows[0];
    if (!row) throw new NotFoundException('Placement application not found');

    if (actor.role === 'student') {
      if (row.student_id !== actor.userId) {
        throw new ForbiddenException('You can download only your own resume');
      }
    } else {
      await this.getManagedApplication(actor, applicationId);
    }

    const buffer = await this.storage.readPrivateFile(row.resume_file_key);
    return {
      buffer,
      mime: row.resume_mime_type,
      filename: `${row.usn || 'student'}-placement-resume.pdf`,
    };
  }

  async exportApplications(actor: AuthUser, filters: {
    company?: string;
    role?: string;
    branch?: string;
    batch?: string;
    status?: string;
  }) {
    const applications = await this.listManageApplications(actor, filters);
    const exportRows = applications.map((application) => ({
      companyName: application.companyName,
      jobTitle: application.jobTitle,
      studentName: application.studentName,
      usn: application.usn,
      email: application.email,
      branch: application.branch,
      batch: application.batch,
      cgpa: application.cgpa,
      activeBacklogs: application.activeBacklogs,
      status: application.status,
      submittedAt: application.submittedAt,
      exceptionRequested: application.exceptionRequested ? 'Yes' : 'No',
      internalRemarks: application.internalRemarks,
    }));
    const buffer = await this.exports.buildExcelBuffer(
      'Placement Applications',
      [
        { header: 'Company', key: 'companyName', width: 24 },
        { header: 'Role', key: 'jobTitle', width: 24 },
        { header: 'Student', key: 'studentName', width: 24 },
        { header: 'USN', key: 'usn', width: 16 },
        { header: 'Email', key: 'email', width: 28 },
        { header: 'Branch', key: 'branch', width: 16 },
        { header: 'Batch', key: 'batch', width: 12 },
        { header: 'CGPA', key: 'cgpa', width: 12 },
        { header: 'Active Backlogs', key: 'activeBacklogs', width: 16 },
        { header: 'Status', key: 'status', width: 16 },
        { header: 'Submitted At', key: 'submittedAt', width: 22 },
        { header: 'Exception Requested', key: 'exceptionRequested', width: 20 },
        { header: 'Internal Remarks', key: 'internalRemarks', width: 40 },
      ],
      exportRows,
    );
    await this.audit.log({
      actorId: actor.userId,
      action: 'placement_applications_exported',
      entity: 'placement_applications',
      metadata: { count: applications.length, filters },
    });
    return {
      buffer,
      filename: `placement-applications-${new Date().toISOString().slice(0, 10)}.xlsx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    };
  }
}

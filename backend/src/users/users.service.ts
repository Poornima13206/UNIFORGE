import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { AuditService } from '../audit/audit.service';
import { UserRole, UserStatus } from '../auth/auth.types';
import { DatabaseService } from '../database/database.service';
import { CreateUserDto, UpdateUserDto } from './dto/users.dto';

export interface AdminUserListItem {
  id: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  lastLogin: string | null;
  fullName: string | null;
  usn: string | null;
  departmentCode: string | null;
  year: number | null;
  currentSemester: number | null;
  section: string | null;
  batch: number | null;
  proctorId: string | null;
  proctorName: string | null;
  designation: string | null;
  hodFlag: boolean;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly db: DatabaseService,
    private readonly auditService: AuditService,
  ) {}

  async listDepartments() {
    const res = await this.db.query<{ id: string; name: string; code: string }>(
      `SELECT id, name, code FROM departments ORDER BY code ASC`,
    );
    return res.rows;
  }

  async listFaculty() {
    const res = await this.db.query<{
      user_id: string;
      full_name: string;
      designation: string;
      hod_flag: boolean;
      department_code: string;
      status: UserStatus;
    }>(
      `SELECT f.user_id, f.full_name, f.designation, f.hod_flag, d.code AS department_code, u.status
       FROM faculty f
       JOIN users u ON u.id = f.user_id
       JOIN departments d ON d.id = f.department_id
       WHERE u.status = 'active'
       ORDER BY f.full_name ASC`,
    );
    return res.rows.map((r) => ({
      userId: r.user_id,
      fullName: r.full_name,
      designation: r.designation,
      hodFlag: r.hod_flag,
      departmentCode: r.department_code,
    }));
  }

  async listUsers(filters: {
    search?: string;
    role?: string;
    status?: string;
  }): Promise<AdminUserListItem[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filters.role) {
      params.push(filters.role);
      conditions.push(`u.role = $${params.length}`);
    }
    if (filters.status) {
      params.push(filters.status);
      conditions.push(`u.status = $${params.length}`);
    }
    if (filters.search && filters.search.trim().length > 0) {
      params.push(`%${filters.search.trim()}%`);
      const p = `$${params.length}`;
      conditions.push(
        `(u.email ILIKE ${p} OR s.full_name ILIKE ${p} OR s.usn ILIKE ${p} OR f.full_name ILIKE ${p})`,
      );
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const res = await this.db.query<{
      id: string;
      email: string;
      role: UserRole;
      status: UserStatus;
      last_login: string | null;
      student_name: string | null;
      usn: string | null;
      year: number | null;
      current_semester: number | null;
      section: string | null;
      batch: number | null;
      proctor_id: string | null;
      proctor_name: string | null;
      faculty_name: string | null;
      designation: string | null;
      hod_flag: boolean | null;
      dept_code: string | null;
    }>(
      `SELECT u.id, u.email, u.role, u.status, u.last_login,
              s.full_name AS student_name, s.usn, s.year, s.current_semester, s.section, s.batch,
              s.proctor_id, pf.full_name AS proctor_name,
              f.full_name AS faculty_name, f.designation, f.hod_flag,
              COALESCE(sd.code, fd.code) AS dept_code
       FROM users u
       LEFT JOIN students s ON s.user_id = u.id
       LEFT JOIN departments sd ON sd.id = s.department_id
       LEFT JOIN faculty pf ON pf.user_id = s.proctor_id
       LEFT JOIN faculty f ON f.user_id = u.id
       LEFT JOIN departments fd ON fd.id = f.department_id
       ${where}
       ORDER BY u.created_at DESC`,
      params,
    );

    return res.rows.map((r) => ({
      id: r.id,
      email: r.email,
      role: r.role,
      status: r.status,
      lastLogin: r.last_login,
      fullName: r.student_name ?? r.faculty_name ?? (r.role === 'admin' ? 'Administrator' : null),
      usn: r.usn,
      departmentCode: r.dept_code,
      year: r.year,
      currentSemester: r.current_semester,
      section: r.section,
      batch: r.batch,
      proctorId: r.proctor_id,
      proctorName: r.proctor_name,
      designation: r.designation,
      hodFlag: Boolean(r.hod_flag),
    }));
  }

  async createUser(dto: CreateUserDto, actorId: string): Promise<{ id: string }> {
    const email = dto.email.trim().toLowerCase();
    const passwordHash = await bcrypt.hash(dto.password, 10);

    const existing = await this.db.query(`SELECT id FROM users WHERE LOWER(email) = $1`, [email]);
    if (existing.rows.length > 0) {
      throw new ConflictException(`Email ${email} already exists`);
    }

    const userId = await this.db.withTransaction(async (client) => {
      const userRes = await client.query<{ id: string }>(
        `INSERT INTO users (email, password_hash, role, status)
         VALUES ($1, $2, $3, 'active')
         RETURNING id`,
        [email, passwordHash, dto.role],
      );
      const id = userRes.rows[0].id;

      if (dto.role === 'student') {
        if (
          !dto.fullName ||
          !dto.usn ||
          !dto.departmentCode ||
          !dto.year ||
          !dto.section ||
          !dto.batch
        ) {
          throw new UnprocessableEntityException(
            'Student requires fullName, usn, departmentCode, year, section, and batch',
          );
        }

        const deptRes = await client.query<{ id: string }>(
          `SELECT id FROM departments WHERE UPPER(code) = UPPER($1)`,
          [dto.departmentCode],
        );
        if (!deptRes.rows[0]) {
          throw new UnprocessableEntityException(`Unknown department code: ${dto.departmentCode}`);
        }

        if (dto.proctorId) {
          const facCheck = await client.query(`SELECT user_id FROM faculty WHERE user_id = $1`, [
            dto.proctorId,
          ]);
          if (facCheck.rows.length === 0) {
            throw new UnprocessableEntityException('Proctor must be a faculty member');
          }
        }

        const semester = dto.currentSemester ?? dto.year * 2 - 1;
        await client.query(
          `INSERT INTO students (
             user_id, usn, full_name, department_id, year, current_semester, section, batch, proctor_id
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            id,
            dto.usn.trim().toUpperCase(),
            dto.fullName.trim(),
            deptRes.rows[0].id,
            dto.year,
            semester,
            dto.section.trim().toUpperCase(),
            dto.batch,
            dto.proctorId ?? null,
          ],
        );

        await client.query(
          `INSERT INTO streaks (student_id, current_streak, longest_streak, freezes_left)
           VALUES ($1, 0, 0, 2)`,
          [id],
        );
      } else if (dto.role === 'faculty') {
        if (!dto.fullName || !dto.departmentCode || !dto.designation) {
          throw new UnprocessableEntityException(
            'Faculty requires fullName, departmentCode, and designation',
          );
        }

        const deptRes = await client.query<{ id: string }>(
          `SELECT id FROM departments WHERE UPPER(code) = UPPER($1)`,
          [dto.departmentCode],
        );
        if (!deptRes.rows[0]) {
          throw new UnprocessableEntityException(`Unknown department code: ${dto.departmentCode}`);
        }

        await client.query(
          `INSERT INTO faculty (user_id, full_name, department_id, designation, hod_flag)
           VALUES ($1, $2, $3, $4, $5)`,
          [
            id,
            dto.fullName.trim(),
            deptRes.rows[0].id,
            dto.designation.trim(),
            Boolean(dto.hodFlag),
          ],
        );
      }

      return id;
    });

    await this.auditService.log({
      actorId,
      action: 'create_user',
      entity: 'users',
      entityId: userId,
      metadata: { email, role: dto.role },
    });

    return { id: userId };
  }

  async updateUser(userId: string, dto: UpdateUserDto, actorId: string): Promise<void> {
    const userRes = await this.db.query<{ id: string; role: UserRole }>(
      `SELECT id, role FROM users WHERE id = $1`,
      [userId],
    );
    const user = userRes.rows[0];
    if (!user) {
      throw new NotFoundException('User not found');
    }

    let departmentId: string | undefined;
    if (dto.departmentCode) {
      const deptRes = await this.db.query<{ id: string }>(
        `SELECT id FROM departments WHERE UPPER(code) = UPPER($1)`,
        [dto.departmentCode],
      );
      if (!deptRes.rows[0]) {
        throw new UnprocessableEntityException(`Unknown department code: ${dto.departmentCode}`);
      }
      departmentId = deptRes.rows[0].id;
    }

    if (user.role === 'student') {
      await this.db.query(
        `UPDATE students
         SET full_name = COALESCE($1, full_name),
             department_id = COALESCE($2, department_id),
             year = COALESCE($3, year),
             current_semester = COALESCE($4, current_semester),
             section = COALESCE($5, section),
             batch = COALESCE($6, batch),
             updated_at = NOW()
         WHERE user_id = $7`,
        [
          dto.fullName?.trim() ?? null,
          departmentId ?? null,
          dto.year ?? null,
          dto.currentSemester ?? null,
          dto.section?.trim().toUpperCase() ?? null,
          dto.batch ?? null,
          userId,
        ],
      );
    } else if (user.role === 'faculty') {
      await this.db.query(
        `UPDATE faculty
         SET full_name = COALESCE($1, full_name),
             department_id = COALESCE($2, department_id),
             designation = COALESCE($3, designation),
             hod_flag = COALESCE($4, hod_flag),
             updated_at = NOW()
         WHERE user_id = $5`,
        [
          dto.fullName?.trim() ?? null,
          departmentId ?? null,
          dto.designation?.trim() ?? null,
          dto.hodFlag !== undefined ? dto.hodFlag : null,
          userId,
        ],
      );
    }

    await this.auditService.log({
      actorId,
      action: 'update_user',
      entity: 'users',
      entityId: userId,
      metadata: { ...dto },
    });
  }

  async setUserStatus(userId: string, status: UserStatus, actorId: string): Promise<void> {
    if (userId === actorId && status === 'blocked') {
      throw new UnprocessableEntityException('Admin cannot block their own active account');
    }

    const res = await this.db.query(
      `UPDATE users SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING id`,
      [status, userId],
    );
    if (res.rows.length === 0) {
      throw new NotFoundException('User not found');
    }

    await this.auditService.log({
      actorId,
      action: status === 'blocked' ? 'block_user' : 'unblock_user',
      entity: 'users',
      entityId: userId,
      metadata: { status },
    });
  }

  async setUserPermissions(userId: string, permissions: string[], actorId: string): Promise<void> {
    const res = await this.db.query(
      `UPDATE users SET permissions = $1::jsonb, updated_at = NOW() WHERE id = $2 RETURNING id`,
      [JSON.stringify(Array.from(new Set(permissions))), userId],
    );
    if (res.rows.length === 0) {
      throw new NotFoundException('User not found');
    }

    await this.auditService.log({
      actorId,
      action: 'update_permissions',
      entity: 'users',
      entityId: userId,
      metadata: { permissions },
    });
  }

  async softDeleteUser(userId: string, actorId: string): Promise<void> {
    if (userId === actorId) {
      throw new UnprocessableEntityException('Admin cannot soft-delete their own account');
    }

    const res = await this.db.query(
      `UPDATE users SET status = 'blocked', updated_at = NOW() WHERE id = $1 RETURNING id`,
      [userId],
    );
    if (res.rows.length === 0) {
      throw new NotFoundException('User not found');
    }

    await this.auditService.log({
      actorId,
      action: 'soft_delete_user',
      entity: 'users',
      entityId: userId,
      metadata: { status: 'blocked' },
    });
  }

  async assignProctor(studentId: string, proctorId: string | null, actorId: string): Promise<void> {
    const stuRes = await this.db.query(`SELECT user_id FROM students WHERE user_id = $1`, [
      studentId,
    ]);
    if (stuRes.rows.length === 0) {
      throw new NotFoundException('Student not found');
    }

    if (proctorId !== null) {
      const facRes = await this.db.query(
        `SELECT f.user_id FROM faculty f
         JOIN users u ON u.id = f.user_id
         WHERE f.user_id = $1 AND u.status = 'active'`,
        [proctorId],
      );
      if (facRes.rows.length === 0) {
        throw new UnprocessableEntityException('Proctor must be an active faculty member');
      }
    }

    await this.db.query(
      `UPDATE students SET proctor_id = $1, updated_at = NOW() WHERE user_id = $2`,
      [proctorId, studentId],
    );

    await this.auditService.log({
      actorId,
      action: 'assign_proctor',
      entity: 'students',
      entityId: studentId,
      metadata: { proctorId },
    });
  }

  async bulkUploadCsv(
    csvText: string,
    actorId: string,
  ): Promise<{
    created: number;
    skipped: number;
    errors: Array<{ row: number; message: string }>;
  }> {
    if (!csvText || !csvText.trim()) {
      throw new BadRequestException('CSV content is empty');
    }

    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (lines.length < 2) {
      throw new UnprocessableEntityException(
        'CSV must contain a header row and at least one data row',
      );
    }

    const headers = lines[0].split(',').map((h) => h.trim());
    let created = 0;
    let skipped = 0;
    const errors: Array<{ row: number; message: string }> = [];

    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim());
      const rowData: Record<string, string> = {};
      headers.forEach((h, idx) => {
        rowData[h] = cols[idx] ?? '';
      });

      try {
        let proctorId: string | undefined;
        if (rowData.proctorEmail) {
          const proctorRes = await this.db.query<{ user_id: string }>(
            `SELECT f.user_id FROM faculty f
             JOIN users u ON u.id = f.user_id
             WHERE LOWER(u.email) = LOWER($1)`,
            [rowData.proctorEmail],
          );
          if (!proctorRes.rows[0]) {
            throw new Error(`Proctor email not found: ${rowData.proctorEmail}`);
          }
          proctorId = proctorRes.rows[0].user_id;
        }

        await this.createUser(
          {
            email: rowData.email,
            password: rowData.password || 'TempPass@123',
            role: (rowData.role as UserRole) || 'student',
            fullName: rowData.fullName,
            departmentCode: rowData.departmentCode,
            usn: rowData.usn,
            year: rowData.year ? Number(rowData.year) : undefined,
            currentSemester: rowData.currentSemester ? Number(rowData.currentSemester) : undefined,
            section: rowData.section,
            batch: rowData.batch ? Number(rowData.batch) : undefined,
            proctorId,
            designation: rowData.designation,
            hodFlag: rowData.hodFlag === 'true',
          },
          actorId,
        );
        created += 1;
      } catch (err) {
        if (err instanceof ConflictException) {
          skipped += 1;
        } else {
          errors.push({
            row: i + 1,
            message: err instanceof Error ? err.message : 'Invalid row',
          });
        }
      }
    }

    await this.auditService.log({
      actorId,
      action: 'bulk_upload_users',
      entity: 'users',
      metadata: { created, skipped, errorCount: errors.length },
    });

    return { created, skipped, errors };
  }
}

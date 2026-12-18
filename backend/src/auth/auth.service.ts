import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import { RateLimiterService } from '../common/services/rate-limiter.service';
import { AppConfigService } from '../config/app-config.service';
import { PLATFORM_CONFIG } from '../config/platform.config';
import { DatabaseService } from '../database/database.service';
import { ExtraPermission, JwtPayload, UserRole, UserStatus } from './auth.types';

interface LoginUserRow {
  id: string;
  email: string;
  password_hash: string;
  role: UserRole;
  status: UserStatus;
  hod_flag: boolean | null;
}

export interface AuthenticatedProfile {
  id: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  hodFlag: boolean;
  fullName: string | null;
  usn?: string;
  departmentCode?: string;
  departmentName?: string;
  year?: number;
  currentSemester?: number;
  section?: string;
  batch?: number;
  designation?: string;
  permissions: ExtraPermission[];
}

export interface CaptchaChallenge {
  captchaToken: string;
  imageDataUrl: string;
}

@Injectable()
export class AuthService {
  private readonly consumedCaptchaNonces = new Map<string, number>();

  constructor(
    private readonly db: DatabaseService,
    private readonly jwtService: JwtService,
    private readonly config: AppConfigService,
    private readonly rateLimiter: RateLimiterService,
    private readonly auditService: AuditService,
  ) {}

  createCaptcha(): CaptchaChallenge {
    const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += alphabet[crypto.randomInt(0, alphabet.length)];
    }

    const nonce = crypto.randomUUID();
    const exp = Date.now() + 5 * 60 * 1000;
    const secret = this.config.jwtSecret;
    const answerHash = crypto.createHmac('sha256', secret).update(`${nonce}:${code}`).digest('hex');
    const payload = Buffer.from(JSON.stringify({ nonce, exp, answerHash })).toString('base64url');
    const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');

    const charsSvg = code
      .split('')
      .map((ch, idx) => {
        const x = 22 + idx * 30;
        const y = 35 + crypto.randomInt(-5, 6);
        const rotate = crypto.randomInt(-16, 17);
        return `<text x="${x}" y="${y}" transform="rotate(${rotate} ${x} ${y})" font-family="monospace" font-size="24" font-weight="700" fill="#0F172A">${ch}</text>`;
      })
      .join('');

    const linesSvg = Array.from({ length: 4 })
      .map(() => {
        const x1 = crypto.randomInt(0, 40);
        const y1 = crypto.randomInt(5, 49);
        const x2 = crypto.randomInt(135, 180);
        const y2 = crypto.randomInt(5, 49);
        return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#4F46E5" stroke-opacity="0.35" stroke-width="1.5" />`;
      })
      .join('');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="54" viewBox="0 0 180 54"><rect width="180" height="54" rx="8" fill="#F1F5F9"/>${linesSvg}${charsSvg}</svg>`;
    return {
      captchaToken: `${payload}.${sig}`,
      imageDataUrl: `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`,
    };
  }

  private verifyAndConsumeCaptcha(captchaToken: string, captchaAnswer: string): void {
    const now = Date.now();
    for (const [nonce, exp] of this.consumedCaptchaNonces.entries()) {
      if (exp < now) {
        this.consumedCaptchaNonces.delete(nonce);
      }
    }

    if (!captchaToken || !captchaToken.includes('.')) {
      throw new UnprocessableEntityException('Invalid CAPTCHA challenge. Please refresh.');
    }

    const [payload, sig] = captchaToken.split('.');
    if (!payload || !sig) {
      throw new UnprocessableEntityException('Invalid CAPTCHA challenge. Please refresh.');
    }

    const secret = this.config.jwtSecret;
    const expectedSig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      throw new UnprocessableEntityException('Invalid CAPTCHA signature. Please refresh.');
    }

    let parsed: { nonce: string; exp: number; answerHash: string };
    try {
      parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
        nonce: string;
        exp: number;
        answerHash: string;
      };
    } catch {
      throw new UnprocessableEntityException('Malformed CAPTCHA challenge. Please refresh.');
    }

    if (!parsed.nonce || !parsed.exp || !parsed.answerHash || parsed.exp < now) {
      throw new UnprocessableEntityException('CAPTCHA expired. Please refresh and try again.');
    }

    if (this.consumedCaptchaNonces.has(parsed.nonce)) {
      throw new UnprocessableEntityException('CAPTCHA already used. Please refresh and try again.');
    }
    this.consumedCaptchaNonces.set(parsed.nonce, parsed.exp);

    const normalizedAnswer = captchaAnswer.trim().toUpperCase();
    const submittedHash = crypto
      .createHmac('sha256', secret)
      .update(`${parsed.nonce}:${normalizedAnswer}`)
      .digest('hex');

    const submittedBuf = Buffer.from(submittedHash, 'hex');
    const answerBuf = Buffer.from(parsed.answerHash, 'hex');
    if (
      submittedBuf.length !== answerBuf.length ||
      !crypto.timingSafeEqual(submittedBuf, answerBuf)
    ) {
      throw new UnprocessableEntityException('Incorrect CAPTCHA code. Please try again.');
    }
  }

  async login(
    emailInput: string,
    password: string,
    captchaToken: string,
    captchaAnswer: string,
    clientIp: string,
  ): Promise<{ token: string; user: AuthenticatedProfile }> {
    const email = emailInput.trim().toLowerCase();
    const rateKey = `login:${clientIp}:${email}`;
    const rate = await this.rateLimiter.consume(
      rateKey,
      PLATFORM_CONFIG.rateLimits.loginMaxAttempts,
      PLATFORM_CONFIG.rateLimits.loginWindowSeconds,
    );

    if (!rate.allowed) {
      throw new HttpException(
        `Too many login attempts. Try again in ${rate.retryAfterSeconds} seconds.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    this.verifyAndConsumeCaptcha(captchaToken, captchaAnswer);

    const userRow = await this.verifyPasswordCredentials(email, password);

    await this.rateLimiter.reset(rateKey);
    await this.db.query(`UPDATE users SET last_login = NOW(), updated_at = NOW() WHERE id = $1`, [
      userRow.id,
    ]);

    const payload: JwtPayload = {
      sub: userRow.id,
      email: userRow.email,
      role: userRow.role,
      hodFlag: Boolean(userRow.hod_flag),
    };

    const token = await this.jwtService.signAsync(payload);
    const user = await this.getCurrentUser(userRow.id);

    await this.auditService.log({
      actorId: userRow.id,
      action: 'login',
      entity: 'users',
      entityId: userRow.id,
      metadata: { role: userRow.role },
    });

    return { token, user };
  }

  /**
   * Isolated credential check module: checks allowlist email, active status, then bcrypt hash.
   * Kept isolated so future College SSO can swap only this step while keeping allowlist enforcement.
   */
  private async verifyPasswordCredentials(email: string, password: string): Promise<LoginUserRow> {
    const res = await this.db.query<LoginUserRow>(
      `SELECT u.id, u.email, u.password_hash, u.role, u.status, f.hod_flag
       FROM users u
       LEFT JOIN faculty f ON f.user_id = u.id
       WHERE LOWER(u.email) = $1`,
      [email],
    );

    const user = res.rows[0];
    if (!user) {
      throw new UnauthorizedException('Account not registered');
    }

    if (user.status === 'blocked') {
      throw new ForbiddenException('Account is blocked');
    }

    const passwordMatches = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid credentials');
    }

    return user;
  }

  async getCurrentUser(userId: string): Promise<AuthenticatedProfile> {
    const res = await this.db.query<{
      id: string;
      email: string;
      role: UserRole;
      status: UserStatus;
      student_name: string | null;
      usn: string | null;
      year: number | null;
      current_semester: number | null;
      section: string | null;
      batch: number | null;
      faculty_name: string | null;
      designation: string | null;
      hod_flag: boolean | null;
      dept_code: string | null;
      dept_name: string | null;
      permissions: ExtraPermission[] | null;
    }>(
      `SELECT u.id, u.email, u.role, u.status,
              s.full_name AS student_name, s.usn, s.year, s.current_semester, s.section, s.batch,
              f.full_name AS faculty_name, f.designation, f.hod_flag,
              COALESCE(sd.code, fd.code) AS dept_code,
              COALESCE(sd.name, fd.name) AS dept_name,
              u.permissions
       FROM users u
       LEFT JOIN students s ON s.user_id = u.id
       LEFT JOIN departments sd ON sd.id = s.department_id
       LEFT JOIN faculty f ON f.user_id = u.id
       LEFT JOIN departments fd ON fd.id = f.department_id
       WHERE u.id = $1`,
      [userId],
    );

    const row = res.rows[0];
    if (!row) {
      throw new UnauthorizedException('User not found');
    }

    return {
      id: row.id,
      email: row.email,
      role: row.role,
      status: row.status,
      hodFlag: Boolean(row.hod_flag),
      permissions: Array.isArray(row.permissions) ? row.permissions : [],
      fullName:
        row.student_name ?? row.faculty_name ?? (row.role === 'admin' ? 'Administrator' : null),
      ...(row.usn ? { usn: row.usn } : {}),
      ...(row.dept_code ? { departmentCode: row.dept_code } : {}),
      ...(row.dept_name ? { departmentName: row.dept_name } : {}),
      ...(row.year !== null ? { year: row.year } : {}),
      ...(row.current_semester !== null ? { currentSemester: row.current_semester } : {}),
      ...(row.section ? { section: row.section } : {}),
      ...(row.batch !== null ? { batch: row.batch } : {}),
      ...(row.designation ? { designation: row.designation } : {}),
    };
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const res = await this.db.query<{ password_hash: string }>(
      `SELECT password_hash FROM users WHERE id = $1`,
      [userId],
    );
    const row = res.rows[0];
    if (!row) {
      throw new UnauthorizedException('User not found');
    }

    const matches = await bcrypt.compare(currentPassword, row.password_hash);
    if (!matches) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const nextHash = await bcrypt.hash(newPassword, 10);
    await this.db.query(`UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2`, [
      nextHash,
      userId,
    ]);

    await this.auditService.log({
      actorId: userId,
      action: 'change_password',
      entity: 'users',
      entityId: userId,
    });
  }
}

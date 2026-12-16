import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import cookieParser from 'cookie-parser';
import * as crypto from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/http-exception.filter';
import { createGlobalValidationPipe } from '../src/common/pipes/validation.pipe';
import { AppConfigService } from '../src/config/app-config.service';
import { DatabaseService } from '../src/database/database.service';
import { QueueService } from '../src/queue/queue.service';

describe('Phase 1 Core API & Permission Matrix (e2e)', () => {
  let app: INestApplication;
  let jwtService: JwtService;
  let captchaSecret: string;
  let studentCookie: string;
  let facultyCookie: string;
  let adminCookie: string;
  let blockedStudentCookie: string;

  const STUDENT_ID = '11111111-1111-4111-8111-111111111111';
  const FACULTY_ID = '22222222-2222-4222-8222-222222222222';
  const ADMIN_ID = '33333333-3333-4333-8333-333333333333';
  const BLOCKED_ID = '44444444-4444-4444-8444-444444444444';

  const demoPasswordHash = bcrypt.hashSync('Student@Dev123', 4);

  const mockDbQuery = jest.fn(async (sql: string, params: unknown[] = []) => {
    const q = sql.replace(/\s+/g, ' ').trim();

    if (
      q.startsWith(
        'SELECT u.id, u.email, u.password_hash, u.role, u.status, f.hod_flag FROM users u',
      )
    ) {
      const email = String(params[0] ?? '').toLowerCase();
      if (email === 'aarav.sharma@college.edu') {
        return {
          rows: [
            {
              id: STUDENT_ID,
              email,
              password_hash: demoPasswordHash,
              role: 'student',
              status: 'active',
              hod_flag: null,
            },
          ],
        };
      }
      if (email === 'blocked@college.edu') {
        return {
          rows: [
            {
              id: BLOCKED_ID,
              email,
              password_hash: demoPasswordHash,
              role: 'student',
              status: 'blocked',
              hod_flag: null,
            },
          ],
        };
      }
      return { rows: [] };
    }

    if (
      q.startsWith(
        'SELECT u.id, u.email, u.role, u.status, f.hod_flag, u.permissions FROM users u',
      ) ||
      q.startsWith('SELECT u.id, u.email, u.role, u.status, f.hod_flag FROM users u')
    ) {
      const id = String(params[0] ?? '');
      if (id === STUDENT_ID) {
        return {
          rows: [
            {
              id: STUDENT_ID,
              email: 'aarav.sharma@college.edu',
              role: 'student',
              status: 'active',
              hod_flag: null,
              permissions: [],
            },
          ],
        };
      }
      if (id === FACULTY_ID) {
        return {
          rows: [
            {
              id: FACULTY_ID,
              email: 'kavitha.murthy@college.edu',
              role: 'faculty',
              status: 'active',
              hod_flag: true,
              permissions: [],
            },
          ],
        };
      }
      if (id === ADMIN_ID) {
        return {
          rows: [
            {
              id: ADMIN_ID,
              email: 'admin.one@college.edu',
              role: 'admin',
              status: 'active',
              hod_flag: null,
              permissions: [],
            },
          ],
        };
      }
      if (id === BLOCKED_ID) {
        return {
          rows: [
            {
              id: BLOCKED_ID,
              email: 'blocked@college.edu',
              role: 'student',
              status: 'blocked',
              hod_flag: null,
              permissions: [],
            },
          ],
        };
      }
      return { rows: [] };
    }

    if (q.startsWith('SELECT u.id, u.email, u.role, u.status, s.full_name')) {
      const id = String(params[0] ?? '');
      if (id === STUDENT_ID) {
        return {
          rows: [
            {
              id: STUDENT_ID,
              email: 'aarav.sharma@college.edu',
              role: 'student',
              status: 'active',
              student_name: 'Aarav Sharma',
              usn: '1CG24CS001',
              year: 3,
              current_semester: 5,
              section: 'A',
              batch: 2027,
              faculty_name: null,
              designation: null,
              hod_flag: null,
              dept_code: 'CSE',
              dept_name: 'Computer Science and Engineering',
            },
          ],
        };
      }
      return { rows: [] };
    }

    if (q.includes('FROM streaks WHERE student_id = $1')) {
      return {
        rows: [
          {
            current_streak: 4,
            longest_streak: 6,
            last_active_date: '2026-12-10',
            freezes_left: 2,
          },
        ],
      };
    }

    if (q.includes('FROM users u') && q.includes('ORDER BY u.created_at DESC')) {
      return { rows: [] };
    }

    return { rows: [] };
  });

  const mockDatabaseService = {
    query: mockDbQuery,
    checkHealth: jest.fn().mockResolvedValue({ status: 'up', latencyMs: 1 }),
  };

  const mockQueueService = {
    getRedisClient: () => null,
    checkHealth: jest.fn().mockResolvedValue({ status: 'up', latencyMs: 1 }),
  };

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.APP_PORT = '4000';
    process.env.FRONTEND_URL = 'http://localhost:3000';
    process.env.DATABASE_URL = 'postgresql://college_user:test@localhost:5432/college_test';
    process.env.REDIS_HOST = 'localhost';
    process.env.REDIS_PORT = '6379';
    process.env.COOKIE_NAME = 'ccp_session';
    process.env.COOKIE_SECRET = 'test_cookie_secret_minimum_16_chars';
    process.env.COOKIE_SECURE = 'false';
    process.env.COOKIE_SAME_SITE = 'lax';
    process.env.COOKIE_HTTP_ONLY = 'true';
    process.env.JWT_SECRET = 'test_jwt_secret_minimum_16_chars';
    process.env.JWT_EXPIRES_IN = '7d';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(DatabaseService)
      .useValue(mockDatabaseService)
      .overrideProvider(QueueService)
      .useValue(mockQueueService)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser(process.env.COOKIE_SECRET));
    app.useGlobalPipes(createGlobalValidationPipe());
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();

    jwtService = moduleRef.get(JwtService);
    captchaSecret = moduleRef.get(AppConfigService).jwtSecret;
    studentCookie = `ccp_session=${await jwtService.signAsync({ sub: STUDENT_ID, email: 'aarav.sharma@college.edu', role: 'student', hodFlag: false })}`;
    facultyCookie = `ccp_session=${await jwtService.signAsync({ sub: FACULTY_ID, email: 'kavitha.murthy@college.edu', role: 'faculty', hodFlag: true })}`;
    adminCookie = `ccp_session=${await jwtService.signAsync({ sub: ADMIN_ID, email: 'admin.one@college.edu', role: 'admin', hodFlag: false })}`;
    blockedStudentCookie = `ccp_session=${await jwtService.signAsync({ sub: BLOCKED_ID, email: 'blocked@college.edu', role: 'student', hodFlag: false })}`;
  });

  afterAll(async () => {
    await app.close();
  });

  it('health endpoint works in ok and degraded states', async () => {
    const okRes = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(okRes.body.status).toBe('ok');

    mockQueueService.checkHealth.mockResolvedValueOnce({ status: 'down', error: 'ECONNREFUSED' });
    const degRes = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(degRes.body.status).toBe('degraded');
  });

  const makeTestCaptcha = (answer = 'ABC23') => {
    const nonce = crypto.randomUUID();
    const exp = Date.now() + 60_000;
    const secret = captchaSecret;
    const answerHash = crypto
      .createHmac('sha256', secret)
      .update(`${nonce}:${answer.toUpperCase()}`)
      .digest('hex');
    const payload = Buffer.from(JSON.stringify({ nonce, exp, answerHash })).toString('base64url');
    const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
    return { captchaToken: `${payload}.${sig}`, captchaAnswer: answer };
  };

  it('enforces closed allowlist login, CAPTCHA validation, and has no signup route', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/signup')
      .send({ email: 'new@college.edu', password: 'Password123' })
      .expect(404);

    const captchaRes = await request(app.getHttpServer()).get('/api/v1/auth/captcha').expect(200);
    expect(captchaRes.body.captchaToken).toBeTruthy();
    expect(captchaRes.body.imageDataUrl).toContain('data:image/svg+xml;base64,');

    // Wrong CAPTCHA must fail with 422 before credential checks
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'aarav.sharma@college.edu',
        password: 'Student@Dev123',
        captchaToken: captchaRes.body.captchaToken,
        captchaAnswer: 'WRONG',
      })
      .expect(422);

    const unknownRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'stranger@college.edu', password: 'Student@Dev123', ...makeTestCaptcha() })
      .expect(401);
    expect(unknownRes.body.message).toBe('Account not registered');

    const blockedRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'blocked@college.edu', password: 'Student@Dev123', ...makeTestCaptcha() })
      .expect(403);
    expect(blockedRes.body.message).toBe('Account is blocked');

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'aarav.sharma@college.edu', password: 'WrongPassword!', ...makeTestCaptcha() })
      .expect(401);

    const validCaptcha = makeTestCaptcha();
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'aarav.sharma@college.edu', password: 'Student@Dev123', ...validCaptcha })
      .expect(200);

    expect(loginRes.body.user.email).toBe('aarav.sharma@college.edu');
    expect(loginRes.headers['set-cookie']?.[0]).toContain('HttpOnly');

    // Reusing the same CAPTCHA token must be rejected
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'aarav.sharma@college.edu', password: 'Student@Dev123', ...validCaptcha })
      .expect(422);
  });

  it('verifies role permission matrix across endpoints', async () => {
    // Unauthenticated -> 401
    await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
    await request(app.getHttpServer()).get('/api/v1/admin/users').expect(401);
    await request(app.getHttpServer()).get('/api/v1/streaks/me').expect(401);

    // Blocked user with valid cookie -> cut off immediately (403)
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', [blockedStudentCookie])
      .expect(403);

    // Student allowed on /streaks/me, forbidden on /admin/users
    await request(app.getHttpServer())
      .get('/api/v1/streaks/me')
      .set('Cookie', [studentCookie])
      .expect(200);
    await request(app.getHttpServer())
      .get('/api/v1/admin/users')
      .set('Cookie', [studentCookie])
      .expect(403);

    // Student cannot update protected fields like usn -> 422
    await request(app.getHttpServer())
      .patch('/api/v1/student/profile')
      .set('Cookie', [studentCookie])
      .send({ usn: 'HACKED' })
      .expect(422);

    // Faculty forbidden on /admin/users and /streaks/me
    await request(app.getHttpServer())
      .get('/api/v1/admin/users')
      .set('Cookie', [facultyCookie])
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/streaks/me')
      .set('Cookie', [facultyCookie])
      .expect(403);

    // Admin allowed on /admin/users, forbidden on student-only /streaks/me
    await request(app.getHttpServer())
      .get('/api/v1/admin/users')
      .set('Cookie', [adminCookie])
      .expect(200);
    await request(app.getHttpServer())
      .get('/api/v1/streaks/me')
      .set('Cookie', [adminCookie])
      .expect(403);

    // Phase 2 Permission Matrix checks
    await request(app.getHttpServer()).get('/api/v1/certificates/queue').expect(401);
    await request(app.getHttpServer())
      .get('/api/v1/certificates/queue')
      .set('Cookie', [studentCookie])
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/certificates/queue')
      .set('Cookie', [facultyCookie])
      .expect(200);
    await request(app.getHttpServer())
      .post('/api/v1/announcements')
      .set('Cookie', [studentCookie])
      .send({
        title: 'Test',
        body: 'Body',
        type: 'update',
        targetType: 'everyone',
      })
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/faculty/dashboard')
      .set('Cookie', [studentCookie])
      .expect(403);

    // Phases 3-6 Permission Matrix checks
    await request(app.getHttpServer()).get('/api/v1/roadmap').expect(401);
    await request(app.getHttpServer())
      .get('/api/v1/achievers/verified')
      .set('Cookie', [studentCookie])
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/v1/contests')
      .set('Cookie', [facultyCookie])
      .send({
        title: 'X',
        startsAt: new Date().toISOString(),
        endsAt: new Date().toISOString(),
        problems: [],
      })
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/analytics/admin-overview')
      .set('Cookie', [studentCookie])
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/interview/sessions/me')
      .set('Cookie', [facultyCookie])
      .expect(403);
    await request(app.getHttpServer()).get('/api/v1/public/resume/non-existent-token').expect(404);
  });
});

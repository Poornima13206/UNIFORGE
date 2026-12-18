import { ForbiddenException } from '@nestjs/common';
import { AuthUser } from '../auth/auth.types';
import { AuditService } from '../audit/audit.service';
import { ExportsService } from '../common/services/exports.service';
import { DatabaseService } from '../database/database.service';
import { NotificationsService } from '../notifications/notifications.service';
import { QuizService } from './quiz.module';

describe('Managed quiz service', () => {
  it('prevents a faculty member from managing another faculty quiz', async () => {
    const db = {
      query: jest.fn().mockResolvedValue({
        rows: [{ id: 'quiz-1', faculty_id: 'faculty-1', status: 'draft' }],
      }),
    } as unknown as DatabaseService;
    const service = new QuizService(
      db,
      undefined,
      {} as NotificationsService,
      {} as ExportsService,
    );
    const faculty: AuthUser = {
      userId: 'faculty-2',
      email: 'faculty2@college.edu',
      role: 'faculty',
      hodFlag: false,
      permissions: [],
    };

    await expect(
      service.closeManagedQuiz(faculty, 'quiz-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows a quiz owner to close a draft or published quiz', async () => {
    const db = {
      query: jest.fn().mockResolvedValue({
        rows: [{
          id: 'quiz-1',
          faculty_id: 'faculty-1',
          title: 'Test Quiz',
          status: 'published',
          total_marks: '10',
          target_batches: [2028],
          target_branch_ids: [],
          target_years: [],
          target_semesters: [],
        }],
      }),
    } as unknown as DatabaseService;
    const service = new QuizService(
      db,
      undefined,
      {} as NotificationsService,
      {} as ExportsService,
    );
    const faculty: AuthUser = {
      userId: 'faculty-1',
      email: 'faculty1@college.edu',
      role: 'faculty',
      hodFlag: false,
      permissions: [],
    };

    await expect(service.closeManagedQuiz(faculty, 'quiz-1')).resolves.toEqual({
      message: 'Quiz closed',
    });
  });

  it('does not expose eligible target students outside branch and batch filters', async () => {
    const db = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rows: [{
            id: 'quiz-1',
            faculty_id: 'faculty-1',
            title: 'Quiz',
            status: 'published',
            start_at: '2026-12-18T00:00:00Z',
            end_at: '2026-12-20T00:00:00Z',
            target_batches: [2028],
            target_branch_ids: ['branch-1'],
            target_years: [2],
            target_semesters: [3],
            total_marks: '10',
            duration_minutes: 30,
          }],
        })
        .mockResolvedValueOnce({
          rows: [{ batch: 2027, year: 2, current_semester: 3, department_id: 'branch-1' }],
        }),
    } as unknown as DatabaseService;
    const service = new QuizService(
      db,
      undefined,
      {} as NotificationsService,
      {} as ExportsService,
    );

    await expect(
      service.listManagedQuizzesForStudent('student-1'),
    ).resolves.toEqual([]);
  });
});

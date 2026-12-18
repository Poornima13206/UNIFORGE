import { ForbiddenException, ConflictException } from '@nestjs/common';
import { AuthUser } from '../auth/auth.types';
import { AuditService } from '../audit/audit.service';
import { ExportsService } from '../common/services/exports.service';
import { DatabaseService } from '../database/database.service';
import { NotificationsService } from '../notifications/notifications.service';
import { StorageService } from '../storage/storage.service';
import { PlacementService } from './placement.service';

const unauthorizedStudent: AuthUser = {
  userId: 'student-1',
  email: 'student@college.edu',
  role: 'student',
  hodFlag: false,
  permissions: [],
};

describe('PlacementService', () => {
  it('returns pending requests only to the assigned Proctor', async () => {
    const db = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({
          rows: [{
            id: 'request-1',
            student_id: 'student-1',
            proctor_id: 'faculty-1',
            cgpa: '9.00',
            active_backlogs: 0,
            status: 'pending',
            rejection_reason: '',
            submitted_at: '2026-12-18T17:44:35.571Z',
            reviewed_at: null,
            student_name: 'Student One',
            usn: 'USN001',
            branch: 'CSE',
            batch: 2026,
            cgpa_status: 'pending',
            backlog_status: 'pending',
          }],
        }),
    } as unknown as DatabaseService;
    const service = new PlacementService(
      db,
      {} as NotificationsService,
      {} as StorageService,
      {} as AuditService,
      {} as ExportsService,
    );
    const proctor: AuthUser = {
      userId: 'faculty-1',
      email: 'proctor@college.edu',
      role: 'faculty',
      hodFlag: false,
      permissions: [],
    };

    const requests = await service.listAcademicVerifications(proctor);
    expect(requests).toHaveLength(1);
    expect(requests[0].studentId).toBe('student-1');
    expect(requests[0].proctorId).toBe('faculty-1');
  });

  it('blocks a non-assigned faculty member from reviewing academic details', async () => {
    const db = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rows: [{
            id: 'request-1',
            student_id: 'student-1',
            proctor_id: 'faculty-2',
            cgpa: '8.25',
            active_backlogs: 1,
            status: 'pending',
          }],
        })
        .mockResolvedValueOnce({ rows: [] }),
    } as unknown as DatabaseService;
    const service = new PlacementService(
      db,
      {} as NotificationsService,
      {} as StorageService,
      {} as AuditService,
      {} as ExportsService,
    );
    const faculty: AuthUser = {
      userId: 'faculty-1',
      email: 'other@college.edu',
      role: 'faculty',
      hodFlag: false,
      permissions: ['placement_cell'],
    };

    await expect(
      service.reviewAcademicVerification(faculty, 'request-1', { decision: 'approved' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('marks expired academic verification as due and notifies the student and Proctor', async () => {
    const db = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rows: [{
            student_id: 'student-1',
            proctor_id: 'faculty-1',
            cgpa: '8.25',
            active_backlogs: 1,
            request_id: 'request-1',
            verifier_id: 'faculty-1',
          }],
        }),
      withTransaction: jest.fn().mockImplementation(async (fn) =>
        fn({ query: jest.fn().mockResolvedValue({ rows: [] }) }),
      ),
    } as unknown as DatabaseService;
    const notifications = {
      create: jest.fn().mockResolvedValue(true),
    } as unknown as NotificationsService;
    const service = new PlacementService(
      db,
      notifications,
      {} as StorageService,
      {} as AuditService,
      {} as ExportsService,
    );

    await expect(
      service.expireAcademicVerifications(new Date('2027-01-01T00:00:00.000Z')),
    ).resolves.toBe(1);
    expect(notifications.create).toHaveBeenCalledTimes(2);
  });
  it('submits CGPA and backlog values as pending verification', async () => {
    const db = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({
          rows: [{
            proctor_id: 'faculty-1',
            full_name: 'Student One',
            cgpa_verification_status: 'not_submitted',
            active_backlogs_verification_status: 'not_submitted',
          }],
        })
        .mockResolvedValue({ rows: [] }),
      withTransaction: jest.fn().mockImplementation(async (fn) =>
        fn({
          query: jest
            .fn()
            .mockResolvedValueOnce({ rows: [] })
            .mockResolvedValueOnce({ rows: [] })
            .mockResolvedValueOnce({ rows: [] })
            .mockResolvedValueOnce({ rows: [{ id: 'request-1' }] }),
        }),
      ),
    } as unknown as DatabaseService;
    const audit = {
      log: jest.fn().mockResolvedValue(undefined),
    } as unknown as AuditService;
    const notifications = {
      create: jest.fn().mockResolvedValue(true),
    } as unknown as NotificationsService;
    const service = new PlacementService(
      db,
      notifications,
      {} as StorageService,
      audit,
      {} as ExportsService,
    );

    await expect(
      service.submitMyProfile('student-1', { cgpa: 8.25, activeBacklogs: 1 }),
    ).resolves.toEqual({
      message:
        "Academic details submitted successfully. Waiting for your assigned Proctor's verification.",
    });
    expect(db.withTransaction).toHaveBeenCalled();
  });

  it('allows only the assigned Proctor to approve submitted profile values', async () => {
    const db = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rows: [{
            id: 'request-1',
            student_id: 'student-1',
            proctor_id: 'faculty-1',
            cgpa: '8.25',
            active_backlogs: 1,
            status: 'pending',
          }],
        })
        .mockResolvedValueOnce({ rows: [{ user_id: 'student-1' }] }),
      withTransaction: jest.fn().mockImplementation(async (fn) =>
        fn({ query: jest.fn().mockResolvedValue({ rows: [] }) }),
      ),
    } as unknown as DatabaseService;
    const notifications = {
      create: jest.fn().mockResolvedValue(true),
    } as unknown as NotificationsService;
    const audit = {
      log: jest.fn().mockResolvedValue(undefined),
    } as unknown as AuditService;
    const service = new PlacementService(
      db,
      notifications,
      {} as StorageService,
      audit,
      {} as ExportsService,
    );
    const faculty: AuthUser = {
      userId: 'faculty-1',
      email: 'placement@college.edu',
      role: 'faculty',
      hodFlag: false,
      permissions: ['placement_cell'],
    };

    await expect(
      service.reviewAcademicVerification(faculty, 'request-1', {
        decision: 'approved',
      }),
    ).resolves.toEqual({ message: 'Academic verification approved' });
    expect(notifications.create).toHaveBeenCalledTimes(1);
  });
  it('blocks students from creating placement opportunities', async () => {
    const service = new PlacementService(
      {} as DatabaseService,
      {} as NotificationsService,
      {} as StorageService,
      {} as AuditService,
      {} as ExportsService,
    );

    await expect(
      service.createOpportunity(unauthorizedStudent, {
        companyName: 'Example',
        jobTitle: 'Engineer',
        jobDescription: 'Engineering role',
        eligibleBatches: [2026],
        eligibleBranchIds: [],
        requiredSkills: ['JavaScript'],
        applicationOpenDate: '2026-12-01',
        applicationCloseDate: '2026-12-31',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('blocks duplicate applications without replacing existing records', async () => {
    const duplicateDb = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'opp-1',
              publisher_id: 'faculty-1',
              responsible_publisher_id: 'faculty-1',
              company_name: 'Example',
              job_title: 'Engineer',
              eligible_batches: [2026],
              eligible_branch_ids: [],
              minimum_cgpa: null,
              maximum_backlogs: null,
              status: 'open',
              application_open_date: '2026-12-01',
              application_close_date: '2026-12-31',
            },
          ],
        })
        .mockResolvedValueOnce({
          rows: [
            {
              email: 'student@college.edu',
              usn: 'USN001',
              full_name: 'Student One',
              batch: 2026,
              department_id: 'dept-1',
              branch: 'CSE',
              cgpa: '8.50',
              active_backlogs: 0,
              skills: [],
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [{ id: 'existing-app' }] }),
    } as unknown as DatabaseService;

    const service = new PlacementService(
      duplicateDb,
      {} as NotificationsService,
      {} as StorageService,
      {} as AuditService,
      {} as ExportsService,
    );

    await expect(
      service.apply(
        'student-1',
        'opp-1',
        {},
        {
          originalname: 'resume.pdf',
          mimetype: 'application/pdf',
          size: 100,
          buffer: Buffer.from('%PDF-test'),
        } as Express.Multer.File,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});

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
  it('submits CGPA and backlog values as pending verification', async () => {
    const db = {
      query: jest.fn().mockResolvedValue({ rows: [] }),
    } as unknown as DatabaseService;
    const audit = {
      log: jest.fn().mockResolvedValue(undefined),
    } as unknown as AuditService;
    const service = new PlacementService(
      db,
      {} as NotificationsService,
      {} as StorageService,
      audit,
      {} as ExportsService,
    );

    await expect(
      service.submitMyProfile('student-1', { cgpa: 8.25, activeBacklogs: 1 }),
    ).resolves.toEqual({
      message: 'CGPA and backlog values submitted for verification',
    });
    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining("cgpa_verification_status = 'pending'"),
      [8.25, 1, 'student-1'],
    );
  });

  it('allows authorized placement faculty to approve submitted profile values', async () => {
    const db = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [{ user_id: 'student-1' }] })
        .mockResolvedValueOnce({ rows: [] }),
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
      service.verifyStudentProfile(faculty, 'student-1', {
        cgpaStatus: 'verified',
        activeBacklogsStatus: 'verified',
      }),
    ).resolves.toEqual({ message: 'Student placement profile review updated' });
    expect(notifications.create).toHaveBeenCalledTimes(2);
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

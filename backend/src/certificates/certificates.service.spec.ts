import { ForbiddenException, UnprocessableEntityException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../auth/auth.types';
import { RateLimiterService } from '../common/services/rate-limiter.service';
import { DatabaseService } from '../database/database.service';
import { NotificationsService } from '../notifications/notifications.service';
import { StorageService } from '../storage/storage.service';
import { CertificatesService, deriveAcademicYear } from './certificates.service';

describe('CertificatesService', () => {
  const facultyReviewer: AuthUser = {
    userId: 'fac-reviewer',
    email: 'reviewer@college.edu',
    role: 'faculty',
    hodFlag: false,
    permissions: [],
  };
  const otherProctor: AuthUser = {
    userId: 'fac-proctor',
    email: 'proctor@college.edu',
    role: 'faculty',
    hodFlag: false,
    permissions: [],
  };
  const adminUser: AuthUser = {
    userId: 'adm-1',
    email: 'admin@college.edu',
    role: 'admin',
    hodFlag: false,
    permissions: [],
  };

  it('derives academic year accurately from issueDate', () => {
    expect(deriveAcademicYear('2026-12-11')).toBe('2026-27');
    expect(deriveAcademicYear('2027-02-15')).toBe('2026-27');
  });

  it('allows only chosen reviewer or admin to review, requires rejection comment, and writes manual snapshot', async () => {
    const mockClient = { query: jest.fn().mockResolvedValue({ rows: [] }) };
    const mockDb = {
      query: jest.fn().mockResolvedValue({
        rows: [
          {
            id: 'cert-1',
            student_id: 'stu-1',
            reviewer_id: 'fac-reviewer',
            title: 'LeetCode Proof',
            submission_type: 'leetcode_screenshot',
            status: 'pending',
          },
        ],
      }),
      withTransaction: jest.fn(async (fn: (c: typeof mockClient) => Promise<void>) =>
        fn(mockClient),
      ),
    } as unknown as DatabaseService;

    const service = new CertificatesService(
      mockDb,
      {} as StorageService,
      { create: jest.fn().mockResolvedValue(true) } as unknown as NotificationsService,
      { log: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService,
      {} as RateLimiterService,
    );

    // Assigned proctor who is NOT chosen reviewer cannot approve/reject
    await expect(
      service.reviewCertificate('cert-1', otherProctor, { decision: 'approved' }),
    ).rejects.toThrow(ForbiddenException);

    // Rejection requires a comment
    await expect(
      service.reviewCertificate('cert-1', facultyReviewer, { decision: 'rejected', comment: ' ' }),
    ).rejects.toThrow(UnprocessableEntityException);

    // Approving manual LeetCode screenshot requires counts and inserts source='manual'
    await service.reviewCertificate('cert-1', facultyReviewer, {
      decision: 'approved',
      manualEasy: 15,
      manualMedium: 8,
      manualHard: 2,
    });

    expect(mockClient.query).toHaveBeenCalledWith(
      expect.stringContaining(`'manual'`),
      expect.arrayContaining(['stu-1', 15, 8, 2]),
    );

    // Admin override works even when not the chosen reviewer
    await service.reviewCertificate('cert-1', adminUser, {
      decision: 'rejected',
      comment: 'Admin override check',
    });
    expect(mockClient.query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE certificates'),
      expect.arrayContaining(['rejected', 'Admin override check', 'adm-1', 'cert-1']),
    );
  });

  it('allows withdrawing only while pending', async () => {
    const mockDb = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [{ student_id: 'stu-1', status: 'approved' }] })
        .mockResolvedValueOnce({ rows: [{ student_id: 'stu-1', status: 'pending' }] })
        .mockResolvedValueOnce({ rows: [] }),
    } as unknown as DatabaseService;

    const service = new CertificatesService(
      mockDb,
      {} as StorageService,
      {} as NotificationsService,
      {} as AuditService,
      {} as RateLimiterService,
    );

    await expect(service.withdrawCertificate('cert-1', 'stu-1')).rejects.toThrow(
      UnprocessableEntityException,
    );
    await service.withdrawCertificate('cert-1', 'stu-1');
    expect(mockDb.query).toHaveBeenCalledWith(expect.stringContaining(`status = 'withdrawn'`), [
      'cert-1',
    ]);
  });

  it('routes a certificate access request only to the assigned certificate owner', async () => {
    const mockDb = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rows: [{
            id: 'cert-1',
            reviewer_id: 'fac-reviewer',
            owned_by_proctor_id: 'fac-reviewer',
            title: 'Technical Certificate',
          }],
        })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] }),
    } as unknown as DatabaseService;
    const requester: AuthUser = {
      userId: 'fac-other',
      email: 'other@college.edu',
      role: 'faculty',
      hodFlag: false,
      permissions: [],
    };
    const service = new CertificatesService(
      mockDb,
      {} as StorageService,
      { create: jest.fn().mockResolvedValue(true) } as unknown as NotificationsService,
      { log: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService,
      {} as RateLimiterService,
    );

    await expect(
      service.requestCertificateAccess(requester, 'cert-1', 'Need for review'),
    ).resolves.toEqual({ message: 'Certificate access request submitted' });
    expect(mockDb.query).toHaveBeenCalledWith(
      expect.stringContaining('certificate_access_requests'),
      expect.arrayContaining(['cert-1', 'fac-other', 'fac-reviewer', 'Need for review']),
    );
  });

  it('allows a granted faculty access to open an otherwise private certificate', async () => {
    const mockDb = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rows: [{
            id: 'cert-1',
            student_id: 'stu-1',
            reviewer_id: 'fac-reviewer',
            proctor_id: 'fac-reviewer',
            file_key: 'certificates/stu-1/test.pdf',
          }],
        })
        .mockResolvedValueOnce({ rows: [{ id: 'access-1' }] }),
    } as unknown as DatabaseService;
    const requester: AuthUser = {
      userId: 'fac-other',
      email: 'other@college.edu',
      role: 'faculty',
      hodFlag: false,
      permissions: [],
    };
    const service = new CertificatesService(
      mockDb,
      { createSignedToken: jest.fn().mockReturnValue('signed-token') } as unknown as StorageService,
      {} as NotificationsService,
      {} as AuditService,
      {} as RateLimiterService,
    );

    await expect(
      service.getSignedDownloadUrl('cert-1', requester),
    ).resolves.toEqual(
      expect.objectContaining({ url: expect.stringContaining('signed-token') }),
    );
  });
});

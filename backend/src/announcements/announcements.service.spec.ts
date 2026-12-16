import { ForbiddenException } from '@nestjs/common';
import { AuthUser } from '../auth/auth.types';
import { DatabaseService } from '../database/database.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AnnouncementsService, sanitizeAnnouncementText } from './announcements.service';

describe('AnnouncementsService', () => {
  it('neutralizes script tags and HTML injection from announcement text', () => {
    const cleaned = sanitizeAnnouncementText(`Hello <script>alert("xss")</script><b>World</b>`);
    expect(cleaned).toBe('Hello World');
    expect(cleaned).not.toContain('<script');
  });

  it('enforces author or admin ownership on edit/delete', async () => {
    const mockDb = {
      query: jest.fn().mockResolvedValue({ rows: [{ author_id: 'fac-1', type: 'update' }] }),
    } as unknown as DatabaseService;
    const service = new AnnouncementsService(mockDb, {} as NotificationsService);

    const otherFaculty: AuthUser = {
      userId: 'fac-2',
      email: 'other@college.edu',
      role: 'faculty',
      hodFlag: false,
      permissions: [],
    };

    await expect(service.update('ann-1', otherFaculty, { title: 'Hijack' })).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.remove('ann-1', otherFaculty)).rejects.toThrow(ForbiddenException);
  });
});

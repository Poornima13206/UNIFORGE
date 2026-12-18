import { DatabaseService } from '../database/database.service';
import { NotificationsService } from '../notifications/notifications.service';
import { daysBetweenIstDates, FacultyService } from './faculty.service';

describe('FacultyService & Inactivity Alerts', () => {
  it('returns the pending academic review count for the assigned Proctor', async () => {
    const mockDb = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rows: [{ user_id: 'fac-1', full_name: 'Dr. Proctor', designation: 'Professor', hod_flag: false, department_code: 'CSE', department_name: 'Computer Science' }],
        })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ pending_count: '0' }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ pending_count: '1' }] })
        .mockResolvedValueOnce({ rows: [] }),
    } as unknown as DatabaseService;
    const service = new FacultyService(mockDb, {} as NotificationsService);
    const dashboard = await service.getDashboard('fac-1');
    expect(dashboard.pendingAcademicReviewCount).toBe(1);
  });

  it('creates one alert after 3 weeks of inactivity and deduplicates repeated runs', async () => {
    expect(daysBetweenIstDates('2026-11-20', '2026-12-11')).toBe(21);

    const mockDb = {
      query: jest.fn().mockResolvedValue({
        rows: [
          {
            student_id: 'stu-1',
            student_name: 'Aarav Sharma',
            usn: '1CG24CS001',
            proctor_id: 'fac-1',
            last_activity_ist: '2026-11-20',
          },
          {
            student_id: 'stu-2',
            student_name: 'Diya Rao',
            usn: '1CG24CS002',
            proctor_id: 'fac-1',
            last_activity_ist: '2026-12-01', // 10 days -> active
          },
        ],
      }),
    } as unknown as DatabaseService;

    const createNotification = jest
      .fn()
      .mockResolvedValueOnce(true) // Day 1 run creates alert
      .mockResolvedValueOnce(false); // Day 2 repeat run deduplicated by DB unique index

    const service = new FacultyService(mockDb, {
      create: createNotification,
    } as unknown as NotificationsService);

    const firstRun = await service.runInactivityAlerts(new Date('2026-12-11T10:00:00Z'));
    const secondRun = await service.runInactivityAlerts(new Date('2026-12-11T11:00:00Z'));

    expect(firstRun).toBe(1);
    expect(secondRun).toBe(0);
    expect(createNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: 'fac-1',
        type: 'proctor_alert',
        inactivityPeriodKey: 'inactive:2026-11-20',
      }),
    );
  });
});

import {
  ConflictException,
  HttpException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { RateLimiterService } from '../common/services/rate-limiter.service';
import { AppConfigService } from '../config/app-config.service';
import { DatabaseService } from '../database/database.service';
import { QueueService } from '../queue/queue.service';
import { GitHubAdapter } from './adapters/github.adapter';
import { ExternalSyncError, LeetCodeAdapter } from './adapters/leetcode.adapter';
import { SyncService } from './sync.service';

describe('SyncService', () => {
  const mockConfig = {
    jwtSecret: 'test_jwt_secret_123456',
  } as unknown as AppConfigService;

  const mockJwt = new JwtService({ secret: 'test_jwt_secret_123456' });
  const mockQueue = { getRedisClient: () => null } as unknown as QueueService;
  const mockGitHub = {
    buildAuthorizeUrl: jest.fn(
      (state: string) => `https://github.com/login/oauth/authorize?state=${state}`,
    ),
    exchangeCodeForUser: jest.fn(),
    fetchPublicStats: jest.fn().mockResolvedValue({
      publicRepos: 3,
      totalCommits: 12,
      languages: [],
      repositories: [],
    }),
  } as unknown as GitHubAdapter;

  function createService(
    dbQueryImpl: jest.Mock,
    adapterOverrides: Partial<LeetCodeAdapter> = {},
    githubOverrides: Partial<GitHubAdapter> = {},
  ) {
    const mockDb = { query: dbQueryImpl } as unknown as DatabaseService;
    const mockLeetCode = {
      verifyBioCode: jest.fn(),
      fetchSolvedCounts: jest.fn(),
      fetchRecentAcceptedSubmissions: jest.fn().mockResolvedValue([]),
      ...adapterOverrides,
    } as unknown as LeetCodeAdapter;
    const ghAdapter = { ...mockGitHub, ...githubOverrides } as unknown as GitHubAdapter;
    const rateLimiter = new RateLimiterService(mockQueue);
    return {
      service: new SyncService(mockDb, mockLeetCode, ghAdapter, rateLimiter, mockJwt, mockConfig),
      mockLeetCode,
      ghAdapter,
    };
  }

  it('verifies bio code with fixture and rejects wrong code or missing user', async () => {
    const dbQuery = jest
      .fn()
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'acc-1',
            student_id: 'stu-1',
            platform: 'leetcode',
            username: 'aarav_lc',
            verification_code: 'CCP-ABCD1234',
            verified_at: null,
            last_synced_at: null,
            oauth_connected: false,
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] }) // update verified_at
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'acc-1',
            student_id: 'stu-1',
            platform: 'leetcode',
            username: 'aarav_lc',
            verification_code: 'CCP-ABCD1234',
            verified_at: '2026-12-11T00:00:00Z',
            last_synced_at: null,
            oauth_connected: false,
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] }) // insert snapshot
      .mockResolvedValueOnce({ rows: [] }); // update last_synced_at

    const { service } = createService(dbQuery, {
      verifyBioCode: jest.fn().mockResolvedValue(true),
      fetchSolvedCounts: jest.fn().mockResolvedValue({ easy: 10, medium: 4, hard: 1 }),
    });

    const result = await service.verifyLeetCodeAccount('stu-1');
    expect(result.verified).toBe(true);
    expect(result.snapshot).toEqual(expect.objectContaining({ easy: 10, medium: 4, hard: 1 }));

    const dbQueryWrong = jest.fn().mockResolvedValueOnce({
      rows: [
        {
          id: 'acc-1',
          student_id: 'stu-1',
          platform: 'leetcode',
          username: 'aarav_lc',
          verification_code: 'CCP-ABCD1234',
          verified_at: null,
        },
      ],
    });
    const { service: svcWrong } = createService(dbQueryWrong, {
      verifyBioCode: jest.fn().mockResolvedValue(false),
    });
    await expect(svcWrong.verifyLeetCodeAccount('stu-1')).rejects.toThrow(
      UnprocessableEntityException,
    );

    const dbQueryMissing = jest.fn().mockResolvedValueOnce({
      rows: [
        {
          id: 'acc-1',
          student_id: 'stu-1',
          platform: 'leetcode',
          username: 'ghost_user',
          verification_code: 'CCP-ABCD1234',
          verified_at: null,
        },
      ],
    });
    const { service: svcMissing } = createService(dbQueryMissing, {
      verifyBioCode: jest
        .fn()
        .mockRejectedValue(new ExternalSyncError('LeetCode user does not exist', 'USER_NOT_FOUND')),
    });
    await expect(svcMissing.verifyLeetCodeAccount('stu-1')).rejects.toThrow(NotFoundException);
  });

  it('returns cached snapshot with lastUpdated when LeetCode fails and enforces 1h manual sync cooldown', async () => {
    const dbQuery = jest
      .fn()
      // 1st manualSync getAccount
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'acc-1',
            student_id: 'stu-1',
            platform: 'leetcode',
            username: 'aarav_lc',
            verified_at: '2026-12-10T00:00:00Z',
            last_synced_at: '2026-12-10T02:00:00Z',
          },
        ],
      })
      // syncStudentLeetCode getAccount
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'acc-1',
            student_id: 'stu-1',
            platform: 'leetcode',
            username: 'aarav_lc',
            verified_at: '2026-12-10T00:00:00Z',
            last_synced_at: '2026-12-10T02:00:00Z',
          },
        ],
      })
      // getLatestSnapshot fallback
      .mockResolvedValueOnce({
        rows: [
          {
            snapshot_date: '2026-12-10',
            easy_count: 8,
            medium_count: 3,
            hard_count: 1,
            source: 'synced',
          },
        ],
      })
      // 2nd manualSync getAccount
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'acc-1',
            student_id: 'stu-1',
            platform: 'leetcode',
            username: 'aarav_lc',
            verified_at: '2026-12-10T00:00:00Z',
            last_synced_at: '2026-12-10T02:00:00Z',
          },
        ],
      });

    const { service } = createService(dbQuery, {
      fetchSolvedCounts: jest
        .fn()
        .mockRejectedValue(new ExternalSyncError('LeetCode unavailable', 'UPSTREAM_UNAVAILABLE')),
    });

    const fallback = await service.manualSyncLeetCode('stu-1');
    expect(fallback.synced).toBe(false);
    expect(fallback.stale).toBe(true);
    expect(fallback.lastUpdated).toBe('2026-12-10T02:00:00Z');
    expect(fallback.snapshot).toEqual(
      expect.objectContaining({ easy: 8, medium: 3, hard: 1, source: 'synced' }),
    );

    await expect(service.manualSyncLeetCode('stu-1')).rejects.toThrow(HttpException);
  });

  it('links GitHub username & accountId to logged-in student, prevents cross-student reuse, and rejects replay', async () => {
    const dbQuery = jest
      .fn()
      // existingOwner check -> none
      .mockResolvedValueOnce({ rows: [] })
      // insert external_accounts
      .mockResolvedValueOnce({ rows: [] })
      // syncStudentGitHub -> getAccount
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'acc-gh-1',
            student_id: 'stu-1',
            platform: 'github',
            username: 'octocat',
            oauth_connected: true,
          },
        ],
      })
      // upsert github_stats & update external_accounts
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      // second student attempt -> existingOwner found
      .mockResolvedValueOnce({ rows: [{ student_id: 'stu-1' }] });

    const { service } = createService(
      dbQuery,
      {},
      {
        exchangeCodeForUser: jest
          .fn()
          .mockResolvedValue({ username: 'octocat', accountId: '583231' }),
      },
    );

    const { url } = await service.getGitHubConnectUrl('stu-1');
    const state1 = new URL(url).searchParams.get('state')!;
    const linked = await service.handleGitHubCallback('oauth-code-1', state1);
    expect(linked).toEqual({ username: 'octocat', accountId: '583231' });

    // Reusing the exact same OAuth state must fail
    await expect(service.handleGitHubCallback('oauth-code-1', state1)).rejects.toThrow(
      UnprocessableEntityException,
    );

    // Different student trying to link the same GitHub accountId must fail with ConflictException
    const { url: url2 } = await service.getGitHubConnectUrl('stu-2');
    const state2 = new URL(url2).searchParams.get('state')!;
    await expect(service.handleGitHubCallback('oauth-code-2', state2)).rejects.toThrow(
      ConflictException,
    );

    // Disconnecting GitHub clears external_accounts and github_stats
    await service.disconnectAccount('stu-1', 'github');
    expect(dbQuery).toHaveBeenCalledWith(expect.stringContaining('DELETE FROM github_stats'), [
      'stu-1',
    ]);
  });
});

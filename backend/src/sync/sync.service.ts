import {
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  UnprocessableEntityException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as crypto from 'node:crypto';
import { RateLimiterService } from '../common/services/rate-limiter.service';
import { AppConfigService } from '../config/app-config.service';
import { PLATFORM_CONFIG } from '../config/platform.config';
import { DatabaseService } from '../database/database.service';
import { toIstDateString } from '../streaks/streak.calculator';
import { StreaksService } from '../streaks/streaks.service';
import { GitHubAdapter } from './adapters/github.adapter';
import { ExternalSyncError, LeetCodeAdapter } from './adapters/leetcode.adapter';

interface ExternalAccountRow {
  id: string;
  student_id: string;
  platform: 'leetcode' | 'github';
  username: string;
  verification_code: string | null;
  verified_at: string | null;
  last_synced_at: string | null;
  oauth_connected: boolean;
}

export interface SnapshotResult {
  snapshotDate: string;
  easy: number;
  medium: number;
  hard: number;
  source: 'synced' | 'manual';
}

@Injectable()
export class SyncService {
  private readonly logger = new Logger(SyncService.name);
  private readonly consumedGitHubNonces = new Map<string, number>();

  constructor(
    private readonly db: DatabaseService,
    private readonly leetCodeAdapter: LeetCodeAdapter,
    private readonly gitHubAdapter: GitHubAdapter,
    private readonly rateLimiter: RateLimiterService,
    private readonly jwtService: JwtService,
    private readonly config: AppConfigService,
    @Optional() private readonly streaksService?: StreaksService,
  ) {}

  async startLeetCodeVerification(
    studentId: string,
    usernameInput: string,
  ): Promise<{ username: string; verificationCode: string }> {
    const username = usernameInput.trim();
    const verificationCode = `CCP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    await this.db.query(
      `INSERT INTO external_accounts (student_id, platform, username, verification_code, verified_at)
       VALUES ($1, 'leetcode', $2, $3, NULL)
       ON CONFLICT (student_id, platform)
       DO UPDATE SET username = EXCLUDED.username,
                     verification_code = EXCLUDED.verification_code,
                     verified_at = NULL,
                     updated_at = NOW()`,
      [studentId, username, verificationCode],
    );

    return { username, verificationCode };
  }

  async verifyLeetCodeAccount(studentId: string): Promise<{
    verified: boolean;
    username: string;
    snapshot: SnapshotResult | null;
    warning?: string;
  }> {
    const account = await this.getAccount(studentId, 'leetcode');
    if (!account || !account.verification_code) {
      throw new UnprocessableEntityException('Start LeetCode verification first');
    }

    let matched = false;
    try {
      matched = await this.leetCodeAdapter.verifyBioCode(
        account.username,
        account.verification_code,
      );
    } catch (error) {
      if (error instanceof ExternalSyncError && error.code === 'USER_NOT_FOUND') {
        throw new NotFoundException(error.message);
      }
      throw new UnprocessableEntityException(
        error instanceof Error ? error.message : 'Could not reach LeetCode to verify bio code',
      );
    }

    if (!matched) {
      throw new UnprocessableEntityException(
        `Verification code ${account.verification_code} was not found in LeetCode bio`,
      );
    }

    await this.db.query(
      `UPDATE external_accounts SET verified_at = NOW(), updated_at = NOW() WHERE id = $1`,
      [account.id],
    );

    const syncResult = await this.syncStudentLeetCode(studentId);
    return {
      verified: true,
      username: account.username,
      snapshot: syncResult.snapshot,
      ...(syncResult.warning ? { warning: syncResult.warning } : {}),
    };
  }

  async manualSyncLeetCode(studentId: string): Promise<{
    synced: boolean;
    stale: boolean;
    snapshot: SnapshotResult | null;
    lastUpdated: string | null;
    warning?: string;
  }> {
    const account = await this.getAccount(studentId, 'leetcode');
    if (!account || !account.verified_at) {
      throw new UnprocessableEntityException('Verify your LeetCode account before syncing');
    }

    const rateKey = `manual_sync:leetcode:${studentId}`;
    const limit = await this.rateLimiter.consume(
      rateKey,
      1,
      PLATFORM_CONFIG.rateLimits.manualSyncCooldownSeconds,
    );

    if (!limit.allowed) {
      throw new HttpException(
        `Manual sync is limited to once per hour. Try again in ${limit.retryAfterSeconds} seconds.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return this.syncStudentLeetCode(studentId);
  }

  async syncStudentLeetCode(studentId: string): Promise<{
    synced: boolean;
    stale: boolean;
    snapshot: SnapshotResult | null;
    lastUpdated: string | null;
    warning?: string;
  }> {
    const account = await this.getAccount(studentId, 'leetcode');
    if (!account || !account.verified_at) {
      return { synced: false, stale: true, snapshot: null, lastUpdated: null };
    }

    try {
      const counts = await this.leetCodeAdapter.fetchSolvedCounts(account.username);
      const todayIst = toIstDateString(new Date());

      await this.db.query(
        `INSERT INTO leetcode_snapshots (student_id, snapshot_date, easy_count, medium_count, hard_count, source)
         VALUES ($1, $2::date, $3, $4, $5, 'synced')
         ON CONFLICT (student_id, snapshot_date)
         DO UPDATE SET easy_count = EXCLUDED.easy_count,
                       medium_count = EXCLUDED.medium_count,
                       hard_count = EXCLUDED.hard_count,
                       source = 'synced'`,
        [studentId, todayIst, counts.easy, counts.medium, counts.hard],
      );

      const nowIso = new Date().toISOString();
      await this.db.query(
        `UPDATE external_accounts SET last_synced_at = $1, updated_at = NOW() WHERE id = $2`,
        [nowIso, account.id],
      );

      // Phase 3: also store recent accepted slugs & auto-tick matching LeetCode roadmap items
      const recent = await this.leetCodeAdapter.fetchRecentAcceptedSubmissions(account.username);
      if (recent.length > 0) {
        for (const sub of recent) {
          await this.db.query(
            `INSERT INTO solved_leetcode_slugs (student_id, problem_slug, solved_at)
             VALUES ($1, $2, TO_TIMESTAMP($3))
             ON CONFLICT (student_id, problem_slug) DO NOTHING`,
            [studentId, sub.titleSlug, sub.timestamp],
          );
        }

        await this.db.query(
          `INSERT INTO student_roadmap_progress (student_id, roadmap_item_id, completed_via)
           SELECT $1, r.id, 'auto_sync'
           FROM roadmap_items r
           JOIN solved_leetcode_slugs s ON s.student_id = $1 AND s.problem_slug = r.problem_slug
           WHERE r.source_platform = 'leetcode'
           ON CONFLICT (student_id, roadmap_item_id) DO NOTHING`,
          [studentId],
        );
      }

      if (this.streaksService) {
        try {
          await this.streaksService.evaluateStudentForDate(studentId, todayIst);
        } catch {
          // Non-fatal if streak record missing in mocked unit tests
        }
      }

      return {
        synced: true,
        stale: false,
        snapshot: {
          snapshotDate: todayIst,
          easy: counts.easy,
          medium: counts.medium,
          hard: counts.hard,
          source: 'synced',
        },
        lastUpdated: nowIso,
      };
    } catch (error) {
      const warning = error instanceof Error ? error.message : 'LeetCode sync failed';
      this.logger.warn(`LeetCode sync fallback for student ${studentId}: ${warning}`);

      const cached = await this.getLatestSnapshot(studentId);
      return {
        synced: false,
        stale: true,
        snapshot: cached,
        lastUpdated: account.last_synced_at,
        warning,
      };
    }
  }

  async syncAllVerifiedLeetCodeAccounts(): Promise<{
    total: number;
    succeeded: number;
    failed: number;
  }> {
    const res = await this.db.query<{ student_id: string }>(
      `SELECT ea.student_id
       FROM external_accounts ea
       JOIN users u ON u.id = ea.student_id
       WHERE ea.platform = 'leetcode' AND ea.verified_at IS NOT NULL AND u.status = 'active'`,
    );

    let succeeded = 0;
    let failed = 0;
    for (const row of res.rows) {
      const result = await this.syncStudentLeetCode(row.student_id);
      if (result.synced) {
        succeeded += 1;
      } else {
        failed += 1;
      }
    }

    return { total: res.rows.length, succeeded, failed };
  }

  async disconnectAccount(studentId: string, platform: 'leetcode' | 'github'): Promise<void> {
    await this.db.query(`DELETE FROM external_accounts WHERE student_id = $1 AND platform = $2`, [
      studentId,
      platform,
    ]);
    if (platform === 'github') {
      await this.db.query(`DELETE FROM github_stats WHERE student_id = $1`, [studentId]);
    }
  }

  async getGitHubConnectUrl(studentId: string): Promise<{ url: string }> {
    const nonce = crypto.randomUUID();
    const state = await this.jwtService.signAsync(
      { studentId, purpose: 'github_oauth', nonce },
      { secret: this.config.jwtSecret, expiresIn: '10m' },
    );
    return { url: this.gitHubAdapter.buildAuthorizeUrl(state) };
  }

  async handleGitHubCallback(
    code: string,
    state: string,
  ): Promise<{ username: string; accountId: string }> {
    const now = Date.now();
    for (const [n, exp] of this.consumedGitHubNonces.entries()) {
      if (exp < now) {
        this.consumedGitHubNonces.delete(n);
      }
    }

    let payload: { studentId: string; purpose: string; nonce?: string; exp?: number };
    try {
      payload = await this.jwtService.verifyAsync<{
        studentId: string;
        purpose: string;
        nonce?: string;
        exp?: number;
      }>(state, {
        secret: this.config.jwtSecret,
      });
    } catch {
      throw new UnprocessableEntityException('Invalid or expired GitHub OAuth state');
    }

    if (payload.purpose !== 'github_oauth' || !payload.studentId || !payload.nonce) {
      throw new UnprocessableEntityException('Invalid GitHub OAuth state payload');
    }

    if (this.consumedGitHubNonces.has(payload.nonce)) {
      throw new UnprocessableEntityException('GitHub OAuth state has already been used');
    }
    this.consumedGitHubNonces.set(
      payload.nonce,
      payload.exp ? payload.exp * 1000 : now + 10 * 60 * 1000,
    );

    const { username, accountId } = await this.gitHubAdapter.exchangeCodeForUser(code);

    const existingOwner = await this.db.query<{ student_id: string }>(
      `SELECT student_id
       FROM external_accounts
       WHERE platform = 'github'
         AND student_id <> $1
         AND (external_user_id = $2 OR LOWER(username) = LOWER($3))
       LIMIT 1`,
      [payload.studentId, accountId, username],
    );
    if (existingOwner.rows.length > 0) {
      throw new ConflictException(
        'This GitHub account is already linked to another student account.',
      );
    }

    try {
      await this.db.query(
        `INSERT INTO external_accounts (student_id, platform, username, external_user_id, verified_at, oauth_connected)
         VALUES ($1, 'github', $2, $3, NOW(), TRUE)
         ON CONFLICT (student_id, platform)
         DO UPDATE SET username = EXCLUDED.username,
                       external_user_id = EXCLUDED.external_user_id,
                       verified_at = NOW(),
                       oauth_connected = TRUE,
                       updated_at = NOW()`,
        [payload.studentId, username, accountId],
      );
    } catch (error) {
      const pgErr = error as { code?: string };
      if (pgErr?.code === '23505') {
        throw new ConflictException(
          'This GitHub account is already linked to another student account.',
        );
      }
      throw error;
    }

    await this.syncStudentGitHub(payload.studentId);

    return { username, accountId };
  }

  async connectGitHubByUsername(
    studentId: string,
    usernameInput: string,
  ): Promise<{ username: string; publicRepos: number; totalCommits: number }> {
    const username = usernameInput.trim();
    const stats = await this.gitHubAdapter.fetchPublicStats(username);

    await this.db.query(
      `INSERT INTO external_accounts (student_id, platform, username, verified_at, oauth_connected)
       VALUES ($1, 'github', $2, NOW(), FALSE)
       ON CONFLICT (student_id, platform)
       DO UPDATE SET username = EXCLUDED.username,
                     verified_at = NOW(),
                     updated_at = NOW()`,
      [studentId, username],
    );

    await this.db.query(
      `INSERT INTO github_stats (student_id, username, public_repos, total_commits, languages, repositories, avatar_url, profile_bio, recent_activity, last_synced_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), NOW())
       ON CONFLICT (student_id)
       DO UPDATE SET username = EXCLUDED.username,
                     public_repos = EXCLUDED.public_repos,
                     total_commits = EXCLUDED.total_commits,
                     languages = EXCLUDED.languages,
                     repositories = EXCLUDED.repositories,
                     avatar_url = EXCLUDED.avatar_url,
                     profile_bio = EXCLUDED.profile_bio,
                     recent_activity = EXCLUDED.recent_activity,
                     last_synced_at = NOW(),
                     updated_at = NOW()`,
      [
        studentId,
        username,
        stats.publicRepos,
        stats.totalCommits,
        JSON.stringify(stats.languages),
        JSON.stringify(stats.repositories),
        stats.avatarUrl,
        stats.profileBio,
        JSON.stringify(stats.recentActivity),
      ],
    );

    return {
      username,
      publicRepos: stats.publicRepos,
      totalCommits: stats.totalCommits,
    };
  }

  async syncStudentGitHub(studentId: string): Promise<{
    synced: boolean;
    publicRepos: number;
    totalCommits: number;
  }> {
    const account = await this.getAccount(studentId, 'github');
    if (!account) {
      return { synced: false, publicRepos: 0, totalCommits: 0 };
    }

    try {
      const stats = await this.gitHubAdapter.fetchPublicStats(account.username);
      await this.db.query(
        `INSERT INTO github_stats (student_id, username, public_repos, total_commits, languages, repositories, avatar_url, profile_bio, recent_activity, last_synced_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), NOW())
         ON CONFLICT (student_id)
         DO UPDATE SET username = EXCLUDED.username,
                       public_repos = EXCLUDED.public_repos,
                       total_commits = EXCLUDED.total_commits,
                       languages = EXCLUDED.languages,
                       repositories = EXCLUDED.repositories,
                       avatar_url = EXCLUDED.avatar_url,
                       profile_bio = EXCLUDED.profile_bio,
                       recent_activity = EXCLUDED.recent_activity,
                       last_synced_at = NOW(),
                       updated_at = NOW()`,
        [
          studentId,
          account.username,
          stats.publicRepos,
          stats.totalCommits,
          JSON.stringify(stats.languages),
          JSON.stringify(stats.repositories),
          stats.avatarUrl ?? '',
          stats.profileBio ?? '',
          JSON.stringify(stats.recentActivity ?? []),
        ],
      );

      await this.db.query(
        `UPDATE external_accounts SET last_synced_at = NOW(), updated_at = NOW() WHERE id = $1`,
        [account.id],
      );

      return { synced: true, publicRepos: stats.publicRepos, totalCommits: stats.totalCommits };
    } catch (error) {
      this.logger.warn(
        `GitHub stats sync failed for ${studentId}: ${
          error instanceof Error ? error.message : 'unknown'
        }`,
      );
      return { synced: false, publicRepos: 0, totalCommits: 0 };
    }
  }

  async syncAllConnectedGitHubAccounts(): Promise<number> {
    const res = await this.db.query<{ student_id: string }>(
      `SELECT ea.student_id
       FROM external_accounts ea
       JOIN users u ON u.id = ea.student_id
       WHERE ea.platform = 'github' AND ea.verified_at IS NOT NULL AND u.status = 'active'`,
    );
    let synced = 0;
    for (const row of res.rows) {
      const r = await this.syncStudentGitHub(row.student_id);
      if (r.synced) synced += 1;
    }
    return synced;
  }

  async getLatestSnapshot(studentId: string): Promise<SnapshotResult | null> {
    const res = await this.db.query<{
      snapshot_date: string;
      easy_count: number;
      medium_count: number;
      hard_count: number;
      source: 'synced' | 'manual';
    }>(
      `SELECT TO_CHAR(snapshot_date, 'YYYY-MM-DD') AS snapshot_date,
              easy_count, medium_count, hard_count, source
       FROM leetcode_snapshots
       WHERE student_id = $1
       ORDER BY snapshot_date DESC
       LIMIT 1`,
      [studentId],
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      snapshotDate: row.snapshot_date,
      easy: row.easy_count,
      medium: row.medium_count,
      hard: row.hard_count,
      source: row.source,
    };
  }

  private async getAccount(
    studentId: string,
    platform: 'leetcode' | 'github',
  ): Promise<ExternalAccountRow | null> {
    const res = await this.db.query<ExternalAccountRow>(
      `SELECT id, student_id, platform, username, verification_code, verified_at, last_synced_at, oauth_connected
       FROM external_accounts
       WHERE student_id = $1 AND platform = $2`,
      [studentId, platform],
    );
    return res.rows[0] ?? null;
  }
}

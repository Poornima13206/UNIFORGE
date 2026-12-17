import {
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
  UnprocessableEntityException,
} from '@nestjs/common';
import { PLATFORM_CONFIG } from '../config/platform.config';
import { DatabaseService } from '../database/database.service';
import { NotificationsService } from '../notifications/notifications.service';

export function computeLevelFromXp(totalXp: number): number {
  return Math.floor(Math.max(0, totalXp) / PLATFORM_CONFIG.xp.levelStep) + 1;
}

const DEFAULT_CHARACTERS = [
  {
    name: 'Byte',
    rarity: 'common',
    price: PLATFORM_CONFIG.characterPrices.byte,
    minLevel: 1,
    assetKey: 'byte',
    description: 'The Beginner — Energetic starter coder building daily habits and fundamentals.',
  },
  {
    name: 'Code Ninja',
    rarity: 'rare',
    price: PLATFORM_CONFIG.characterPrices.codeNinja,
    minLevel: 1,
    assetKey: 'code-ninja',
    description: 'Stealthy problem solver slicing cleanly through arrays, strings, and algorithms.',
  },
  {
    name: 'Astro Coder',
    rarity: 'epic',
    price: PLATFORM_CONFIG.characterPrices.astroCoder,
    minLevel: 1,
    assetKey: 'astro-coder',
    description: 'Cosmic explorer conquering graphs, shortest paths, and dynamic trees.',
  },
  {
    name: 'Tech Wizard',
    rarity: 'epic',
    price: PLATFORM_CONFIG.characterPrices.techWizard,
    minLevel: 1,
    assetKey: 'tech-wizard',
    description:
      'Arcane specialist mastering dynamic programming, system architecture, and optimization.',
  },
  {
    name: 'Cyber Guardian',
    rarity: 'legendary',
    price: PLATFORM_CONFIG.characterPrices.cyberGuardian,
    minLevel: 1,
    assetKey: 'cyber-guardian',
    description:
      'Elite campus sentinel representing full-stack mastery, research, and hackathon leadership.',
  },
];

const CURATED_ASSET_KEYS = new Set(DEFAULT_CHARACTERS.map((c) => c.assetKey));

const DEFAULT_BADGES = [
  {
    code: 'FIRST_COMMIT',
    name: 'First Commit',
    description: 'Recorded your first commit on a synced GitHub profile',
    criteriaType: 'github_commits',
    threshold: 1,
  },
  {
    code: 'DSA_CHAMPION',
    name: 'DSA Champion',
    description: 'Completed 10 or more DSA roadmap items',
    criteriaType: 'roadmap_completed',
    threshold: 10,
  },
  {
    code: 'STREAK_7',
    name: '7-Day Streak',
    description: 'Maintained a 7-day coding streak in IST',
    criteriaType: 'longest_streak',
    threshold: 7,
  },
  {
    code: 'QUIZ_MASTER',
    name: 'Quiz Master',
    description: 'Scored 80%+ on a quiz or completed 3+ core CS quizzes',
    criteriaType: 'quiz_mastery',
    threshold: 1,
  },
  {
    code: 'PROJECT_BUILDER',
    name: 'Project Builder',
    description: 'Completed an approved project or portfolio build',
    criteriaType: 'projects_completed',
    threshold: 1,
  },
  {
    code: 'HACKATHON_EXPLORER',
    name: 'Hackathon Explorer',
    description: 'Earned an approved or recorded hackathon participation',
    criteriaType: 'hackathons_participated',
    threshold: 1,
  },
];

@Injectable()
export class RewardsService {
  constructor(
    private readonly db: DatabaseService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  private async ensureCatalogSeeded(studentId: string): Promise<void> {
    // Upsert all 5 curated characters so pricing and visuals match configuration
    for (const c of DEFAULT_CHARACTERS) {
      await this.db.query(
        `INSERT INTO characters (name, rarity, price, min_level, asset_key, description, is_placeholder)
         SELECT $1::text, $2::text, $3::integer, $4::integer, $5::text, $6::text, FALSE
         WHERE NOT EXISTS (SELECT 1 FROM characters WHERE asset_key = $5::text OR name = $1::text)`,
        [c.name, c.rarity, c.price, c.minLevel, c.assetKey, c.description],
      );
      await this.db.query(
        `UPDATE characters
         SET name = $1, rarity = $2, price = $3, min_level = $4, asset_key = $5, description = $6, is_placeholder = FALSE
         WHERE asset_key = $5 OR name = $1`,
        [c.name, c.rarity, c.price, c.minLevel, c.assetKey, c.description],
      );
    }

    // Remove legacy unowned placeholder seed characters so the Character Store presents a clean curated lineup
    await this.db.query(
      `DELETE FROM characters c
       WHERE c.asset_key <> ALL($1::text[])
         AND NOT EXISTS (SELECT 1 FROM student_characters sc WHERE sc.character_id = c.id)`,
      [Array.from(CURATED_ASSET_KEYS)],
    );

    // Upsert the curated badges
    for (const b of DEFAULT_BADGES) {
      await this.db.query(
        `INSERT INTO badges (code, name, description, criteria_type, threshold)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (code) DO UPDATE
           SET name = EXCLUDED.name,
               description = EXCLUDED.description,
               criteria_type = EXCLUDED.criteria_type,
               threshold = EXCLUDED.threshold`,
        [b.code, b.name, b.description, b.criteriaType, b.threshold],
      );
    }

    // Automatically unlock and equip Byte (Free starter character) for first-time students
    const starter = await this.db.query<{ id: string }>(
      `SELECT id FROM characters WHERE asset_key = 'byte' LIMIT 1`,
    );
    if (starter.rows[0]) {
      const ownedAny = await this.db.query<{ cnt: string }>(
        `SELECT COUNT(*) AS cnt FROM student_characters WHERE student_id = $1`,
        [studentId],
      );
      const isEquippedDefault = Number(ownedAny.rows[0]?.cnt ?? 0) === 0;
      await this.db.query(
        `INSERT INTO student_characters (student_id, character_id, is_equipped)
         VALUES ($1, $2, $3)
         ON CONFLICT (student_id, character_id) DO NOTHING`,
        [studentId, starter.rows[0].id, isEquippedDefault],
      );
    }
  }

  async getCoinBalance(studentId: string): Promise<number> {
    const res = await this.db.query<{ balance: string }>(
      `SELECT COALESCE(SUM(amount), 0) AS balance FROM coin_ledger WHERE student_id = $1`,
      [studentId],
    );
    return Number(res.rows[0]?.balance ?? 0);
  }

  async getRewardsOverview(studentId: string) {
    await this.ensureCatalogSeeded(studentId);
    await this.evaluateBadges(studentId).catch(() => undefined);

    const [
      balance,
      totalsRes,
      ledgerRes,
      xpRes,
      badgesRes,
      earnedBadgesRes,
      catalogRes,
      ownedRes,
      streakRes,
      quizRes,
      snapRes,
      rankRes,
    ] = await Promise.all([
      this.getCoinBalance(studentId),
      this.db.query<{ earned: string; spent: string }>(
        `SELECT COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0)::text AS earned,
                COALESCE(SUM(CASE WHEN amount < 0 THEN -amount ELSE 0 END), 0)::text AS spent
         FROM coin_ledger
         WHERE student_id = $1`,
        [studentId],
      ),
      this.db.query<{ id: string; amount: number; reason: string; created_at: string }>(
        `SELECT id, amount, reason, created_at
         FROM coin_ledger
         WHERE student_id = $1
         ORDER BY created_at DESC
         LIMIT 100`,
        [studentId],
      ),
      this.db.query<{ total_xp: number; level: number }>(
        `SELECT total_xp, level FROM student_xp WHERE student_id = $1`,
        [studentId],
      ),
      this.db.query<{
        id: string;
        code: string;
        name: string;
        description: string;
        criteria_type: string;
        threshold: number;
      }>(
        `SELECT id, code, name, description, criteria_type, threshold
         FROM badges
         ORDER BY CASE code
           WHEN 'FIRST_COMMIT' THEN 1
           WHEN 'DSA_CHAMPION' THEN 2
           WHEN 'STREAK_7' THEN 3
           WHEN 'QUIZ_MASTER' THEN 4
           WHEN 'PROJECT_BUILDER' THEN 5
           WHEN 'HACKATHON_EXPLORER' THEN 6
           ELSE 99
         END, name ASC`,
      ),
      this.db.query<{ badge_id: string; awarded_at: string }>(
        `SELECT badge_id, awarded_at FROM student_badges WHERE student_id = $1`,
        [studentId],
      ),
      this.db.query<{
        id: string;
        name: string;
        rarity: string;
        price: number;
        min_level: number;
        asset_key: string;
        description: string;
        is_placeholder: boolean;
      }>(
        `SELECT id, name, rarity, price, COALESCE(min_level, 1) AS min_level, asset_key,
                COALESCE(description, '') AS description, is_placeholder
         FROM characters
         ORDER BY price ASC, name ASC`,
      ),
      this.db.query<{ character_id: string; is_equipped: boolean; unlocked_at: string }>(
        `SELECT character_id, is_equipped, unlocked_at FROM student_characters WHERE student_id = $1`,
        [studentId],
      ),
      this.db.query<{ current_streak: number; longest_streak: number }>(
        `SELECT current_streak, longest_streak FROM streaks WHERE student_id = $1`,
        [studentId],
      ),
      this.db.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM quiz_attempts WHERE student_id = $1 AND submitted_at IS NOT NULL`,
        [studentId],
      ),
      this.db.query<{ total: number }>(
        `SELECT (easy_count + medium_count + hard_count) AS total
         FROM leetcode_snapshots WHERE student_id = $1 ORDER BY snapshot_date DESC LIMIT 1`,
        [studentId],
      ),
      this.db.query<{
        user_id: string;
        points: number;
      }>(
        `SELECT s.user_id,
                COALESCE(
                  (SELECT (ls.easy_count * $1 + ls.medium_count * $2 + ls.hard_count * $3)
                   FROM leetcode_snapshots ls
                   WHERE ls.student_id = s.user_id
                   ORDER BY ls.snapshot_date DESC LIMIT 1),
                  0
                ) AS points
         FROM students s
         JOIN users u ON u.id = s.user_id
         WHERE u.status = 'active'
         ORDER BY points DESC, s.usn ASC`,
        [
          PLATFORM_CONFIG.scoring.leetcodePoints.easy,
          PLATFORM_CONFIG.scoring.leetcodePoints.medium,
          PLATFORM_CONFIG.scoring.leetcodePoints.hard,
        ],
      ),
    ]);

    const ownedMap = new Map(ownedRes.rows.map((o) => [o.character_id, o]));
    const earnedBadgeMap = new Map(earnedBadgesRes.rows.map((b) => [b.badge_id, b.awarded_at]));
    const totalXp = xpRes.rows[0]?.total_xp ?? 0;
    const level = xpRes.rows[0]?.level ?? computeLevelFromXp(totalXp);
    const levelStep = PLATFORM_CONFIG.xp.levelStep;
    const xpIntoLevel = totalXp % levelStep;

    const characters = catalogRes.rows.map((c) => {
      const owned = ownedMap.get(c.id);
      const minLevel = Number(c.min_level ?? 1);
      return {
        id: c.id,
        name: c.name,
        rarity: c.rarity,
        price: c.price,
        minLevel,
        assetKey: c.asset_key,
        description: c.description,
        isPlaceholder: c.is_placeholder,
        owned: Boolean(owned),
        equipped: Boolean(owned?.is_equipped),
        eligibleByLevel: level >= minLevel,
        canUnlockNow: !owned && balance >= c.price,
      };
    });

    const equippedCharacter = characters.find((c) => c.equipped) ?? characters[0] ?? null;
    const nextUnlockableCharacter = characters.find((c) => !c.owned) ?? null;

    const rankIdx = rankRes.rows.findIndex((r) => r.user_id === studentId);
    const collegeRank = rankIdx >= 0 ? rankIdx + 1 : null;

    return {
      coinBalance: balance,
      coinsEarned: Number(totalsRes.rows[0]?.earned ?? 0),
      coinsSpent: Number(totalsRes.rows[0]?.spent ?? 0),
      studentStats: {
        currentStreak: streakRes.rows[0]?.current_streak ?? 0,
        longestStreak: streakRes.rows[0]?.longest_streak ?? 0,
        collegeRank,
        totalStudents: rankRes.rows.length,
        leetcodeSolved: Number(snapRes.rows[0]?.total ?? 0),
        quizzesCompleted: Number(quizRes.rows[0]?.cnt ?? 0),
      },
      rewardRules: [
        {
          key: 'dailyStreak',
          activity: 'Daily qualifying coding streak',
          coins: PLATFORM_CONFIG.coins.dailyStreak,
        },
        {
          key: 'sevenDayStreak',
          activity: '7 consecutive days streak bonus',
          coins: PLATFORM_CONFIG.coins.sevenDayStreak,
        },
        {
          key: 'thirtyDayStreak',
          activity: '30 consecutive days streak bonus',
          coins: PLATFORM_CONFIG.coins.thirtyDayStreak,
        },
        {
          key: 'approvedHackathonCert',
          activity: 'Approved hackathon certificate',
          coins: PLATFORM_CONFIG.coins.approvedHackathonCert,
        },
        {
          key: 'approvedWorkshopCert',
          activity: 'Approved workshop certificate',
          coins: PLATFORM_CONFIG.coins.approvedWorkshopCert,
        },
        {
          key: 'approvedTechnicalCert',
          activity: 'Approved technical certificate',
          coins: PLATFORM_CONFIG.coins.approvedTechnicalCert,
        },
        {
          key: 'approvedDepartmentContribution',
          activity: 'Approved department contribution',
          coins: PLATFORM_CONFIG.coins.approvedDepartmentContribution,
        },
        {
          key: 'dsaTopicComplete',
          activity: 'Complete a DSA topic',
          coins: PLATFORM_CONFIG.coins.dsaTopicComplete,
        },
        {
          key: 'projectComplete',
          activity: 'Complete an approved project',
          coins: PLATFORM_CONFIG.coins.projectComplete,
        },
        {
          key: 'quizTier90',
          activity: 'Quiz score 90–100%',
          coins: PLATFORM_CONFIG.coins.quizTier90,
        },
        {
          key: 'quizTier80',
          activity: 'Quiz score 80–89%',
          coins: PLATFORM_CONFIG.coins.quizTier80,
        },
        {
          key: 'quizTier60',
          activity: 'Quiz score 60–79%',
          coins: PLATFORM_CONFIG.coins.quizTier60,
        },
      ],
      xp: {
        totalXp,
        level,
        levelStep,
        xpIntoLevel,
        xpToNextLevel: levelStep - xpIntoLevel,
        nextLevelXp: level * levelStep,
      },
      equippedCharacter,
      nextUnlockableCharacter,
      ledger: ledgerRes.rows,
      badges: badgesRes.rows.map((b) => ({
        ...b,
        earned: earnedBadgeMap.has(b.id),
        awardedAt: earnedBadgeMap.get(b.id) ?? null,
      })),
      characters,
    };
  }

  async awardIdempotentCoins(params: {
    studentId: string;
    amount: number;
    reason: string;
    idempotencyKey: string;
  }): Promise<boolean> {
    if (params.amount === 0) return false;
    const res = await this.db.query(
      `INSERT INTO coin_ledger (student_id, amount, reason, idempotency_key)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (idempotency_key) DO NOTHING
       RETURNING id`,
      [params.studentId, params.amount, params.reason, params.idempotencyKey],
    );
    return res.rows.length > 0;
  }

  async awardIdempotentXp(params: {
    studentId: string;
    amount: number;
    reason: string;
    idempotencyKey: string;
  }): Promise<boolean> {
    if (params.amount <= 0) return false;
    return this.db.withTransaction(async (client) => {
      const prevRes = await client.query<{ level: number }>(
        `SELECT level FROM student_xp WHERE student_id = $1`,
        [params.studentId],
      );
      const prevLevel = prevRes.rows[0]?.level ?? 1;

      const ev = await client.query(
        `INSERT INTO xp_events (student_id, amount, reason, idempotency_key)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (idempotency_key) DO NOTHING
         RETURNING id`,
        [params.studentId, params.amount, params.reason, params.idempotencyKey],
      );
      if (ev.rows.length === 0) return false;

      const sumRes = await client.query<{ total: string }>(
        `SELECT COALESCE(SUM(amount), 0) AS total FROM xp_events WHERE student_id = $1`,
        [params.studentId],
      );
      const totalXp = Number(sumRes.rows[0]?.total ?? 0);
      const level = computeLevelFromXp(totalXp);

      await client.query(
        `INSERT INTO student_xp (student_id, total_xp, level, updated_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (student_id)
         DO UPDATE SET total_xp = EXCLUDED.total_xp, level = EXCLUDED.level, updated_at = NOW()`,
        [params.studentId, totalXp, level],
      );

      if (level > prevLevel && this.notifications) {
        await this.notifications
          .create({
            recipientId: params.studentId,
            type: 'achievement_unlocked',
            title: `Level Up! Reached Level ${level}`,
            body: `You reached Level ${level} (${totalXp} total XP) on Uniforge!`,
          })
          .catch(() => undefined);
      }
      return true;
    });
  }

  async awardDailyRewards(params: {
    studentId: string;
    dateIst: string;
    diffEasy: number;
    diffMedium: number;
    diffHard: number;
    currentStreak: number;
  }): Promise<void> {
    const solvedDelta =
      Math.max(0, params.diffEasy) + Math.max(0, params.diffMedium) + Math.max(0, params.diffHard);

    // Daily qualifying coding streak (+10 coins, max once per IST day)
    if (solvedDelta > 0 || params.currentStreak > 0) {
      await this.awardIdempotentCoins({
        studentId: params.studentId,
        amount: PLATFORM_CONFIG.coins.dailyStreak,
        reason: `Daily Coding Streak (${params.dateIst})`,
        idempotencyKey: `daily_streak_coins:${params.studentId}:${params.dateIst}`,
      });
    }

    const problemCoins =
      Math.max(0, params.diffEasy) * PLATFORM_CONFIG.coins.easy +
      Math.max(0, params.diffMedium) * PLATFORM_CONFIG.coins.medium +
      Math.max(0, params.diffHard) * PLATFORM_CONFIG.coins.hard;

    const xp =
      Math.max(0, params.diffEasy) * PLATFORM_CONFIG.xp.easy +
      Math.max(0, params.diffMedium) * PLATFORM_CONFIG.xp.medium +
      Math.max(0, params.diffHard) * PLATFORM_CONFIG.xp.hard;

    if (problemCoins > 0) {
      await this.awardIdempotentCoins({
        studentId: params.studentId,
        amount: problemCoins,
        reason: `Daily problem-solving bonus (${params.dateIst})`,
        idempotencyKey: `daily_solve_coins:${params.studentId}:${params.dateIst}`,
      });
    }

    if (xp > 0) {
      await this.awardIdempotentXp({
        studentId: params.studentId,
        amount: xp,
        reason: `Daily LeetCode XP (${params.dateIst})`,
        idempotencyKey: `daily_solve_xp:${params.studentId}:${params.dateIst}`,
      });
    }

    // One-time streak milestone bonuses per student per milestone
    if (params.currentStreak >= 7) {
      await this.awardIdempotentCoins({
        studentId: params.studentId,
        amount: PLATFORM_CONFIG.coins.sevenDayStreak,
        reason: '7 consecutive days streak bonus',
        idempotencyKey: `streak_milestone_coins:${params.studentId}:7`,
      });
      await this.awardIdempotentXp({
        studentId: params.studentId,
        amount: PLATFORM_CONFIG.xp.sevenDayStreak,
        reason: '7-day streak XP milestone',
        idempotencyKey: `streak_milestone_xp:${params.studentId}:7`,
      });
    }

    if (params.currentStreak >= 30) {
      await this.awardIdempotentCoins({
        studentId: params.studentId,
        amount: PLATFORM_CONFIG.coins.thirtyDayStreak,
        reason: '30 consecutive days streak bonus',
        idempotencyKey: `streak_milestone_coins:${params.studentId}:30`,
      });
      await this.awardIdempotentXp({
        studentId: params.studentId,
        amount: PLATFORM_CONFIG.xp.thirtyDayStreak,
        reason: '30-day streak XP milestone',
        idempotencyKey: `streak_milestone_xp:${params.studentId}:30`,
      });
    }

    await this.evaluateBadges(params.studentId);
  }

  async unlockCharacter(
    studentId: string,
    characterId: string,
  ): Promise<{ coinBalance: number; characterName: string }> {
    return this.db.withTransaction(async (client) => {
      // Lock student row so concurrent unlock attempts serialize cleanly and cannot double-spend
      await client.query(`SELECT user_id FROM students WHERE user_id = $1 FOR UPDATE`, [studentId]);

      const charRes = await client.query<{
        id: string;
        name: string;
        price: number;
      }>(`SELECT id, name, price FROM characters WHERE id = $1`, [characterId]);
      const character = charRes.rows[0];
      if (!character) {
        throw new NotFoundException('Character not found');
      }

      const ownedRes = await client.query(
        `SELECT 1 FROM student_characters WHERE student_id = $1 AND character_id = $2`,
        [studentId, characterId],
      );
      if (ownedRes.rows.length > 0) {
        throw new ConflictException('Character already unlocked');
      }

      const balRes = await client.query<{ balance: string }>(
        `SELECT COALESCE(SUM(amount), 0) AS balance FROM coin_ledger WHERE student_id = $1`,
        [studentId],
      );
      const balance = Number(balRes.rows[0]?.balance ?? 0);
      if (balance < character.price) {
        throw new UnprocessableEntityException(
          `Insufficient coins: need ${character.price}, have ${balance}`,
        );
      }

      if (character.price > 0) {
        await client.query(
          `INSERT INTO coin_ledger (student_id, amount, reason, idempotency_key)
           VALUES ($1, $2, $3, $4)`,
          [
            studentId,
            -character.price,
            `Character Purchase: ${character.name}`,
            `unlock_character:${studentId}:${characterId}`,
          ],
        );
      }

      await client.query(
        `INSERT INTO student_characters (student_id, character_id, is_equipped)
         VALUES ($1, $2, FALSE)`,
        [studentId, characterId],
      );

      return { coinBalance: balance - character.price, characterName: character.name };
    });
  }

  async equipCharacter(studentId: string, characterId: string): Promise<void> {
    await this.db.withTransaction(async (client) => {
      const ownedRes = await client.query(
        `SELECT 1 FROM student_characters WHERE student_id = $1 AND character_id = $2`,
        [studentId, characterId],
      );
      if (ownedRes.rows.length === 0) {
        throw new UnprocessableEntityException('Unlock this character before equipping it');
      }

      await client.query(
        `UPDATE student_characters SET is_equipped = FALSE WHERE student_id = $1`,
        [studentId],
      );
      await client.query(
        `UPDATE student_characters SET is_equipped = TRUE WHERE student_id = $1 AND character_id = $2`,
        [studentId, characterId],
      );
    });
  }

  async evaluateBadges(studentId: string): Promise<void> {
    const [
      snapRes,
      streakRes,
      roadmapRes,
      certRes,
      ghRes,
      quizRes,
      projRoadmapRes,
      portfolioRes,
      badgesRes,
    ] = await Promise.all([
      this.db.query<{ total: number }>(
        `SELECT (easy_count + medium_count + hard_count) AS total
         FROM leetcode_snapshots WHERE student_id = $1 ORDER BY snapshot_date DESC LIMIT 1`,
        [studentId],
      ),
      this.db.query<{ longest_streak: number }>(
        `SELECT longest_streak FROM streaks WHERE student_id = $1`,
        [studentId],
      ),
      this.db.query<{ cnt: string }>(
        `SELECT COUNT(*) AS cnt FROM student_roadmap_progress WHERE student_id = $1`,
        [studentId],
      ),
      this.db.query<{ category: string; result: string; title: string }>(
        `SELECT category, result, title FROM certificates WHERE student_id = $1 AND status = 'approved'`,
        [studentId],
      ),
      this.db.query<{ public_repos: number; total_commits: number }>(
        `SELECT public_repos, total_commits FROM github_stats WHERE student_id = $1`,
        [studentId],
      ),
      this.db.query<{ cnt: string; high_cnt: string }>(
        `SELECT COUNT(*)::text AS cnt,
                COUNT(*) FILTER (
                  WHERE total_questions > 0 AND (score::numeric / total_questions) >= 0.80
                )::text AS high_cnt
         FROM quiz_attempts
         WHERE student_id = $1 AND submitted_at IS NOT NULL`,
        [studentId],
      ),
      this.db.query<{ cnt: string }>(
        `SELECT COUNT(*) AS cnt FROM student_project_roadmap WHERE student_id = $1 AND status = 'completed'`,
        [studentId],
      ),
      this.db.query<{ category: string }>(
        `SELECT category FROM student_portfolio_items WHERE student_id = $1`,
        [studentId],
      ),
      this.db.query<{ id: string; criteria_type: string; threshold: number; name: string }>(
        `SELECT id, criteria_type, threshold, name FROM badges`,
      ),
    ]);

    const totalSolved = Number(snapRes.rows[0]?.total ?? 0);
    const roadmapDone = Number(roadmapRes.rows[0]?.cnt ?? 0);
    const portfolioProjects = portfolioRes.rows.filter(
      (p) => p.category === 'project' || p.category === 'github_repo',
    ).length;
    const hackathonsApproved = certRes.rows.filter(
      (c) => c.category === 'hackathon' || /\bhackathon\b/i.test(c.title),
    ).length;
    const hackathonWins = certRes.rows.filter(
      (c) =>
        (c.category === 'hackathon' || /\bhackathon\b/i.test(c.title)) && c.result === 'winner',
    ).length;
    const portfolioHackathons = portfolioRes.rows.filter((p) => p.category === 'hackathon').length;
    const researchCount = portfolioRes.rows.filter(
      (p) => p.category === 'research_paper' || p.category === 'publication',
    ).length;
    const quizzesSubmitted = Number(quizRes.rows[0]?.cnt ?? 0);
    const quizzesHigh = Number(quizRes.rows[0]?.high_cnt ?? 0);

    const metrics: Record<string, number> = {
      total_solved: totalSolved,
      first_dsa: totalSolved + roadmapDone,
      longest_streak: Number(streakRes.rows[0]?.longest_streak ?? 0),
      roadmap_completed: roadmapDone,
      approved_certs: certRes.rows.length,
      github_commits: Number(ghRes.rows[0]?.total_commits ?? 0),
      github_repos: Number(ghRes.rows[0]?.public_repos ?? 0),
      quizzes_completed: quizzesSubmitted,
      quiz_mastery: quizzesHigh > 0 || quizzesSubmitted >= 3 ? 1 : 0,
      projects_completed: Number(projRoadmapRes.rows[0]?.cnt ?? 0) + portfolioProjects,
      hackathons_participated: hackathonsApproved + portfolioHackathons,
      hackathons_won: hackathonWins,
      research_papers: researchCount,
    };

    for (const badge of badgesRes.rows) {
      const currentValue = metrics[badge.criteria_type] ?? 0;
      if (currentValue >= badge.threshold) {
        const ins = await this.db.query(
          `INSERT INTO student_badges (student_id, badge_id)
           VALUES ($1, $2)
           ON CONFLICT (student_id, badge_id) DO NOTHING
           RETURNING badge_id`,
          [studentId, badge.id],
        );
        if (ins.rows.length > 0 && this.notifications) {
          await this.notifications
            .create({
              recipientId: studentId,
              type: 'badge_earned',
              title: `Badge Unlocked: ${badge.name}`,
              body: `You met the criteria for the "${badge.name}" badge!`,
              referenceId: badge.id,
            })
            .catch(() => undefined);
        }
      }
    }
  }
}

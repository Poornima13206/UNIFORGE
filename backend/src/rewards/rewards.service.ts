import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { PLATFORM_CONFIG } from '../config/platform.config';
import { DatabaseService } from '../database/database.service';

export function computeLevelFromXp(totalXp: number): number {
  return Math.floor(Math.max(0, totalXp) / PLATFORM_CONFIG.xp.levelStep) + 1;
}

@Injectable()
export class RewardsService {
  constructor(private readonly db: DatabaseService) {}

  async getCoinBalance(studentId: string): Promise<number> {
    const res = await this.db.query<{ balance: string }>(
      `SELECT COALESCE(SUM(amount), 0) AS balance FROM coin_ledger WHERE student_id = $1`,
      [studentId],
    );
    return Number(res.rows[0]?.balance ?? 0);
  }

  async getRewardsOverview(studentId: string) {
    const [balance, ledgerRes, xpRes, badgesRes, earnedBadgesRes, catalogRes, ownedRes] =
      await Promise.all([
        this.getCoinBalance(studentId),
        this.db.query<{ id: string; amount: number; reason: string; created_at: string }>(
          `SELECT id, amount, reason, created_at FROM coin_ledger WHERE student_id = $1 ORDER BY created_at DESC LIMIT 50`,
          [studentId],
        ),
        this.db.query<{ total_xp: number; level: number }>(
          `SELECT total_xp, level FROM student_xp WHERE student_id = $1`,
          [studentId],
        ),
        this.db.query<{ id: string; code: string; name: string; description: string }>(
          `SELECT id, code, name, description FROM badges ORDER BY threshold ASC`,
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
          asset_key: string;
          is_placeholder: boolean;
        }>(
          `SELECT id, name, rarity, price, asset_key, is_placeholder FROM characters ORDER BY price ASC, name ASC`,
        ),
        this.db.query<{ character_id: string; is_equipped: boolean; unlocked_at: string }>(
          `SELECT character_id, is_equipped, unlocked_at FROM student_characters WHERE student_id = $1`,
          [studentId],
        ),
      ]);

    const ownedMap = new Map(ownedRes.rows.map((o) => [o.character_id, o]));
    const earnedBadgeMap = new Map(earnedBadgesRes.rows.map((b) => [b.badge_id, b.awarded_at]));
    const totalXp = xpRes.rows[0]?.total_xp ?? 0;
    const level = xpRes.rows[0]?.level ?? computeLevelFromXp(totalXp);

    return {
      coinBalance: balance,
      xp: {
        totalXp,
        level,
        nextLevelXp: level * PLATFORM_CONFIG.xp.levelStep,
      },
      ledger: ledgerRes.rows,
      badges: badgesRes.rows.map((b) => ({
        ...b,
        earned: earnedBadgeMap.has(b.id),
        awardedAt: earnedBadgeMap.get(b.id) ?? null,
      })),
      characters: catalogRes.rows.map((c) => {
        const owned = ownedMap.get(c.id);
        return {
          id: c.id,
          name: c.name,
          rarity: c.rarity,
          price: c.price,
          assetKey: c.asset_key,
          isPlaceholder: c.is_placeholder,
          owned: Boolean(owned),
          equipped: Boolean(owned?.is_equipped),
        };
      }),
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
    const coins =
      Math.max(0, params.diffEasy) * PLATFORM_CONFIG.coins.easy +
      Math.max(0, params.diffMedium) * PLATFORM_CONFIG.coins.medium +
      Math.max(0, params.diffHard) * PLATFORM_CONFIG.coins.hard;

    const xp =
      Math.max(0, params.diffEasy) * PLATFORM_CONFIG.xp.easy +
      Math.max(0, params.diffMedium) * PLATFORM_CONFIG.xp.medium +
      Math.max(0, params.diffHard) * PLATFORM_CONFIG.xp.hard;

    if (coins > 0) {
      await this.awardIdempotentCoins({
        studentId: params.studentId,
        amount: coins,
        reason: `Daily LeetCode progress (${params.dateIst})`,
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

    if (params.currentStreak > 0 && params.currentStreak % 7 === 0) {
      await this.awardIdempotentCoins({
        studentId: params.studentId,
        amount: PLATFORM_CONFIG.coins.sevenDayStreak,
        reason: `${params.currentStreak}-day streak milestone`,
        idempotencyKey: `streak_week_coins:${params.studentId}:${params.dateIst}:${params.currentStreak}`,
      });
      await this.awardIdempotentXp({
        studentId: params.studentId,
        amount: PLATFORM_CONFIG.xp.sevenDayStreak,
        reason: `${params.currentStreak}-day streak XP milestone`,
        idempotencyKey: `streak_week_xp:${params.studentId}:${params.dateIst}:${params.currentStreak}`,
      });
    }

    await this.evaluateBadges(params.studentId);
  }

  async unlockCharacter(studentId: string, characterId: string): Promise<{ coinBalance: number }> {
    return this.db.withTransaction(async (client) => {
      // Lock student row so concurrent unlock attempts serialize and cannot double-spend
      await client.query(`SELECT user_id FROM students WHERE user_id = $1 FOR UPDATE`, [studentId]);

      const charRes = await client.query<{ id: string; name: string; price: number }>(
        `SELECT id, name, price FROM characters WHERE id = $1`,
        [characterId],
      );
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

      await client.query(
        `INSERT INTO coin_ledger (student_id, amount, reason, idempotency_key)
         VALUES ($1, $2, $3, $4)`,
        [
          studentId,
          -character.price,
          `Unlocked character: ${character.name}`,
          `unlock_character:${studentId}:${characterId}`,
        ],
      );

      await client.query(
        `INSERT INTO student_characters (student_id, character_id, is_equipped)
         VALUES ($1, $2, FALSE)`,
        [studentId, characterId],
      );

      return { coinBalance: balance - character.price };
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
    const [snapRes, streakRes, roadmapRes, certRes, badgesRes] = await Promise.all([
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
      this.db.query<{ cnt: string }>(
        `SELECT COUNT(*) AS cnt FROM certificates WHERE student_id = $1 AND status = 'approved' AND submission_type = 'certificate'`,
        [studentId],
      ),
      this.db.query<{ id: string; criteria_type: string; threshold: number }>(
        `SELECT id, criteria_type, threshold FROM badges`,
      ),
    ]);

    const metrics: Record<string, number> = {
      total_solved: Number(snapRes.rows[0]?.total ?? 0),
      longest_streak: Number(streakRes.rows[0]?.longest_streak ?? 0),
      roadmap_completed: Number(roadmapRes.rows[0]?.cnt ?? 0),
      approved_certs: Number(certRes.rows[0]?.cnt ?? 0),
    };

    for (const badge of badgesRes.rows) {
      const currentValue = metrics[badge.criteria_type] ?? 0;
      if (currentValue >= badge.threshold) {
        await this.db.query(
          `INSERT INTO student_badges (student_id, badge_id)
           VALUES ($1, $2)
           ON CONFLICT (student_id, badge_id) DO NOTHING`,
          [studentId, badge.id],
        );
      }
    }
  }
}

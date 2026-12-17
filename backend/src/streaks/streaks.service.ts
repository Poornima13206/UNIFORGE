import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PLATFORM_CONFIG } from '../config/platform.config';
import { DatabaseService } from '../database/database.service';
import { RewardsService } from '../rewards/rewards.service';
import { evaluateDailyStreak, previousIstDateString, toIstDateString } from './streak.calculator';

export interface StudentStreakView {
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string | null;
  freezesLeft: number;
}

@Injectable()
export class StreaksService {
  constructor(
    private readonly db: DatabaseService,
    @Optional() private readonly rewards?: RewardsService,
  ) {}

  async getMyStreak(studentId: string): Promise<StudentStreakView> {
    const res = await this.db.query<{
      current_streak: number;
      longest_streak: number;
      last_active_date: string | null;
      freezes_left: number;
    }>(
      `SELECT current_streak, longest_streak, TO_CHAR(last_active_date, 'YYYY-MM-DD') AS last_active_date, freezes_left
       FROM streaks
       WHERE student_id = $1`,
      [studentId],
    );

    const row = res.rows[0];
    if (!row) {
      throw new NotFoundException('Streak record not found');
    }

    return {
      currentStreak: row.current_streak,
      longestStreak: row.longest_streak,
      lastActiveDate: row.last_active_date,
      freezesLeft: row.freezes_left,
    };
  }

  async evaluateStudentForDate(
    studentId: string,
    targetDateIst: string,
  ): Promise<StudentStreakView> {
    const prevDateIst = previousIstDateString(targetDateIst);
    const stRes = await this.db.query<{
      current_streak: number;
      longest_streak: number;
      last_active_date: string | null;
      freezes_left: number;
      last_freeze_refill_month: string | null;
    }>(
      `SELECT current_streak, longest_streak,
              TO_CHAR(last_active_date, 'YYYY-MM-DD') AS last_active_date,
              freezes_left, last_freeze_refill_month
       FROM streaks WHERE student_id = $1`,
      [studentId],
    );
    const row = stRes.rows[0];
    if (!row) {
      throw new NotFoundException('Streak record not found');
    }

    const snapsRes = await this.db.query<{ snapshot_date: string; total: number }>(
      `SELECT TO_CHAR(snapshot_date, 'YYYY-MM-DD') AS snapshot_date,
              (easy_count + medium_count + hard_count) AS total
       FROM leetcode_snapshots
       WHERE student_id = $1 AND snapshot_date <= $2::date
       ORDER BY snapshot_date DESC
       LIMIT 2`,
      [studentId, targetDateIst],
    );

    const todaySnap = snapsRes.rows.find((s) => s.snapshot_date === targetDateIst);
    const prevSnap = snapsRes.rows.find((s) => s.snapshot_date <= prevDateIst);
    const solvedToday = Boolean(
      todaySnap && (prevSnap ? todaySnap.total > prevSnap.total : todaySnap.total > 0),
    );

    const nextState = evaluateDailyStreak({
      state: {
        currentStreak: row.current_streak,
        longestStreak: row.longest_streak,
        lastActiveDate: row.last_active_date,
        freezesLeft: row.freezes_left,
        lastFreezeRefillMonth: row.last_freeze_refill_month,
      },
      targetDateIst,
      solvedToday,
    });

    await this.db.query(
      `UPDATE streaks
       SET current_streak = $1,
           longest_streak = $2,
           last_active_date = $3::date,
           freezes_left = $4,
           last_freeze_refill_month = $5,
           updated_at = NOW()
       WHERE student_id = $6`,
      [
        nextState.currentStreak,
        nextState.longestStreak,
        nextState.lastActiveDate,
        nextState.freezesLeft,
        nextState.lastFreezeRefillMonth,
        studentId,
      ],
    );

    if (solvedToday && this.rewards) {
      await this.rewards
        .awardIdempotentCoins({
          studentId,
          amount: PLATFORM_CONFIG.coins.dailyStreak,
          reason: `Daily Coding Streak (${targetDateIst})`,
          idempotencyKey: `daily_streak_coins:${studentId}:${targetDateIst}`,
        })
        .catch(() => undefined);
    }

    return {
      currentStreak: nextState.currentStreak,
      longestStreak: nextState.longestStreak,
      lastActiveDate: nextState.lastActiveDate,
      freezesLeft: nextState.freezesLeft,
    };
  }

  async processDailyStreaksForDate(targetDateIst: string): Promise<number> {
    const prevDateIst = previousIstDateString(targetDateIst);

    const studentsRes = await this.db.query<{
      student_id: string;
      current_streak: number;
      longest_streak: number;
      last_active_date: string | null;
      freezes_left: number;
      last_freeze_refill_month: string | null;
    }>(
      `SELECT st.student_id, st.current_streak, st.longest_streak,
              TO_CHAR(st.last_active_date, 'YYYY-MM-DD') AS last_active_date,
              st.freezes_left, st.last_freeze_refill_month
       FROM streaks st
       JOIN users u ON u.id = st.student_id
       WHERE u.status = 'active'`,
    );

    let updatedCount = 0;

    for (const row of studentsRes.rows) {
      const snapsRes = await this.db.query<{
        snapshot_date: string;
        total: number;
      }>(
        `SELECT TO_CHAR(snapshot_date, 'YYYY-MM-DD') AS snapshot_date,
                (easy_count + medium_count + hard_count) AS total
         FROM leetcode_snapshots
         WHERE student_id = $1 AND snapshot_date <= $2::date
         ORDER BY snapshot_date DESC
         LIMIT 2`,
        [row.student_id, targetDateIst],
      );

      const todaySnap = snapsRes.rows.find((s) => s.snapshot_date === targetDateIst);
      const prevSnap = snapsRes.rows.find((s) => s.snapshot_date <= prevDateIst);
      const solvedToday = Boolean(
        todaySnap && (prevSnap ? todaySnap.total > prevSnap.total : todaySnap.total > 0),
      );

      const nextState = evaluateDailyStreak({
        state: {
          currentStreak: row.current_streak,
          longestStreak: row.longest_streak,
          lastActiveDate: row.last_active_date,
          freezesLeft: row.freezes_left,
          lastFreezeRefillMonth: row.last_freeze_refill_month,
        },
        targetDateIst,
        solvedToday,
      });

      await this.db.query(
        `UPDATE streaks
         SET current_streak = $1,
             longest_streak = $2,
             last_active_date = $3::date,
             freezes_left = $4,
             last_freeze_refill_month = $5,
             updated_at = NOW()
         WHERE student_id = $6`,
        [
          nextState.currentStreak,
          nextState.longestStreak,
          nextState.lastActiveDate,
          nextState.freezesLeft,
          nextState.lastFreezeRefillMonth,
          row.student_id,
        ],
      );
      updatedCount += 1;
    }

    return updatedCount;
  }

  async runMidnightEvaluation(now = new Date()): Promise<number> {
    // At 00:05 IST, evaluate the day that just ended (yesterday IST).
    const todayIst = toIstDateString(now);
    const yesterdayIst = previousIstDateString(todayIst);
    return this.processDailyStreaksForDate(yesterdayIst);
  }
}

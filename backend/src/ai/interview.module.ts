import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Injectable,
  Module,
  NotFoundException,
  Optional,
  Param,
  ParseUUIDPipe,
  Post,
  UnprocessableEntityException,
  UseGuards,
} from '@nestjs/common';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators/auth.decorators';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PLATFORM_CONFIG } from '../config/platform.config';
import { DatabaseService } from '../database/database.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ReadinessModule } from '../readiness/readiness.module';
import { ReadinessService } from '../readiness/readiness.service';
import { RewardsModule } from '../rewards/rewards.module';
import { RewardsService } from '../rewards/rewards.service';
import { LlmProviderService } from './llm-provider.service';
import { RagService } from './rag.service';

export const INTERVIEW_CATEGORIES = [
  'technical',
  'hr',
  'java',
  'python',
  'dbms',
  'oop',
  'dsa',
] as const;

export class StartInterviewDto {
  @IsOptional()
  @IsIn(INTERVIEW_CATEGORIES)
  category?: (typeof INTERVIEW_CATEGORIES)[number];

  @IsOptional()
  @IsIn(['easy', 'medium', 'hard'])
  difficulty?: 'easy' | 'medium' | 'hard';
}

export class SubmitInterviewAnswerDto {
  @IsString()
  @MinLength(1)
  @MaxLength(3000)
  answer!: string;

  @IsOptional()
  @IsBoolean()
  finishNow?: boolean;
}

@Injectable()
export class InterviewService {
  constructor(
    private readonly db: DatabaseService,
    private readonly ragService: RagService,
    private readonly llm: LlmProviderService,
    private readonly readinessService: ReadinessService,
    @Optional() private readonly rewardsService?: RewardsService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  async getWeeklyUsage(studentId: string): Promise<{ used: number; cap: number }> {
    const res = await this.db.query<{ cnt: string }>(
      `SELECT COUNT(*) AS cnt
       FROM interview_sessions
       WHERE student_id = $1
         AND status IN ('in_progress', 'completed')
         AND started_at >= (NOW() - INTERVAL '7 days')`,
      [studentId],
    );
    return {
      used: Number(res.rows[0]?.cnt ?? 0),
      cap: PLATFORM_CONFIG.ai.weeklyInterviewCap,
    };
  }

  async startSession(studentId: string, dto: StartInterviewDto = {}) {
    const usage = await this.getWeeklyUsage(studentId);
    if (usage.used >= usage.cap) {
      throw new UnprocessableEntityException(
        `Weekly AI interview limit reached (${usage.used}/${usage.cap} this week).`,
      );
    }

    const category = dto.category ?? 'technical';
    const difficulty = dto.difficulty ?? 'medium';

    await this.ragService.rebuildStudentKnowledgeBase(studentId);
    const chunks = await this.ragService.retrieveOwnChunks(
      studentId,
      `${category} ${difficulty} completed problems projects quizzes`,
    );

    if (chunks.length === 0) {
      return {
        canStart: false,
        message:
          'Complete more first: tick DSA roadmap items, complete quizzes, or link GitHub projects before starting an AI interview.',
      };
    }

    const firstQ = await this.llm.generateInterviewQuestion({
      retrievedContext: chunks.map((c) => c.chunkText),
      previousTurns: [],
      category,
      difficulty,
    });

    const expiresAt = new Date(
      Date.now() + PLATFORM_CONFIG.ai.sessionTimeoutMinutes * 60 * 1000,
    ).toISOString();

    const sessionId = await this.db.withTransaction(async (client) => {
      const sRes = await client.query<{ id: string }>(
        `INSERT INTO interview_sessions (student_id, status, turn_count, max_turns, retrieved_chunk_ids, expires_at, category, difficulty)
         VALUES ($1, 'in_progress', 1, $2, $3, $4::timestamptz, $5, $6)
         RETURNING id`,
        [
          studentId,
          PLATFORM_CONFIG.ai.maxTurnsPerSession,
          JSON.stringify(chunks.map((c) => c.id)),
          expiresAt,
          category,
          difficulty,
        ],
      );
      const sid = sRes.rows[0].id;

      await client.query(
        `INSERT INTO interview_turns (session_id, turn_number, question_text, topic_tag)
         VALUES ($1, 1, $2, $3)`,
        [sid, firstQ.question, firstQ.topicTag],
      );

      return sid;
    });

    return {
      canStart: true,
      sessionId,
      expiresAt,
      turnNumber: 1,
      maxTurns: PLATFORM_CONFIG.ai.maxTurnsPerSession,
      question: firstQ.question,
      topicTag: firstQ.topicTag,
    };
  }

  async submitAnswer(sessionId: string, studentId: string, dto: SubmitInterviewAnswerDto) {
    const sRes = await this.db.query<{
      id: string;
      student_id: string;
      status: string;
      turn_count: number;
      max_turns: number;
      retrieved_chunk_ids: string[];
      expires_at: string;
    }>(`SELECT * FROM interview_sessions WHERE id = $1`, [sessionId]);
    const session = sRes.rows[0];
    if (!session) throw new NotFoundException('Interview session not found');
    if (session.student_id !== studentId) {
      throw new ForbiddenException('Access denied to another student’s interview');
    }
    if (session.status !== 'in_progress') {
      throw new UnprocessableEntityException(`Interview session is already ${session.status}`);
    }
    if (Date.now() > new Date(session.expires_at).getTime()) {
      await this.db.query(`UPDATE interview_sessions SET status = 'expired' WHERE id = $1`, [
        sessionId,
      ]);
      throw new UnprocessableEntityException('Interview session time limit expired');
    }

    const turnsRes = await this.db.query<{
      id: string;
      turn_number: number;
      question_text: string;
      student_answer: string | null;
      evaluation_score: number | null;
      evaluation_feedback: string | null;
      topic_tag: string | null;
    }>(
      `SELECT id, turn_number, question_text, student_answer, evaluation_score, evaluation_feedback, topic_tag
       FROM interview_turns WHERE session_id = $1 ORDER BY turn_number ASC`,
      [sessionId],
    );

    const currentTurn = turnsRes.rows.find((t) => t.turn_number === session.turn_count);
    if (!currentTurn) throw new NotFoundException('Active interview question not found');

    // Save the student's answer first so a failed LLM call never loses their response (resumable!)
    await this.db.query(
      `UPDATE interview_turns SET student_answer = $1, answered_at = NOW() WHERE id = $2`,
      [dto.answer.trim(), currentTurn.id],
    );

    // Retrieve strictly this student's own chunks
    const chunks = await this.ragService.retrieveOwnChunks(studentId, currentTurn.question_text);
    const contextTexts = chunks.map((c) => c.chunkText);

    const evaluation = await this.llm.evaluateAnswer({
      retrievedContext: contextTexts,
      question: currentTurn.question_text,
      studentAnswer: dto.answer.trim(),
    });

    await this.db.query(
      `UPDATE interview_turns
       SET evaluation_score = $1, evaluation_feedback = $2
       WHERE id = $3`,
      [evaluation.score, evaluation.feedback, currentTurn.id],
    );

    const shouldFinish = dto.finishNow || session.turn_count >= session.max_turns;
    if (shouldFinish) {
      const report = await this.finalizeReport(sessionId, studentId);
      return {
        completed: true,
        evaluation,
        report,
      };
    }

    const previousTurns = turnsRes.rows.map((t) => ({
      question: t.question_text,
      answer: t.id === currentTurn.id ? dto.answer.trim() : t.student_answer || '',
    }));

    const nextQ = await this.llm.generateInterviewQuestion({
      retrievedContext: contextTexts,
      previousTurns,
    });

    const nextTurnNumber = session.turn_count + 1;
    await this.db.withTransaction(async (client) => {
      await client.query(`UPDATE interview_sessions SET turn_count = $1 WHERE id = $2`, [
        nextTurnNumber,
        sessionId,
      ]);
      await client.query(
        `INSERT INTO interview_turns (session_id, turn_number, question_text, topic_tag)
         VALUES ($1, $2, $3, $4)`,
        [sessionId, nextTurnNumber, nextQ.question, nextQ.topicTag],
      );
    });

    return {
      completed: false,
      evaluation,
      nextTurn: {
        turnNumber: nextTurnNumber,
        maxTurns: session.max_turns,
        question: nextQ.question,
        topicTag: nextQ.topicTag,
      },
    };
  }

  async finishEarly(sessionId: string, studentId: string) {
    const sRes = await this.db.query<{ student_id: string; status: string }>(
      `SELECT student_id, status FROM interview_sessions WHERE id = $1`,
      [sessionId],
    );
    const session = sRes.rows[0];
    if (!session) throw new NotFoundException('Session not found');
    if (session.student_id !== studentId) throw new ForbiddenException('Access denied');
    if (session.status === 'completed') {
      return this.getSessionDetails(sessionId, studentId);
    }
    return this.finalizeReport(sessionId, studentId);
  }

  async listMySessions(studentId: string) {
    const [usage, sessionsRes] = await Promise.all([
      this.getWeeklyUsage(studentId),
      this.db.query<{
        id: string;
        status: string;
        category: string;
        difficulty: string;
        turn_count: number;
        max_turns: number;
        started_at: string;
        completed_at: string | null;
        overall_score: string | null;
        weak_topics: string[] | null;
        suggestions: string | null;
      }>(
        `SELECT s.id, s.status, s.category, s.difficulty, s.turn_count, s.max_turns, s.started_at, s.completed_at,
                r.overall_score, r.weak_topics, r.suggestions
         FROM interview_sessions s
         LEFT JOIN interview_reports r ON r.session_id = s.id
         WHERE s.student_id = $1
         ORDER BY s.started_at DESC
         LIMIT 20`,
        [studentId],
      ),
    ]);
    const scored = sessionsRes.rows
      .filter((s) => s.overall_score !== null)
      .map((s) => Number(s.overall_score));
    const avgScore =
      scored.length > 0
        ? Math.round((scored.reduce((a, b) => a + b, 0) / scored.length) * 10) / 10
        : null;

    return {
      usage,
      llmConfigured: this.llm.hasLiveLlmKey(),
      stats: {
        totalSessions: sessionsRes.rows.length,
        completedSessions: sessionsRes.rows.filter((s) => s.status === 'completed').length,
        averageScore: avgScore,
      },
      privacyNotice:
        'AI interviews read only your completed roadmap items, solved problem topics, quiz scores, and GitHub project summaries. Interview turns are stored to generate your readiness report and deleted if your account is removed.',
      sessions: sessionsRes.rows,
    };
  }

  async getSessionDetails(sessionId: string, studentId: string) {
    const sRes = await this.db.query<{ student_id: string }>(
      `SELECT student_id FROM interview_sessions WHERE id = $1`,
      [sessionId],
    );
    if (!sRes.rows[0]) throw new NotFoundException('Session not found');
    if (sRes.rows[0].student_id !== studentId) throw new ForbiddenException('Access denied');

    const [turnsRes, reportRes] = await Promise.all([
      this.db.query(
        `SELECT turn_number, question_text, student_answer, evaluation_score, evaluation_feedback, topic_tag, answered_at
         FROM interview_turns WHERE session_id = $1 ORDER BY turn_number ASC`,
        [sessionId],
      ),
      this.db.query(`SELECT * FROM interview_reports WHERE session_id = $1`, [sessionId]),
    ]);

    return {
      session: sRes.rows[0],
      turns: turnsRes.rows,
      report: reportRes.rows[0] ?? null,
    };
  }

  private async finalizeReport(sessionId: string, studentId: string) {
    const turnsRes = await this.db.query<{
      turn_number: number;
      question_text: string;
      student_answer: string | null;
      evaluation_score: string | null;
      evaluation_feedback: string | null;
      topic_tag: string | null;
    }>(
      `SELECT turn_number, question_text, student_answer, evaluation_score, evaluation_feedback, topic_tag
       FROM interview_turns WHERE session_id = $1 AND student_answer IS NOT NULL ORDER BY turn_number ASC`,
      [sessionId],
    );

    const answered = turnsRes.rows;
    const avgScore =
      answered.length > 0
        ? Math.round(
            (answered.reduce((s, t) => s + Number(t.evaluation_score ?? 0), 0) / answered.length) *
              100,
          ) / 100
        : 0;

    const weakTopics = Array.from(
      new Set(
        answered
          .filter((t) => Number(t.evaluation_score ?? 0) < 60 && t.topic_tag)
          .map((t) => String(t.topic_tag)),
      ),
    );

    const correctnessSummary = answered.map((t) => ({
      turn: t.turn_number,
      topic: t.topic_tag,
      score: Number(t.evaluation_score ?? 0),
      feedback: t.evaluation_feedback,
    }));

    const suggestions =
      weakTopics.length > 0
        ? `Review and practice: ${weakTopics.join(', ')}. Revisit corresponding roadmap items and topic quizzes.`
        : 'Strong performance across your completed topics. Keep tackling harder problems and projects.';

    await this.db.withTransaction(async (client) => {
      await client.query(
        `UPDATE interview_sessions SET status = 'completed', completed_at = NOW() WHERE id = $1`,
        [sessionId],
      );
      await client.query(
        `INSERT INTO interview_reports (session_id, overall_score, correctness_summary, weak_topics, suggestions)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (session_id) DO NOTHING`,
        [
          sessionId,
          avgScore,
          JSON.stringify(correctnessSummary),
          JSON.stringify(weakTopics),
          suggestions,
        ],
      );
    });

    await this.readinessService.recomputeForStudent(studentId);

    if (this.rewardsService) {
      await this.rewardsService.awardIdempotentCoins({
        studentId,
        amount: PLATFORM_CONFIG.coins.aiInterviewComplete,
        reason: `Completed AI Interview (${avgScore}/100)`,
        idempotencyKey: `ai_interview_complete:${sessionId}`,
      });
      await this.rewardsService.awardIdempotentXp({
        studentId,
        amount: 50,
        reason: 'Completed AI mock interview',
        idempotencyKey: `ai_interview_xp:${sessionId}`,
      });
    }

    if (this.notifications) {
      await this.notifications.create({
        recipientId: studentId,
        type: 'achievement_unlocked',
        title: `AI Interview Completed (${avgScore}/100)`,
        body: `Your interview feedback report is ready and you earned +${PLATFORM_CONFIG.coins.aiInterviewComplete} coins.`,
        referenceId: sessionId,
      });
    }

    return { overallScore: avgScore, correctnessSummary, weakTopics, suggestions };
  }
}

@Controller('interview')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('student')
export class InterviewController {
  constructor(private readonly interviewService: InterviewService) {}

  @Get('sessions/me')
  listMySessions(@CurrentUser() user: AuthUser) {
    return this.interviewService.listMySessions(user.userId);
  }

  @Post('start')
  start(@CurrentUser() user: AuthUser, @Body() dto: StartInterviewDto) {
    return this.interviewService.startSession(user.userId, dto);
  }

  @Post(':id/answer')
  @HttpCode(HttpStatus.OK)
  answer(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: SubmitInterviewAnswerDto,
  ) {
    return this.interviewService.submitAnswer(id, user.userId, dto);
  }

  @Post(':id/finish')
  @HttpCode(HttpStatus.OK)
  finish(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.interviewService.finishEarly(id, user.userId);
  }

  @Get('sessions/:id')
  details(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.interviewService.getSessionDetails(id, user.userId);
  }
}

@Module({
  imports: [ReadinessModule, RewardsModule],
  controllers: [InterviewController],
  providers: [LlmProviderService, RagService, InterviewService],
  exports: [LlmProviderService, RagService, InterviewService],
})
export class AiModule {}

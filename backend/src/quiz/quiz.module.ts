import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  UnprocessableEntityException,
  UseGuards,
} from '@nestjs/common';
import { IsIn, IsInt, IsObject, IsOptional, IsString, Max, Min } from 'class-validator';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators/auth.decorators';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PLATFORM_CONFIG } from '../config/platform.config';
import { DatabaseService } from '../database/database.service';

export class StartQuizDto {
  @IsIn(['OS', 'DBMS', 'CN', 'OOP', 'aptitude'])
  subject!: 'OS' | 'DBMS' | 'CN' | 'OOP' | 'aptitude';

  @IsOptional()
  @IsString()
  topic?: string;

  @IsIn(['practice', 'timed_test'])
  mode!: 'practice' | 'timed_test';

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  count?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(90)
  durationMinutes?: number;
}

export class SubmitQuizDto {
  @IsObject()
  answers!: Record<string, number>;
}

export class ImportQuizCsvDto {
  @IsString()
  csv!: string;
}

@Injectable()
export class QuizService {
  constructor(private readonly db: DatabaseService) {}

  async listTopics() {
    const res = await this.db.query<{ subject: string; topic: string; count: string }>(
      `SELECT subject, topic, COUNT(*) AS count
       FROM quiz_questions
       GROUP BY subject, topic
       ORDER BY subject ASC, topic ASC`,
    );
    return res.rows.map((r) => ({
      subject: r.subject,
      topic: r.topic,
      questionCount: Number(r.count),
    }));
  }

  async startAttempt(studentId: string, dto: StartQuizDto) {
    const count = dto.count ?? 5;
    const params: unknown[] = [dto.subject, count];
    let topicFilter = '';
    if (dto.topic && dto.topic.trim()) {
      params.push(dto.topic.trim());
      topicFilter = `AND topic = $3`;
    }

    const qRes = await this.db.query<{
      id: string;
      subject: string;
      topic: string;
      question_text: string;
      options: string[];
      difficulty: string;
    }>(
      `SELECT id, subject, topic, question_text, options, difficulty
       FROM quiz_questions
       WHERE subject = $1 ${topicFilter}
       ORDER BY RANDOM()
       LIMIT $2`,
      params,
    );

    if (qRes.rows.length === 0) {
      throw new NotFoundException('No quiz questions available for the selected subject/topic');
    }

    const questionIds = qRes.rows.map((q) => q.id);
    const expiresAt =
      dto.mode === 'timed_test'
        ? new Date(Date.now() + (dto.durationMinutes ?? 10) * 60 * 1000).toISOString()
        : null;

    const attemptRes = await this.db.query<{ id: string; started_at: string }>(
      `INSERT INTO quiz_attempts (student_id, subject, topic, mode, question_ids, total_questions, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7::timestamptz)
       RETURNING id, started_at`,
      [
        studentId,
        dto.subject,
        dto.topic?.trim() ?? null,
        dto.mode,
        JSON.stringify(questionIds),
        questionIds.length,
        expiresAt,
      ],
    );

    // Never send correct_index or explanation before submission
    return {
      attemptId: attemptRes.rows[0].id,
      subject: dto.subject,
      topic: dto.topic ?? null,
      mode: dto.mode,
      startedAt: attemptRes.rows[0].started_at,
      expiresAt,
      questions: qRes.rows.map((q) => ({
        id: q.id,
        subject: q.subject,
        topic: q.topic,
        questionText: q.question_text,
        options: q.options,
        difficulty: q.difficulty,
      })),
    };
  }

  async submitAttempt(attemptId: string, studentId: string, dto: SubmitQuizDto) {
    const attemptRes = await this.db.query<{
      id: string;
      student_id: string;
      mode: 'practice' | 'timed_test';
      question_ids: string[];
      expires_at: string | null;
      submitted_at: string | null;
    }>(`SELECT * FROM quiz_attempts WHERE id = $1`, [attemptId]);

    const attempt = attemptRes.rows[0];
    if (!attempt) {
      throw new NotFoundException('Quiz attempt not found');
    }
    if (attempt.student_id !== studentId) {
      throw new ForbiddenException('You can only submit your own quiz attempt');
    }
    if (attempt.submitted_at) {
      throw new UnprocessableEntityException('This quiz attempt has already been submitted');
    }

    const isExpired =
      attempt.mode === 'timed_test' &&
      attempt.expires_at !== null &&
      Date.now() > new Date(attempt.expires_at).getTime() + 5000;

    const qRes = await this.db.query<{
      id: string;
      topic: string;
      question_text: string;
      options: string[];
      correct_index: number;
      explanation: string;
    }>(
      `SELECT id, topic, question_text, options, correct_index, explanation
       FROM quiz_questions
       WHERE id = ANY($1::uuid[])`,
      [attempt.question_ids],
    );

    let score = 0;
    const review = qRes.rows.map((q) => {
      const selected = dto.answers?.[q.id];
      const isCorrect = !isExpired && selected === q.correct_index;
      if (isCorrect) score += 1;
      return {
        questionId: q.id,
        topic: q.topic,
        questionText: q.question_text,
        options: q.options,
        selectedIndex: selected ?? null,
        correctIndex: q.correct_index,
        isCorrect,
        explanation: q.explanation,
      };
    });

    const pointsAwarded = score * PLATFORM_CONFIG.scoring.quizPointsPerCorrect;

    await this.db.query(
      `UPDATE quiz_attempts
       SET answers = $1, score = $2, points_awarded = $3, submitted_at = NOW()
       WHERE id = $4`,
      [JSON.stringify(dto.answers ?? {}), score, pointsAwarded, attemptId],
    );

    return {
      attemptId,
      expired: isExpired,
      score,
      totalQuestions: attempt.question_ids.length,
      pointsAwarded,
      review,
    };
  }

  async listMyAttempts(studentId: string) {
    const res = await this.db.query(
      `SELECT id, subject, topic, mode, score, total_questions, points_awarded, started_at, expires_at, submitted_at
       FROM quiz_attempts
       WHERE student_id = $1
       ORDER BY started_at DESC
       LIMIT 30`,
      [studentId],
    );
    return res.rows;
  }

  async importCsv(csvText: string) {
    if (!csvText.trim()) throw new BadRequestException('CSV is empty');
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      throw new UnprocessableEntityException('CSV requires header + at least one question row');
    }

    let imported = 0;
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim());
      const [
        subject,
        topic,
        questionText,
        opt0,
        opt1,
        opt2,
        opt3,
        correctIdxStr,
        difficulty,
        explanation,
      ] = cols;
      if (!subject || !topic || !questionText || !opt0 || !opt1 || !opt2 || !opt3) continue;
      await this.db.query(
        `INSERT INTO quiz_questions (subject, topic, question_text, options, correct_index, difficulty, explanation)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          subject,
          topic,
          questionText,
          JSON.stringify([opt0, opt1, opt2, opt3]),
          Number(correctIdxStr) || 0,
          difficulty || 'medium',
          explanation || '',
        ],
      );
      imported += 1;
    }
    return { imported };
  }
}

@Controller('quiz')
@UseGuards(JwtAuthGuard, RolesGuard)
export class QuizController {
  constructor(private readonly quizService: QuizService) {}

  @Get('topics')
  listTopics() {
    return this.quizService.listTopics();
  }

  @Post('attempts/start')
  @Roles('student')
  startAttempt(@CurrentUser() user: AuthUser, @Body() dto: StartQuizDto) {
    return this.quizService.startAttempt(user.userId, dto);
  }

  @Post('attempts/:id/submit')
  @HttpCode(HttpStatus.OK)
  @Roles('student')
  submitAttempt(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: SubmitQuizDto,
  ) {
    return this.quizService.submitAttempt(id, user.userId, dto);
  }

  @Get('attempts/me')
  @Roles('student')
  listMyAttempts(@CurrentUser() user: AuthUser) {
    return this.quizService.listMyAttempts(user.userId);
  }

  @Post('questions/import')
  @Roles('faculty', 'admin')
  importCsv(@Body() dto: ImportQuizCsvDto) {
    return this.quizService.importCsv(dto.csv);
  }
}

@Module({
  controllers: [QuizController],
  providers: [QuizService],
  exports: [QuizService],
})
export class QuizModule {}

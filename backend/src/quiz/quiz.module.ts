import {
  BadRequestException,
  Body,
  ConflictException,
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
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UnprocessableEntityException,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  IsUUID,
} from 'class-validator';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators/auth.decorators';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PLATFORM_CONFIG } from '../config/platform.config';
import { DatabaseService } from '../database/database.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RewardsModule } from '../rewards/rewards.module';
import { RewardsService } from '../rewards/rewards.service';
import { ExportsService } from '../common/services/exports.service';
import { Response } from 'express';
import * as ExcelJS from 'exceljs';

export const QUIZ_SUBJECTS = [
  'OS',
  'DBMS',
  'CN',
  'OOP',
  'aptitude',
  'Java',
  'Python',
  'DSA',
] as const;

export type QuizSubject = (typeof QUIZ_SUBJECTS)[number];

const BUILTIN_SAMPLE_QUESTIONS: Array<{
  subject: QuizSubject;
  topic: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  difficulty: 'easy' | 'medium' | 'hard';
  explanation: string;
}> = [
  {
    subject: 'OS',
    topic: 'Processes & Scheduling',
    question: 'Which scheduling algorithm can suffer from the convoy effect?',
    options: [
      'Round Robin',
      'First-Come, First-Served (FCFS)',
      'Shortest Remaining Time First',
      'Multilevel Feedback Queue',
    ],
    correctIndex: 1,
    difficulty: 'easy',
    explanation: 'In FCFS, short CPU bursts wait behind a long CPU-bound process.',
  },
  {
    subject: 'OS',
    topic: 'Deadlocks',
    question: 'Which condition is NOT one of the four Coffman conditions for deadlock?',
    options: ['Mutual Exclusion', 'Hold and Wait', 'Preemption', 'Circular Wait'],
    correctIndex: 2,
    difficulty: 'easy',
    explanation: 'Deadlock requires No Preemption, not Preemption.',
  },
  {
    subject: 'OS',
    topic: 'Virtual Memory',
    question: 'Belady’s anomaly can occur in which page replacement algorithm?',
    options: ['LRU', 'Optimal', 'FIFO', 'LFU'],
    correctIndex: 2,
    difficulty: 'medium',
    explanation: 'FIFO is not a stack algorithm and can yield more page faults with more frames.',
  },
  {
    subject: 'OS',
    topic: 'Synchronization',
    question: 'A binary semaphore initialized to 1 is primarily used to enforce what?',
    options: ['Deadlock detection', 'Mutual exclusion', 'Paging', 'Spooling'],
    correctIndex: 1,
    difficulty: 'easy',
    explanation: 'A mutex / binary semaphore initialized to 1 protects a critical section.',
  },
  {
    subject: 'DBMS',
    topic: 'Normalization',
    question:
      'A relation is in BCNF if for every non-trivial functional dependency X -> Y, X is what?',
    options: ['A foreign key', 'A superkey', 'A prime attribute', 'A composite key'],
    correctIndex: 1,
    difficulty: 'medium',
    explanation: 'BCNF requires the determinant of every non-trivial FD to be a superkey.',
  },
  {
    subject: 'DBMS',
    topic: 'Transactions',
    question:
      'Which ACID property ensures that partial effects of a failed transaction are never visible?',
    options: ['Atomicity', 'Consistency', 'Isolation', 'Durability'],
    correctIndex: 0,
    difficulty: 'easy',
    explanation: 'Atomicity guarantees all-or-nothing execution of a transaction.',
  },
  {
    subject: 'DBMS',
    topic: 'Indexing',
    question: 'Why are B+ trees preferred over B-trees for database indexes?',
    options: [
      'B+ trees store data only in root nodes',
      'Leaf nodes are linked and internal nodes hold more keys',
      'B+ trees require no balancing',
      'B+ trees do not support range queries',
    ],
    correctIndex: 1,
    difficulty: 'medium',
    explanation: 'Linked leaf nodes speed up range scans and higher fanout reduces disk I/O.',
  },
  {
    subject: 'DBMS',
    topic: 'SQL',
    question: 'Which SQL clause filters groups created by GROUP BY?',
    options: ['WHERE', 'HAVING', 'DISTINCT', 'ORDER BY'],
    correctIndex: 1,
    difficulty: 'easy',
    explanation: 'WHERE filters rows before grouping; HAVING filters aggregated groups.',
  },
  {
    subject: 'CN',
    topic: 'Transport Layer',
    question: 'Which TCP mechanism prevents a fast sender from overwhelming a slow receiver?',
    options: ['ARP', 'Flow control via sliding window', 'DNS caching', 'ICMP redirect'],
    correctIndex: 1,
    difficulty: 'easy',
    explanation: 'TCP receiver-advertised window (rwnd) implements flow control.',
  },
  {
    subject: 'CN',
    topic: 'Network Layer',
    question: 'What does CIDR notation 192.168.1.0/26 indicate about host bits?',
    options: ['6 host bits (62 usable hosts)', '8 host bits', '26 host bits', '4 host bits'],
    correctIndex: 0,
    difficulty: 'medium',
    explanation: '32 - 26 = 6 host bits, giving 2^6 - 2 = 62 usable host addresses.',
  },
  {
    subject: 'CN',
    topic: 'Application Layer',
    question: 'Which protocol translates domain names into IP addresses?',
    options: ['DHCP', 'DNS', 'SMTP', 'SNMP'],
    correctIndex: 1,
    difficulty: 'easy',
    explanation: 'DNS resolves human-readable hostnames to IP addresses.',
  },
  {
    subject: 'CN',
    topic: 'HTTP & TLS',
    question: 'Which HTTP status code indicates an unauthenticated request?',
    options: ['401', '403', '404', '422'],
    correctIndex: 0,
    difficulty: 'easy',
    explanation: '401 Unauthorized indicates missing or invalid authentication credentials.',
  },
  {
    subject: 'OOP',
    topic: 'Polymorphism',
    question: 'Runtime polymorphism in C++/Java is achieved through what?',
    options: [
      'Function overloading',
      'Virtual method overriding',
      'Operator overloading',
      'Static methods',
    ],
    correctIndex: 1,
    difficulty: 'easy',
    explanation: 'Dynamic dispatch resolves overridden virtual methods at runtime.',
  },
  {
    subject: 'OOP',
    topic: 'SOLID Principles',
    question: 'What does the "L" in SOLID stand for?',
    options: [
      'Lazy Initialization',
      'Liskov Substitution Principle',
      'Linear Inheritance',
      'Lock-free Design',
    ],
    correctIndex: 1,
    difficulty: 'medium',
    explanation:
      'Subtypes must be substitutable for their base types without breaking correctness.',
  },
  {
    subject: 'OOP',
    topic: 'Encapsulation',
    question:
      'Which OOP concept bundles state and behavior while restricting direct access to internal state?',
    options: ['Encapsulation', 'Multiple Inheritance', 'Coercion', 'Reflection'],
    correctIndex: 0,
    difficulty: 'easy',
    explanation: 'Encapsulation hides internal representation behind controlled interfaces.',
  },
  {
    subject: 'OOP',
    topic: 'Design Patterns',
    question:
      'Which creational pattern ensures a class has only one instance and provides a global access point?',
    options: ['Observer', 'Strategy', 'Singleton', 'Decorator'],
    correctIndex: 2,
    difficulty: 'easy',
    explanation: 'Singleton restricts instantiation to one shared instance.',
  },
  {
    subject: 'aptitude',
    topic: 'Quantitative',
    question: 'If a train 150 m long passes a pole in 15 seconds, what is its speed in km/h?',
    options: ['30 km/h', '36 km/h', '45 km/h', '54 km/h'],
    correctIndex: 1,
    difficulty: 'easy',
    explanation: '150 / 15 = 10 m/s = 10 * 18/5 = 36 km/h.',
  },
  {
    subject: 'aptitude',
    topic: 'Probability',
    question: 'Two fair dice are thrown. What is the probability that the sum is 7?',
    options: ['1/12', '1/6', '1/9', '5/36'],
    correctIndex: 1,
    difficulty: 'easy',
    explanation: '6 out of 36 outcomes sum to 7 -> 6/36 = 1/6.',
  },
  {
    subject: 'aptitude',
    topic: 'Percentages',
    question:
      'A price increases by 25% and then decreases by 20%. What is the net percentage change?',
    options: ['+5%', '0% (no change)', '-5%', '+2%'],
    correctIndex: 1,
    difficulty: 'medium',
    explanation: '1.25 * 0.80 = 1.00, resulting in 0% net change.',
  },
  {
    subject: 'aptitude',
    topic: 'Work & Time',
    question:
      'A can finish a job in 12 days and B in 6 days. Working together, how many days will they take?',
    options: ['3 days', '4 days', '5 days', '6 days'],
    correctIndex: 1,
    difficulty: 'easy',
    explanation: 'Combined rate = 1/12 + 1/6 = 3/12 = 1/4 job/day -> 4 days.',
  },
  {
    subject: 'Java',
    topic: 'JVM & Memory',
    question:
      'Which Java memory area stores class metadata, method bytecode, and static variables?',
    options: [
      'Stack Memory',
      'Metaspace / Method Area',
      'Program Counter Register',
      'Native Method Stack',
    ],
    correctIndex: 1,
    difficulty: 'medium',
    explanation:
      'Metaspace (Method Area) holds loaded class structures, bytecode, and runtime constants.',
  },
  {
    subject: 'Java',
    topic: 'Collections',
    question: 'Which Java collection guarantees unique elements in sorted natural order?',
    options: ['HashSet', 'LinkedHashSet', 'TreeSet', 'ArrayDeque'],
    correctIndex: 2,
    difficulty: 'easy',
    explanation: 'TreeSet uses a Red-Black tree to keep elements sorted and unique.',
  },
  {
    subject: 'Java',
    topic: 'Concurrency',
    question: 'What does the volatile keyword guarantee for a shared variable in Java?',
    options: [
      'Atomic compound increment',
      'Visibility across threads via main memory',
      'Mutual exclusion lock',
      'Thread-local isolation',
    ],
    correctIndex: 1,
    difficulty: 'medium',
    explanation: 'volatile ensures reads/writes go directly to main memory.',
  },
  {
    subject: 'Java',
    topic: 'Streams & Lambdas',
    question: 'Which Java functional interface takes one argument and returns a boolean?',
    options: ['Function<T, R>', 'Consumer<T>', 'Predicate<T>', 'Supplier<T>'],
    correctIndex: 2,
    difficulty: 'easy',
    explanation: 'Predicate<T> defines test(T t) returning boolean.',
  },
  {
    subject: 'Python',
    topic: 'Data Structures',
    question: 'What is the average time complexity of membership testing (x in s) on a Python set?',
    options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
    correctIndex: 0,
    difficulty: 'easy',
    explanation: 'Python sets are hash tables with O(1) average lookup.',
  },
  {
    subject: 'Python',
    topic: 'Memory & Mutability',
    question: 'Which of the following Python built-in types is immutable?',
    options: ['list', 'dict', 'set', 'tuple'],
    correctIndex: 3,
    difficulty: 'easy',
    explanation: 'Tuples cannot be modified in place after creation.',
  },
  {
    subject: 'Python',
    topic: 'Generators',
    question: 'What keyword turns a Python function into a lazy generator?',
    options: ['return', 'yield', 'async', 'lambda'],
    correctIndex: 1,
    difficulty: 'easy',
    explanation: 'yield suspends execution state and produces values lazily.',
  },
  {
    subject: 'Python',
    topic: 'Concurrency',
    question: 'In CPython, why do CPU-bound Python threads not speed up across multiple cores?',
    options: [
      'No OS threads exist',
      'Global Interpreter Lock (GIL)',
      'Stack overflow limit',
      'Garbage collector disables threads',
    ],
    correctIndex: 1,
    difficulty: 'medium',
    explanation: 'The GIL allows only one thread to execute Python bytecode at a time per process.',
  },
  {
    subject: 'DSA',
    topic: 'Sorting & Searching',
    question:
      'What is the worst-case time complexity of Binary Search on a sorted array of size n?',
    options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
    correctIndex: 1,
    difficulty: 'easy',
    explanation: 'Binary search halves the search interval every comparison.',
  },
  {
    subject: 'DSA',
    topic: 'Graphs',
    question: 'Which algorithm finds shortest paths in a graph with non-negative edge weights?',
    options: ['Kruskal', 'Dijkstra', 'Prim', 'Tarjan'],
    correctIndex: 1,
    difficulty: 'medium',
    explanation: 'Dijkstra uses a min-priority queue to greedily relax non-negative edges.',
  },
  {
    subject: 'DSA',
    topic: 'Dynamic Programming',
    question: 'Which two properties justify solving a problem with Dynamic Programming?',
    options: [
      'Sorting and Hashing',
      'Optimal Substructure and Overlapping Subproblems',
      'Greedy Choice and Backtracking',
      'Divide and Conquer only',
    ],
    correctIndex: 1,
    difficulty: 'easy',
    explanation: 'DP caches overlapping subproblems built from optimal substructures.',
  },
  {
    subject: 'DSA',
    topic: 'Trees',
    question: 'Which traversal of a Binary Search Tree yields keys in ascending sorted order?',
    options: ['Preorder', 'Postorder', 'Inorder', 'Level-order'],
    correctIndex: 2,
    difficulty: 'easy',
    explanation: 'Inorder traversal visits Left -> Root -> Right, producing sorted order in a BST.',
  },
];

export class StartQuizDto {
  @IsIn(QUIZ_SUBJECTS)
  subject!: QuizSubject;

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

  @IsOptional()
  @IsInt()
  @Min(0)
  timeTakenSeconds?: number;
}

export class ImportQuizCsvDto {
  @IsString()
  csv!: string;
}

export class CreateManagedQuestionDto {
  @IsIn(['mcq', 'multiple_select', 'true_false', 'short_answer'])
  questionType!: 'mcq' | 'multiple_select' | 'true_false' | 'short_answer';

  @IsString()
  @MinLength(2)
  @MaxLength(3000)
  questionText!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  options?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  correctAnswers?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  evaluationCriteria?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  marks?: number;
}

export class CreateManagedQuizDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  subject!: string;

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  instructions?: string;

  @IsInt()
  @Min(1)
  @Max(1440)
  durationMinutes!: number;

  @IsString()
  startAt!: string;

  @IsString()
  endAt!: string;

  @IsOptional()
  @IsArray()
  targetBatches?: number[];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  targetBranchIds?: string[];

  @IsOptional()
  @IsArray()
  targetYears?: number[];

  @IsOptional()
  @IsArray()
  targetSemesters?: number[];

  @IsInt()
  @Min(0)
  passingMarks!: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  maxAttempts?: number;

  @IsOptional()
  @IsBoolean()
  releaseResultsImmediately?: boolean;

  @IsArray()
  questions!: CreateManagedQuestionDto[];
}

export class SubmitManagedQuizDto {
  @IsObject()
  answers!: Record<string, unknown>;

  @IsOptional()
  @IsInt()
  @Min(0)
  timeTakenSeconds?: number;
}

export class SaveManagedAnswerDto {
  @IsObject()
  answers!: Record<string, unknown>;
}

export class ReviewManagedAnswerDto {
  @IsInt()
  @Min(0)
  marksAwarded!: number;

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  feedback?: string;
}

@Injectable()
export class QuizService {
  constructor(
    private readonly db: DatabaseService,
    @Optional() private readonly rewardsService?: RewardsService,
    @Optional() private readonly notifications?: NotificationsService,
    @Optional() private readonly exportsService?: ExportsService,
  ) {}

  private async ensureQuestionsSeeded(): Promise<void> {
    const existingRes = await this.db.query<{ subject: string; cnt: string }>(
      `SELECT subject, COUNT(*) AS cnt FROM quiz_questions GROUP BY subject`,
    );
    const present = new Set(existingRes.rows.map((r) => r.subject));
    const missingSubjects = QUIZ_SUBJECTS.filter((s) => !present.has(s));
    if (missingSubjects.length === 0) return;

    for (const q of BUILTIN_SAMPLE_QUESTIONS) {
      if (!missingSubjects.includes(q.subject)) continue;
      await this.db.query(
        `INSERT INTO quiz_questions (subject, topic, question_text, options, correct_index, difficulty, explanation)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          q.subject,
          q.topic,
          q.question,
          JSON.stringify(q.options),
          q.correctIndex,
          q.difficulty,
          q.explanation,
        ],
      );
    }
  }

  async listTopics() {
    await this.ensureQuestionsSeeded();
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
    const count = dto.count ?? 4;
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
      isSamplePracticeMaterial: true,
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
      subject: string;
      mode: 'practice' | 'timed_test';
      question_ids: string[];
      started_at?: string;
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
    let incorrectCount = 0;
    let unansweredCount = 0;
    const topicMap = new Map<string, { topic: string; correct: number; total: number }>();

    const review = qRes.rows.map((q) => {
      const selected = dto.answers?.[q.id];
      const hasAnswer = typeof selected === 'number' && selected >= 0 && selected <= 3;
      const isCorrect = !isExpired && hasAnswer && selected === q.correct_index;

      if (!hasAnswer) unansweredCount += 1;
      else if (isCorrect) score += 1;
      else incorrectCount += 1;

      const tStat = topicMap.get(q.topic) ?? { topic: q.topic, correct: 0, total: 0 };
      tStat.total += 1;
      if (isCorrect) tStat.correct += 1;
      topicMap.set(q.topic, tStat);

      return {
        questionId: q.id,
        topic: q.topic,
        questionText: q.question_text,
        options: q.options,
        selectedIndex: hasAnswer ? selected : null,
        correctIndex: q.correct_index,
        isCorrect,
        explanation: q.explanation,
      };
    });

    const totalQuestions = attempt.question_ids.length;
    const accuracyPercent = totalQuestions > 0 ? Math.round((score / totalQuestions) * 100) : 0;
    const elapsedSeconds =
      dto.timeTakenSeconds ??
      (attempt.started_at
        ? Math.max(1, Math.round((Date.now() - new Date(attempt.started_at).getTime()) / 1000))
        : 0);
    const pointsAwarded = score * PLATFORM_CONFIG.scoring.quizPointsPerCorrect;

    await this.db.query(
      `UPDATE quiz_attempts
       SET answers = $1, score = $2, points_awarded = $3, time_taken_seconds = $4, submitted_at = NOW()
       WHERE id = $5`,
      [JSON.stringify(dto.answers ?? {}), score, pointsAwarded, elapsedSeconds, attemptId],
    );

    const quizCoins =
      accuracyPercent >= 90
        ? PLATFORM_CONFIG.coins.quizTier90
        : accuracyPercent >= 80
          ? PLATFORM_CONFIG.coins.quizTier80
          : accuracyPercent >= 60
            ? PLATFORM_CONFIG.coins.quizTier60
            : 0;

    if (this.rewardsService) {
      if (quizCoins > 0) {
        await this.rewardsService.awardIdempotentCoins({
          studentId,
          amount: quizCoins,
          reason: `Quiz Score (${accuracyPercent}% in ${attempt.subject})`,
          idempotencyKey: `quiz_complete:${attemptId}`,
        });
      }
      await this.rewardsService.awardIdempotentXp({
        studentId,
        amount: 25 + score * 5,
        reason: `Quiz practice: ${attempt.subject}`,
        idempotencyKey: `quiz_xp:${attemptId}`,
      });
      await this.rewardsService.evaluateBadges(studentId);
    }

    if (this.notifications) {
      await this.notifications.create({
        recipientId: studentId,
        type: 'quiz_result',
        title: `Quiz Result: ${attempt.subject} (${accuracyPercent}%)`,
        body:
          quizCoins > 0
            ? `You scored ${score}/${totalQuestions} (${accuracyPercent}%) in ${attempt.subject} and earned +${quizCoins} coins.`
            : `You scored ${score}/${totalQuestions} (${accuracyPercent}%) in ${attempt.subject}. Score 60%+ to earn coins!`,
        referenceId: attemptId,
      });
    }

    return {
      attemptId,
      subject: attempt.subject,
      expired: isExpired,
      score,
      incorrectCount,
      unansweredCount,
      totalQuestions,
      accuracyPercent,
      timeTakenSeconds: elapsedSeconds,
      pointsAwarded,
      coinsAwarded: quizCoins,
      topicPerformance: Array.from(topicMap.values()).map((t) => ({
        ...t,
        accuracyPercent: t.total > 0 ? Math.round((t.correct / t.total) * 100) : 0,
      })),
      review,
    };
  }

  async listMyAttempts(studentId: string) {
    const res = await this.db.query(
      `SELECT id, subject, topic, mode, score, total_questions, points_awarded, time_taken_seconds, started_at, expires_at, submitted_at
       FROM quiz_attempts
       WHERE student_id = $1
       ORDER BY started_at DESC
       LIMIT 30`,
      [studentId],
    );
    return res.rows;
  }

  private assertFacultyCanManage(actor: AuthUser, facultyId: string): void {
    if (actor.role === 'admin') return;
    if (actor.role === 'faculty' && actor.userId === facultyId) return;
    throw new ForbiddenException('You can manage only quizzes you created');
  }

  async listQuizDepartments(actor: AuthUser) {
    if (actor.role !== 'admin' && actor.role !== 'faculty') {
      throw new ForbiddenException('Only faculty or admins can view quiz targets');
    }
    const res = await this.db.query<{ id: string; code: string; name: string }>(
      `SELECT id,code,name FROM departments ORDER BY code ASC`,
    );
    return res.rows.map((r) => ({ id: r.id, code: r.code, name: r.name }));
  }

  async createManagedQuiz(actor: AuthUser, dto: CreateManagedQuizDto) {
    if (actor.role !== 'admin' && actor.role !== 'faculty') {
      throw new ForbiddenException('Only faculty or admins can create quizzes');
    }
    if (!dto.questions || dto.questions.length === 0) {
      throw new UnprocessableEntityException('At least one question is required');
    }
    const start = new Date(dto.startAt);
    const end = new Date(dto.endAt);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start >= end) {
      throw new UnprocessableEntityException('Quiz start and end times are invalid');
    }

    const totalMarks = dto.questions.reduce((sum, q) => sum + Number(q.marks ?? 1), 0);
    if (dto.passingMarks > totalMarks) {
      throw new UnprocessableEntityException('Passing marks cannot exceed total marks');
    }
    const res = await this.db.withTransaction(async (client) => {
      const quizRes = await client.query<{ id: string }>(
        `INSERT INTO managed_quizzes (
          faculty_id,title,subject,description,instructions,duration_minutes,start_at,end_at,
          target_batches,target_branch_ids,target_years,target_semesters,total_marks,
          passing_marks,max_attempts,release_results_immediately,status
        ) VALUES ($1,$2,$3,$4,$5,$6,$7::timestamptz,$8::timestamptz,$9::jsonb,$10::uuid[],$11::jsonb,$12::jsonb,$13,$14,$15,$16,'draft')
        RETURNING id`,
        [
          actor.userId,
          dto.title.trim(),
          dto.subject.trim(),
          dto.description?.trim() ?? '',
          dto.instructions?.trim() ?? '',
          dto.durationMinutes,
          start.toISOString(),
          end.toISOString(),
          JSON.stringify(dto.targetBatches ?? []),
          dto.targetBranchIds ?? [],
          JSON.stringify(dto.targetYears ?? []),
          JSON.stringify(dto.targetSemesters ?? []),
          totalMarks,
          dto.passingMarks,
          dto.maxAttempts ?? 1,
          dto.releaseResultsImmediately ?? false,
        ],
      );
      const quizId = quizRes.rows[0].id;
      for (let i = 0; i < dto.questions.length; i += 1) {
        const q = dto.questions[i];
        await client.query(
          `INSERT INTO managed_quiz_questions (
            quiz_id,position,question_type,question_text,options,correct_answers,
            evaluation_criteria,marks
          ) VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7,$8)`,
          [
            quizId,
            i + 1,
            q.questionType,
            q.questionText.trim(),
            JSON.stringify(q.options ?? []),
            JSON.stringify(q.correctAnswers ?? []),
            q.evaluationCriteria?.trim() ?? '',
            q.marks ?? 1,
          ],
        );
      }
      return quizId;
    });
    return { id: res, message: 'Quiz draft created' };
  }

  async listManagedQuizzes(actor: AuthUser) {
    if (actor.role !== 'admin' && actor.role !== 'faculty') {
      throw new ForbiddenException('Only faculty or admins can manage quizzes');
    }
    const where = actor.role === 'admin' ? '' : 'WHERE q.faculty_id = $1';
    const params = actor.role === 'admin' ? [] : [actor.userId];
    const res = await this.db.query<{
      id: string;
      title: string;
      subject: string;
      status: string;
      start_at: string;
      end_at: string;
      total_marks: string;
      passing_marks: string;
      results_released: boolean;
      faculty_name: string;
    }>(
      `SELECT q.id,q.title,q.subject,q.status,q.start_at,q.end_at,
              q.total_marks,q.passing_marks,q.results_released,
              COALESCE(f.full_name,u.email) AS faculty_name
       FROM managed_quizzes q
       JOIN users u ON u.id=q.faculty_id
       LEFT JOIN faculty f ON f.user_id=q.faculty_id
       ${where}
       ORDER BY q.created_at DESC`,
      params,
    );
    return res.rows.map((q) => ({
      id: q.id,
      title: q.title,
      subject: q.subject,
      status: q.status,
      startAt: q.start_at,
      endAt: q.end_at,
      totalMarks: Number(q.total_marks),
      passingMarks: Number(q.passing_marks),
      resultsReleased: q.results_released,
      facultyName: q.faculty_name,
    }));
  }

  private async getManagedQuiz(id: string) {
    const res = await this.db.query<{
      id: string;
      faculty_id: string;
      title: string;
      subject: string;
      description: string;
      instructions: string;
      duration_minutes: number;
      start_at: string;
      end_at: string;
      target_batches: number[];
      target_branch_ids: string[];
      target_years: number[];
      target_semesters: number[];
      total_marks: string;
      passing_marks: string;
      max_attempts: number;
      release_results_immediately: boolean;
      results_released: boolean;
      status: string;
    }>(`SELECT * FROM managed_quizzes WHERE id=$1`, [id]);
    if (!res.rows[0]) throw new NotFoundException('Quiz not found');
    return res.rows[0];
  }

  async publishManagedQuiz(actor: AuthUser, quizId: string) {
    const quiz = await this.getManagedQuiz(quizId);
    this.assertFacultyCanManage(actor, quiz.faculty_id);
    if (quiz.status === 'closed') throw new UnprocessableEntityException('Closed quizzes cannot be published');
    await this.db.query(
      `UPDATE managed_quizzes
       SET status='published',
           results_released=CASE WHEN release_results_immediately THEN TRUE ELSE results_released END,
           updated_at=NOW()
       WHERE id=$1`,
      [quizId],
    );

    const studentRes = await this.db.query<{ user_id: string }>(
      `SELECT s.user_id
       FROM students s
       JOIN users u ON u.id=s.user_id
       WHERE u.status='active'
         AND (
           COALESCE($1::jsonb,'[]'::jsonb)='[]'::jsonb
           OR $1::jsonb @> to_jsonb(s.batch)
         )
         AND (
           COALESCE($2::uuid[],'{}'::uuid[])='{}'::uuid[]
           OR s.department_id=ANY($2::uuid[])
         )
         AND (
           COALESCE($3::jsonb,'[]'::jsonb)='[]'::jsonb
           OR $3::jsonb @> to_jsonb(s.year)
         )
         AND (
           COALESCE($4::jsonb,'[]'::jsonb)='[]'::jsonb
           OR $4::jsonb @> to_jsonb(s.current_semester)
         )`,
      [
        JSON.stringify(Array.isArray(quiz.target_batches) ? quiz.target_batches : []),
        quiz.target_branch_ids,
        JSON.stringify(Array.isArray(quiz.target_years) ? quiz.target_years : []),
        JSON.stringify(Array.isArray(quiz.target_semesters) ? quiz.target_semesters : []),
      ],
    );
    if (this.notifications) {
      await this.notifications.createMany(
        studentRes.rows.map((r) => r.user_id),
        {
          type: 'quiz_published',
          title: `New quiz: ${quiz.title}`,
          body: `${quiz.subject} quiz is available from ${new Date(quiz.start_at).toLocaleString()}.`,
          referenceId: quizId,
        },
      );
    }
    return { message: 'Quiz published', assignedStudents: studentRes.rows.length };
  }

  async closeManagedQuiz(actor: AuthUser, quizId: string) {
    const quiz = await this.getManagedQuiz(quizId);
    this.assertFacultyCanManage(actor, quiz.faculty_id);
    await this.db.query(
      `UPDATE managed_quizzes SET status='closed', updated_at=NOW() WHERE id=$1`,
      [quizId],
    );
    return { message: 'Quiz closed' };
  }

  private async isStudentEligible(studentId: string, quiz: any) {
    const res = await this.db.query<{
      batch: number;
      year: number;
      current_semester: number;
      department_id: string;
    }>(
      `SELECT batch,year,current_semester,department_id
       FROM students WHERE user_id=$1`,
      [studentId],
    );
    const student = res.rows[0];
    if (!student) return false;
    const batches = Array.isArray(quiz.target_batches) ? quiz.target_batches : [];
    const years = Array.isArray(quiz.target_years) ? quiz.target_years : [];
    const semesters = Array.isArray(quiz.target_semesters) ? quiz.target_semesters : [];
    const branches = Array.isArray(quiz.target_branch_ids) ? quiz.target_branch_ids : [];
    return (
      (batches.length === 0 || batches.includes(Number(student.batch))) &&
      (years.length === 0 || years.includes(Number(student.year))) &&
      (semesters.length === 0 || semesters.includes(Number(student.current_semester))) &&
      (branches.length === 0 || branches.includes(student.department_id))
    );
  }

  async listManagedQuizzesForStudent(studentId: string) {
    const res = await this.db.query<{
      id: string;
      title: string;
      subject: string;
      description: string;
      instructions: string;
      duration_minutes: number;
      start_at: string;
      end_at: string;
      total_marks: string;
      passing_marks: string;
      max_attempts: number;
      release_results_immediately: boolean;
      results_released: boolean;
      status: string;
      target_batches: number[];
      target_branch_ids: string[];
      target_years: number[];
      target_semesters: number[];
      faculty_name: string;
    }>(
      `SELECT q.*,COALESCE(f.full_name,u.email) AS faculty_name
       FROM managed_quizzes q
       JOIN users u ON u.id=q.faculty_id
       LEFT JOIN faculty f ON f.user_id=q.faculty_id
       WHERE q.status='published'
       ORDER BY q.start_at ASC`,
    );
    const now = Date.now();
    const output: any[] = [];
    for (const q of res.rows) {
      if (!(await this.isStudentEligible(studentId, q))) continue;
      const attemptRes = await this.db.query<{
        id: string;
        status: string;
        marks_obtained: string | null;
        submitted_at: string | null;
        attempt_number: number;
      }>(
        `SELECT id,status,marks_obtained,submitted_at,attempt_number
         FROM managed_quiz_attempts
         WHERE quiz_id=$1 AND student_id=$2
         ORDER BY attempt_number DESC`,
        [q.id, studentId],
      );
      const start = new Date(q.start_at).getTime();
      const end = new Date(q.end_at).getTime();
      const attempts = attemptRes.rows;
      const submitted = attempts.some((a) => a.status === 'submitted' || a.status === 'expired');
      let status = 'upcoming';
      if (now > end && !submitted) status = 'missed';
      else if (now >= start && now <= end && !submitted) status = 'active';
      else if (submitted) status = 'completed';
      const latest = attempts[0];
      output.push({
        id: q.id,
        title: q.title,
        subject: q.subject,
        description: q.description,
        instructions: q.instructions,
        durationMinutes: q.duration_minutes,
        startAt: q.start_at,
        endAt: q.end_at,
        totalMarks: Number(q.total_marks),
        passingMarks: Number(q.passing_marks),
        maxAttempts: q.max_attempts,
        releaseResultsImmediately: q.release_results_immediately,
        resultsReleased: q.results_released,
        status,
        attemptStatus: latest?.status ?? 'not_started',
        attemptCount: attempts.length,
        latestMarks: latest?.marks_obtained !== null && latest?.marks_obtained !== undefined
          ? Number(latest.marks_obtained)
          : null,
        submittedAt: latest?.submitted_at ?? null,
        facultyName: q.faculty_name,
      });
    }
    return output;
  }

  async getManagedQuizForStudent(studentId: string, quizId: string) {
    const quiz = await this.getManagedQuiz(quizId);
    if (quiz.status !== 'published') throw new NotFoundException('Quiz is not available');
    if (!(await this.isStudentEligible(studentId, quiz))) {
      throw new ForbiddenException('This quiz is not assigned to your batch, branch or semester');
    }
    const now = Date.now();
    if (now < new Date(quiz.start_at).getTime()) {
      throw new UnprocessableEntityException('Quiz has not started');
    }
    if (now > new Date(quiz.end_at).getTime()) {
      throw new UnprocessableEntityException('Quiz deadline has passed');
    }
    const questions = await this.db.query<{
      id: string;
      position: number;
      question_type: string;
      question_text: string;
      options: string[];
      marks: string;
    }>(
      `SELECT id,position,question_type,question_text,options,marks
       FROM managed_quiz_questions
       WHERE quiz_id=$1
       ORDER BY position ASC`,
      [quizId],
    );
    return {
      id: quiz.id,
      title: quiz.title,
      subject: quiz.subject,
      description: quiz.description,
      instructions: quiz.instructions,
      durationMinutes: quiz.duration_minutes,
      startAt: quiz.start_at,
      endAt: quiz.end_at,
      totalMarks: Number(quiz.total_marks),
      passingMarks: Number(quiz.passing_marks),
      maxAttempts: quiz.max_attempts,
      resultsReleased: quiz.results_released,
      releaseResultsImmediately: quiz.release_results_immediately,
      questions: questions.rows.map((q) => ({
        id: q.id,
        position: q.position,
        questionType: q.question_type,
        questionText: q.question_text,
        options: Array.isArray(q.options) ? q.options : [],
        marks: Number(q.marks),
      })),
    };
  }

  async startManagedQuiz(studentId: string, quizId: string) {
    const quiz = await this.getManagedQuiz(quizId);
    if (!(await this.isStudentEligible(studentId, quiz))) {
      throw new ForbiddenException('This quiz is not assigned to you');
    }
    if (quiz.status !== 'published') throw new UnprocessableEntityException('Quiz is not published');
    const now = Date.now();
    if (now < new Date(quiz.start_at).getTime()) throw new UnprocessableEntityException('Quiz has not started');
    if (now > new Date(quiz.end_at).getTime()) throw new UnprocessableEntityException('Quiz deadline has passed');

    const attemptCount = await this.db.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM managed_quiz_attempts
       WHERE quiz_id=$1 AND student_id=$2`,
      [quizId, studentId],
    );
    const count = Number(attemptCount.rows[0]?.count ?? 0);
    if (count >= quiz.max_attempts) throw new ConflictException('Attempt limit reached');

    const existing = await this.db.query<{ id: string; answers: Record<string, unknown>; expires_at: string }>(
      `SELECT id,answers,expires_at
       FROM managed_quiz_attempts
       WHERE quiz_id=$1 AND student_id=$2 AND status='in_progress'
       ORDER BY attempt_number DESC LIMIT 1`,
      [quizId, studentId],
    );
    if (existing.rows[0]) {
      return this.getStartedManagedAttempt(existing.rows[0], quiz);
    }

    const deadline = Math.min(
      new Date(quiz.end_at).getTime(),
      now + quiz.duration_minutes * 60 * 1000,
    );
    const attemptRes = await this.db.query<{ id: string }>(
      `INSERT INTO managed_quiz_attempts (
        quiz_id,student_id,attempt_number,status,expires_at,total_marks_snapshot
      ) VALUES ($1,$2,$3,'in_progress',$4::timestamptz,$5)
      RETURNING id`,
      [quizId, studentId, count + 1, new Date(deadline).toISOString(), Number(quiz.total_marks)],
    );
    return this.getStartedManagedAttempt(
      { id: attemptRes.rows[0].id, answers: {}, expires_at: new Date(deadline).toISOString() },
      quiz,
    );
  }

  private async getStartedManagedAttempt(
    attempt: { id: string; answers: Record<string, unknown>; expires_at: string },
    quiz: any,
  ) {
    if (Date.now() > new Date(attempt.expires_at).getTime()) {
      throw new UnprocessableEntityException('Quiz attempt timer has expired');
    }
    const detail = await this.getManagedQuizForStudentInternal(quiz.id);
    return {
      attemptId: attempt.id,
      expiresAt: attempt.expires_at,
      answers: attempt.answers ?? {},
      quiz: detail,
    };
  }

  private async getManagedQuizForStudentInternal(quizId: string) {
    const quiz = await this.getManagedQuiz(quizId);
    const questions = await this.db.query<{
      id: string;
      position: number;
      question_type: string;
      question_text: string;
      options: string[];
      marks: string;
    }>(
      `SELECT id,position,question_type,question_text,options,marks
       FROM managed_quiz_questions WHERE quiz_id=$1 ORDER BY position ASC`,
      [quizId],
    );
    return {
      id: quiz.id,
      title: quiz.title,
      subject: quiz.subject,
      description: quiz.description,
      instructions: quiz.instructions,
      durationMinutes: quiz.duration_minutes,
      startAt: quiz.start_at,
      endAt: quiz.end_at,
      totalMarks: Number(quiz.total_marks),
      passingMarks: Number(quiz.passing_marks),
      maxAttempts: quiz.max_attempts,
      questions: questions.rows.map((q) => ({
        id: q.id,
        position: q.position,
        questionType: q.question_type,
        questionText: q.question_text,
        options: Array.isArray(q.options) ? q.options : [],
        marks: Number(q.marks),
      })),
    };
  }

  async saveManagedQuizAnswers(studentId: string, attemptId: string, answers: Record<string, unknown>) {
    const res = await this.db.query<{
      id: string;
      student_id: string;
      status: string;
      expires_at: string;
    }>(
      `SELECT id,student_id,status,expires_at
       FROM managed_quiz_attempts WHERE id=$1`,
      [attemptId],
    );
    const attempt = res.rows[0];
    if (!attempt) throw new NotFoundException('Quiz attempt not found');
    if (attempt.student_id !== studentId) throw new ForbiddenException('Access denied');
    if (attempt.status !== 'in_progress') throw new UnprocessableEntityException('Quiz attempt is not active');
    if (Date.now() > new Date(attempt.expires_at).getTime()) throw new UnprocessableEntityException('Quiz timer has expired');
    await this.db.query(
      `UPDATE managed_quiz_attempts SET answers=$1::jsonb,updated_at=NOW() WHERE id=$2`,
      [JSON.stringify(answers), attemptId],
    );
    return { saved: true };
  }

  private normalizeAnswer(answer: unknown): string {
    if (Array.isArray(answer)) return JSON.stringify([...answer].map(String).sort());
    if (typeof answer === 'number') return String(answer);
    if (typeof answer === 'boolean') return String(answer);
    return String(answer ?? '').trim();
  }

  async submitManagedQuiz(
    studentId: string,
    attemptId: string,
    dto: SubmitManagedQuizDto,
  ) {
    const attemptRes = await this.db.query<{
      id: string;
      student_id: string;
      quiz_id: string;
      status: string;
      expires_at: string;
      submitted_at: string | null;
      total_marks_snapshot: string;
    }>(
      `SELECT id,student_id,quiz_id,status,expires_at,submitted_at,total_marks_snapshot
       FROM managed_quiz_attempts WHERE id=$1`,
      [attemptId],
    );
    const attempt = attemptRes.rows[0];
    if (!attempt) throw new NotFoundException('Quiz attempt not found');
    if (attempt.student_id !== studentId) throw new ForbiddenException('Access denied');
    if (attempt.status !== 'in_progress') throw new UnprocessableEntityException('Quiz attempt is already submitted');

    const quiz = await this.getManagedQuiz(attempt.quiz_id);
    const deadline = new Date(quiz.end_at).getTime();
    const timerDeadline = new Date(attempt.expires_at).getTime();
    const expired = Date.now() > Math.min(deadline, timerDeadline);

    const questions = await this.db.query<{
      id: string;
      question_type: string;
      correct_answers: string[];
      marks: string;
    }>(
      `SELECT id,question_type,correct_answers,marks
       FROM managed_quiz_questions
       WHERE quiz_id=$1
       ORDER BY position ASC`,
      [attempt.quiz_id],
    );

    let objectiveMarks = 0;
    let manualMarks = 0;
    let requiresManualReview = false;
    await this.db.withTransaction(async (client) => {
      for (const q of questions.rows) {
        const answer = dto.answers[q.id];
        let isCorrect: boolean | null = null;
        let awarded = 0;
        const manual = q.question_type === 'short_answer';
        if (manual) {
          requiresManualReview = true;
        } else {
          const expected = Array.isArray(q.correct_answers)
            ? q.correct_answers.map((v) => String(v))
            : [];
          if (q.question_type === 'multiple_select') {
            const selected = Array.isArray(answer) ? [...answer].map(String).sort() : [];
            isCorrect = JSON.stringify(selected) === JSON.stringify([...expected].sort());
          } else {
            isCorrect =
              answer !== undefined &&
              answer !== null &&
              this.normalizeAnswer(answer) === this.normalizeAnswer(expected[0]);
          }
          if (!expired && isCorrect) awarded = Number(q.marks);
          objectiveMarks += awarded;
        }
        await client.query(
          `INSERT INTO managed_quiz_answer_reviews (
            attempt_id,question_id,answer,is_correct,marks_awarded,requires_manual_review
          ) VALUES ($1,$2,$3::jsonb,$4,$5,$6)
          ON CONFLICT (attempt_id,question_id)
          DO UPDATE SET answer=EXCLUDED.answer,is_correct=EXCLUDED.is_correct,
                        marks_awarded=EXCLUDED.marks_awarded,
                        requires_manual_review=EXCLUDED.requires_manual_review,
                        updated_at=NOW()`,
          [
            attemptId,
            q.id,
            JSON.stringify(answer ?? null),
            isCorrect,
            awarded,
            manual,
          ],
        );
      }
      const status = requiresManualReview ? 'manual_review' : expired ? 'expired' : 'submitted';
      await client.query(
        `UPDATE managed_quiz_attempts SET
          answers=$1::jsonb,status=$2,
          objective_marks=$3,manual_marks=$4,
          marks_obtained=$5,submitted_at=NOW(),updated_at=NOW()
         WHERE id=$6`,
        [
          JSON.stringify(dto.answers ?? {}),
          status,
          objectiveMarks,
          requiresManualReview ? 0 : manualMarks,
          requiresManualReview ? objectiveMarks : objectiveMarks + manualMarks,
          attemptId,
        ],
      );
    });

    if (this.notifications) {
      await this.notifications.create({
        recipientId: quiz.faculty_id,
        type: 'quiz_submitted',
        title: `Quiz submitted: ${quiz.title}`,
        body: 'A student submitted a managed quiz and may require short-answer review.',
        referenceId: attemptId,
      });
    }
    return {
      attemptId,
      submitted: true,
      expired,
      requiresManualReview,
      message: 'Quiz submitted successfully',
    };
  }

  async monitorManagedQuiz(actor: AuthUser, quizId: string) {
    const quiz = await this.getManagedQuiz(quizId);
    this.assertFacultyCanManage(actor, quiz.faculty_id);
    const assigned = await this.db.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM students s
       JOIN users u ON u.id=s.user_id
       WHERE u.status='active'
         AND (
           COALESCE($1::jsonb,'[]'::jsonb)='[]'::jsonb
           OR $1::jsonb @> to_jsonb(s.batch)
         )
         AND (
           COALESCE($2::uuid[],'{}'::uuid[])='{}'::uuid[]
           OR s.department_id=ANY($2::uuid[])
         )
         AND (
           COALESCE($3::jsonb,'[]'::jsonb)='[]'::jsonb
           OR $3::jsonb @> to_jsonb(s.year)
         )
         AND (
           COALESCE($4::jsonb,'[]'::jsonb)='[]'::jsonb
           OR $4::jsonb @> to_jsonb(s.current_semester)
         )`,
      [
        JSON.stringify(Array.isArray(quiz.target_batches) ? quiz.target_batches : []),
        quiz.target_branch_ids,
        JSON.stringify(Array.isArray(quiz.target_years) ? quiz.target_years : []),
        JSON.stringify(Array.isArray(quiz.target_semesters) ? quiz.target_semesters : []),
      ],
    );
    const attempts = await this.db.query<{
      id: string;
      student_id: string;
      student_name: string;
      usn: string;
      branch: string;
      batch: number;
      status: string;
      marks_obtained: string | null;
      submitted_at: string | null;
      attempt_number: number;
    }>(
      `SELECT a.id,a.student_id,s.full_name AS student_name,s.usn,d.code AS branch,s.batch,
              a.status,a.marks_obtained,a.submitted_at,a.attempt_number
       FROM managed_quiz_attempts a
       JOIN students s ON s.user_id=a.student_id
       JOIN departments d ON d.id=s.department_id
       WHERE a.quiz_id=$1
       ORDER BY a.submitted_at DESC NULLS LAST`,
      [quizId],
    );
    const percentage = (marks: number | null) =>
      marks === null ? null : Number(quiz.total_marks) > 0
        ? Math.round((marks / Number(quiz.total_marks)) * 1000) / 10
        : 0;
    return {
      quiz: {
        id: quiz.id,
        title: quiz.title,
        subject: quiz.subject,
        status: quiz.status,
        totalMarks: Number(quiz.total_marks),
        passingMarks: Number(quiz.passing_marks),
        resultsReleased: quiz.results_released,
      },
      assignedCount: Number(assigned.rows[0]?.count ?? 0),
      attemptedCount: new Set(attempts.rows.map((a) => a.student_id)).size,
      notAttemptedCount: Math.max(
        0,
        Number(assigned.rows[0]?.count ?? 0) -
          new Set(attempts.rows.map((a) => a.student_id)).size,
      ),
      students: attempts.rows.map((a) => {
        const marks = a.marks_obtained === null ? null : Number(a.marks_obtained);
        return {
          attemptId: a.id,
          studentId: a.student_id,
          studentName: a.student_name,
          usn: a.usn,
          branch: a.branch,
          batch: a.batch,
          status: a.status,
          marksObtained: marks,
          totalMarks: Number(quiz.total_marks),
          percentage: percentage(marks),
          passFail: marks === null ? 'pending' : marks >= Number(quiz.passing_marks) ? 'pass' : 'fail',
          submittedAt: a.submitted_at,
          attemptNumber: a.attempt_number,
        };
      }),
    };
  }

  async getManagedAttemptDetail(actor: AuthUser, attemptId: string) {
    const attemptRes = await this.db.query<{
      id: string;
      quiz_id: string;
      student_id: string;
      status: string;
      answers: Record<string, unknown>;
    }>(
      `SELECT id,quiz_id,student_id,status,answers
       FROM managed_quiz_attempts WHERE id=$1`,
      [attemptId],
    );
    const attempt = attemptRes.rows[0];
    if (!attempt) throw new NotFoundException('Quiz attempt not found');
    const quiz = await this.getManagedQuiz(attempt.quiz_id);
    this.assertFacultyCanManage(actor, quiz.faculty_id);
    const res = await this.db.query<{
      question_id: string;
      answer: unknown;
      is_correct: boolean | null;
      marks_awarded: string;
      faculty_feedback: string;
      requires_manual_review: boolean;
      question_text: string;
      question_type: string;
      options: string[];
      correct_answers: string[];
      evaluation_criteria: string;
      marks: string;
    }>(
      `SELECT r.question_id,r.answer,r.is_correct,r.marks_awarded,r.faculty_feedback,
              r.requires_manual_review,q.question_text,q.question_type,q.options,
              q.correct_answers,q.evaluation_criteria,q.marks
       FROM managed_quiz_answer_reviews r
       JOIN managed_quiz_questions q ON q.id=r.question_id
       WHERE r.attempt_id=$1
       ORDER BY q.position ASC`,
      [attemptId],
    );
    return {
      attemptId,
      status: attempt.status,
      answers: attempt.answers,
      review: res.rows.map((r) => ({
        questionId: r.question_id,
        questionText: r.question_text,
        questionType: r.question_type,
        options: Array.isArray(r.options) ? r.options : [],
        correctAnswers: Array.isArray(r.correct_answers) ? r.correct_answers : [],
        evaluationCriteria: r.evaluation_criteria,
        maxMarks: Number(r.marks),
        answer: r.answer,
        isCorrect: r.is_correct,
        marksAwarded: Number(r.marks_awarded),
        facultyFeedback: r.faculty_feedback,
        requiresManualReview: r.requires_manual_review,
      })),
    };
  }

  async reviewManagedAnswer(
    actor: AuthUser,
    attemptId: string,
    questionId: string,
    dto: ReviewManagedAnswerDto,
  ) {
    const attemptRes = await this.db.query<{ quiz_id: string }>(
      `SELECT quiz_id FROM managed_quiz_attempts WHERE id=$1`,
      [attemptId],
    );
    if (!attemptRes.rows[0]) throw new NotFoundException('Quiz attempt not found');
    const quiz = await this.getManagedQuiz(attemptRes.rows[0].quiz_id);
    this.assertFacultyCanManage(actor, quiz.faculty_id);
    const questionRes = await this.db.query<{ marks: string }>(
      `SELECT marks FROM managed_quiz_questions
       WHERE id=$1 AND quiz_id=$2`,
      [questionId, quiz.id],
    );
    if (!questionRes.rows[0]) throw new NotFoundException('Quiz question not found');
    const maxMarks = Number(questionRes.rows[0].marks);
    if (dto.marksAwarded > maxMarks) {
      throw new UnprocessableEntityException('Marks awarded cannot exceed question marks');
    }
    await this.db.withTransaction(async (client) => {
      await client.query(
        `UPDATE managed_quiz_answer_reviews SET
          marks_awarded=$1,faculty_feedback=$2,requires_manual_review=FALSE,
          reviewed_by=$3,reviewed_at=NOW(),updated_at=NOW()
         WHERE attempt_id=$4 AND question_id=$5`,
        [dto.marksAwarded, dto.feedback?.trim() ?? '', actor.userId, attemptId, questionId],
      );
      const manualRes = await client.query<{ marks: string }>(
        `SELECT COALESCE(SUM(marks_awarded),0)::text AS marks
         FROM managed_quiz_answer_reviews
         WHERE attempt_id=$1`,
        [attemptId],
      );
      await client.query(
        `UPDATE managed_quiz_attempts SET
          manual_marks=(
            SELECT COALESCE(SUM(marks_awarded),0)
            FROM managed_quiz_answer_reviews
            WHERE attempt_id=$1 AND requires_manual_review=FALSE
          ),
          marks_obtained=$2,status='submitted',updated_at=NOW()
         WHERE id=$1`,
        [attemptId, Number(manualRes.rows[0]?.marks ?? 0)],
      );
    });
    return { message: 'Short-answer review saved' };
  }

  async releaseManagedQuizResults(actor: AuthUser, quizId: string) {
    const quiz = await this.getManagedQuiz(quizId);
    this.assertFacultyCanManage(actor, quiz.faculty_id);
    await this.db.query(
      `UPDATE managed_quizzes SET results_released=TRUE,updated_at=NOW() WHERE id=$1`,
      [quizId],
    );
    const students = await this.db.query<{ student_id: string }>(
      `SELECT DISTINCT student_id FROM managed_quiz_attempts WHERE quiz_id=$1`,
      [quizId],
    );
    if (this.notifications) {
      await this.notifications.createMany(
        students.rows.map((r) => r.student_id),
        {
          type: 'quiz_results_published',
          title: `Quiz results published: ${quiz.title}`,
          body: 'Your quiz results are now available.',
          referenceId: quizId,
        },
      );
    }
    return { message: 'Quiz results released' };
  }

  async exportManagedQuiz(actor: AuthUser, quizId: string, format: 'xlsx' | 'csv') {
    const data = await this.monitorManagedQuiz(actor, quizId);
    const rows = data.students.map((s: any) => ({
      studentName: s.studentName,
      usn: s.usn,
      branch: s.branch,
      batch: s.batch,
      quizTitle: data.quiz.title,
      marksObtained: s.marksObtained,
      totalMarks: s.totalMarks,
      percentage: s.percentage,
      passFail: s.passFail,
      submissionStatus: s.status,
      submissionDate: s.submittedAt,
    }));
    if (format === 'xlsx' && this.exportsService) {
      const buffer = await this.exportsService.buildExcelBuffer(
        'Quiz Results',
        [
          { header: 'Student Name', key: 'studentName', width: 24 },
          { header: 'USN', key: 'usn', width: 16 },
          { header: 'Branch', key: 'branch', width: 16 },
          { header: 'Batch', key: 'batch', width: 12 },
          { header: 'Quiz Title', key: 'quizTitle', width: 24 },
          { header: 'Marks Obtained', key: 'marksObtained', width: 16 },
          { header: 'Total Marks', key: 'totalMarks', width: 14 },
          { header: 'Percentage', key: 'percentage', width: 12 },
          { header: 'Pass/Fail', key: 'passFail', width: 12 },
          { header: 'Submission Status', key: 'submissionStatus', width: 18 },
          { header: 'Submission Date', key: 'submissionDate', width: 22 },
        ],
        rows,
      );
      return {
        buffer,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: `${data.quiz.title}-results.xlsx`,
      };
    }
    const headers = ['Student Name','USN','Branch','Batch','Quiz Title','Marks Obtained','Total Marks','Percentage','Pass/Fail','Submission Status','Submission Date'];
    const escape = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const keys = ['studentName','usn','branch','batch','quizTitle','marksObtained','totalMarks','percentage','passFail','submissionStatus','submissionDate'];
    const csv = [
      headers.map(escape).join(','),
      ...rows.map((row) => keys.map((key) => escape((row as any)[key])).join(',')),
    ].join('\n');
    return {
      buffer: Buffer.from(csv),
      mimeType: 'text/csv',
      filename: `${data.quiz.title}-results.csv`,
    };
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

  @Get('student/managed')
  @Roles('student')
  listManagedQuizzesForStudent(@CurrentUser() user: AuthUser) {
    return this.quizService.listManagedQuizzesForStudent(user.userId);
  }

  @Get('student/managed/:id')
  @Roles('student')
  getManagedQuizForStudent(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.quizService.getManagedQuizForStudent(user.userId, id);
  }

  @Post('student/managed/:id/start')
  @Roles('student')
  startManagedQuiz(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.quizService.startManagedQuiz(user.userId, id);
  }

  @Patch('student/managed/attempts/:attemptId/answers')
  @Roles('student')
  saveManagedQuizAnswers(
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: SaveManagedAnswerDto,
  ) {
    return this.quizService.saveManagedQuizAnswers(user.userId, attemptId, dto.answers);
  }

  @Post('student/managed/attempts/:attemptId/submit')
  @Roles('student')
  submitManagedQuiz(
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: SubmitManagedQuizDto,
  ) {
    return this.quizService.submitManagedQuiz(user.userId, attemptId, dto);
  }

  @Get('managed/departments')
  @Roles('faculty', 'admin')
  listQuizDepartments(@CurrentUser() user: AuthUser) {
    return this.quizService.listQuizDepartments(user);
  }

  @Post('managed')
  @Roles('faculty', 'admin')
  createManagedQuiz(@CurrentUser() user: AuthUser, @Body() dto: CreateManagedQuizDto) {
    return this.quizService.createManagedQuiz(user, dto);
  }

  @Get('managed')
  @Roles('faculty', 'admin')
  listManagedQuizzes(@CurrentUser() user: AuthUser) {
    return this.quizService.listManagedQuizzes(user);
  }

  @Post('managed/:id/publish')
  @Roles('faculty', 'admin')
  publishManagedQuiz(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.quizService.publishManagedQuiz(user, id);
  }

  @Post('managed/:id/close')
  @Roles('faculty', 'admin')
  closeManagedQuiz(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.quizService.closeManagedQuiz(user, id);
  }

  @Get('managed/:id/monitor')
  @Roles('faculty', 'admin')
  monitorManagedQuiz(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.quizService.monitorManagedQuiz(user, id);
  }

  @Get('managed/:id/attempt/:attemptId')
  @Roles('faculty', 'admin')
  getManagedAttemptDetail(
    @Param('id', ParseUUIDPipe) _id: string,
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.quizService.getManagedAttemptDetail(user, attemptId);
  }

  @Patch('managed/attempts/:attemptId/questions/:questionId/review')
  @Roles('faculty', 'admin')
  reviewManagedAnswer(
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
    @Param('questionId', ParseUUIDPipe) questionId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: ReviewManagedAnswerDto,
  ) {
    return this.quizService.reviewManagedAnswer(user, attemptId, questionId, dto);
  }

  @Post('managed/:id/release-results')
  @Roles('faculty', 'admin')
  releaseManagedQuizResults(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.quizService.releaseManagedQuizResults(user, id);
  }

  @Get('managed/:id/export')
  @Roles('faculty', 'admin')
  async exportManagedQuiz(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('format') format: 'xlsx' | 'csv' = 'xlsx',
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ) {
    const file = await this.quizService.exportManagedQuiz(user, id, format);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.buffer);
  }

  @Post('managed/import/csv')
  @Roles('faculty', 'admin')
  @UseInterceptors(FileInterceptor('file'))
  async importManagedCsv(@UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('CSV file is required');
    const csv = file.buffer.toString('utf8');
    const questions = this.parseManagedQuestionCsv(csv);
    return { questions };
  }

  @Post('managed/import/excel')
  @Roles('faculty', 'admin')
  @UseInterceptors(FileInterceptor('file'))
  async importManagedExcel(@UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('Excel file is required');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(file.buffer as any);
    const sheet = workbook.worksheets[0];
    if (!sheet) throw new BadRequestException('Excel workbook has no worksheets');
    const questions: CreateManagedQuestionDto[] = [];
    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      const values = row.values as unknown[];
      const questionType = String(values[1] ?? '').trim().toLowerCase();
      const questionText = String(values[2] ?? '').trim();
      if (!questionText) return;
      const normalizedType =
        questionType === 'multiple_select'
          ? 'multiple_select'
          : questionType === 'true_false'
          ? 'true_false'
          : questionType === 'short_answer'
          ? 'short_answer'
          : 'mcq';
      questions.push({
        questionType: normalizedType,
        questionText,
        options: String(values[3] ?? '')
          .split('|')
          .map((v) => v.trim())
          .filter(Boolean),
        correctAnswers: String(values[4] ?? '')
          .split('|')
          .map((v) => v.trim())
          .filter(Boolean),
        evaluationCriteria: String(values[5] ?? ''),
        marks: Number(values[6] ?? 1),
      });
    });
    return { questions };
  }

  private parseManagedQuestionCsv(csv: string): CreateManagedQuestionDto[] {
    const lines = csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) throw new BadRequestException('CSV requires a header and question rows');
    const questions: CreateManagedQuestionDto[] = [];
    for (let i = 1; i < lines.length; i += 1) {
      const cols = lines[i].split(',').map((v) => v.trim());
      const [questionTypeRaw, questionText, optionsRaw, answersRaw, criteria, marksRaw] = cols;
      if (!questionText) continue;
      const normalized =
        questionTypeRaw === 'multiple_select'
          ? 'multiple_select'
          : questionTypeRaw === 'true_false'
          ? 'true_false'
          : questionTypeRaw === 'short_answer'
          ? 'short_answer'
          : 'mcq';
      questions.push({
        questionType: normalized,
        questionText,
        options: optionsRaw ? optionsRaw.split('|').map((v) => v.trim()).filter(Boolean) : [],
        correctAnswers: answersRaw ? answersRaw.split('|').map((v) => v.trim()).filter(Boolean) : [],
        evaluationCriteria: criteria ?? '',
        marks: Number(marksRaw || 1),
      });
    }
    return questions;
  }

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
  imports: [RewardsModule],
  controllers: [QuizController],
  providers: [QuizService, ExportsService],
  exports: [QuizService],
})
export class QuizModule {}

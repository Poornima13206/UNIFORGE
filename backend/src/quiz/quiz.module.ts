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
  Optional,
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
import { NotificationsService } from '../notifications/notifications.service';
import { RewardsModule } from '../rewards/rewards.module';
import { RewardsService } from '../rewards/rewards.service';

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

@Injectable()
export class QuizService {
  constructor(
    private readonly db: DatabaseService,
    @Optional() private readonly rewardsService?: RewardsService,
    @Optional() private readonly notifications?: NotificationsService,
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
  imports: [RewardsModule],
  controllers: [QuizController],
  providers: [QuizService],
  exports: [QuizService],
})
export class QuizModule {}

import { Controller, Get, Injectable, Module, UseGuards } from '@nestjs/common';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators/auth.decorators';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { DatabaseService } from '../database/database.service';

export interface TopicEvaluation {
  source: 'roadmap' | 'quiz';
  subjectOrTrack: string;
  topic: string;
  scorePercent: number;
  status: 'weak' | 'developing' | 'strong';
}

export function classifyTopicStrength(scorePercent: number): 'weak' | 'developing' | 'strong' {
  if (scorePercent < 50) return 'weak';
  if (scorePercent < 75) return 'developing';
  return 'strong';
}

@Injectable()
export class WeakTopicsService {
  constructor(private readonly db: DatabaseService) {}

  async getStudentWeakTopics(studentId: string) {
    const [roadmapRes, quizAttemptsRes, uncompletedRes] = await Promise.all([
      this.db.query<{ topic: string; total: string; done: string }>(
        `SELECT r.topic,
                COUNT(*) AS total,
                COUNT(p.roadmap_item_id) AS done
         FROM roadmap_items r
         LEFT JOIN student_roadmap_progress p
           ON p.roadmap_item_id = r.id AND p.student_id = $1
         WHERE r.track = 'dsa_sde'
         GROUP BY r.topic
         ORDER BY MIN(r.item_order) ASC`,
        [studentId],
      ),
      this.db.query<{ subject: string; avg_pct: string; attempts: string }>(
        `SELECT subject,
                AVG((COALESCE(score, 0)::float / GREATEST(total_questions, 1)) * 100) AS avg_pct,
                COUNT(*) AS attempts
         FROM quiz_attempts
         WHERE student_id = $1 AND submitted_at IS NOT NULL
         GROUP BY subject`,
        [studentId],
      ),
      this.db.query<{
        id: string;
        topic: string;
        item_order: number;
        problem_title: string;
        link: string;
        difficulty: string;
        source_platform: string;
      }>(
        `SELECT r.id, r.topic, r.item_order, r.problem_title, r.link, r.difficulty, r.source_platform
         FROM roadmap_items r
         LEFT JOIN student_roadmap_progress p
           ON p.roadmap_item_id = r.id AND p.student_id = $1
         WHERE r.track = 'dsa_sde' AND p.roadmap_item_id IS NULL
         ORDER BY r.item_order ASC`,
        [studentId],
      ),
    ]);

    const evaluations: TopicEvaluation[] = [];

    for (const r of roadmapRes.rows) {
      const total = Number(r.total);
      const done = Number(r.done);
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;
      evaluations.push({
        source: 'roadmap',
        subjectOrTrack: 'DSA',
        topic: r.topic,
        scorePercent: pct,
        status: classifyTopicStrength(pct),
      });
    }

    for (const q of quizAttemptsRes.rows) {
      const pct = Math.round(Number(q.avg_pct));
      evaluations.push({
        source: 'quiz',
        subjectOrTrack: q.subject,
        topic: q.subject,
        scorePercent: pct,
        status: classifyTopicStrength(pct),
      });
    }

    const weakTopicNames = new Set(
      evaluations.filter((e) => e.source === 'roadmap' && e.status === 'weak').map((e) => e.topic),
    );

    // Adaptive ordering: prioritize uncompleted items in weak DSA topics first
    const adaptiveSuggestions = [...uncompletedRes.rows]
      .sort((a, b) => {
        const aWeak = weakTopicNames.has(a.topic) ? 0 : 1;
        const bWeak = weakTopicNames.has(b.topic) ? 0 : 1;
        if (aWeak !== bWeak) return aWeak - bWeak;
        return a.item_order - b.item_order;
      })
      .slice(0, 8)
      .map((item) => ({
        id: item.id,
        topic: item.topic,
        problemTitle: item.problem_title,
        link: item.link,
        difficulty: item.difficulty,
        sourcePlatform: item.source_platform,
        highlightedReason: weakTopicNames.has(item.topic)
          ? `Recommended to strengthen weak topic: ${item.topic}`
          : 'Next sequential roadmap item',
      }));

    return {
      weakTopics: evaluations.filter((e) => e.status === 'weak'),
      allTopics: evaluations,
      adaptiveSuggestions,
    };
  }
}

@Controller('weak-topics')
@UseGuards(JwtAuthGuard, RolesGuard)
export class WeakTopicsController {
  constructor(private readonly weakTopicsService: WeakTopicsService) {}

  @Get('me')
  @Roles('student')
  getMyWeakTopics(@CurrentUser() user: AuthUser) {
    return this.weakTopicsService.getStudentWeakTopics(user.userId);
  }
}

@Module({
  controllers: [WeakTopicsController],
  providers: [WeakTopicsService],
  exports: [WeakTopicsService],
})
export class WeakTopicsModule {}

import { Injectable } from '@nestjs/common';
import { PLATFORM_CONFIG } from '../config/platform.config';
import { DatabaseService } from '../database/database.service';
import { LlmProviderService } from './llm-provider.service';

export interface RetrievedChunk {
  id: string;
  sourceType: string;
  sourceRef: string;
  chunkText: string;
}

@Injectable()
export class RagService {
  constructor(
    private readonly db: DatabaseService,
    private readonly llm: LlmProviderService,
  ) {}

  async rebuildStudentKnowledgeBase(studentId: string): Promise<number> {
    const [roadmapRes, slugsRes, quizzesRes, githubRes] = await Promise.all([
      this.db.query<{
        id: string;
        topic: string;
        problem_title: string;
        difficulty: string;
        repo_url: string | null;
      }>(
        `SELECT r.id, r.topic, r.problem_title, r.difficulty, p.repo_url
         FROM student_roadmap_progress p
         JOIN roadmap_items r ON r.id = p.roadmap_item_id
         WHERE p.student_id = $1`,
        [studentId],
      ),
      this.db.query<{ problem_slug: string }>(
        `SELECT problem_slug FROM solved_leetcode_slugs WHERE student_id = $1 LIMIT 40`,
        [studentId],
      ),
      this.db.query<{
        id: string;
        subject: string;
        topic: string | null;
        score: number;
        total_questions: number;
      }>(
        `SELECT id, subject, topic, score, total_questions
         FROM quiz_attempts
         WHERE student_id = $1 AND submitted_at IS NOT NULL
         ORDER BY submitted_at DESC
         LIMIT 20`,
        [studentId],
      ),
      this.db.query<{
        repositories: Array<{ name: string; description: string | null; language: string | null }>;
      }>(`SELECT repositories FROM github_stats WHERE student_id = $1`, [studentId]),
    ]);

    const chunks: Array<{
      sourceType: 'roadmap' | 'solved_problem' | 'quiz' | 'project';
      sourceRef: string;
      text: string;
    }> = [];

    for (const r of roadmapRes.rows) {
      chunks.push({
        sourceType: 'roadmap',
        sourceRef: r.id,
        text: `Completed DSA Roadmap topic ${r.topic}: ${r.problem_title} (${r.difficulty})${
          r.repo_url ? ` linked repo ${r.repo_url}` : ''
        }.`,
      });
    }

    if (slugsRes.rows.length > 0) {
      chunks.push({
        sourceType: 'solved_problem',
        sourceRef: 'leetcode_solved_batch',
        text: `Solved LeetCode problems: ${slugsRes.rows.map((s) => s.problem_slug).join(', ')}.`,
      });
    }

    for (const q of quizzesRes.rows) {
      chunks.push({
        sourceType: 'quiz',
        sourceRef: q.id,
        text: `Completed ${q.subject}${q.topic ? ` (${q.topic})` : ''} quiz scoring ${q.score}/${q.total_questions}.`,
      });
    }

    const repos = githubRes.rows[0]?.repositories ?? [];
    for (const repo of repos) {
      chunks.push({
        sourceType: 'project',
        sourceRef: repo.name,
        text: `GitHub Project ${repo.name}${repo.language ? ` in ${repo.language}` : ''}: ${
          repo.description || 'Software engineering repository'
        }.`,
      });
    }

    for (const ch of chunks) {
      const vec = await this.llm.generateEmbedding(ch.text);
      const vectorLiteral = `[${vec.join(',')}]`;
      await this.db.query(
        `INSERT INTO student_knowledge_chunks (student_id, source_type, source_ref, chunk_text, embedding, updated_at)
         VALUES ($1, $2, $3, $4, $5::vector, NOW())
         ON CONFLICT (student_id, source_type, source_ref)
         DO UPDATE SET chunk_text = EXCLUDED.chunk_text,
                       embedding = EXCLUDED.embedding,
                       updated_at = NOW()`,
        [studentId, ch.sourceType, ch.sourceRef, ch.text, vectorLiteral],
      );
    }

    return chunks.length;
  }

  /**
   * Retrieval is ALWAYS strictly filtered by student_id inside SQL so another student's
   * data can never be retrieved.
   */
  async retrieveOwnChunks(
    studentId: string,
    queryText = 'technical interview completed problems projects quizzes',
    limit = PLATFORM_CONFIG.ai.retrievalTopK,
  ): Promise<RetrievedChunk[]> {
    const queryVec = await this.llm.generateEmbedding(queryText);
    const vectorLiteral = `[${queryVec.join(',')}]`;

    const res = await this.db.query<{
      id: string;
      source_type: string;
      source_ref: string;
      chunk_text: string;
    }>(
      `SELECT id, source_type, source_ref, chunk_text
       FROM student_knowledge_chunks
       WHERE student_id = $1
       ORDER BY embedding <=> $2::vector
       LIMIT $3`,
      [studentId, vectorLiteral, limit],
    );

    return res.rows.map((r) => ({
      id: r.id,
      sourceType: r.source_type,
      sourceRef: r.source_ref,
      chunkText: r.chunk_text,
    }));
  }
}

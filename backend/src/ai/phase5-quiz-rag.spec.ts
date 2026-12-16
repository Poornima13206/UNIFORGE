import { UnprocessableEntityException } from '@nestjs/common';
import { LlmProviderService } from '../ai/llm-provider.service';
import { RagService } from '../ai/rag.service';
import { InterviewService } from '../ai/interview.module';
import { AppConfigService } from '../config/app-config.service';
import { DatabaseService } from '../database/database.service';
import { QuizService } from '../quiz/quiz.module';
import { ReadinessService } from '../readiness/readiness.service';
import { classifyTopicStrength } from '../weak-topics/weak-topics.module';

describe('Phase 5 Quiz, Weak Topics, RAG Isolation & AI Interview', () => {
  it('hides correct answers before submission and prevents double-submit', async () => {
    const mockDb = {
      query: jest
        .fn()
        // startAttempt questions query
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'q-1',
              subject: 'OS',
              topic: 'Deadlocks',
              question_text: 'Sample?',
              options: ['A', 'B', 'C', 'D'],
              difficulty: 'easy',
            },
          ],
        })
        // startAttempt insert
        .mockResolvedValueOnce({ rows: [{ id: 'att-1', started_at: '2026-12-12T00:00:00Z' }] })
        // submitAttempt already submitted check
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'att-1',
              student_id: 'stu-1',
              mode: 'practice',
              question_ids: ['q-1'],
              expires_at: null,
              submitted_at: '2026-12-12T00:05:00Z',
            },
          ],
        }),
    } as unknown as DatabaseService;

    const quizService = new QuizService(mockDb);
    const started = await quizService.startAttempt('stu-1', {
      subject: 'OS',
      mode: 'practice',
    });

    expect((started.questions[0] as Record<string, unknown>).correctIndex).toBeUndefined();
    await expect(
      quizService.submitAttempt('att-1', 'stu-1', { answers: { 'q-1': 0 } }),
    ).rejects.toThrow(UnprocessableEntityException);
  });

  it('classifies weak, developing, and strong topics cleanly', () => {
    expect(classifyTopicStrength(45)).toBe('weak');
    expect(classifyTopicStrength(60)).toBe('developing');
    expect(classifyTopicStrength(80)).toBe('strong');
  });

  it('filters RAG vector retrieval strictly by student_id and enforces 2/week cap + empty-material guard', async () => {
    const dbQuery = jest.fn().mockResolvedValue({
      rows: [
        {
          id: 'c-1',
          source_type: 'roadmap',
          source_ref: 'item-1',
          chunk_text: 'Completed Arrays: Two Sum',
        },
      ],
    });
    const mockDb = { query: dbQuery } as unknown as DatabaseService;
    const llm = new LlmProviderService({
      embeddingsApiKey: '',
      llmApiKey: '',
      nodeEnv: 'test',
    } as unknown as AppConfigService);

    const rag = new RagService(mockDb, llm);
    const chunks = await rag.retrieveOwnChunks('student-A');
    expect(chunks).toHaveLength(1);
    expect(dbQuery).toHaveBeenCalledWith(
      expect.stringContaining('WHERE student_id = $1'),
      expect.arrayContaining(['student-A']),
    );

    // Enforce 2/week cap
    const cappedDb = {
      query: jest.fn().mockResolvedValueOnce({ rows: [{ cnt: '2' }] }),
    } as unknown as DatabaseService;
    const interviewCap = new InterviewService(cappedDb, rag, llm, {} as ReadinessService);
    await expect(interviewCap.startSession('student-A')).rejects.toThrow(
      /Weekly AI interview limit/,
    );

    // Empty material returns "complete more first"
    const emptyRag = {
      rebuildStudentKnowledgeBase: jest.fn().mockResolvedValue(0),
      retrieveOwnChunks: jest.fn().mockResolvedValue([]),
    } as unknown as RagService;
    const okUsageDb = {
      query: jest.fn().mockResolvedValueOnce({ rows: [{ cnt: '0' }] }),
    } as unknown as DatabaseService;
    const interviewEmpty = new InterviewService(okUsageDb, emptyRag, llm, {} as ReadinessService);
    const emptyRes = await interviewEmpty.startSession('student-A');
    expect(emptyRes.canStart).toBe(false);
    expect(emptyRes.message).toMatch(/Complete more first/i);
  });
});

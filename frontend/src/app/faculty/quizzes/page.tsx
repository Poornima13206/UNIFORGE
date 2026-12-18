'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { BookOpenCheck, Download, Plus, Upload } from 'lucide-react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import {
  ErrorBanner,
  LoadingSkeleton,
  PageHeader,
  SectionCard,
  StatusBadge,
  SuccessBanner,
} from '@/components/ui/UniforgeUI';
import { ApiError, apiFetch } from '@/lib/api';

interface Department {
  id: string;
  code: string;
  name: string;
}

interface Question {
  questionType: 'mcq' | 'multiple_select' | 'true_false' | 'short_answer';
  questionText: string;
  options: string[];
  correctAnswers: string[];
  evaluationCriteria: string;
  marks: number;
}

interface Quiz {
  id: string;
  title: string;
  subject: string;
  status: 'draft' | 'published' | 'closed';
  startAt: string;
  endAt: string;
  totalMarks: number;
  passingMarks: number;
  resultsReleased: boolean;
  facultyName: string;
}

interface MonitorStudent {
  attemptId: string;
  studentName: string;
  usn: string;
  marksObtained: number | null;
  totalMarks: number;
  percentage: number | null;
  passFail: string;
  status: string;
  submittedAt: string | null;
}

interface MonitorData {
  assignedCount: number;
  attemptedCount: number;
  notAttemptedCount: number;
  students: MonitorStudent[];
}

export default function FacultyQuizManagementPage() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [selectedQuiz, setSelectedQuiz] = useState<Quiz | null>(null);
  const [monitor, setMonitor] = useState<MonitorData | null>(null);
  const [individualReview, setIndividualReview] = useState<{
    attemptId: string;
    status: string;
    review: Array<{
      questionId: string;
      questionText: string;
      questionType: string;
      answer: unknown;
      maxMarks: number;
      marksAwarded: number;
      requiresManualReview: boolean;
    }>;
  } | null>(null);

  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('30');
  const [startAt, setStartAt] = useState('');
  const [endAt, setEndAt] = useState('');
  const [targetBatches, setTargetBatches] = useState('');
  const [targetBranchIds, setTargetBranchIds] = useState<string[]>([]);
  const [targetYears, setTargetYears] = useState('');
  const [targetSemesters, setTargetSemesters] = useState('');
  const [passingMarks, setPassingMarks] = useState('40');
  const [maxAttempts, setMaxAttempts] = useState('1');
  const [releaseImmediately, setReleaseImmediately] = useState(false);
  const [questions, setQuestions] = useState<Question[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [quizRes, departmentRes] = await Promise.all([
        apiFetch<Quiz[]>('/quiz/managed'),
        apiFetch<Department[]>('/quiz/managed/departments'),
      ]);
      setQuizzes(quizRes);
      setDepartments(departmentRes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load quiz management');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const addQuestion = () => {
    setQuestions((current) => [
      ...current,
      {
        questionType: 'mcq',
        questionText: '',
        options: ['', '', '', ''],
        correctAnswers: [],
        evaluationCriteria: '',
        marks: 1,
      },
    ]);
  };

  const updateQuestion = (index: number, patch: Partial<Question>) => {
    setQuestions((current) =>
      current.map((question, questionIndex) =>
        questionIndex === index ? { ...question, ...patch } : question,
      ),
    );
  };

  const createQuiz = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      await apiFetch('/quiz/managed', {
        method: 'POST',
        body: JSON.stringify({
          title,
          subject,
          description,
          instructions,
          durationMinutes: Number(durationMinutes),
          startAt,
          endAt,
          targetBatches: targetBatches
            .split(',')
            .map((v) => Number(v.trim()))
            .filter(Number.isFinite),
          targetBranchIds,
          targetYears: targetYears
            .split(',')
            .map((v) => Number(v.trim()))
            .filter(Number.isFinite),
          targetSemesters: targetSemesters
            .split(',')
            .map((v) => Number(v.trim()))
            .filter(Number.isFinite),
          passingMarks: Number(passingMarks),
          maxAttempts: Number(maxAttempts),
          releaseResultsImmediately: releaseImmediately,
          questions,
        }),
      });
      setSuccess('Quiz draft created.');
      setQuestions([]);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create quiz');
    }
  };

  const publishQuiz = async (quizId: string) => {
    setError(null);
    try {
      await apiFetch(`/quiz/managed/${quizId}/publish`, { method: 'POST' });
      setSuccess('Quiz published.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to publish quiz');
    }
  };

  const closeQuiz = async (quizId: string) => {
    setError(null);
    try {
      await apiFetch(`/quiz/managed/${quizId}/close`, { method: 'POST' });
      setSuccess('Quiz closed.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to close quiz');
    }
  };

  const openMonitor = async (quiz: Quiz) => {
    setSelectedQuiz(quiz);
    setError(null);
    try {
      const data = await apiFetch<MonitorData>(`/quiz/managed/${quiz.id}/monitor`);
      setMonitor(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load quiz results');
    }
  };

  const openAttempt = async (quiz: Quiz, attemptId: string) => {
    setError(null);
    try {
      const detail = await apiFetch<{
        attemptId: string;
        status: string;
        review: Array<{
          questionId: string;
          questionText: string;
          questionType: string;
          answer: unknown;
          maxMarks: number;
          marksAwarded: number;
          requiresManualReview: boolean;
        }>;
      }>(`/quiz/managed/${quiz.id}/attempt/${attemptId}`);
      setIndividualReview(detail);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to open student submission');
    }
  };

  const gradeShortAnswer = async (
    attemptId: string,
    questionId: string,
    marks: number,
  ) => {
    setError(null);
    try {
      await apiFetch(
        `/quiz/managed/attempts/${attemptId}/questions/${questionId}/review`,
        {
          method: 'PATCH',
          body: JSON.stringify({ marksAwarded: marks }),
        },
      );
      setSuccess('Short-answer marks saved.');
      if (selectedQuiz) await openMonitor(selectedQuiz);
      setIndividualReview(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to grade answer');
    }
  };

  const releaseResults = async (quiz: Quiz) => {
    setError(null);
    try {
      await apiFetch(`/quiz/managed/${quiz.id}/release-results`, { method: 'POST' });
      setSuccess('Quiz results released.');
      await openMonitor(quiz);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to release quiz results');
    }
  };

  const importFile = async (file: File) => {
    setError(null);
    const form = new FormData();
    form.append('file', file);
    const endpoint = file.name.toLowerCase().endsWith('.xlsx')
      ? '/quiz/managed/import/excel'
      : '/quiz/managed/import/csv';
    try {
      const result = await apiFetch<{ questions: Question[] }>(endpoint, {
        method: 'POST',
        body: form,
      });
      setQuestions(result.questions);
      setSuccess(`Imported ${result.questions.length} questions.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Question import failed');
    }
  };

  const exportResults = (quiz: Quiz, format: 'xlsx' | 'csv') => {
    const apiOrigin = (
      process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api/v1'
    ).replace(/\/api\/v1$/, '');
    window.open(
      `${apiOrigin}/api/v1/quiz/managed/${quiz.id}/export?format=${format}`,
      '_blank',
      'noopener,noreferrer',
    );
  };

  return (
    <ProtectedRoute allowedRoles={['faculty', 'admin']}>
      <div className="space-y-6">
        <PageHeader
          badge="FACULTY QUIZ MANAGEMENT"
          title="Quiz Management"
          subtitle="Create scheduled quizzes, target eligible students and review participation."
          icon={<BookOpenCheck className="h-6 w-6 text-white" />}
        />
        {error && <ErrorBanner message={error} onRetry={() => void load()} />}
        {success && <SuccessBanner message={success} />}

        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : (
          <>
            <SectionCard>
              <h2 className="text-lg font-bold text-ink">Create Quiz</h2>
              <form onSubmit={createQuiz} className="mt-4 grid gap-3 md:grid-cols-2">
                <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Quiz title" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
                <input required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject / course" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
                <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
                <textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Instructions" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
                <input required type="number" min="1" value={durationMinutes} onChange={(e) => setDurationMinutes(e.target.value)} placeholder="Duration (minutes)" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
                <input required type="datetime-local" value={startAt} onChange={(e) => setStartAt(e.target.value)} className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
                <input required type="datetime-local" value={endAt} onChange={(e) => setEndAt(e.target.value)} className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
                <input value={targetBatches} onChange={(e) => setTargetBatches(e.target.value)} placeholder="Target batches (comma separated)" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
                <input value={targetYears} onChange={(e) => setTargetYears(e.target.value)} placeholder="Target years (comma separated)" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
                <input value={targetSemesters} onChange={(e) => setTargetSemesters(e.target.value)} placeholder="Target semesters (comma separated)" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
                <div className="rounded-xl border border-border bg-subtle px-3 py-2">
                  <p className="text-xs font-semibold text-muted">Target branches</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {departments.map((department) => (
                      <label key={department.id} className="inline-flex items-center gap-1 text-xs">
                        <input type="checkbox" checked={targetBranchIds.includes(department.id)} onChange={(e) => setTargetBranchIds((current) => e.target.checked ? [...current, department.id] : current.filter((id) => id !== department.id))} />
                        {department.code}
                      </label>
                    ))}
                  </div>
                </div>
                <input required type="number" min="0" value={passingMarks} onChange={(e) => setPassingMarks(e.target.value)} placeholder="Passing marks" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
                <input required type="number" min="1" value={maxAttempts} onChange={(e) => setMaxAttempts(e.target.value)} placeholder="Attempts allowed" className="rounded-xl border border-border bg-subtle px-3 py-2 text-sm" />
                <label className="flex items-center gap-2 text-xs text-muted">
                  <input type="checkbox" checked={releaseImmediately} onChange={(e) => setReleaseImmediately(e.target.checked)} />
                  Release results immediately
                </label>

                <div className="md:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-ink">Questions</h3>
                    <div className="flex gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-ink">
                        <Upload className="h-3.5 w-3.5" />
                        Import CSV / XLSX
                        <input type="file" accept=".csv,.xlsx" className="hidden" onChange={(e) => e.target.files?.[0] && void importFile(e.target.files[0])} />
                      </label>
                      <button type="button" onClick={addQuestion} className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white">
                        <Plus className="h-3.5 w-3.5" />
                        Add Question
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 space-y-3">
                    {questions.map((question, index) => (
                      <div key={index} className="rounded-xl border border-border bg-subtle p-3">
                        <div className="grid gap-2 md:grid-cols-3">
                          <select value={question.questionType} onChange={(e) => updateQuestion(index, { questionType: e.target.value as Question['questionType'] })} className="rounded-lg border border-border bg-card px-2 py-1.5 text-xs">
                            <option value="mcq">MCQ</option>
                            <option value="multiple_select">Multiple Select</option>
                            <option value="true_false">True / False</option>
                            <option value="short_answer">Short Answer</option>
                          </select>
                          <input type="number" min="0" value={question.marks} onChange={(e) => updateQuestion(index, { marks: Number(e.target.value) })} placeholder="Marks" className="rounded-lg border border-border bg-card px-2 py-1.5 text-xs" />
                          <button type="button" onClick={() => setQuestions((current) => current.filter((_, i) => i !== index))} className="rounded-lg border border-status-rejected/30 px-2 py-1.5 text-xs text-status-rejected">Remove</button>
                        </div>
                        <textarea value={question.questionText} onChange={(e) => updateQuestion(index, { questionText: e.target.value })} placeholder="Question text" className="mt-2 w-full rounded-lg border border-border bg-card px-2 py-1.5 text-xs" />
                        {question.questionType !== 'short_answer' && (
                          <>
                            <input value={question.options.join('|')} onChange={(e) => updateQuestion(index, { options: e.target.value.split('|').map((v) => v.trim()) })} placeholder="Options separated by |" className="mt-2 w-full rounded-lg border border-border bg-card px-2 py-1.5 text-xs" />
                            <input value={question.correctAnswers.join('|')} onChange={(e) => updateQuestion(index, { correctAnswers: e.target.value.split('|').map((v) => v.trim()) })} placeholder="Correct answer(s) separated by |" className="mt-2 w-full rounded-lg border border-border bg-card px-2 py-1.5 text-xs" />
                          </>
                        )}
                        {question.questionType === 'short_answer' && (
                          <textarea value={question.evaluationCriteria} onChange={(e) => updateQuestion(index, { evaluationCriteria: e.target.value })} placeholder="Short-answer evaluation criteria" className="mt-2 w-full rounded-lg border border-border bg-card px-2 py-1.5 text-xs" />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
                <button type="submit" className="rounded-xl bg-primary px-5 py-2 text-xs font-semibold text-white md:col-span-2">Save as Draft</button>
              </form>
            </SectionCard>

            <SectionCard>
              <h2 className="text-lg font-bold text-ink">Published & Draft Quizzes</h2>
              <div className="mt-4 space-y-3">
                {quizzes.map((quiz) => (
                  <div key={quiz.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-subtle px-4 py-3">
                    <div>
                      <p className="text-sm font-bold text-ink">{quiz.title}</p>
                      <p className="mt-1 text-xs text-muted">{quiz.subject} · {new Date(quiz.startAt).toLocaleString()} — {new Date(quiz.endAt).toLocaleString()}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <StatusBadge tone={quiz.status === 'published' ? 'approved' : 'neutral'}>{quiz.status.toUpperCase()}</StatusBadge>
                      {quiz.status === 'draft' && <button type="button" onClick={() => void publishQuiz(quiz.id)} className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white">Publish</button>}
                      {quiz.status === 'published' && <button type="button" onClick={() => void closeQuiz(quiz.id)} className="rounded-lg border border-status-rejected/30 px-3 py-1.5 text-xs font-semibold text-status-rejected">Close</button>}
                      <button type="button" onClick={() => void openMonitor(quiz)} className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-ink">Results</button>
                    </div>
                  </div>
                ))}
              </div>
            </SectionCard>

            {selectedQuiz && monitor && (
              <SectionCard>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-ink">{selectedQuiz.title} — Results</h2>
                    <p className="text-xs text-muted">Assigned {monitor.assignedCount} · Attempted {monitor.attemptedCount} · Not attempted {monitor.notAttemptedCount}</p>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => exportResults(selectedQuiz, 'xlsx')} className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold"><Download className="h-3.5 w-3.5" />Excel</button>
                    <button type="button" onClick={() => exportResults(selectedQuiz, 'csv')} className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold"><Download className="h-3.5 w-3.5" />CSV</button>
                    {!selectedQuiz.resultsReleased && <button type="button" onClick={() => void releaseResults(selectedQuiz)} className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white">Release Results</button>}
                  </div>
                </div>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>                    <tr className="border-b border-border text-xs text-muted"><th className="py-2">Student</th><th>USN</th><th>Marks</th><th>Percentage</th><th>Status</th><th>Submission</th><th>Review</th></tr></thead>
                    <tbody>                    {monitor.students.map((student) => (
                      <tr key={student.attemptId} className="border-b border-border">
                        <td className="py-2 pr-3">{student.studentName}</td>
                        <td className="pr-3 font-mono text-xs">{student.usn}</td>
                        <td className="pr-3">{student.marksObtained ?? 'Pending'} / {student.totalMarks}</td>
                        <td className="pr-3">{student.percentage ?? '—'}%</td>
                        <td className="pr-3">{student.passFail}</td>
                        <td>{student.submittedAt ? new Date(student.submittedAt).toLocaleString() : 'Not submitted'}</td>
                        <td>
                          {selectedQuiz && (
                            <button
                              type="button"
                              onClick={() => void openAttempt(selectedQuiz, student.attemptId)}
                              className="rounded-lg border border-border px-2 py-1 text-xs font-semibold"
                            >
                              Open
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              </SectionCard>
            )}
            {individualReview && (
              <SectionCard>
                <h2 className="text-lg font-bold text-ink">Individual Submission Review</h2>
                <p className="mt-1 text-xs text-muted">Submission status: {individualReview.status}</p>
                <div className="mt-4 space-y-3">
                  {individualReview.review.map((item) => (
                    <div key={item.questionId} className="rounded-xl border border-border bg-subtle p-4">
                      <p className="text-sm font-semibold text-ink">{item.questionText}</p>
                      <p className="mt-2 text-xs text-muted">
                        Student answer: {typeof item.answer === 'string'
                          ? item.answer
                          : JSON.stringify(item.answer)}
                      </p>
                      {item.requiresManualReview && (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <input
                            id={`marks-${item.questionId}`}
                            type="number"
                            min="0"
                            max={item.maxMarks}
                            defaultValue={item.marksAwarded}
                            className="w-28 rounded-lg border border-border bg-card px-2 py-1.5 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const input = document.getElementById(`marks-${item.questionId}`) as HTMLInputElement | null;
                              void gradeShortAnswer(
                                individualReview.attemptId,
                                item.questionId,
                                Number(input?.value ?? 0),
                              );
                            }}
                            className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            Save Marks
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </SectionCard>
            )}
          </>
        )}
      </div>
    </ProtectedRoute>
  );
}

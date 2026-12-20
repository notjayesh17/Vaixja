import { execute, queryAll, queryOne } from '../db';
import { nowIso, toLocalDateKey } from '../../core/dates';
import {
  analyzeMockAttempt,
  computeMockTrendInsights,
  type MockQuestionInput,
  type MockSectionInput,
} from '../../domain/mockAnalysisEngine';
import { awardXp } from './progressRepo';
import { XP_AWARDS } from '../../domain/gamificationEngine';
import type {
  MockAttemptRecord,
  MockQuestionRecord,
  MockSectionRecord,
} from '../../domain/models';

export function listMockAttempts(examId?: number | null): MockAttemptRecord[] {
  if (examId != null) {
    return queryAll<MockAttemptRecord>(
      'SELECT * FROM mock_attempts WHERE exam_id = ? ORDER BY attempt_date DESC, id DESC;',
      [examId]
    );
  }
  return queryAll<MockAttemptRecord>(
    'SELECT * FROM mock_attempts ORDER BY attempt_date DESC, id DESC;'
  );
}

export function getMockAttemptDetail(id: number): {
  attempt: MockAttemptRecord;
  sections: MockSectionRecord[];
  questions: MockQuestionRecord[];
} | null {
  const attempt = queryOne<MockAttemptRecord>('SELECT * FROM mock_attempts WHERE id = ?;', [id]);
  if (!attempt) return null;
  const sections = queryAll<MockSectionRecord>(
    'SELECT * FROM mock_sections WHERE attempt_id = ? ORDER BY id ASC;',
    [id]
  );
  const questions = queryAll<MockQuestionRecord>(
    'SELECT * FROM mock_question_results WHERE attempt_id = ? ORDER BY question_number ASC;',
    [id]
  );
  return { attempt, sections, questions };
}

export function saveMockAttempt(input: {
  exam_id: number | null;
  title: string;
  attempt_date?: string;
  entry_mode: 'quick' | 'detailed';
  marks_correct: number;
  marks_negative: number;
  duration_minutes: number;
  remarks?: string;
  sections: MockSectionInput[];
  questions?: MockQuestionInput[];
}): MockAttemptRecord {
  const title = input.title.trim();
  if (!title) throw new Error('Mock attempt title is required.');
  const attemptDate = input.attempt_date ?? toLocalDateKey();
  const analysis = analyzeMockAttempt({
    scheme: {
      marksCorrect: input.marks_correct,
      marksNegative: input.marks_negative,
    },
    sections: input.sections,
    questions: input.questions ?? [],
  });

  const now = nowIso();
  const res = execute(
    `INSERT INTO mock_attempts (
      exam_id, test_id, title, attempt_date, entry_mode, marks_correct, marks_negative,
      net_score, max_marks, percentage, accuracy_percent, recoverable_marks,
      duration_minutes, remarks, created_at
    ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      input.exam_id,
      title,
      attemptDate,
      input.entry_mode,
      input.marks_correct,
      input.marks_negative,
      analysis.netScore,
      analysis.maxMarks,
      analysis.percentage,
      analysis.accuracyPercent,
      analysis.recoverableMarks,
      Math.max(1, Math.round(input.duration_minutes || 60)),
      (input.remarks ?? '').trim(),
      now,
    ]
  );
  const attemptId = res.lastId;

  for (const s of input.sections) {
    execute(
      `INSERT INTO mock_sections (attempt_id, section_name, attempted, correct, wrong, unattempted, time_minutes)
       VALUES (?, ?, ?, ?, ?, ?, ?);`,
      [attemptId, s.section_name, s.attempted, s.correct, s.wrong, s.unattempted, s.time_minutes]
    );
  }
  for (const q of input.questions ?? []) {
    execute(
      `INSERT INTO mock_question_results (attempt_id, question_number, section_name, subject_id, chapter_id, topic_id, result, time_seconds, error_type)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        attemptId,
        q.question_number,
        q.section_name,
        q.subject_id,
        q.chapter_id,
        q.topic_id,
        q.result,
        q.time_seconds,
        q.error_type,
      ]
    );
  }

  // Award XP once per attempt under anti-farming dedup key
  awardXp({
    eventType: 'mock_attempt',
    dedupKey: `mock_attempt_${attemptId}`,
    amount: XP_AWARDS.testLogged,
    description: `Mock analyzed: ${title}`,
    dateKey: attemptDate,
  });

  return queryOne<MockAttemptRecord>('SELECT * FROM mock_attempts WHERE id = ?;', [attemptId])!;
}

export function deleteMockAttempt(id: number): void {
  execute('DELETE FROM mock_attempts WHERE id = ?;', [id]);
}

export function getMockTrends(examId?: number | null) {
  const attempts = listMockAttempts(examId).reverse();
  return {
    attempts,
    trend: computeMockTrendInsights(attempts.map((a) => a.percentage)),
    avgRecoverable:
      attempts.length > 0
        ? Number(
            (attempts.reduce((acc, a) => acc + a.recoverable_marks, 0) / attempts.length).toFixed(1)
          )
        : 0,
  };
}

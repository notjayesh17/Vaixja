import { execute, queryAll, queryOne } from '../db';
import { nowIso, toLocalDateKey } from '../../core/dates';
import type { Exam } from '../../domain/models';

export function listExams(): Exam[] {
  return queryAll<Exam>('SELECT * FROM exams ORDER BY exam_date ASC, exam_time ASC, id ASC;');
}

export function listUpcomingExams(todayKey: string = toLocalDateKey()): Exam[] {
  return queryAll<Exam>(
    'SELECT * FROM exams WHERE exam_date >= ? ORDER BY exam_date ASC, exam_time ASC;',
    [todayKey]
  );
}

export function createExam(input: {
  subject_id?: number | null;
  title: string;
  exam_date: string;
  exam_time?: string | null;
  venue?: string;
  syllabus?: string;
  weightage?: number | null;
  reminder_days_before?: number;
  reminder_enabled?: boolean;
}): Exam {
  const cleanTitle = input.title.trim();
  if (!cleanTitle) throw new Error('Exam title is required.');
  if (!input.exam_date) throw new Error('Exam date is required.');
  const now = nowIso();
  const res = execute(
    `INSERT INTO exams (
      subject_id, title, exam_date, exam_time, venue, syllabus,
      weightage, reminder_days_before, reminder_enabled, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      input.subject_id ?? null,
      cleanTitle,
      input.exam_date,
      input.exam_time || null,
      input.venue?.trim() ?? '',
      input.syllabus?.trim() ?? '',
      input.weightage != null && Number.isFinite(input.weightage) ? input.weightage : null,
      Math.max(0, Math.floor(input.reminder_days_before ?? 3)),
      input.reminder_enabled !== false ? 1 : 0,
      now,
      now,
    ]
  );
  return queryOne<Exam>('SELECT * FROM exams WHERE id = ?;', [res.lastId])!;
}

export function updateExam(
  id: number,
  input: {
    subject_id?: number | null;
    title: string;
    exam_date: string;
    exam_time?: string | null;
    venue?: string;
    syllabus?: string;
    weightage?: number | null;
    reminder_days_before?: number;
    reminder_enabled?: boolean;
  }
): void {
  const cleanTitle = input.title.trim();
  if (!cleanTitle) throw new Error('Exam title is required.');
  if (!input.exam_date) throw new Error('Exam date is required.');
  execute(
    `UPDATE exams SET
      subject_id = ?, title = ?, exam_date = ?, exam_time = ?, venue = ?,
      syllabus = ?, weightage = ?, reminder_days_before = ?, reminder_enabled = ?,
      updated_at = ?
     WHERE id = ?;`,
    [
      input.subject_id ?? null,
      cleanTitle,
      input.exam_date,
      input.exam_time || null,
      input.venue?.trim() ?? '',
      input.syllabus?.trim() ?? '',
      input.weightage != null && Number.isFinite(input.weightage) ? input.weightage : null,
      Math.max(0, Math.floor(input.reminder_days_before ?? 3)),
      input.reminder_enabled !== false ? 1 : 0,
      nowIso(),
      id,
    ]
  );
}

export function deleteExam(id: number): void {
  execute('DELETE FROM exams WHERE id = ?;', [id]);
}

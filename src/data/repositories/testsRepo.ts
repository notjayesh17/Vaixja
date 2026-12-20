import { execute, queryAll, queryOne } from '../db';
import { nowIso } from '../../core/dates';
import type { TestRecord, TestType } from '../../domain/models';

export function listTests(subjectId?: number): TestRecord[] {
  if (subjectId != null) {
    return queryAll<TestRecord>(
      'SELECT * FROM tests WHERE subject_id = ? ORDER BY test_date DESC, id DESC;',
      [subjectId]
    );
  }
  return queryAll<TestRecord>('SELECT * FROM tests ORDER BY test_date DESC, id DESC;');
}

export function createTest(input: {
  subject_id: number;
  title: string;
  test_date: string;
  marks_obtained: number;
  total_marks: number;
  duration_minutes?: number | null;
  test_type?: TestType;
  remarks?: string;
}): TestRecord {
  const cleanTitle = input.title.trim();
  if (!cleanTitle) throw new Error('Test title is required.');
  if (input.total_marks <= 0) throw new Error('Total marks must be greater than zero.');
  if (input.marks_obtained < 0) throw new Error('Marks obtained cannot be negative.');
  const now = nowIso();
  const res = execute(
    `INSERT INTO tests (
      subject_id, title, test_date, marks_obtained, total_marks,
      duration_minutes, test_type, remarks, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      input.subject_id,
      cleanTitle,
      input.test_date,
      input.marks_obtained,
      input.total_marks,
      input.duration_minutes != null ? Math.max(1, Math.floor(input.duration_minutes)) : null,
      input.test_type ?? 'unit_test',
      input.remarks?.trim() ?? '',
      now,
      now,
    ]
  );
  return queryOne<TestRecord>('SELECT * FROM tests WHERE id = ?;', [res.lastId])!;
}

export function updateTest(
  id: number,
  input: {
    subject_id: number;
    title: string;
    test_date: string;
    marks_obtained: number;
    total_marks: number;
    duration_minutes?: number | null;
    test_type: TestType;
    remarks: string;
  }
): void {
  const cleanTitle = input.title.trim();
  if (!cleanTitle) throw new Error('Test title is required.');
  if (input.total_marks <= 0) throw new Error('Total marks must be greater than zero.');
  if (input.marks_obtained < 0) throw new Error('Marks obtained cannot be negative.');
  execute(
    `UPDATE tests SET
      subject_id = ?, title = ?, test_date = ?, marks_obtained = ?, total_marks = ?,
      duration_minutes = ?, test_type = ?, remarks = ?, updated_at = ?
     WHERE id = ?;`,
    [
      input.subject_id,
      cleanTitle,
      input.test_date,
      input.marks_obtained,
      input.total_marks,
      input.duration_minutes != null ? Math.max(1, Math.floor(input.duration_minutes)) : null,
      input.test_type,
      input.remarks.trim(),
      nowIso(),
      id,
    ]
  );
}

export function deleteTest(id: number): void {
  execute('DELETE FROM tests WHERE id = ?;', [id]);
}

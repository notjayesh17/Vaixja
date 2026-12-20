import { execute, queryAll, queryOne } from '../db';
import { nowIso } from '../../core/dates';
import { deleteLocalBlob } from '../../core/storage';
import type { Mistake, MistakeCategory } from '../../domain/models';

export function listMistakes(): Mistake[] {
  return queryAll<Mistake>('SELECT * FROM mistakes ORDER BY is_mastered ASC, created_at DESC, id DESC;');
}

export function createMistake(input: {
  subject_id?: number | null;
  chapter_id?: number | null;
  test_id?: number | null;
  question: string;
  wrong_answer?: string;
  correct_answer?: string;
  reason?: string;
  category?: MistakeCategory;
  image_blob_key?: string | null;
}): Mistake {
  const cleanQ = input.question.trim();
  if (!cleanQ) throw new Error('Question is required.');
  const now = nowIso();
  const res = execute(
    `INSERT INTO mistakes (
      subject_id, chapter_id, test_id, question, wrong_answer, correct_answer,
      reason, category, image_blob_key, is_mastered, mastered_at, review_count,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, 0, ?, ?);`,
    [
      input.subject_id ?? null,
      input.chapter_id ?? null,
      input.test_id ?? null,
      cleanQ,
      input.wrong_answer?.trim() ?? '',
      input.correct_answer?.trim() ?? '',
      input.reason?.trim() ?? '',
      input.category ?? 'concept_gap',
      input.image_blob_key ?? null,
      now,
      now,
    ]
  );
  return queryOne<Mistake>('SELECT * FROM mistakes WHERE id = ?;', [res.lastId])!;
}

export function updateMistake(
  id: number,
  input: {
    subject_id?: number | null;
    chapter_id?: number | null;
    test_id?: number | null;
    question: string;
    wrong_answer: string;
    correct_answer: string;
    reason: string;
    category: MistakeCategory;
    image_blob_key?: string | null;
  }
): void {
  const cleanQ = input.question.trim();
  if (!cleanQ) throw new Error('Question is required.');
  const existing = queryOne<Mistake>('SELECT * FROM mistakes WHERE id = ?;', [id]);
  if (!existing) throw new Error('Mistake not found.');
  execute(
    `UPDATE mistakes SET
      subject_id = ?, chapter_id = ?, test_id = ?, question = ?,
      wrong_answer = ?, correct_answer = ?, reason = ?, category = ?,
      image_blob_key = ?, updated_at = ?
     WHERE id = ?;`,
    [
      input.subject_id ?? null,
      input.chapter_id ?? null,
      input.test_id ?? null,
      cleanQ,
      input.wrong_answer.trim(),
      input.correct_answer.trim(),
      input.reason.trim(),
      input.category,
      input.image_blob_key !== undefined ? input.image_blob_key : existing.image_blob_key,
      nowIso(),
      id,
    ]
  );
}

export function toggleMistakeMastered(id: number, mastered: boolean): void {
  const now = nowIso();
  execute(
    `UPDATE mistakes SET
      is_mastered = ?,
      mastered_at = ?,
      review_count = review_count + 1,
      updated_at = ?
     WHERE id = ?;`,
    [mastered ? 1 : 0, mastered ? now : null, now, id]
  );
}

export function incrementMistakeReview(id: number): void {
  execute('UPDATE mistakes SET review_count = review_count + 1, updated_at = ? WHERE id = ?;', [
    nowIso(),
    id,
  ]);
}

export async function deleteMistake(id: number): Promise<void> {
  const existing = queryOne<Mistake>('SELECT * FROM mistakes WHERE id = ?;', [id]);
  execute('DELETE FROM mistakes WHERE id = ?;', [id]);
  if (existing?.image_blob_key) {
    try {
      await deleteLocalBlob(existing.image_blob_key);
    } catch {
      // Ignore missing blob cleanup failure
    }
  }
}

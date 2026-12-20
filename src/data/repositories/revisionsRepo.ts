import { execute, queryAll, queryOne, runTransaction } from '../db';
import { addDays, nowIso, toLocalDateKey } from '../../core/dates';
import { computeNextRevision, generateRevisionSchedule } from '../../domain/spacedRepetition';
import { getSettings } from './settingsRepo';
import type { Revision } from '../../domain/models';

export function listRevisions(): Revision[] {
  return queryAll<Revision>(
    'SELECT * FROM revisions ORDER BY is_completed ASC, scheduled_date ASC, interval_index ASC;'
  );
}

export function listDueRevisions(todayKey: string = toLocalDateKey()): Revision[] {
  return queryAll<Revision>(
    'SELECT * FROM revisions WHERE is_completed = 0 AND scheduled_date <= ? ORDER BY scheduled_date ASC;',
    [todayKey]
  );
}

export function scheduleRevisionsForStudy(input: {
  subject_id: number;
  chapter_id: number;
  topic_id?: number | null;
  studied_date?: string;
  notes?: string;
}): Revision[] {
  const settings = getSettings();
  const baseDate = input.studied_date || toLocalDateKey();
  const slots = generateRevisionSchedule(baseDate, settings.revision_intervals);
  const now = nowIso();
  const created: Revision[] = [];

  runTransaction(() => {
    execute('UPDATE chapters SET last_studied_at = ?, updated_at = ? WHERE id = ?;', [
      now,
      now,
      input.chapter_id,
    ]);
    if (input.topic_id != null) {
      execute('UPDATE topics SET last_studied_at = ?, updated_at = ? WHERE id = ?;', [
        now,
        now,
        input.topic_id,
      ]);
    }
    for (const slot of slots) {
      const res = execute(
        `INSERT INTO revisions (
          subject_id, chapter_id, topic_id, scheduled_date, interval_day,
          interval_index, is_completed, completed_at, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 0, NULL, ?, ?, ?);`,
        [
          input.subject_id,
          input.chapter_id,
          input.topic_id ?? null,
          slot.scheduledDate,
          slot.intervalDay,
          slot.intervalIndex,
          input.notes?.trim() ?? '',
          now,
          now,
        ]
      );
      const row = queryOne<Revision>('SELECT * FROM revisions WHERE id = ?;', [res.lastId]);
      if (row) created.push(row);
    }
  });
  return created;
}

export function completeRevision(id: number, rescheduleNextIfMissing = false): Revision | null {
  const rev = queryOne<Revision>('SELECT * FROM revisions WHERE id = ?;', [id]);
  if (!rev) return null;
  const now = nowIso();
  const today = toLocalDateKey();
  let createdNext: Revision | null = null;

  runTransaction(() => {
    execute(
      'UPDATE revisions SET is_completed = 1, completed_at = ?, updated_at = ? WHERE id = ?;',
      [now, now, id]
    );
    if (rescheduleNextIfMissing) {
      const settings = getSettings();
      const next = computeNextRevision(today, rev.interval_index, settings.revision_intervals);
      if (next) {
        const res = execute(
          `INSERT INTO revisions (
            subject_id, chapter_id, topic_id, scheduled_date, interval_day,
            interval_index, is_completed, completed_at, notes, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 0, NULL, ?, ?, ?);`,
          [
            rev.subject_id,
            rev.chapter_id,
            rev.topic_id,
            next.scheduledDate,
            next.intervalDay,
            next.intervalIndex,
            rev.notes,
            now,
            now,
          ]
        );
        createdNext = queryOne<Revision>('SELECT * FROM revisions WHERE id = ?;', [res.lastId]);
      }
    }
  });
  return createdNext;
}

export function rescheduleRevision(id: number, newDate: string): void {
  execute('UPDATE revisions SET scheduled_date = ?, updated_at = ? WHERE id = ?;', [
    newDate,
    nowIso(),
    id,
  ]);
}

export function markRevisionHard(id: number): Revision | null {
  const rev = queryOne<Revision>('SELECT * FROM revisions WHERE id = ?;', [id]);
  if (!rev) return null;
  const nextDays = Math.max(1, Math.floor(rev.interval_day / 2));
  const nextDate = addDays(toLocalDateKey(), nextDays);
  const now = nowIso();
  execute(
    'UPDATE revisions SET scheduled_date = ?, interval_day = ?, updated_at = ? WHERE id = ?;',
    [nextDate, nextDays, now, id]
  );
  return queryOne<Revision>('SELECT * FROM revisions WHERE id = ?;', [id]);
}

export function deleteRevision(id: number): void {
  execute('DELETE FROM revisions WHERE id = ?;', [id]);
}

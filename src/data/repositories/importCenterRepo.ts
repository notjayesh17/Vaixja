import { execute, queryAll, queryOne } from '../db';
import { nowIso, toLocalDateKey } from '../../core/dates';
import type { AnkiFlashcardRow, IcsEventItem, TestScoreCsvRow } from '../../domain/importCenterParsers';
import { createFlashcard, createFlashcardDeck, listFlashcardDecks } from './flashcardsRepo';
import { createSubject, listSubjects } from './subjectsRepo';
import { createTest } from './testsRepo';
import { createExam } from './examsRepo';

export function importAnkiCardsTransaction(input: {
  cards: AnkiFlashcardRow[];
  defaultDeckName: string;
  conflictMode: 'skip' | 'new';
  sourceName: string;
}): { created: number; skipped: number; historyId: number } {
  const decks = new Map(listFlashcardDecks().map((d) => [d.name.toLowerCase(), d.id]));
  let created = 0;
  let skipped = 0;
  const createdIds: Array<{ entity: string; id: number }> = [];

  execute('BEGIN TRANSACTION;');
  try {
    for (const c of input.cards) {
      const targetDeckName = (c.deckName || input.defaultDeckName || 'Imported Deck').trim();
      let deckId = decks.get(targetDeckName.toLowerCase());
      if (!deckId) {
        const deck = createFlashcardDeck({ name: targetDeckName, color: '#7C5CFF' });
        deckId = deck.id;
        decks.set(targetDeckName.toLowerCase(), deckId);
        createdIds.push({ entity: 'flashcard_deck', id: deckId });
      }

      if (input.conflictMode === 'skip') {
        const dup = queryOne<{ id: number }>(
          'SELECT id FROM flashcards WHERE deck_id = ? AND LOWER(front) = LOWER(?);',
          [deckId, c.front.trim()]
        );
        if (dup) {
          skipped += 1;
          continue;
        }
      }
      const card = createFlashcard({ deck_id: deckId, front: c.front, back: c.back });
      createdIds.push({ entity: 'flashcard', id: card.id });
      created += 1;
    }

    const res = execute(
      `INSERT INTO import_history (target, source_format, source_name, summary_json, created_ids_json, is_undone, undone_at, created_at)
       VALUES ('flashcards', 'anki_csv', ?, ?, ?, 0, NULL, ?);`,
      [
        input.sourceName,
        JSON.stringify({ created, skipped }),
        JSON.stringify(createdIds),
        nowIso(),
      ]
    );
    for (const item of createdIds) {
      execute(
        'INSERT INTO import_items (history_id, entity_type, entity_id) VALUES (?, ?, ?);',
        [res.lastId, item.entity, item.id]
      );
    }
    execute('COMMIT;');
    return { created, skipped, historyId: res.lastId };
  } catch (err) {
    execute('ROLLBACK;');
    throw err;
  }
}

export function importIcsEventsTransaction(input: {
  events: IcsEventItem[];
  mapAs: 'exam' | 'note';
  conflictMode: 'skip' | 'new';
  sourceName: string;
}): { created: number; skipped: number; historyId: number } {
  let created = 0;
  let skipped = 0;
  const createdIds: Array<{ entity: string; id: number }> = [];

  execute('BEGIN TRANSACTION;');
  try {
    for (const ev of input.events) {
      if (input.mapAs === 'exam') {
        if (input.conflictMode === 'skip') {
          const dup = queryOne<{ id: number }>(
            'SELECT id FROM exams WHERE LOWER(title) = LOWER(?) AND exam_date = ?;',
            [ev.title, ev.startDate]
          );
          if (dup) {
            skipped += 1;
            continue;
          }
        }
        const createdExam = createExam({
          title: ev.title,
          exam_date: ev.startDate,
          syllabus: ev.description,
          reminder_days_before: 3,
          reminder_enabled: true,
        });
        createdIds.push({ entity: 'exam', id: createdExam.id });
        created += 1;
      } else {
        const now = nowIso();
        const res = execute(
          'INSERT INTO notes (subject_id, chapter_id, title, body, tags, is_pinned, created_at, updated_at) VALUES (NULL, NULL, ?, ?, ?, 0, ?, ?);',
          [ev.title, `${ev.startDate}\n${ev.description}`.trim(), 'calendar', now, now]
        );
        createdIds.push({ entity: 'note', id: res.lastId });
        created += 1;
      }
    }

    const res = execute(
      `INSERT INTO import_history (target, source_format, source_name, summary_json, created_ids_json, is_undone, undone_at, created_at)
       VALUES ('exam_syllabus', 'ics', ?, ?, ?, 0, NULL, ?);`,
      [
        input.sourceName,
        JSON.stringify({ created, skipped }),
        JSON.stringify(createdIds),
        nowIso(),
      ]
    );
    for (const item of createdIds) {
      execute('INSERT INTO import_items (history_id, entity_type, entity_id) VALUES (?, ?, ?);', [
        res.lastId,
        item.entity,
        item.id,
      ]);
    }
    execute('COMMIT;');
    return { created, skipped, historyId: res.lastId };
  } catch (err) {
    execute('ROLLBACK;');
    throw err;
  }
}

export function importTestScoresTransaction(input: {
  rows: TestScoreCsvRow[];
  sourceName: string;
}): { created: number; historyId: number } {
  const subjects = new Map(listSubjects().map((s) => [s.name.toLowerCase(), s.id]));
  const createdIds: Array<{ entity: string; id: number }> = [];
  let created = 0;

  execute('BEGIN TRANSACTION;');
  try {
    for (const row of input.rows) {
      const sName = row.subject.trim() || 'General';
      let subjId = subjects.get(sName.toLowerCase());
      if (!subjId) {
        const createdSubj = createSubject({ name: sName, color: '#7C5CFF', icon: 'book-open', target_hours: 10 });
        subjId = createdSubj.id;
        subjects.set(sName.toLowerCase(), subjId);
        createdIds.push({ entity: 'subject', id: subjId });
      }
      const test = createTest({
        subject_id: subjId,
        title: row.title,
        test_date: row.date || toLocalDateKey(),
        marks_obtained: row.marks,
        total_marks: row.total,
        duration_minutes: 60,
        test_type: 'mock',
        remarks: row.remarks,
      });
      createdIds.push({ entity: 'test', id: test.id });
      created += 1;
    }

    const res = execute(
      `INSERT INTO import_history (target, source_format, source_name, summary_json, created_ids_json, is_undone, undone_at, created_at)
       VALUES ('subjects', 'scores_csv', ?, ?, ?, 0, NULL, ?);`,
      [
        input.sourceName,
        JSON.stringify({ created }),
        JSON.stringify(createdIds),
        nowIso(),
      ]
    );
    for (const item of createdIds) {
      execute('INSERT INTO import_items (history_id, entity_type, entity_id) VALUES (?, ?, ?);', [
        res.lastId,
        item.entity,
        item.id,
      ]);
    }
    execute('COMMIT;');
    return { created, historyId: res.lastId };
  } catch (err) {
    execute('ROLLBACK;');
    throw err;
  }
}

export function listExistingPdfFingerprints(): Set<string> {
  const docs = queryAll<{ file_name: string; file_size: number }>(
    'SELECT file_name, file_size FROM pdf_documents;'
  );
  return new Set(docs.map((d) => `${d.file_name.toLowerCase()}::${d.file_size}`));
}

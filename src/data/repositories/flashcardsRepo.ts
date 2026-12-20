import { execute, queryAll, queryOne } from '../db';
import { nowIso, toLocalDateKey } from '../../core/dates';
import { scheduleFlashcardReview } from '../../domain/flashcardSm2';
import { deleteLocalBlob } from '../../core/storage';
import type { Flashcard, FlashcardDeck, FlashcardRating } from '../../domain/models';

export interface FlashcardDeckWithStats extends FlashcardDeck {
  cardCount: number;
  dueCount: number;
}

export function listFlashcardDecks(): FlashcardDeck[] {
  return queryAll<FlashcardDeck>(
    'SELECT * FROM flashcard_decks ORDER BY updated_at DESC, id DESC;'
  );
}

export function listFlashcardDecksWithStats(
  todayKey: string = toLocalDateKey()
): FlashcardDeckWithStats[] {
  const decks = listFlashcardDecks();
  const cards = queryAll<{ deck_id: number; due_date: string }>(
    'SELECT deck_id, due_date FROM flashcards;'
  );
  return decks.map((deck) => {
    const deckCards = cards.filter((c) => c.deck_id === deck.id);
    return {
      ...deck,
      cardCount: deckCards.length,
      dueCount: deckCards.filter((c) => c.due_date <= todayKey).length,
    };
  });
}

export function createFlashcardDeck(input: {
  name: string;
  description?: string;
  color?: string;
  subject_id?: number | null;
  chapter_id?: number | null;
}): FlashcardDeck {
  const name = input.name.trim();
  if (!name) throw new Error('Deck name is required.');
  const now = nowIso();
  const res = execute(
    `INSERT INTO flashcard_decks (subject_id, chapter_id, name, description, color, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?);`,
    [
      input.subject_id ?? null,
      input.chapter_id ?? null,
      name,
      input.description?.trim() ?? '',
      input.color || '#7C5CFF',
      now,
      now,
    ]
  );
  return queryOne<FlashcardDeck>('SELECT * FROM flashcard_decks WHERE id = ?;', [res.lastId])!;
}

export function updateFlashcardDeck(
  id: number,
  input: {
    name: string;
    description?: string;
    color?: string;
    subject_id?: number | null;
    chapter_id?: number | null;
  }
): void {
  const name = input.name.trim();
  if (!name) throw new Error('Deck name is required.');
  execute(
    `UPDATE flashcard_decks
     SET name = ?, description = ?, color = ?, subject_id = ?, chapter_id = ?, updated_at = ?
     WHERE id = ?;`,
    [
      name,
      input.description?.trim() ?? '',
      input.color || '#7C5CFF',
      input.subject_id ?? null,
      input.chapter_id ?? null,
      nowIso(),
      id,
    ]
  );
}

export async function deleteFlashcardDeck(id: number): Promise<void> {
  const cards = queryAll<Pick<Flashcard, 'image_blob_key'>>(
    'SELECT image_blob_key FROM flashcards WHERE deck_id = ? AND image_blob_key IS NOT NULL;',
    [id]
  );
  for (const c of cards) {
    if (c.image_blob_key) {
      await deleteLocalBlob(c.image_blob_key).catch(() => {});
    }
  }
  execute('DELETE FROM flashcard_decks WHERE id = ?;', [id]);
}

export function listFlashcards(deckId?: number): Flashcard[] {
  if (deckId !== undefined) {
    return queryAll<Flashcard>(
      'SELECT * FROM flashcards WHERE deck_id = ? ORDER BY due_date ASC, id ASC;',
      [deckId]
    );
  }
  return queryAll<Flashcard>('SELECT * FROM flashcards ORDER BY due_date ASC, id ASC;');
}

export function listDueFlashcards(
  deckId?: number,
  todayKey: string = toLocalDateKey()
): Flashcard[] {
  if (deckId !== undefined) {
    return queryAll<Flashcard>(
      'SELECT * FROM flashcards WHERE deck_id = ? AND due_date <= ? ORDER BY due_date ASC, id ASC;',
      [deckId, todayKey]
    );
  }
  return queryAll<Flashcard>(
    'SELECT * FROM flashcards WHERE due_date <= ? ORDER BY due_date ASC, id ASC;',
    [todayKey]
  );
}

export function countDueFlashcardsToday(todayKey: string = toLocalDateKey()): number {
  const row = queryOne<{ count: number }>(
    'SELECT COUNT(*) as count FROM flashcards WHERE due_date <= ?;',
    [todayKey]
  );
  return Number(row?.count ?? 0);
}

export function createFlashcard(input: {
  deck_id: number;
  front: string;
  back: string;
  image_blob_key?: string | null;
  due_date?: string;
}): Flashcard {
  const front = input.front.trim();
  const back = input.back.trim();
  if (!front || !back) throw new Error('Both front and back text are required.');
  const now = nowIso();
  const due = input.due_date ?? toLocalDateKey();
  const res = execute(
    `INSERT INTO flashcards (
      deck_id, front, back, image_blob_key, interval_days, ease_factor,
      repetitions, due_date, last_reviewed_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 0, 2.5, 0, ?, NULL, ?, ?);`,
    [input.deck_id, front, back, input.image_blob_key ?? null, due, now, now]
  );
  execute('UPDATE flashcard_decks SET updated_at = ? WHERE id = ?;', [now, input.deck_id]);
  return queryOne<Flashcard>('SELECT * FROM flashcards WHERE id = ?;', [res.lastId])!;
}

export function updateFlashcard(
  id: number,
  input: { front: string; back: string; image_blob_key?: string | null }
): void {
  const front = input.front.trim();
  const back = input.back.trim();
  if (!front || !back) throw new Error('Both front and back text are required.');
  execute(
    `UPDATE flashcards SET front = ?, back = ?, image_blob_key = ?, updated_at = ? WHERE id = ?;`,
    [front, back, input.image_blob_key ?? null, nowIso(), id]
  );
}

export async function deleteFlashcard(id: number): Promise<void> {
  const row = queryOne<Pick<Flashcard, 'image_blob_key'>>(
    'SELECT image_blob_key FROM flashcards WHERE id = ?;',
    [id]
  );
  if (row?.image_blob_key) {
    await deleteLocalBlob(row.image_blob_key).catch(() => {});
  }
  execute('DELETE FROM flashcards WHERE id = ?;', [id]);
}

export function reviewFlashcard(
  id: number,
  rating: FlashcardRating,
  todayKey: string = toLocalDateKey()
): Flashcard {
  const card = queryOne<Flashcard>('SELECT * FROM flashcards WHERE id = ?;', [id]);
  if (!card) throw new Error('Flashcard not found.');
  const next = scheduleFlashcardReview(
    {
      interval_days: card.interval_days,
      ease_factor: card.ease_factor,
      repetitions: card.repetitions,
    },
    rating,
    todayKey
  );
  const now = nowIso();
  execute(
    `UPDATE flashcards SET
      interval_days = ?, ease_factor = ?, repetitions = ?,
      due_date = ?, last_reviewed_at = ?, updated_at = ?
     WHERE id = ?;`,
    [next.interval_days, next.ease_factor, next.repetitions, next.due_date, now, now, id]
  );
  return queryOne<Flashcard>('SELECT * FROM flashcards WHERE id = ?;', [id])!;
}

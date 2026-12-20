import { execute, queryAll, queryOne } from '../db';
import { nowIso } from '../../core/dates';
import type { Note } from '../../domain/models';

export type NoteSortOption = 'updated_desc' | 'created_desc' | 'title_asc';

function buildOrderSql(sort: NoteSortOption): string {
  switch (sort) {
    case 'created_desc':
      return 'n.is_pinned DESC, n.created_at DESC, n.id DESC';
    case 'title_asc':
      return 'n.is_pinned DESC, n.title COLLATE NOCASE ASC';
    case 'updated_desc':
    default:
      return 'n.is_pinned DESC, n.updated_at DESC, n.id DESC';
  }
}

export function listNotes(options?: {
  search?: string;
  subjectId?: number | null;
  tag?: string;
  sort?: NoteSortOption;
}): Note[] {
  const sort = options?.sort ?? 'updated_desc';
  const orderSql = buildOrderSql(sort);
  const rawSearch = options?.search?.trim() ?? '';
  const clauses: string[] = [];
  const params: Array<string | number> = [];

  if (options?.subjectId != null) {
    clauses.push('n.subject_id = ?');
    params.push(options.subjectId);
  }

  if (options?.tag?.trim()) {
    clauses.push("LOWER(',' || REPLACE(n.tags, ' ', '') || ',') LIKE ?");
    params.push(`%,${options.tag.trim().toLowerCase()},%`);
  }

  if (rawSearch) {
    const tokens = rawSearch
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter(Boolean);
    if (tokens.length > 0) {
      const ftsQuery = tokens.map((t) => `${t}*`).join(' ');
      try {
        const whereSql = clauses.length > 0 ? `AND ${clauses.join(' AND ')}` : '';
        return queryAll<Note>(
          `SELECT n.* FROM notes n
           JOIN notes_fts f ON f.docid = n.id
           WHERE notes_fts MATCH ?
           ${whereSql}
           ORDER BY ${orderSql};`,
          [ftsQuery, ...params]
        );
      } catch {
        // Fallback to SQLite LIKE if query contains unsupported FTS syntax
      }
    }
    clauses.push('(LOWER(n.title) LIKE ? OR LOWER(n.body) LIKE ? OR LOWER(n.tags) LIKE ?)');
    const like = `%${rawSearch.toLowerCase()}%`;
    params.push(like, like, like);
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  return queryAll<Note>(`SELECT n.* FROM notes n ${whereSql} ORDER BY ${orderSql};`, params);
}

export function listAllNoteTags(): string[] {
  const rows = queryAll<{ tags: string }>("SELECT tags FROM notes WHERE tags != '';");
  const set = new Set<string>();
  for (const r of rows) {
    r.tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .forEach((t) => set.add(t));
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function createNote(input: {
  subject_id?: number | null;
  chapter_id?: number | null;
  title: string;
  body?: string;
  tags?: string;
  is_pinned?: boolean;
}): Note {
  const cleanTitle = input.title.trim();
  if (!cleanTitle) throw new Error('Note title is required.');
  const now = nowIso();
  const normalizedTags = (input.tags ?? '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .join(', ');
  const res = execute(
    `INSERT INTO notes (
      subject_id, chapter_id, title, body, tags, is_pinned, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      input.subject_id ?? null,
      input.chapter_id ?? null,
      cleanTitle,
      input.body ?? '',
      normalizedTags,
      input.is_pinned ? 1 : 0,
      now,
      now,
    ]
  );
  return queryOne<Note>('SELECT * FROM notes WHERE id = ?;', [res.lastId])!;
}

export function updateNote(
  id: number,
  input: {
    subject_id?: number | null;
    chapter_id?: number | null;
    title: string;
    body: string;
    tags: string;
    is_pinned?: boolean;
  }
): void {
  const cleanTitle = input.title.trim();
  if (!cleanTitle) throw new Error('Note title is required.');
  const normalizedTags = input.tags
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .join(', ');
  const existing = queryOne<Note>('SELECT * FROM notes WHERE id = ?;', [id]);
  if (!existing) throw new Error('Note not found.');
  execute(
    `UPDATE notes SET
      subject_id = ?, chapter_id = ?, title = ?, body = ?, tags = ?,
      is_pinned = ?, updated_at = ?
     WHERE id = ?;`,
    [
      input.subject_id !== undefined ? input.subject_id : existing.subject_id,
      input.chapter_id !== undefined ? input.chapter_id : existing.chapter_id,
      cleanTitle,
      input.body,
      normalizedTags,
      input.is_pinned !== undefined ? (input.is_pinned ? 1 : 0) : existing.is_pinned,
      nowIso(),
      id,
    ]
  );
}

export function toggleNotePinned(id: number, pinned: boolean): void {
  execute('UPDATE notes SET is_pinned = ?, updated_at = ? WHERE id = ?;', [
    pinned ? 1 : 0,
    nowIso(),
    id,
  ]);
}

export function deleteNote(id: number): void {
  execute('DELETE FROM notes WHERE id = ?;', [id]);
}

import { queryAll } from '../db';
import { getSettings, updateSettings } from './settingsRepo';
import type { RouteKey } from '../../domain/models';

export type SearchResultType =
  | 'subject'
  | 'chapter'
  | 'topic'
  | 'roadmap_task'
  | 'task'
  | 'note'
  | 'flashcard'
  | 'mistake'
  | 'exam'
  | 'mock_attempt'
  | 'reward_vault';

export interface SearchResultItem {
  id: number;
  type: SearchResultType;
  title: string;
  subtitle: string;
  route: RouteKey;
  color?: string;
}

export function getRecentSearches(): string[] {
  try {
    const raw = getSettings().recent_searches || '[]';
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function addRecentSearch(query: string): string[] {
  const clean = query.trim();
  if (!clean) return getRecentSearches();
  const prev = getRecentSearches().filter((q) => q.toLowerCase() !== clean.toLowerCase());
  const next = [clean, ...prev].slice(0, 8);
  updateSettings({ recent_searches: JSON.stringify(next) });
  return next;
}

export function clearRecentSearches(): void {
  updateSettings({ recent_searches: '[]' });
}

function buildFtsMatchQuery(raw: string): string {
  const tokens = raw
    .replace(/["'()*^:~-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
  if (tokens.length === 0) return '';
  return tokens.map((t) => `${t}*`).join(' ');
}

export function globalSearch(rawQuery: string): Record<SearchResultType, SearchResultItem[]> {
  const trimmed = rawQuery.trim();
  const empty: Record<SearchResultType, SearchResultItem[]> = {
    subject: [],
    chapter: [],
    topic: [],
    roadmap_task: [],
    task: [],
    note: [],
    flashcard: [],
    mistake: [],
    exam: [],
    mock_attempt: [],
    reward_vault: [],
  };
  if (!trimmed) return empty;
  const like = `%${trimmed}%`;

  empty.subject = queryAll<{ id: number; name: string; color: string }>(
    'SELECT id, name, color FROM subjects WHERE name LIKE ? ORDER BY name ASC LIMIT 12;',
    [like]
  ).map((r) => ({
    id: r.id,
    type: 'subject',
    title: r.name,
    subtitle: 'Subject',
    route: 'subjects',
    color: r.color,
  }));

  empty.chapter = queryAll<{ id: number; name: string; subject_name: string; color: string }>(
    `SELECT c.id, c.name, s.name as subject_name, s.color
     FROM chapters c
     INNER JOIN subjects s ON s.id = c.subject_id
     WHERE c.name LIKE ? LIMIT 12;`,
    [like]
  ).map((r) => ({
    id: r.id,
    type: 'chapter',
    title: r.name,
    subtitle: `Chapter in ${r.subject_name}`,
    route: 'subjects',
    color: r.color,
  }));

  empty.topic = queryAll<{ id: number; name: string; chapter_name: string }>(
    `SELECT t.id, t.name, c.name as chapter_name
     FROM topics t
     INNER JOIN chapters c ON c.id = t.chapter_id
     WHERE t.name LIKE ? LIMIT 12;`,
    [like]
  ).map((r) => ({
    id: r.id,
    type: 'topic',
    title: r.name,
    subtitle: `Topic in ${r.chapter_name}`,
    route: 'subjects',
  }));

  empty.roadmap_task = queryAll<{
    id: number;
    title: string;
    notes: string;
    due_date: string | null;
  }>(
    'SELECT id, title, notes, due_date FROM roadmap_tasks WHERE title LIKE ? OR notes LIKE ? LIMIT 15;',
    [like, like]
  ).map((r) => ({
    id: r.id,
    type: 'roadmap_task',
    title: r.title,
    subtitle: r.due_date ? `Roadmap task · Due ${r.due_date}` : 'Roadmap task',
    route: 'roadmap',
  }));

  empty.task = queryAll<{ id: number; title: string; due_date: string | null }>(
    'SELECT id, title, due_date FROM tasks WHERE title LIKE ? OR notes LIKE ? LIMIT 10;',
    [like, like]
  ).map((r) => ({
    id: r.id,
    type: 'task',
    title: r.title,
    subtitle: r.due_date ? `Task · Due ${r.due_date}` : 'Task',
    route: 'roadmap',
  }));

  // Use FTS4 for notes search with safe fallback
  const ftsQuery = buildFtsMatchQuery(trimmed);
  let noteRows: { id: number; title: string; body: string; tags: string }[] = [];
  if (ftsQuery) {
    try {
      noteRows = queryAll<{ id: number; title: string; body: string; tags: string }>(
        `SELECT n.id, n.title, n.body, n.tags
         FROM notes n
         INNER JOIN notes_fts f ON f.docid = n.id
         WHERE notes_fts MATCH ?
         LIMIT 15;`,
        [ftsQuery]
      );
    } catch {
      noteRows = [];
    }
  }
  if (noteRows.length === 0) {
    noteRows = queryAll<{ id: number; title: string; body: string; tags: string }>(
      'SELECT id, title, body, tags FROM notes WHERE title LIKE ? OR body LIKE ? OR tags LIKE ? LIMIT 15;',
      [like, like, like]
    );
  }
  empty.note = noteRows.map((r) => ({
    id: r.id,
    type: 'note',
    title: r.title,
    subtitle: r.body ? r.body.replace(/\s+/g, ' ').slice(0, 70) : 'Note',
    route: 'notes',
  }));

  empty.flashcard = queryAll<{ id: number; front: string; back: string; deck_name: string }>(
    `SELECT f.id, f.front, f.back, d.name as deck_name
     FROM flashcards f
     INNER JOIN flashcard_decks d ON d.id = f.deck_id
     WHERE f.front LIKE ? OR f.back LIKE ?
     LIMIT 15;`,
    [like, like]
  ).map((r) => ({
    id: r.id,
    type: 'flashcard',
    title: r.front,
    subtitle: `${r.deck_name} · ${r.back.slice(0, 50)}`,
    route: 'flashcards',
  }));

  empty.mistake = queryAll<{ id: number; question: string; reason: string }>(
    'SELECT id, question, reason FROM mistakes WHERE question LIKE ? OR reason LIKE ? OR correct_answer LIKE ? LIMIT 12;',
    [like, like, like]
  ).map((r) => ({
    id: r.id,
    type: 'mistake',
    title: r.question,
    subtitle: r.reason ? r.reason.slice(0, 60) : 'Mistake entry',
    route: 'mistakes',
  }));

  empty.exam = queryAll<{ id: number; title: string; exam_date: string }>(
    'SELECT id, title, exam_date FROM exams WHERE title LIKE ? OR syllabus LIKE ? LIMIT 10;',
    [like, like]
  ).map((r) => ({
    id: r.id,
    type: 'exam',
    title: r.title,
    subtitle: `Exam · ${r.exam_date}`,
    route: 'calendar',
  }));

  empty.mock_attempt = queryAll<{ id: number; title: string; attempt_date: string; percentage: number }>(
    'SELECT id, title, attempt_date, percentage FROM mock_attempts WHERE title LIKE ? OR remarks LIKE ? LIMIT 10;',
    [like, like]
  ).map((r) => ({
    id: r.id,
    type: 'mock_attempt',
    title: r.title,
    subtitle: `Mock attempt · ${r.attempt_date} · ${r.percentage}%`,
    route: 'mock_analysis',
  }));

  empty.reward_vault = queryAll<{ id: number; title: string; condition_type: string; condition_target: number }>(
    'SELECT id, title, condition_type, condition_target FROM reward_vault WHERE title LIKE ? LIMIT 8;',
    [like]
  ).map((r) => ({
    id: r.id,
    type: 'reward_vault',
    title: r.title,
    subtitle: `Reward Vault · ${r.condition_type} ${r.condition_target}`,
    route: 'level_rewards',
  }));

  return empty;
}

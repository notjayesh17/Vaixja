import { execute, queryAll, queryOne, runTransaction } from '../db';
import { nowIso } from '../../core/dates';
import { calculateSubjectProgress } from '../../domain/calculations';
import type {
  Chapter,
  ChapterStatus,
  Difficulty,
  Subject,
  SubjectWithStats,
  Topic,
} from '../../domain/models';

export function listSubjects(): Subject[] {
  return queryAll<Subject>('SELECT * FROM subjects ORDER BY sort_order ASC, name ASC;');
}

export function listChapters(subjectId?: number): Chapter[] {
  if (subjectId != null) {
    return queryAll<Chapter>(
      'SELECT * FROM chapters WHERE subject_id = ? ORDER BY sort_order ASC, id ASC;',
      [subjectId]
    );
  }
  return queryAll<Chapter>('SELECT * FROM chapters ORDER BY subject_id ASC, sort_order ASC, id ASC;');
}

export function listTopics(chapterId?: number): Topic[] {
  if (chapterId != null) {
    return queryAll<Topic>(
      'SELECT * FROM topics WHERE chapter_id = ? ORDER BY sort_order ASC, id ASC;',
      [chapterId]
    );
  }
  return queryAll<Topic>('SELECT * FROM topics ORDER BY chapter_id ASC, sort_order ASC, id ASC;');
}

export function listSubjectsWithStats(): SubjectWithStats[] {
  const subjects = listSubjects();
  const chapters = listChapters();
  const topics = listTopics();
  const sessionTotals = queryAll<{ subject_id: number; total_sec: number }>(
    'SELECT subject_id, COALESCE(SUM(duration_seconds), 0) as total_sec FROM study_sessions WHERE subject_id IS NOT NULL GROUP BY subject_id;'
  );
  const minutesMap = new Map<number, number>();
  for (const row of sessionTotals) {
    minutesMap.set(row.subject_id, Math.round(row.total_sec / 60));
  }

  const topicsByChapter = new Map<number, Topic[]>();
  for (const t of topics) {
    const arr = topicsByChapter.get(t.chapter_id) || [];
    arr.push(t);
    topicsByChapter.set(t.chapter_id, arr);
  }

  const chaptersBySubject = new Map<number, Chapter[]>();
  for (const c of chapters) {
    const arr = chaptersBySubject.get(c.subject_id) || [];
    arr.push(c);
    chaptersBySubject.set(c.subject_id, arr);
  }

  return subjects.map((s) => {
    const chList = chaptersBySubject.get(s.id) || [];
    let topicCount = 0;
    let completedTopics = 0;
    for (const c of chList) {
      const ts = topicsByChapter.get(c.id) || [];
      topicCount += ts.length;
      completedTopics += ts.filter((t) => t.is_completed === 1).length;
    }
    return {
      ...s,
      chapterCount: chList.length,
      completedChapters: chList.filter((c) => c.status === 'completed' || c.status === 'revised').length,
      topicCount,
      completedTopics,
      progressPercent: calculateSubjectProgress(chList, topicsByChapter),
      loggedMinutes: minutesMap.get(s.id) || 0,
    };
  });
}

export function getOverallSyllabusProgress(): number {
  const stats = listSubjectsWithStats();
  if (stats.length === 0) return 0;
  const total = stats.reduce((acc, s) => acc + s.progressPercent, 0);
  return Math.round(total / stats.length);
}

export function createSubject(input: {
  name: string;
  color: string;
  icon: string;
  target_hours: number;
}): Subject {
  const cleanName = input.name.trim();
  if (!cleanName) throw new Error('Subject name is required.');
  const existing = queryOne<{ id: number }>(
    'SELECT id FROM subjects WHERE LOWER(name) = LOWER(?);',
    [cleanName]
  );
  if (existing) throw new Error(`A subject named "${cleanName}" already exists.`);

  const maxOrderRow = queryOne<{ m: number }>('SELECT COALESCE(MAX(sort_order), -1) as m FROM subjects;');
  const nextOrder = (maxOrderRow?.m ?? -1) + 1;
  const now = nowIso();
  const res = execute(
    `INSERT INTO subjects (name, color, icon, target_hours, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?);`,
    [cleanName, input.color, input.icon, Math.max(0, input.target_hours || 0), nextOrder, now, now]
  );
  return queryOne<Subject>('SELECT * FROM subjects WHERE id = ?;', [res.lastId])!;
}

export function updateSubject(
  id: number,
  input: { name: string; color: string; icon: string; target_hours: number }
): void {
  const cleanName = input.name.trim();
  if (!cleanName) throw new Error('Subject name is required.');
  const duplicate = queryOne<{ id: number }>(
    'SELECT id FROM subjects WHERE LOWER(name) = LOWER(?) AND id != ?;',
    [cleanName, id]
  );
  if (duplicate) throw new Error(`Another subject named "${cleanName}" already exists.`);
  execute(
    'UPDATE subjects SET name = ?, color = ?, icon = ?, target_hours = ?, updated_at = ? WHERE id = ?;',
    [cleanName, input.color, input.icon, Math.max(0, input.target_hours || 0), nowIso(), id]
  );
}

export function reorderSubjects(orderedIds: number[]): void {
  runTransaction(() => {
    const now = nowIso();
    orderedIds.forEach((id, idx) => {
      execute('UPDATE subjects SET sort_order = ?, updated_at = ? WHERE id = ?;', [idx, now, id]);
    });
  });
}

export function getSubjectCascadeCounts(subjectId: number): {
  chapters: number;
  topics: number;
  revisions: number;
  tests: number;
  tasks: number;
  notes: number;
} {
  const chapters = queryOne<{ c: number }>('SELECT COUNT(*) as c FROM chapters WHERE subject_id = ?;', [subjectId])?.c ?? 0;
  const topics = queryOne<{ c: number }>(
    'SELECT COUNT(*) as c FROM topics WHERE chapter_id IN (SELECT id FROM chapters WHERE subject_id = ?);',
    [subjectId]
  )?.c ?? 0;
  const revisions = queryOne<{ c: number }>('SELECT COUNT(*) as c FROM revisions WHERE subject_id = ?;', [subjectId])?.c ?? 0;
  const tests = queryOne<{ c: number }>('SELECT COUNT(*) as c FROM tests WHERE subject_id = ?;', [subjectId])?.c ?? 0;
  const tasks = queryOne<{ c: number }>('SELECT COUNT(*) as c FROM tasks WHERE subject_id = ?;', [subjectId])?.c ?? 0;
  const roadmapTasks = queryOne<{ c: number }>('SELECT COUNT(*) as c FROM roadmap_tasks WHERE subject_id = ?;', [subjectId])?.c ?? 0;
  const notes = queryOne<{ c: number }>('SELECT COUNT(*) as c FROM notes WHERE subject_id = ?;', [subjectId])?.c ?? 0;
  return { chapters, topics, revisions, tests, tasks: tasks + roadmapTasks, notes };
}

export function deleteSubject(id: number): void {
  execute('DELETE FROM subjects WHERE id = ?;', [id]);
}

export function createChapter(input: {
  subject_id: number;
  name: string;
  difficulty: Difficulty;
  status?: ChapterStatus;
}): Chapter {
  const cleanName = input.name.trim();
  if (!cleanName) throw new Error('Chapter name is required.');
  const dup = queryOne<{ id: number }>(
    'SELECT id FROM chapters WHERE subject_id = ? AND LOWER(name) = LOWER(?);',
    [input.subject_id, cleanName]
  );
  if (dup) throw new Error(`Chapter "${cleanName}" already exists in this subject.`);

  const maxOrderRow = queryOne<{ m: number }>(
    'SELECT COALESCE(MAX(sort_order), -1) as m FROM chapters WHERE subject_id = ?;',
    [input.subject_id]
  );
  const now = nowIso();
  const res = execute(
    `INSERT INTO chapters (subject_id, name, status, difficulty, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?);`,
    [
      input.subject_id,
      cleanName,
      input.status || 'not_started',
      input.difficulty,
      (maxOrderRow?.m ?? -1) + 1,
      now,
      now,
    ]
  );
  return queryOne<Chapter>('SELECT * FROM chapters WHERE id = ?;', [res.lastId])!;
}

export function updateChapter(
  id: number,
  input: { name?: string; status?: ChapterStatus; difficulty?: Difficulty; last_studied_at?: string | null }
): void {
  const existing = queryOne<Chapter>('SELECT * FROM chapters WHERE id = ?;', [id]);
  if (!existing) throw new Error('Chapter not found.');
  const nextName = input.name !== undefined ? input.name.trim() : existing.name;
  if (!nextName) throw new Error('Chapter name is required.');
  const dup = queryOne<{ id: number }>(
    'SELECT id FROM chapters WHERE subject_id = ? AND LOWER(name) = LOWER(?) AND id != ?;',
    [existing.subject_id, nextName, id]
  );
  if (dup) throw new Error(`Chapter "${nextName}" already exists in this subject.`);

  execute(
    'UPDATE chapters SET name = ?, status = ?, difficulty = ?, last_studied_at = ?, updated_at = ? WHERE id = ?;',
    [
      nextName,
      input.status ?? existing.status,
      input.difficulty ?? existing.difficulty,
      input.last_studied_at !== undefined ? input.last_studied_at : existing.last_studied_at,
      nowIso(),
      id,
    ]
  );
}

export function reorderChapters(orderedIds: number[]): void {
  runTransaction(() => {
    const now = nowIso();
    orderedIds.forEach((id, idx) => {
      execute('UPDATE chapters SET sort_order = ?, updated_at = ? WHERE id = ?;', [idx, now, id]);
    });
  });
}

export function getChapterCascadeCounts(chapterId: number): { topics: number; revisions: number } {
  const topics = queryOne<{ c: number }>('SELECT COUNT(*) as c FROM topics WHERE chapter_id = ?;', [chapterId])?.c ?? 0;
  const revisions = queryOne<{ c: number }>('SELECT COUNT(*) as c FROM revisions WHERE chapter_id = ?;', [chapterId])?.c ?? 0;
  return { topics, revisions };
}

export function deleteChapter(id: number): void {
  execute('DELETE FROM chapters WHERE id = ?;', [id]);
}

export function createTopic(chapterId: number, name: string): Topic {
  const cleanName = name.trim();
  if (!cleanName) throw new Error('Topic name is required.');
  const dup = queryOne<{ id: number }>(
    'SELECT id FROM topics WHERE chapter_id = ? AND LOWER(name) = LOWER(?);',
    [chapterId, cleanName]
  );
  if (dup) throw new Error(`Topic "${cleanName}" already exists in this chapter.`);
  const maxOrderRow = queryOne<{ m: number }>(
    'SELECT COALESCE(MAX(sort_order), -1) as m FROM topics WHERE chapter_id = ?;',
    [chapterId]
  );
  const now = nowIso();
  const res = execute(
    `INSERT INTO topics (chapter_id, name, is_completed, sort_order, created_at, updated_at)
     VALUES (?, ?, 0, ?, ?, ?);`,
    [chapterId, cleanName, (maxOrderRow?.m ?? -1) + 1, now, now]
  );
  return queryOne<Topic>('SELECT * FROM topics WHERE id = ?;', [res.lastId])!;
}

export function toggleTopicCompleted(topicId: number, isCompleted: boolean): void {
  const topic = queryOne<Topic>('SELECT * FROM topics WHERE id = ?;', [topicId]);
  if (!topic) return;
  const now = nowIso();
  runTransaction(() => {
    execute('UPDATE topics SET is_completed = ?, updated_at = ? WHERE id = ?;', [
      isCompleted ? 1 : 0,
      now,
      topicId,
    ]);
    const siblings = queryAll<Topic>('SELECT * FROM topics WHERE chapter_id = ?;', [topic.chapter_id]);
    const doneCount = siblings.filter((t) => (t.id === topicId ? isCompleted : t.is_completed === 1)).length;
    let nextStatus: ChapterStatus = 'not_started';
    if (doneCount === siblings.length && siblings.length > 0) nextStatus = 'completed';
    else if (doneCount > 0) nextStatus = 'in_progress';
    execute('UPDATE chapters SET status = ?, updated_at = ? WHERE id = ?;', [nextStatus, now, topic.chapter_id]);
  });
}

export function reorderTopics(orderedIds: number[]): void {
  runTransaction(() => {
    const now = nowIso();
    orderedIds.forEach((id, idx) => {
      execute('UPDATE topics SET sort_order = ?, updated_at = ? WHERE id = ?;', [idx, now, id]);
    });
  });
}

export function deleteTopic(topicId: number): void {
  execute('DELETE FROM topics WHERE id = ?;', [topicId]);
}

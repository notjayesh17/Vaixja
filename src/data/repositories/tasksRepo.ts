import { execute, queryAll, queryOne, runTransaction } from '../db';
import { nextRepeatDate, nowIso, toLocalDateKey } from '../../core/dates';
import type { RepeatRule, Task, TaskPriority } from '../../domain/models';

export function listTasks(): Task[] {
  return queryAll<Task>(
    `SELECT * FROM tasks
     ORDER BY is_completed ASC,
       CASE WHEN due_date IS NULL THEN 1 ELSE 0 END ASC,
       due_date ASC,
       CASE priority
         WHEN 'urgent' THEN 0
         WHEN 'high' THEN 1
         WHEN 'medium' THEN 2
         ELSE 3
       END ASC,
       id DESC;`
  );
}

export function listTasksForDate(dateKey: string): Task[] {
  return queryAll<Task>(
    'SELECT * FROM tasks WHERE due_date = ? ORDER BY is_completed ASC, due_time ASC, id DESC;',
    [dateKey]
  );
}

export function listOverdueTasks(todayKey: string = toLocalDateKey()): Task[] {
  return queryAll<Task>(
    'SELECT * FROM tasks WHERE is_completed = 0 AND due_date IS NOT NULL AND due_date < ? ORDER BY due_date ASC;',
    [todayKey]
  );
}

export function createTask(input: {
  title: string;
  notes?: string;
  subject_id?: number | null;
  chapter_id?: number | null;
  priority?: TaskPriority;
  due_date?: string | null;
  due_time?: string | null;
  estimated_minutes?: number;
  repeat_rule?: RepeatRule;
  reminder_enabled?: boolean;
}): Task {
  const cleanTitle = input.title.trim();
  if (!cleanTitle) throw new Error('Task title is required.');
  const now = nowIso();
  const res = execute(
    `INSERT INTO tasks (
      subject_id, chapter_id, title, notes, priority, due_date, due_time,
      estimated_minutes, repeat_rule, reminder_enabled, is_completed, completed_at,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?);`,
    [
      input.subject_id ?? null,
      input.chapter_id ?? null,
      cleanTitle,
      input.notes?.trim() ?? '',
      input.priority ?? 'medium',
      input.due_date || null,
      input.due_time || null,
      Math.max(5, Math.min(720, Number(input.estimated_minutes) || 30)),
      input.repeat_rule ?? 'none',
      input.reminder_enabled ? 1 : 0,
      now,
      now,
    ]
  );
  return queryOne<Task>('SELECT * FROM tasks WHERE id = ?;', [res.lastId])!;
}

export function updateTask(
  id: number,
  input: Partial<{
    title: string;
    notes: string;
    subject_id: number | null;
    chapter_id: number | null;
    priority: TaskPriority;
    due_date: string | null;
    due_time: string | null;
    estimated_minutes: number;
    repeat_rule: RepeatRule;
    reminder_enabled: boolean;
  }>
): void {
  const existing = queryOne<Task>('SELECT * FROM tasks WHERE id = ?;', [id]);
  if (!existing) throw new Error('Task not found.');
  const nextTitle = input.title !== undefined ? input.title.trim() : existing.title;
  if (!nextTitle) throw new Error('Task title is required.');
  execute(
    `UPDATE tasks SET
      subject_id = ?, chapter_id = ?, title = ?, notes = ?, priority = ?,
      due_date = ?, due_time = ?, estimated_minutes = ?, repeat_rule = ?,
      reminder_enabled = ?, updated_at = ?
     WHERE id = ?;`,
    [
      input.subject_id !== undefined ? input.subject_id : existing.subject_id,
      input.chapter_id !== undefined ? input.chapter_id : existing.chapter_id,
      nextTitle,
      input.notes !== undefined ? input.notes.trim() : existing.notes,
      input.priority ?? existing.priority,
      input.due_date !== undefined ? input.due_date || null : existing.due_date,
      input.due_time !== undefined ? input.due_time || null : existing.due_time,
      input.estimated_minutes !== undefined
        ? Math.max(5, Math.min(720, Number(input.estimated_minutes) || 30))
        : existing.estimated_minutes,
      input.repeat_rule ?? existing.repeat_rule,
      input.reminder_enabled !== undefined ? (input.reminder_enabled ? 1 : 0) : existing.reminder_enabled,
      nowIso(),
      id,
    ]
  );
}

export function toggleTaskCompleted(id: number, isCompleted: boolean): Task | null {
  const task = queryOne<Task>('SELECT * FROM tasks WHERE id = ?;', [id]);
  if (!task) return null;
  const now = nowIso();
  let spawnedTask: Task | null = null;
  runTransaction(() => {
    execute(
      'UPDATE tasks SET is_completed = ?, completed_at = ?, updated_at = ? WHERE id = ?;',
      [isCompleted ? 1 : 0, isCompleted ? now : null, now, id]
    );
    if (isCompleted && task.repeat_rule !== 'none' && task.due_date) {
      const nextDate = nextRepeatDate(task.due_date, task.repeat_rule);
      if (nextDate) {
        const res = execute(
          `INSERT INTO tasks (
            subject_id, chapter_id, title, notes, priority, due_date, due_time,
            estimated_minutes, repeat_rule, reminder_enabled, is_completed, completed_at,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?);`,
          [
            task.subject_id,
            task.chapter_id,
            task.title,
            task.notes,
            task.priority,
            nextDate,
            task.due_time,
            task.estimated_minutes,
            task.repeat_rule,
            task.reminder_enabled,
            now,
            now,
          ]
        );
        spawnedTask = queryOne<Task>('SELECT * FROM tasks WHERE id = ?;', [res.lastId]);
      }
    }
  });
  return spawnedTask;
}

export function deleteTask(id: number): void {
  execute('DELETE FROM tasks WHERE id = ?;', [id]);
}

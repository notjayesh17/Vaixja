import { execute, queryAll, queryOne } from '../db';
import { nowIso, toLocalDateKey, isoToLocalDateKey } from '../../core/dates';
import type { ActiveTimerState, StudySession, TimerMode } from '../../domain/models';

export function listStudySessions(): StudySession[] {
  return queryAll<StudySession>('SELECT * FROM study_sessions ORDER BY started_at DESC, id DESC;');
}

export function getTodayStudyMinutes(todayKey: string = toLocalDateKey()): number {
  const rows = listStudySessions();
  const totalSec = rows
    .filter((s) => isoToLocalDateKey(s.started_at) === todayKey)
    .reduce((acc, s) => acc + s.duration_seconds, 0);
  return Math.round(totalSec / 60);
}

export function createStudySession(input: {
  subject_id?: number | null;
  chapter_id?: number | null;
  task_id?: number | null;
  roadmap_task_id?: number | null;
  mode: TimerMode;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
  notes?: string;
  focus_rating?: number | null;
  is_manual?: boolean;
  is_interrupted?: boolean;
}): StudySession {
  const safeSeconds = Math.max(0, Math.floor(input.duration_seconds));
  const now = nowIso();
  const safeRating =
    input.focus_rating != null && input.focus_rating >= 1 && input.focus_rating <= 5
      ? Math.round(input.focus_rating)
      : null;
  const res = execute(
    `INSERT INTO study_sessions (
      subject_id, chapter_id, task_id, roadmap_task_id, mode, started_at, ended_at,
      duration_seconds, notes, focus_rating, is_manual, is_interrupted, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      input.subject_id ?? null,
      input.chapter_id ?? null,
      input.task_id ?? null,
      input.roadmap_task_id ?? null,
      input.mode,
      input.started_at,
      input.ended_at,
      safeSeconds,
      input.notes?.trim() ?? '',
      safeRating,
      input.is_manual ? 1 : 0,
      input.is_interrupted ? 1 : 0,
      now,
      now,
    ]
  );
  return queryOne<StudySession>('SELECT * FROM study_sessions WHERE id = ?;', [res.lastId])!;
}

export function updateStudySession(
  id: number,
  input: {
    subject_id: number | null;
    chapter_id: number | null;
    task_id: number | null;
    roadmap_task_id?: number | null;
    duration_seconds: number;
    started_at: string;
    ended_at: string;
    notes: string;
    focus_rating?: number | null;
  }
): void {
  const safeRating =
    input.focus_rating != null && input.focus_rating >= 1 && input.focus_rating <= 5
      ? Math.round(input.focus_rating)
      : null;
  execute(
    `UPDATE study_sessions SET
      subject_id = ?, chapter_id = ?, task_id = ?, roadmap_task_id = ?,
      duration_seconds = ?, started_at = ?, ended_at = ?,
      notes = ?, focus_rating = ?, updated_at = ?
     WHERE id = ?;`,
    [
      input.subject_id,
      input.chapter_id,
      input.task_id,
      input.roadmap_task_id ?? null,
      Math.max(0, Math.floor(input.duration_seconds)),
      input.started_at,
      input.ended_at,
      input.notes.trim(),
      safeRating,
      nowIso(),
      id,
    ]
  );
}

export function deleteStudySession(id: number): void {
  execute('DELETE FROM study_sessions WHERE id = ?;', [id]);
}

export function getActiveTimerState(): ActiveTimerState {
  const row = queryOne<ActiveTimerState>('SELECT * FROM active_timer_state WHERE id = 1;');
  if (!row) throw new Error('Active timer state missing.');
  return row;
}

export function saveActiveTimerState(
  state: Omit<ActiveTimerState, 'id' | 'updated_at'>
): ActiveTimerState {
  const now = nowIso();
  execute(
    `UPDATE active_timer_state SET
      is_running = ?,
      is_paused = ?,
      mode = ?,
      phase = ?,
      subject_id = ?,
      chapter_id = ?,
      task_id = ?,
      roadmap_task_id = ?,
      started_at_ms = ?,
      accumulated_seconds = ?,
      target_seconds = ?,
      pomodoro_round = ?,
      updated_at = ?
     WHERE id = 1;`,
    [
      state.is_running,
      state.is_paused,
      state.mode,
      state.phase,
      state.subject_id,
      state.chapter_id,
      state.task_id,
      state.roadmap_task_id ?? null,
      state.started_at_ms,
      state.accumulated_seconds,
      state.target_seconds,
      state.pomodoro_round,
      now,
    ]
  );
  return getActiveTimerState();
}

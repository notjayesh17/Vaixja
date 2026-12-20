import { execute, queryAll, queryOne } from '../db';
import { nowIso } from '../../core/dates';
import type { ExamProfile, UserProfile } from '../../domain/models';

export function getUserProfile(): UserProfile {
  const row = queryOne<UserProfile>('SELECT * FROM profile WHERE id = 1;');
  if (row) return row;
  const now = nowIso();
  execute(
    `INSERT OR IGNORE INTO profile (id, name, avatar_color, avatar_frame, active_title, onboarding_completed, selected_exam_id, updated_at)
     VALUES (1, '', '#7C5CFF', 'none', 'Aspirant', 0, NULL, ?);`,
    [now]
  );
  return queryOne<UserProfile>('SELECT * FROM profile WHERE id = 1;')!;
}

export function updateUserProfile(patch: Partial<Omit<UserProfile, 'id' | 'updated_at'>>): UserProfile {
  const current = getUserProfile();
  const next = { ...current, ...patch, updated_at: nowIso() };
  execute(
    `UPDATE profile
     SET name = ?, avatar_color = ?, avatar_frame = ?, active_title = ?,
         onboarding_completed = ?, selected_exam_id = ?, updated_at = ?
     WHERE id = 1;`,
    [
      next.name.trim(),
      next.avatar_color,
      next.avatar_frame,
      next.active_title,
      next.onboarding_completed,
      next.selected_exam_id,
      next.updated_at,
    ]
  );
  return getUserProfile();
}

export function listExamProfiles(): ExamProfile[] {
  return queryAll<ExamProfile>('SELECT * FROM exam_profiles ORDER BY is_default DESC, exam_date ASC, id DESC;');
}

export function getActiveExamProfile(): ExamProfile | null {
  const profile = getUserProfile();
  const exams = listExamProfiles();
  if (exams.length === 0) return null;
  if (profile.selected_exam_id != null) {
    const found = exams.find((e) => e.id === profile.selected_exam_id);
    if (found) return found;
  }
  return exams[0];
}

export function createExamProfile(input: {
  name: string;
  exam_date: string;
  target_score?: number | null;
  sections?: string[];
  marking_correct?: number;
  marking_negative?: number;
  daily_hours?: number;
  wake_time?: string;
  sleep_time?: string;
  best_focus_time?: string;
  setAsSelected?: boolean;
}): ExamProfile {
  const name = input.name.trim();
  if (!name) throw new Error('Exam name is required.');
  const now = nowIso();
  const existing = listExamProfiles();
  const isDefault = existing.length === 0 ? 1 : 0;

  const res = execute(
    `INSERT INTO exam_profiles (
      name, exam_date, target_score, sections_json, marking_correct, marking_negative,
      daily_hours, wake_time, sleep_time, best_focus_time, is_default, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      name,
      input.exam_date,
      input.target_score ?? null,
      JSON.stringify((input.sections ?? []).map((s) => s.trim()).filter(Boolean)),
      Math.max(0.25, input.marking_correct ?? 4),
      Math.max(0, input.marking_negative ?? 1),
      Math.max(0.5, input.daily_hours ?? 3),
      input.wake_time ?? '06:30',
      input.sleep_time ?? '23:00',
      input.best_focus_time ?? '08:00',
      isDefault,
      now,
      now,
    ]
  );

  // Also add to exams calendar if not present
  const existingCal = queryOne<{ id: number }>(
    'SELECT id FROM exams WHERE LOWER(title) = LOWER(?) AND exam_date = ?;',
    [name, input.exam_date]
  );
  if (!existingCal) {
    execute(
      `INSERT INTO exams (subject_id, title, exam_date, exam_time, venue, syllabus, weightage, reminder_days_before, reminder_enabled, created_at, updated_at)
       VALUES (NULL, ?, ?, NULL, '', '', NULL, 7, 1, ?, ?);`,
      [name, input.exam_date, now, now]
    );
  }

  if (input.setAsSelected !== false) {
    updateUserProfile({ selected_exam_id: res.lastId });
  }
  return queryOne<ExamProfile>('SELECT * FROM exam_profiles WHERE id = ?;', [res.lastId])!;
}

export function updateExamProfile(
  id: number,
  patch: Partial<{
    name: string;
    exam_date: string;
    target_score: number | null;
    sections: string[];
    marking_correct: number;
    marking_negative: number;
    daily_hours: number;
    wake_time: string;
    sleep_time: string;
    best_focus_time: string;
  }>
): void {
  const existing = queryOne<ExamProfile>('SELECT * FROM exam_profiles WHERE id = ?;', [id]);
  if (!existing) throw new Error('Exam profile not found.');
  execute(
    `UPDATE exam_profiles
     SET name = ?, exam_date = ?, target_score = ?, sections_json = ?,
         marking_correct = ?, marking_negative = ?, daily_hours = ?,
         wake_time = ?, sleep_time = ?, best_focus_time = ?, updated_at = ?
     WHERE id = ?;`,
    [
      (patch.name ?? existing.name).trim(),
      patch.exam_date ?? existing.exam_date,
      patch.target_score !== undefined ? patch.target_score : existing.target_score,
      patch.sections ? JSON.stringify(patch.sections) : existing.sections_json,
      patch.marking_correct ?? existing.marking_correct,
      patch.marking_negative ?? existing.marking_negative,
      patch.daily_hours ?? existing.daily_hours,
      patch.wake_time ?? existing.wake_time,
      patch.sleep_time ?? existing.sleep_time,
      patch.best_focus_time ?? existing.best_focus_time,
      nowIso(),
      id,
    ]
  );
}

export function deleteExamProfile(id: number): void {
  execute('DELETE FROM exam_profiles WHERE id = ?;', [id]);
  const profile = getUserProfile();
  if (profile.selected_exam_id === id) {
    const remaining = listExamProfiles();
    updateUserProfile({ selected_exam_id: remaining[0]?.id ?? null });
  }
}

export function parseExamSections(exam: ExamProfile | null): string[] {
  if (!exam) return [];
  try {
    const parsed = JSON.parse(exam.sections_json);
    return Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === 'string' && s.trim().length > 0) : [];
  } catch {
    return [];
  }
}

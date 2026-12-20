import { execute, queryAll, queryOne } from '../db';
import { addDays, isoToLocalDateKey, nowIso, startOfWeek, toLocalDateKey } from '../../core/dates';
import { calculateProtectedStreaks } from '../../domain/streakProtection';
import { getUsedFreezeDateKeys } from './goalsRepo';
import type { WeeklyReview } from '../../domain/models';

export interface WeeklyReviewStats {
  week_start: string;
  week_end: string;
  total_minutes: number;
  tasks_completed: number;
  tasks_planned: number;
  roadmap_progress_delta: number;
  tests_taken: number;
  mistakes_mastered: number;
  best_day: string | null;
  best_day_minutes: number;
  streak_days: number;
}

export function listWeeklyReviews(): WeeklyReview[] {
  return queryAll<WeeklyReview>(
    'SELECT * FROM weekly_reviews ORDER BY week_start DESC, id DESC;'
  );
}

export function getWeeklyReview(weekStart: string): WeeklyReview | null {
  return queryOne<WeeklyReview>('SELECT * FROM weekly_reviews WHERE week_start = ?;', [weekStart]);
}

export function computeWeeklyReviewStats(
  weekStart: string,
  todayKey: string = toLocalDateKey()
): WeeklyReviewStats {
  const weekEnd = addDays(weekStart, 6);

  const sessions = queryAll<{ started_at: string; duration_seconds: number }>(
    'SELECT started_at, duration_seconds FROM study_sessions;'
  );
  const dailySeconds = new Map<string, number>();
  let totalSeconds = 0;

  for (const s of sessions) {
    const dk = isoToLocalDateKey(s.started_at);
    if (dk >= weekStart && dk <= weekEnd) {
      totalSeconds += s.duration_seconds;
      dailySeconds.set(dk, (dailySeconds.get(dk) ?? 0) + s.duration_seconds);
    }
  }

  let bestDay: string | null = null;
  let bestDaySec = 0;
  for (const [dk, sec] of dailySeconds.entries()) {
    if (sec > bestDaySec) {
      bestDay = dk;
      bestDaySec = sec;
    }
  }

  const rmTasks = queryAll<{
    due_date: string | null;
    is_completed: number;
    completed_at: string | null;
  }>('SELECT due_date, is_completed, completed_at FROM roadmap_tasks;');
  const legacyTasks = queryAll<{
    due_date: string | null;
    is_completed: number;
    completed_at: string | null;
  }>('SELECT due_date, is_completed, completed_at FROM tasks;');

  const allTasks = [...rmTasks, ...legacyTasks];
  let tasksPlanned = 0;
  let tasksCompleted = 0;
  for (const t of allTasks) {
    if (t.due_date && t.due_date >= weekStart && t.due_date <= weekEnd) {
      tasksPlanned += 1;
    }
    if (t.is_completed && t.completed_at) {
      const ck = isoToLocalDateKey(t.completed_at);
      if (ck >= weekStart && ck <= weekEnd) {
        tasksCompleted += 1;
      }
    }
  }

  const totalRmTasks = rmTasks.length;
  const rmCompletedThisWeek = rmTasks.filter(
    (t) =>
      t.is_completed &&
      t.completed_at &&
      isoToLocalDateKey(t.completed_at) >= weekStart &&
      isoToLocalDateKey(t.completed_at) <= weekEnd
  ).length;
  const roadmapDelta =
    totalRmTasks > 0 ? Math.round((rmCompletedThisWeek / totalRmTasks) * 1000) / 10 : 0;

  const tests = queryAll<{ test_date: string }>('SELECT test_date FROM tests;');
  const testsTaken = tests.filter((t) => t.test_date >= weekStart && t.test_date <= weekEnd).length;

  const mistakes = queryAll<{ is_mastered: number; mastered_at: string | null }>(
    'SELECT is_mastered, mastered_at FROM mistakes WHERE is_mastered = 1;'
  );
  const mistakesMastered = mistakes.filter(
    (m) =>
      m.mastered_at &&
      isoToLocalDateKey(m.mastered_at) >= weekStart &&
      isoToLocalDateKey(m.mastered_at) <= weekEnd
  ).length;

  const streak = calculateProtectedStreaks(
    sessions.map((s) => s.started_at),
    getUsedFreezeDateKeys(),
    todayKey
  );

  return {
    week_start: weekStart,
    week_end: weekEnd,
    total_minutes: Math.round(totalSeconds / 60),
    tasks_completed: tasksCompleted,
    tasks_planned: Math.max(tasksPlanned, tasksCompleted),
    roadmap_progress_delta: roadmapDelta,
    tests_taken: testsTaken,
    mistakes_mastered: mistakesMastered,
    best_day: bestDay,
    best_day_minutes: Math.round(bestDaySec / 60),
    streak_days: streak.currentStreak,
  };
}

export function upsertWeeklyReview(input: {
  weekStart?: string;
  weekStartDay?: number;
  went_well: string;
  to_improve: string;
}): WeeklyReview {
  const weekStart =
    input.weekStart ?? startOfWeek(toLocalDateKey(), input.weekStartDay ?? 1);
  const stats = computeWeeklyReviewStats(weekStart);
  const now = nowIso();
  const existing = getWeeklyReview(weekStart);

  if (existing) {
    execute(
      `UPDATE weekly_reviews SET
        week_end = ?, total_minutes = ?, tasks_completed = ?, tasks_planned = ?,
        roadmap_progress_delta = ?, tests_taken = ?, mistakes_mastered = ?,
        best_day = ?, best_day_minutes = ?, streak_days = ?,
        went_well = ?, to_improve = ?, updated_at = ?
       WHERE id = ?;`,
      [
        stats.week_end,
        stats.total_minutes,
        stats.tasks_completed,
        stats.tasks_planned,
        stats.roadmap_progress_delta,
        stats.tests_taken,
        stats.mistakes_mastered,
        stats.best_day,
        stats.best_day_minutes,
        stats.streak_days,
        input.went_well.trim(),
        input.to_improve.trim(),
        now,
        existing.id,
      ]
    );
    return queryOne<WeeklyReview>('SELECT * FROM weekly_reviews WHERE id = ?;', [existing.id])!;
  }

  const res = execute(
    `INSERT INTO weekly_reviews (
      week_start, week_end, total_minutes, tasks_completed, tasks_planned,
      roadmap_progress_delta, tests_taken, mistakes_mastered, best_day, best_day_minutes,
      streak_days, went_well, to_improve, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      stats.week_start,
      stats.week_end,
      stats.total_minutes,
      stats.tasks_completed,
      stats.tasks_planned,
      stats.roadmap_progress_delta,
      stats.tests_taken,
      stats.mistakes_mastered,
      stats.best_day,
      stats.best_day_minutes,
      stats.streak_days,
      input.went_well.trim(),
      input.to_improve.trim(),
      now,
      now,
    ]
  );
  return queryOne<WeeklyReview>('SELECT * FROM weekly_reviews WHERE id = ?;', [res.lastId])!;
}

export function deleteWeeklyReview(id: number): void {
  execute('DELETE FROM weekly_reviews WHERE id = ?;', [id]);
}

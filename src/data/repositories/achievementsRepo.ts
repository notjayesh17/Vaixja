import { execute, queryAll, queryOne } from '../db';
import { nowIso, toLocalDateKey } from '../../core/dates';
import { calculateStreaks, calculateTestPercentage } from '../../domain/calculations';
import {
  evaluateUnlocks,
  type ActivitySnapshot,
} from '../../domain/achievementsLogic';
import type { Achievement } from '../../domain/models';

export function listAchievements(): Achievement[] {
  return queryAll<Achievement>(
    'SELECT * FROM achievements ORDER BY (unlocked_at IS NULL) ASC, unlocked_at DESC, category ASC, threshold ASC;'
  );
}

export function getActivitySnapshot(): ActivitySnapshot {
  const sessions = queryAll<{ started_at: string; duration_seconds: number }>(
    'SELECT started_at, duration_seconds FROM study_sessions;'
  );
  const streaks = calculateStreaks(
    sessions.map((s) => s.started_at),
    toLocalDateKey()
  );
  const totalSeconds = sessions.reduce((acc, s) => acc + s.duration_seconds, 0);
  const completedLegacyTasks =
    queryOne<{ c: number }>('SELECT COUNT(*) as c FROM tasks WHERE is_completed = 1;')?.c ?? 0;
  const completedRoadmapTasks =
    queryOne<{ c: number }>('SELECT COUNT(*) as c FROM roadmap_tasks WHERE is_completed = 1;')?.c ?? 0;
  const completedTasks = completedLegacyTasks + completedRoadmapTasks;
  const completedChapters =
    queryOne<{ c: number }>("SELECT COUNT(*) as c FROM chapters WHERE status IN ('completed', 'revised');")?.c ?? 0;
  const completedRevisions =
    queryOne<{ c: number }>('SELECT COUNT(*) as c FROM revisions WHERE is_completed = 1;')?.c ?? 0;
  const tests = queryAll<{ marks_obtained: number; total_marks: number }>(
    'SELECT marks_obtained, total_marks FROM tests;'
  );
  const bestTestPercentage =
    tests.length > 0
      ? Math.max(...tests.map((t) => calculateTestPercentage(t.marks_obtained, t.total_marks)))
      : 0;
  const masteredMistakes =
    queryOne<{ c: number }>('SELECT COUNT(*) as c FROM mistakes WHERE is_mastered = 1;')?.c ?? 0;
  const noteCount = queryOne<{ c: number }>('SELECT COUNT(*) as c FROM notes;')?.c ?? 0;

  return {
    sessionCount: sessions.length,
    totalHours: totalSeconds / 3600,
    currentStreak: streaks.currentStreak,
    longestStreak: streaks.longestStreak,
    completedTasks,
    completedChapters,
    completedRevisions,
    testCount: tests.length,
    bestTestPercentage,
    masteredMistakes,
    noteCount,
  };
}

export function evaluateAndUnlockAchievements(): Achievement[] {
  const all = listAchievements();
  const unlockedKeys = new Set(all.filter((a) => a.unlocked_at != null).map((a) => a.key));
  const snap = getActivitySnapshot();
  const newlyUnlockedKeys = evaluateUnlocks(unlockedKeys, snap);
  if (newlyUnlockedKeys.length === 0) return [];

  const now = nowIso();
  const unlockedRows: Achievement[] = [];
  for (const key of newlyUnlockedKeys) {
    execute('UPDATE achievements SET unlocked_at = ? WHERE key = ?;', [now, key]);
    const row = queryOne<Achievement>('SELECT * FROM achievements WHERE key = ?;', [key]);
    if (row) unlockedRows.push(row);
  }
  return unlockedRows;
}

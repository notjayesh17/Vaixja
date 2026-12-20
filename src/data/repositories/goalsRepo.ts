import { execute, queryAll, queryOne } from '../db';
import { addDays, nowIso, toLocalDateKey } from '../../core/dates';
import type { GoalsRecord, StreakFreeze } from '../../domain/models';

export function getGoals(): GoalsRecord {
  const row = queryOne<GoalsRecord>('SELECT * FROM goals WHERE id = 1;');
  if (!row) {
    const now = nowIso();
    execute(
      `INSERT OR IGNORE INTO goals (id, daily_minutes, daily_tasks, weekly_minutes, weekly_tasks, updated_at)
       VALUES (1, 120, 4, 840, 25, ?);`,
      [now]
    );
    return queryOne<GoalsRecord>('SELECT * FROM goals WHERE id = 1;')!;
  }
  return row;
}

export function updateGoals(patch: Partial<Omit<GoalsRecord, 'id' | 'updated_at'>>): GoalsRecord {
  const current = getGoals();
  const next = {
    daily_minutes: Math.max(5, Math.min(1440, Math.round(patch.daily_minutes ?? current.daily_minutes))),
    daily_tasks: Math.max(1, Math.min(100, Math.round(patch.daily_tasks ?? current.daily_tasks))),
    weekly_minutes: Math.max(15, Math.min(10080, Math.round(patch.weekly_minutes ?? current.weekly_minutes))),
    weekly_tasks: Math.max(1, Math.min(500, Math.round(patch.weekly_tasks ?? current.weekly_tasks))),
  };
  const now = nowIso();
  execute(
    `UPDATE goals SET daily_minutes = ?, daily_tasks = ?, weekly_minutes = ?, weekly_tasks = ?, updated_at = ?
     WHERE id = 1;`,
    [next.daily_minutes, next.daily_tasks, next.weekly_minutes, next.weekly_tasks, now]
  );
  // Keep settings.daily_study_goal_minutes in sync
  execute('UPDATE settings SET daily_study_goal_minutes = ?, updated_at = ? WHERE id = 1;', [
    next.daily_minutes,
    now,
  ]);
  return getGoals();
}

export function listStreakFreezes(): StreakFreeze[] {
  return queryAll<StreakFreeze>('SELECT * FROM streak_freezes ORDER BY earned_at DESC, id DESC;');
}

export function getAvailableStreakFreezes(): StreakFreeze[] {
  return queryAll<StreakFreeze>(
    'SELECT * FROM streak_freezes WHERE used_for_date IS NULL ORDER BY earned_at ASC, id ASC;'
  );
}

export function getUsedFreezeDateKeys(): string[] {
  return queryAll<{ used_for_date: string }>(
    'SELECT used_for_date FROM streak_freezes WHERE used_for_date IS NOT NULL ORDER BY used_for_date ASC;'
  ).map((r) => r.used_for_date);
}

export function earnFreezeFromAchievement(achievementKey: string): StreakFreeze | null {
  const existing = queryOne<StreakFreeze>(
    'SELECT * FROM streak_freezes WHERE earned_from_key = ?;',
    [achievementKey]
  );
  if (existing) return null;
  const now = nowIso();
  const res = execute(
    `INSERT INTO streak_freezes (earned_from_key, earned_at, used_for_date, used_at)
     VALUES (?, ?, NULL, NULL);`,
    [achievementKey, now]
  );
  return queryOne<StreakFreeze>('SELECT * FROM streak_freezes WHERE id = ?;', [res.lastId]);
}

export function syncStreakFreezesFromAchievements(): number {
  const unlocked = queryAll<{ key: string }>(
    'SELECT key FROM achievements WHERE unlocked_at IS NOT NULL;'
  );
  let awarded = 0;
  for (const row of unlocked) {
    if (earnFreezeFromAchievement(`ach_${row.key}`)) {
      awarded += 1;
    }
  }
  return awarded;
}

export function useStreakFreezeForDate(
  targetDateKey: string = addDays(toLocalDateKey(), -1)
): StreakFreeze {
  const alreadyFrozen = queryOne<StreakFreeze>(
    'SELECT * FROM streak_freezes WHERE used_for_date = ?;',
    [targetDateKey]
  );
  if (alreadyFrozen) return alreadyFrozen;
  const available = getAvailableStreakFreezes();
  if (available.length === 0) {
    throw new Error('No streak freezes available. Unlock an achievement to earn one.');
  }
  const freeze = available[0];
  execute('UPDATE streak_freezes SET used_for_date = ?, used_at = ? WHERE id = ?;', [
    targetDateKey,
    nowIso(),
    freeze.id,
  ]);
  return queryOne<StreakFreeze>('SELECT * FROM streak_freezes WHERE id = ?;', [freeze.id])!;
}

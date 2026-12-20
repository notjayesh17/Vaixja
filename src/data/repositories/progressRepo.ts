import { execute, queryAll, queryOne } from '../db';
import { isoToLocalDateKey, nowIso, startOfWeek, toLocalDateKey } from '../../core/dates';
import {
  computeDisciplineScore,
  computeLevelAndRank,
  computeMinimumDayStreak,
  evaluateVaultCondition,
  generateRealQuests,
  UNLOCKABLE_REWARDS,
  XP_AWARDS,
} from '../../domain/gamificationEngine';
import { listStudySessions } from './sessionsRepo';
import { listActiveRoadmapTasks } from './roadmapRepo';
import { listRevisions } from './revisionsRepo';
import { getGoals, getUsedFreezeDateKeys } from './goalsRepo';
import { getSettings } from './settingsRepo';
import type {
  PledgeRecord,
  QuestRecord,
  RewardVaultItem,
  RitualRecord,
  UserProgress,
  XpEvent,
} from '../../domain/models';

export function getUserProgress(): UserProgress {
  const row = queryOne<UserProgress>('SELECT * FROM user_progress WHERE id = 1;');
  if (row) return row;
  const now = nowIso();
  execute(
    `INSERT OR IGNORE INTO user_progress (id, xp, level, rank, streak_freezes_earned, updated_at)
     VALUES (1, 0, 1, 'Aspirant', 0, ?);`,
    [now]
  );
  return queryOne<UserProgress>('SELECT * FROM user_progress WHERE id = 1;')!;
}

export function listXpEvents(limit = 30): XpEvent[] {
  return queryAll<XpEvent>('SELECT * FROM xp_events ORDER BY id DESC LIMIT ?;', [limit]);
}

export function getFocusXpEarnedOnDate(dateKey: string): number {
  const row = queryOne<{ total: number }>(
    `SELECT COALESCE(SUM(amount), 0) as total FROM xp_events WHERE event_type = 'focus_session' AND date_key = ?;`,
    [dateKey]
  );
  return Number(row?.total ?? 0);
}

/**
 * Awards XP idempotently via dedup_key (prevents double-awarding / farming).
 * Returns { awarded, leveledUp, newLevel, newRank }.
 */
export function awardXp(input: {
  eventType: string;
  dedupKey: string;
  amount: number;
  description: string;
  dateKey?: string;
}): { awarded: boolean; leveledUp: boolean; newLevel: number; newRank: string } {
  const amt = Math.max(0, Math.floor(input.amount));
  if (amt === 0) {
    const cur = getUserProgress();
    return { awarded: false, leveledUp: false, newLevel: cur.level, newRank: cur.rank };
  }
  const existing = queryOne<{ id: number }>('SELECT id FROM xp_events WHERE dedup_key = ?;', [
    input.dedupKey,
  ]);
  if (existing) {
    const cur = getUserProgress();
    return { awarded: false, leveledUp: false, newLevel: cur.level, newRank: cur.rank };
  }

  const now = nowIso();
  const dateKey = input.dateKey ?? toLocalDateKey();
  const prev = getUserProgress();
  const nextXp = prev.xp + amt;
  const computed = computeLevelAndRank(nextXp);

  execute(
    `INSERT INTO xp_events (event_type, dedup_key, amount, description, date_key, created_at)
     VALUES (?, ?, ?, ?, ?, ?);`,
    [input.eventType, input.dedupKey, amt, input.description, dateKey, now]
  );
  execute(
    `UPDATE user_progress SET xp = ?, level = ?, rank = ?, updated_at = ? WHERE id = 1;`,
    [nextXp, computed.level, computed.rank, now]
  );

  // Sync unlockable rewards & vault conditions
  syncUnlockablesAndVault();

  return {
    awarded: true,
    leveledUp: computed.level > prev.level,
    newLevel: computed.level,
    newRank: computed.rank,
  };
}

export function syncQuestsAndGetCurrent(todayKey: string = toLocalDateKey()): QuestRecord[] {
  const settings = getSettings();
  const goals = getGoals();
  const weekKey = startOfWeek(todayKey, settings.week_start_day ?? 1);
  const sessions = listStudySessions();
  const tasks = listActiveRoadmapTasks();
  const revisions = listRevisions();

  const todayMinutes = Math.round(
    sessions
      .filter((s) => isoToLocalDateKey(s.started_at) === todayKey)
      .reduce((a, s) => a + s.duration_seconds, 0) / 60
  );
  const weeklyMinutes = Math.round(
    sessions
      .filter((s) => {
        const dk = isoToLocalDateKey(s.started_at);
        return dk >= weekKey && dk <= todayKey;
      })
      .reduce((a, s) => a + s.duration_seconds, 0) / 60
  );

  const dueRevs = revisions.filter((r) => r.scheduled_date <= todayKey && r.is_completed === 0).length;
  const completedRevsToday = revisions.filter(
    (r) => r.is_completed === 1 && r.completed_at && isoToLocalDateKey(r.completed_at) === todayKey
  ).length;
  const dueTasks = tasks.filter(
    (t) => t.is_completed === 0 && t.due_date != null && t.due_date <= todayKey
  ).length;
  const completedTasksToday = tasks.filter(
    (t) => t.is_completed === 1 && t.completed_at && isoToLocalDateKey(t.completed_at) === todayKey
  ).length;

  const generated = generateRealQuests({
    todayKey,
    weekKey,
    todayMinutes,
    dailyGoalMinutes: goals.daily_minutes,
    dueRevisionsCount: dueRevs,
    completedRevisionsToday: completedRevsToday,
    dueTasksCount: dueTasks,
    completedTasksToday,
    weeklyMinutes,
    weeklyGoalMinutes: goals.weekly_minutes,
  });

  const now = nowIso();
  for (const q of generated) {
    const existing = queryOne<QuestRecord>('SELECT * FROM quests WHERE quest_key = ?;', [
      q.quest_key,
    ]);
    const done = q.current_value >= q.target_value ? 1 : 0;
    if (!existing) {
      execute(
        `INSERT INTO quests (quest_key, scope, title, target_value, current_value, xp_reward, is_completed, completed_at, period_key)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          q.quest_key,
          q.scope,
          q.title,
          q.target_value,
          q.current_value,
          q.xp_reward,
          done,
          done ? now : null,
          q.period_key,
        ]
      );
      if (done) {
        awardXp({
          eventType: 'quest_complete',
          dedupKey: `quest_${q.quest_key}`,
          amount: q.xp_reward,
          description: `Quest: ${q.title}`,
          dateKey: todayKey,
        });
      }
    } else {
      const wasDone = existing.is_completed === 1;
      const nextDone = wasDone || done ? 1 : 0;
      if (existing.current_value !== q.current_value || existing.is_completed !== nextDone) {
        execute(
          `UPDATE quests SET current_value = ?, is_completed = ?, completed_at = ? WHERE id = ?;`,
          [q.current_value, nextDone, wasDone ? existing.completed_at : done ? now : null, existing.id]
        );
      }
      if (!wasDone && done) {
        awardXp({
          eventType: 'quest_complete',
          dedupKey: `quest_${q.quest_key}`,
          amount: existing.xp_reward,
          description: `Quest: ${existing.title}`,
          dateKey: todayKey,
        });
      }
    }
  }

  return queryAll<QuestRecord>(
    'SELECT * FROM quests WHERE period_key IN (?, ?) ORDER BY scope ASC, id ASC;',
    [todayKey, weekKey]
  );
}

export function listCurrentQuests(todayKey: string = toLocalDateKey()): QuestRecord[] {
  const settings = getSettings();
  const weekKey = startOfWeek(todayKey, settings.week_start_day ?? 1);
  return queryAll<QuestRecord>(
    'SELECT * FROM quests WHERE period_key IN (?, ?) ORDER BY scope ASC, id ASC;',
    [todayKey, weekKey]
  );
}

export function getUnlockedRewardKeys(): string[] {
  return queryAll<{ key: string }>('SELECT key FROM rewards;').map((r) => r.key);
}

export function listRewardVault(): RewardVaultItem[] {
  return queryAll<RewardVaultItem>('SELECT * FROM reward_vault ORDER BY is_claimed ASC, is_unlocked DESC, id DESC;');
}

export function createRewardVaultItem(input: {
  title: string;
  condition_type: RewardVaultItem['condition_type'];
  condition_target: number;
}): RewardVaultItem {
  const title = input.title.trim();
  if (!title) throw new Error('Reward title is required.');
  const now = nowIso();
  const res = execute(
    `INSERT INTO reward_vault (title, condition_type, condition_target, is_unlocked, is_claimed, unlocked_at, claimed_at, created_at)
     VALUES (?, ?, ?, 0, 0, NULL, NULL, ?);`,
    [title, input.condition_type, Math.max(1, input.condition_target), now]
  );
  syncUnlockablesAndVault();
  return queryOne<RewardVaultItem>('SELECT * FROM reward_vault WHERE id = ?;', [res.lastId])!;
}

export function claimRewardVaultItem(id: number): void {
  execute('UPDATE reward_vault SET is_claimed = 1, claimed_at = ? WHERE id = ? AND is_unlocked = 1;', [
    nowIso(),
    id,
  ]);
}

export function deleteRewardVaultItem(id: number): void {
  execute('DELETE FROM reward_vault WHERE id = ?;', [id]);
}

export function getCurrentDisciplineAndStreak(todayKey: string = toLocalDateKey()) {
  const sessions = listStudySessions();
  const tasks = listActiveRoadmapTasks();
  const revisions = listRevisions();
  const freezes = getUsedFreezeDateKeys();
  const discipline = computeDisciplineScore({ tasks, revisions, sessions, todayKey });
  const streak = computeMinimumDayStreak({ sessions, freezeDates: freezes, todayKey });
  return { discipline, streak };
}

export function syncUnlockablesAndVault(todayKey: string = toLocalDateKey()): void {
  const progress = getUserProgress();
  const { discipline, streak } = getCurrentDisciplineAndStreak(todayKey);
  const completedMilestonesRow = queryOne<{ count: number }>(
    "SELECT COUNT(*) as count FROM milestones WHERE status = 'completed';"
  );
  const completedMilestones = Number(completedMilestonesRow?.count ?? 0);
  const now = nowIso();

  for (const def of UNLOCKABLE_REWARDS) {
    const res = def.check({
      level: progress.level,
      discipline: discipline.score,
      streak: streak.currentStreak,
    });
    if (res.unlocked) {
      execute('INSERT OR IGNORE INTO rewards (key, unlocked_at) VALUES (?, ?);', [def.key, now]);
    }
  }

  const vaultItems = listRewardVault();
  for (const item of vaultItems) {
    if (item.is_unlocked === 1) continue;
    const met = evaluateVaultCondition(item.condition_type, item.condition_target, {
      level: progress.level,
      discipline: discipline.score,
      completedMilestones,
      streak: streak.currentStreak,
    });
    if (met) {
      execute('UPDATE reward_vault SET is_unlocked = 1, unlocked_at = ? WHERE id = ?;', [
        now,
        item.id,
      ]);
    }
  }
}

export function getRitualForDate(dateKey: string, kind: 'morning' | 'evening'): RitualRecord | null {
  return queryOne<RitualRecord>('SELECT * FROM rituals WHERE date_key = ? AND kind = ?;', [
    dateKey,
    kind,
  ]);
}

export function saveRitual(input: {
  dateKey?: string;
  kind: 'morning' | 'evening';
  plan_note: string;
  where_note: string;
  rating?: number | null;
}) {
  const dateKey = input.dateKey ?? toLocalDateKey();
  const now = nowIso();
  execute(
    `INSERT INTO rituals (date_key, kind, plan_note, where_note, rating, created_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(date_key, kind) DO UPDATE SET plan_note = excluded.plan_note, where_note = excluded.where_note, rating = excluded.rating;`,
    [dateKey, input.kind, input.plan_note.trim(), input.where_note.trim(), input.rating ?? null, now]
  );
  return awardXp({
    eventType: `${input.kind}_ritual`,
    dedupKey: `ritual_${input.kind}_${dateKey}`,
    amount: input.kind === 'morning' ? XP_AWARDS.morningRitual : XP_AWARDS.eveningRitual,
    description: input.kind === 'morning' ? 'Morning ritual completed' : 'Evening ritual completed',
    dateKey,
  });
}

export function getWeeklyPledge(weekStart: string): PledgeRecord | null {
  return queryOne<PledgeRecord>('SELECT * FROM pledges WHERE week_start = ?;', [weekStart]);
}

export function saveWeeklyPledge(weekStart: string, statement: string): PledgeRecord {
  const now = nowIso();
  execute(
    `INSERT INTO pledges (week_start, statement, created_at, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(week_start) DO UPDATE SET statement = excluded.statement, updated_at = excluded.updated_at;`,
    [weekStart, statement.trim(), now, now]
  );
  return getWeeklyPledge(weekStart)!;
}

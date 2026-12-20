import { addDays, isoToLocalDateKey } from '../core/dates';
import type { Revision, RoadmapTask, StudySession } from './models';

export const DAILY_FOCUS_XP_CAP = 200;
export const MIN_FOCUS_SESSION_MINUTES = 10;

export type RankName = 'Aspirant' | 'Challenger' | 'Warrior' | 'Topper' | 'Legend';

export const XP_AWARDS = {
  focusPer10Min: 10,
  taskOnTime: 25,
  revisionDone: 20,
  testLogged: 50,
  mistakeMastered: 15,
  morningRitual: 15,
  eveningRitual: 15,
} as const;

export function xpForLevel(level: number): number {
  const lv = Math.max(1, level);
  // Smoothly increasing quadratic curve: L1->L2 = 120 XP, L2->L3 = 200 XP, etc.
  return Math.round(100 + (lv - 1) * 60 + (lv - 1) * (lv - 1) * 20);
}

export function computeLevelAndRank(totalXp: number): {
  level: number;
  rank: RankName;
  xpIntoLevel: number;
  xpForNextLevel: number;
  progressPercent: number;
} {
  let remaining = Math.max(0, Math.floor(totalXp));
  let level = 1;
  while (remaining >= xpForLevel(level) && level < 100) {
    remaining -= xpForLevel(level);
    level += 1;
  }
  const needed = xpForLevel(level);
  const rank: RankName =
    level >= 25
      ? 'Legend'
      : level >= 15
        ? 'Topper'
        : level >= 9
          ? 'Warrior'
          : level >= 4
            ? 'Challenger'
            : 'Aspirant';

  return {
    level,
    rank,
    xpIntoLevel: remaining,
    xpForNextLevel: needed,
    progressPercent: needed > 0 ? Math.min(100, Math.round((remaining / needed) * 100)) : 0,
  };
}

/**
 * Computes anti-farmed focus session XP. Sessions under 10 minutes earn 0 XP,
 * and total focus XP earned in a single calendar day is capped at DAILY_FOCUS_XP_CAP.
 */
export function computeFocusSessionXp(
  durationSeconds: number,
  alreadyEarnedFocusXpToday: number
): number {
  const minutes = Math.floor(durationSeconds / 60);
  if (minutes < MIN_FOCUS_SESSION_MINUTES) return 0;
  const raw = Math.floor(minutes / 10) * XP_AWARDS.focusPer10Min;
  const remainingAllowance = Math.max(0, DAILY_FOCUS_XP_CAP - alreadyEarnedFocusXpToday);
  return Math.min(raw, remainingAllowance);
}

/**
 * Computes XP for completing a task. Only tasks completed on or before their due date
 * (or undated tasks) earn on-time XP. Never awards XP for edits/deletes.
 */
export function computeTaskCompletionXp(
  dueDate: string | null,
  completedDateKey: string
): number {
  if (!dueDate) return XP_AWARDS.taskOnTime;
  return completedDateKey <= dueDate ? XP_AWARDS.taskOnTime : 10;
}

/**
 * Computes minimum-day study streaks (at least 10 focused minutes per day) and
 * consecutive weekly streak.
 */
export function computeMinimumDayStreak(input: {
  sessions: StudySession[];
  freezeDates: readonly string[];
  todayKey: string;
}): {
  currentStreak: number;
  longestStreak: number;
  weeklyStreak: number;
  todayQualified: boolean;
} {
  const minsByDay = new Map<string, number>();
  for (const s of input.sessions) {
    const dk = isoToLocalDateKey(s.started_at);
    minsByDay.set(dk, (minsByDay.get(dk) ?? 0) + s.duration_seconds / 60);
  }
  const activeDays = new Set<string>();
  for (const [day, mins] of minsByDay.entries()) {
    if (mins >= MIN_FOCUS_SESSION_MINUTES) activeDays.add(day);
  }
  for (const f of input.freezeDates) {
    activeDays.add(f);
  }

  const todayQualified = activeDays.has(input.todayKey);
  let cursor = todayQualified ? input.todayKey : addDays(input.todayKey, -1);
  let currentStreak = 0;
  while (activeDays.has(cursor)) {
    currentStreak += 1;
    cursor = addDays(cursor, -1);
  }

  const sorted = Array.from(activeDays).sort();
  let longestStreak = 0;
  let run = 0;
  let prev = '';
  for (const d of sorted) {
    if (!prev || addDays(prev, 1) === d) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prev = d;
  }

  // Weekly streak: consecutive 7-day blocks ending today with >= 3 qualified days
  let weeklyStreak = 0;
  for (let w = 0; w < 52; w++) {
    let qualifiedInWeek = 0;
    for (let d = 0; d < 7; d++) {
      const dayKey = addDays(input.todayKey, -(w * 7 + d));
      if (activeDays.has(dayKey)) qualifiedInWeek += 1;
    }
    if (qualifiedInWeek >= 3) {
      weeklyStreak += 1;
    } else if (w > 0) {
      break;
    }
  }

  return { currentStreak, longestStreak, weeklyStreak, todayQualified };
}

/**
 * Discipline Score (0-100) over the last 14 days:
 * 40% on-time task rate + 35% consistency + 25% revision punctuality.
 */
export function computeDisciplineScore(input: {
  tasks: RoadmapTask[];
  revisions: Revision[];
  sessions: StudySession[];
  todayKey: string;
}): {
  score: number;
  onTimeTaskRate: number;
  consistencyRate: number;
  revisionPunctuality: number;
  explanation: string;
} {
  const cutoff = addDays(input.todayKey, -13);

  const recentDueTasks = input.tasks.filter(
    (t) => t.due_date != null && t.due_date >= cutoff && t.due_date <= input.todayKey
  );
  const onTimeTasks = recentDueTasks.filter(
    (t) =>
      t.is_completed === 1 &&
      t.completed_at != null &&
      isoToLocalDateKey(t.completed_at) <= t.due_date!
  ).length;
  const onTimeTaskRate =
    recentDueTasks.length > 0 ? Math.round((onTimeTasks / recentDueTasks.length) * 100) : 0;

  const minsByDay = new Map<string, number>();
  for (const s of input.sessions) {
    const dk = isoToLocalDateKey(s.started_at);
    if (dk >= cutoff && dk <= input.todayKey) {
      minsByDay.set(dk, (minsByDay.get(dk) ?? 0) + s.duration_seconds / 60);
    }
  }
  const activeDays = Array.from(minsByDay.values()).filter(
    (m) => m >= MIN_FOCUS_SESSION_MINUTES
  ).length;
  const consistencyRate = Math.min(100, Math.round((activeDays / 14) * 100));

  const recentRevs = input.revisions.filter(
    (r) => r.scheduled_date >= cutoff && r.scheduled_date <= input.todayKey
  );
  const doneRevs = recentRevs.filter((r) => r.is_completed === 1).length;
  const revisionPunctuality =
    recentRevs.length > 0 ? Math.round((doneRevs / recentRevs.length) * 100) : 0;

  const score = Math.round(
    onTimeTaskRate * 0.4 + consistencyRate * 0.35 + revisionPunctuality * 0.25
  );

  return {
    score,
    onTimeTaskRate,
    consistencyRate,
    revisionPunctuality,
    explanation: `Last 14 days: ${onTimeTaskRate}% on-time tasks (${onTimeTasks}/${recentDueTasks.length}), ${consistencyRate}% active days (${activeDays}/14), ${revisionPunctuality}% revisions done (${doneRevs}/${recentRevs.length}).`,
  };
}

export interface GeneratedQuest {
  quest_key: string;
  scope: 'daily' | 'weekly';
  title: string;
  target_value: number;
  current_value: number;
  xp_reward: number;
  period_key: string;
}

/**
 * Generates up to 3 real-data daily quests and 1 weekly challenge.
 */
export function generateRealQuests(input: {
  todayKey: string;
  weekKey: string;
  todayMinutes: number;
  dailyGoalMinutes: number;
  dueRevisionsCount: number;
  completedRevisionsToday: number;
  dueTasksCount: number;
  completedTasksToday: number;
  weeklyMinutes: number;
  weeklyGoalMinutes: number;
}): GeneratedQuest[] {
  const focusTarget = Math.max(25, Math.min(60, Math.round(input.dailyGoalMinutes / 2) || 30));
  const quests: GeneratedQuest[] = [
    {
      quest_key: `daily_focus_${input.todayKey}`,
      scope: 'daily',
      title: `Focus for ${focusTarget} minutes`,
      target_value: focusTarget,
      current_value: Math.min(focusTarget, input.todayMinutes),
      xp_reward: 35,
      period_key: input.todayKey,
    },
    {
      quest_key: `daily_tasks_${input.todayKey}`,
      scope: 'daily',
      title: `Complete ${Math.max(1, Math.min(3, input.dueTasksCount || 1))} roadmap task(s)`,
      target_value: Math.max(1, Math.min(3, input.dueTasksCount || 1)),
      current_value: Math.min(
        Math.max(1, Math.min(3, input.dueTasksCount || 1)),
        input.completedTasksToday
      ),
      xp_reward: 40,
      period_key: input.todayKey,
    },
    {
      quest_key: `daily_revisions_${input.todayKey}`,
      scope: 'daily',
      title: `Clear ${Math.max(1, Math.min(3, input.dueRevisionsCount || 1))} revision(s)`,
      target_value: Math.max(1, Math.min(3, input.dueRevisionsCount || 1)),
      current_value: Math.min(
        Math.max(1, Math.min(3, input.dueRevisionsCount || 1)),
        input.completedRevisionsToday
      ),
      xp_reward: 30,
      period_key: input.todayKey,
    },
    {
      quest_key: `weekly_minutes_${input.weekKey}`,
      scope: 'weekly',
      title: `Log ${Math.max(180, Math.min(input.weeklyGoalMinutes || 420, 600))} focused minutes this week`,
      target_value: Math.max(180, Math.min(input.weeklyGoalMinutes || 420, 600)),
      current_value: Math.min(
        Math.max(180, Math.min(input.weeklyGoalMinutes || 420, 600)),
        input.weeklyMinutes
      ),
      xp_reward: 120,
      period_key: input.weekKey,
    },
  ];

  return quests;
}

export interface UnlockableRewardDef {
  key: string;
  kind: 'theme_accent' | 'avatar_frame' | 'title' | 'streak_freeze';
  title: string;
  description: string;
  requirementLabel: string;
  check: (stats: { level: number; discipline: number; streak: number }) => {
    unlocked: boolean;
    progress: number;
    target: number;
  };
}

export const UNLOCKABLE_REWARDS: readonly UnlockableRewardDef[] = [
  {
    key: 'title_challenger',
    kind: 'title',
    title: 'Consistent Challenger',
    description: 'Profile title earned by reaching Level 3.',
    requirementLabel: 'Reach Level 3',
    check: (s) => ({ unlocked: s.level >= 3, progress: Math.min(3, s.level), target: 3 }),
  },
  {
    key: 'frame_cyan_pulse',
    kind: 'avatar_frame',
    title: 'Cyan Focus Ring',
    description: 'Glowing cyan frame for your Profile avatar.',
    requirementLabel: 'Reach Level 5',
    check: (s) => ({ unlocked: s.level >= 5, progress: Math.min(5, s.level), target: 5 }),
  },
  {
    key: 'freeze_discipline_60',
    kind: 'streak_freeze',
    title: 'Discipline Shield Freeze',
    description: 'Bonus streak freeze earned through consistency.',
    requirementLabel: 'Discipline Score 60+',
    check: (s) => ({
      unlocked: s.discipline >= 60,
      progress: Math.min(60, s.discipline),
      target: 60,
    }),
  },
  {
    key: 'frame_violet_crown',
    kind: 'avatar_frame',
    title: 'Violet Aura Frame',
    description: 'Premium dual-tone avatar frame.',
    requirementLabel: '7-day minimum streak',
    check: (s) => ({ unlocked: s.streak >= 7, progress: Math.min(7, s.streak), target: 7 }),
  },
  {
    key: 'title_topper',
    kind: 'title',
    title: 'Disciplined Scholar',
    description: 'Profile title for disciplined long-run execution.',
    requirementLabel: 'Reach Level 10',
    check: (s) => ({ unlocked: s.level >= 10, progress: Math.min(10, s.level), target: 10 }),
  },
  {
    key: 'freeze_streak_14',
    kind: 'streak_freeze',
    title: 'Iron Habit Freeze',
    description: 'Earned freeze for a 14-day study streak.',
    requirementLabel: '14-day streak',
    check: (s) => ({ unlocked: s.streak >= 14, progress: Math.min(14, s.streak), target: 14 }),
  },
];

export function evaluateVaultCondition(
  conditionType: 'level' | 'discipline' | 'milestones' | 'streak',
  conditionTarget: number,
  stats: { level: number; discipline: number; completedMilestones: number; streak: number }
): boolean {
  if (conditionType === 'level') return stats.level >= conditionTarget;
  if (conditionType === 'discipline') return stats.discipline >= conditionTarget;
  if (conditionType === 'milestones') return stats.completedMilestones >= conditionTarget;
  return stats.streak >= conditionTarget;
}

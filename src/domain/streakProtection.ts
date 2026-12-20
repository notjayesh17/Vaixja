import { addDays, isoToLocalDateKey } from '../core/dates';

export interface ProtectedStreakResult {
  currentStreak: number;
  longestStreak: number;
  activeDays: number;
  protectedDatesUsed: string[];
  missedYesterdayCanFreeze: boolean;
}

/**
 * Computes study streaks taking into account streak-freeze dates that bridge missed days.
 */
export function calculateProtectedStreaks(
  sessionIsoTimestamps: string[],
  frozenDateKeys: string[],
  todayKey: string
): ProtectedStreakResult {
  const studySet = new Set(sessionIsoTimestamps.map((iso) => isoToLocalDateKey(iso)));
  const freezeSet = new Set(frozenDateKeys.filter(Boolean));
  const effectiveSet = new Set<string>([...studySet, ...freezeSet]);

  if (studySet.size === 0) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      activeDays: 0,
      protectedDatesUsed: Array.from(freezeSet),
      missedYesterdayCanFreeze: false,
    };
  }

  const sorted = Array.from(effectiveSet).sort();
  let longest = 0;
  let run = 0;
  let prev: string | null = null;
  for (const day of sorted) {
    if (prev && addDays(prev, 1) === day) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longest) longest = run;
    prev = day;
  }

  let current = 0;
  let cursor = effectiveSet.has(todayKey) ? todayKey : addDays(todayKey, -1);
  if (effectiveSet.has(cursor)) {
    while (effectiveSet.has(cursor)) {
      current += 1;
      cursor = addDays(cursor, -1);
    }
  }

  const yesterday = addDays(todayKey, -1);
  const twoDaysAgo = addDays(todayKey, -2);
  const missedYesterdayCanFreeze =
    !effectiveSet.has(yesterday) && studySet.has(twoDaysAgo);

  return {
    currentStreak: current,
    longestStreak: longest,
    activeDays: studySet.size,
    protectedDatesUsed: Array.from(freezeSet).sort(),
    missedYesterdayCanFreeze,
  };
}

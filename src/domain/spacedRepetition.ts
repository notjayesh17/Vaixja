import { addDays, toLocalDateKey } from '../core/dates';

export function parseRevisionIntervals(raw: string): number[] {
  const parts = raw
    .split(/[\s,;]+/)
    .map((p) => Number(p.trim()))
    .filter((n) => Number.isFinite(n) && n >= 1 && n <= 365)
    .map((n) => Math.floor(n));
  const uniqueSorted = Array.from(new Set(parts)).sort((a, b) => a - b);
  return uniqueSorted.length > 0 ? uniqueSorted : [1, 3, 7, 14, 30];
}

export interface GeneratedRevisionSlot {
  scheduledDate: string;
  intervalDay: number;
  intervalIndex: number;
}

export function generateRevisionSchedule(
  studiedDateKey: string = toLocalDateKey(),
  intervalsRaw: string = '1,3,7,14,30'
): GeneratedRevisionSlot[] {
  const intervals = parseRevisionIntervals(intervalsRaw);
  return intervals.map((day, idx) => ({
    scheduledDate: addDays(studiedDateKey, day),
    intervalDay: day,
    intervalIndex: idx,
  }));
}

export function computeNextRevision(
  completedDateKey: string,
  currentIndex: number,
  intervalsRaw: string
): GeneratedRevisionSlot | null {
  const intervals = parseRevisionIntervals(intervalsRaw);
  const nextIdx = currentIndex + 1;
  if (nextIdx >= intervals.length) return null;
  const intervalDay = intervals[nextIdx];
  return {
    scheduledDate: addDays(completedDateKey, intervalDay),
    intervalDay,
    intervalIndex: nextIdx,
  };
}

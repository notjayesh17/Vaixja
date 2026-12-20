import { addDays, isoToLocalDateKey, toLocalDateKey } from '../core/dates';
import type { Chapter, StudySession, TestRecord, Topic } from './models';

export interface StreakResult {
  currentStreak: number;
  longestStreak: number;
  studiedToday: boolean;
}

export function calculateStreaks(
  sessionStartedAts: string[],
  todayKey: string = toLocalDateKey()
): StreakResult {
  if (sessionStartedAts.length === 0) {
    return { currentStreak: 0, longestStreak: 0, studiedToday: false };
  }

  const uniqueDays = Array.from(
    new Set(sessionStartedAts.map((s) => isoToLocalDateKey(s)))
  ).sort();

  const daySet = new Set(uniqueDays);
  const studiedToday = daySet.has(todayKey);

  let currentStreak = 0;
  let cursor = studiedToday ? todayKey : addDays(todayKey, -1);
  while (daySet.has(cursor)) {
    currentStreak += 1;
    cursor = addDays(cursor, -1);
  }

  let longestStreak = 0;
  let run = 0;
  let prev: string | null = null;
  for (const day of uniqueDays) {
    if (prev && addDays(prev, 1) === day) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prev = day;
  }

  return { currentStreak, longestStreak, studiedToday };
}

export function calculateChapterProgress(
  chapter: Pick<Chapter, 'status'>,
  topics: Pick<Topic, 'is_completed'>[]
): number {
  if (topics.length === 0) {
    if (chapter.status === 'completed' || chapter.status === 'revised') return 100;
    if (chapter.status === 'in_progress') return 50;
    return 0;
  }
  const done = topics.filter((t) => t.is_completed === 1).length;
  return Math.round((done / topics.length) * 100);
}

export function calculateSubjectProgress(
  chapters: Array<{ id: number; status: Chapter['status'] }>,
  topicsByChapter: Map<number, Array<{ is_completed: number }>>
): number {
  if (chapters.length === 0) return 0;
  const sum = chapters.reduce((acc, ch) => {
    const chTopics = topicsByChapter.get(ch.id) || [];
    return acc + calculateChapterProgress(ch, chTopics);
  }, 0);
  return Math.round(sum / chapters.length);
}

export function calculateTestPercentage(obtained: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((obtained / total) * 1000) / 10;
}

export interface ScoreSummary {
  count: number;
  averagePercent: number;
  bestPercent: number;
  worstPercent: number;
  latestPercent: number | null;
}

export function calculateScoreSummary(
  tests: Array<Pick<TestRecord, 'marks_obtained' | 'total_marks' | 'test_date'>>
): ScoreSummary {
  if (tests.length === 0) {
    return { count: 0, averagePercent: 0, bestPercent: 0, worstPercent: 0, latestPercent: null };
  }
  const sorted = [...tests].sort((a, b) => a.test_date.localeCompare(b.test_date));
  const percents = sorted.map((t) => calculateTestPercentage(t.marks_obtained, t.total_marks));
  const sum = percents.reduce((a, b) => a + b, 0);
  return {
    count: tests.length,
    averagePercent: Math.round((sum / percents.length) * 10) / 10,
    bestPercent: Math.max(...percents),
    worstPercent: Math.min(...percents),
    latestPercent: percents[percents.length - 1],
  };
}

export function calculateDailyMinutesSeries(
  sessions: Array<Pick<StudySession, 'started_at' | 'duration_seconds'>>,
  endDateKey: string,
  daysCount: number
): Array<{ date: string; minutes: number }> {
  const buckets = new Map<string, number>();
  for (let i = daysCount - 1; i >= 0; i--) {
    buckets.set(addDays(endDateKey, -i), 0);
  }
  for (const s of sessions) {
    const key = isoToLocalDateKey(s.started_at);
    if (buckets.has(key)) {
      buckets.set(key, (buckets.get(key) || 0) + s.duration_seconds / 60);
    }
  }
  return Array.from(buckets.entries()).map(([date, mins]) => ({
    date,
    minutes: Math.round(mins),
  }));
}

export function calculateBestStudyHours(
  sessions: Array<Pick<StudySession, 'started_at' | 'duration_seconds'>>
): Array<{ hour: number; label: string; minutes: number }> {
  const totals = new Array<number>(24).fill(0);
  for (const s of sessions) {
    const dt = new Date(s.started_at);
    if (!Number.isNaN(dt.getTime())) {
      totals[dt.getHours()] += s.duration_seconds / 60;
    }
  }
  return totals.map((mins, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}:00`,
    minutes: Math.round(mins),
  }));
}

export function calculateTaskCompletionRate(
  tasks: Array<{ is_completed: number }>
): { completed: number; total: number; ratePercent: number } {
  const total = tasks.length;
  const completed = tasks.filter((t) => t.is_completed === 1).length;
  return {
    completed,
    total,
    ratePercent: total === 0 ? 0 : Math.round((completed / total) * 100),
  };
}

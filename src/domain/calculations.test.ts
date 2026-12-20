import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBestStudyHours,
  calculateChapterProgress,
  calculateDailyMinutesSeries,
  calculateScoreSummary,
  calculateStreaks,
  calculateSubjectProgress,
  calculateTaskCompletionRate,
  calculateTestPercentage,
} from './calculations';
import {
  computeNextRevision,
  generateRevisionSchedule,
  parseRevisionIntervals,
} from './spacedRepetition';
import {
  computeDisplaySeconds,
  computeElapsedSeconds,
  getNextPomodoroPhase,
  isPomodoroComplete,
} from './timerLogic';
import { evaluateUnlocks } from './achievementsLogic';
import { escapeCsvCell, rowsToCsv } from './csvExport';
import type { ActiveTimerState } from './models';

test('parseRevisionIntervals deduplicates, sorts, and falls back when invalid', () => {
  assert.deepEqual(parseRevisionIntervals('30, 1, 7, 3, 7, 14'), [1, 3, 7, 14, 30]);
  assert.deepEqual(parseRevisionIntervals('invalid'), [1, 3, 7, 14, 30]);
});

test('generateRevisionSchedule and computeNextRevision produce accurate dates', () => {
  const slots = generateRevisionSchedule('2026-12-01', '1,3,7');
  assert.equal(slots.length, 3);
  assert.equal(slots[0].scheduledDate, '2026-12-02');
  assert.equal(slots[1].scheduledDate, '2026-12-04');
  assert.equal(slots[2].scheduledDate, '2026-12-08');

  const next = computeNextRevision('2026-12-04', 1, '1,3,7');
  assert.ok(next);
  assert.equal(next.intervalDay, 7);
  assert.equal(next.scheduledDate, '2026-12-11');
  assert.equal(computeNextRevision('2026-12-11', 2, '1,3,7'), null);
});

test('calculateStreaks handles empty, current active, yesterday active, and longest streak', () => {
  assert.deepEqual(calculateStreaks([], '2026-12-19'), {
    currentStreak: 0,
    longestStreak: 0,
    studiedToday: false,
  });

  const active = calculateStreaks(
    [
      '2026-12-10T10:00:00',
      '2026-12-11T10:00:00',
      '2026-12-12T10:00:00',
      '2026-12-13T10:00:00',
      '2026-12-18T10:00:00',
      '2026-12-19T08:00:00',
      '2026-12-19T14:00:00',
    ],
    '2026-12-19'
  );
  assert.equal(active.studiedToday, true);
  assert.equal(active.currentStreak, 2);
  assert.equal(active.longestStreak, 4);

  const yesterdayOnly = calculateStreaks(['2026-12-18T10:00:00'], '2026-12-19');
  assert.equal(yesterdayOnly.studiedToday, false);
  assert.equal(yesterdayOnly.currentStreak, 1);
});

test('chapter and subject progress compute from topics when present', () => {
  assert.equal(calculateChapterProgress({ status: 'completed' }, []), 100);
  assert.equal(calculateChapterProgress({ status: 'in_progress' }, []), 50);
  assert.equal(
    calculateChapterProgress({ status: 'not_started' }, [
      { is_completed: 1 },
      { is_completed: 0 },
      { is_completed: 1 },
      { is_completed: 1 },
    ]),
    75
  );

  const map = new Map<number, Array<{ is_completed: number }>>();
  map.set(1, [{ is_completed: 1 }, { is_completed: 0 }]); // 50%
  map.set(2, []); // completed -> 100%
  assert.equal(
    calculateSubjectProgress(
      [
        { id: 1, status: 'in_progress' },
        { id: 2, status: 'completed' },
      ],
      map
    ),
    75
  );
});

test('score summary calculates percentage, average, best, worst, and latest accurately', () => {
  assert.equal(calculateTestPercentage(45, 50), 90);
  assert.equal(calculateTestPercentage(10, 0), 0);
  const summary = calculateScoreSummary([
    { marks_obtained: 40, total_marks: 50, test_date: '2026-12-01' }, // 80%
    { marks_obtained: 95, total_marks: 100, test_date: '2026-12-05' }, // 95%
    { marks_obtained: 15, total_marks: 25, test_date: '2026-12-03' }, // 60%
  ]);
  assert.equal(summary.count, 3);
  assert.equal(summary.bestPercent, 95);
  assert.equal(summary.worstPercent, 60);
  assert.equal(summary.latestPercent, 95);
  assert.equal(summary.averagePercent, 78.3);
});

test('daily series, best hours, and task completion rate', () => {
  const series = calculateDailyMinutesSeries(
    [{ started_at: '2026-12-19T09:30:00', duration_seconds: 1800 }],
    '2026-12-19',
    3
  );
  assert.equal(series.length, 3);
  assert.equal(series[2].minutes, 30);

  const hours = calculateBestStudyHours([
    { started_at: '2026-12-19T09:15:00', duration_seconds: 3600 },
  ]);
  assert.equal(hours[9].minutes, 60);

  assert.deepEqual(
    calculateTaskCompletionRate([{ is_completed: 1 }, { is_completed: 0 }, { is_completed: 1 }]),
    { completed: 2, total: 3, ratePercent: 67 }
  );
});

test('timer persistence math recovers elapsed time after reload/app kill', () => {
  const state: ActiveTimerState = {
    id: 1,
    is_running: 1,
    is_paused: 0,
    mode: 'pomodoro',
    phase: 'focus',
    subject_id: null,
    chapter_id: null,
    task_id: null,
    roadmap_task_id: null,
    started_at_ms: 1000000,
    accumulated_seconds: 300,
    target_seconds: 1500,
    pomodoro_round: 1,
    updated_at: '2026-12-19T00:00:00Z',
  };

  assert.equal(computeElapsedSeconds(state, 1060000), 360);
  assert.equal(computeDisplaySeconds(state, 1060000), 1140);
  assert.equal(isPomodoroComplete(state, 1060000), false);
  assert.equal(isPomodoroComplete(state, 2200000), true);

  assert.deepEqual(getNextPomodoroPhase('focus', 4, 4), { nextPhase: 'long_break', nextRound: 4 });
  assert.deepEqual(getNextPomodoroPhase('short_break', 1, 4), { nextPhase: 'focus', nextRound: 2 });
});

test('achievement evaluator unlocks eligible achievements without duplicates', () => {
  const unlocks = evaluateUnlocks(new Set(['first_session']), {
    sessionCount: 5,
    totalHours: 6,
    currentStreak: 3,
    longestStreak: 3,
    completedTasks: 1,
    completedChapters: 1,
    completedRevisions: 0,
    testCount: 1,
    bestTestPercentage: 92,
    masteredMistakes: 0,
    noteCount: 0,
  });
  assert.ok(unlocks.includes('hours_5'));
  assert.ok(unlocks.includes('streak_3'));
  assert.ok(unlocks.includes('test_score_90'));
  assert.ok(!unlocks.includes('first_session'));
});

test('csv serializer escapes quotes, commas, and newlines safely', () => {
  assert.equal(escapeCsvCell('a, "b"\nc'), '"a, ""b""\nc"');
  const csv = rowsToCsv([{ title: 'Quiz, 1', score: 90 }]);
  assert.equal(csv, 'title,score\r\n"Quiz, 1",90');
});

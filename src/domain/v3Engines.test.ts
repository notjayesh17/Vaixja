import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOTIVATION_LINES,
  formatMotivationDisplay,
  getDailyMotivationLine,
  pickNextNoRepeatLine,
} from './motivationLogic';
import {
  buildRecoveryPlan,
  buildWidgetSnapshot,
  computeExamPace,
  computeNextAction,
  computeReadinessScore,
  computeStudyCapacity,
  computeWeakAreas,
} from './examEngines';
import {
  DAILY_FOCUS_XP_CAP,
  computeDisciplineScore,
  computeFocusSessionXp,
  computeLevelAndRank,
  computeMinimumDayStreak,
  computeTaskCompletionXp,
  evaluateVaultCondition,
  xpForLevel,
} from './gamificationEngine';
import {
  analyzeMockAttempt,
  computeMockTrendInsights,
} from './mockAnalysisEngine';
import {
  parseAnkiFlashcards,
  parseDelimitedRows,
  parseIcsCalendar,
  parseTestScoresCsv,
} from './importCenterParsers';
import { TUTOR_INTENTS, buildTutorAnswer } from './tutorEngine';
import type { Chapter, Mistake, Revision, RoadmapTask, StudySession, Subject, TestRecord, Topic } from './models';

const makeSession = (started_at: string, duration_seconds: number, id = 1): StudySession => ({
  id,
  subject_id: null,
  chapter_id: null,
  task_id: null,
  roadmap_task_id: null,
  mode: 'pomodoro',
  started_at,
  ended_at: started_at,
  duration_seconds,
  notes: '',
  focus_rating: null,
  is_manual: 0,
  is_interrupted: 0,
  created_at: started_at,
  updated_at: started_at,
});

const makeSubject = (id: number, name: string, color = '#7C5CFF'): Subject => ({
  id,
  name,
  color,
  icon: 'book',
  target_hours: 10,
  sort_order: 0,
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
});

const makeChapter = (
  id: number,
  subject_id: number,
  name: string,
  status: Chapter['status'] = 'not_started',
  difficulty: Chapter['difficulty'] = 'medium'
): Chapter => ({
  id,
  subject_id,
  name,
  difficulty,
  status,
  sort_order: 0,
  last_studied_at: null,
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
});

const makeTopic = (id: number, chapter_id: number, name: string, is_completed: number): Topic => ({
  id,
  chapter_id,
  name,
  is_completed,
  sort_order: 0,
  last_studied_at: null,
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
});

const makeRevision = (
  id: number,
  subject_id: number,
  chapter_id: number,
  scheduled_date: string,
  is_completed: number
): Revision => ({
  id,
  subject_id,
  chapter_id,
  topic_id: null,
  interval_day: 3,
  interval_index: 1,
  scheduled_date,
  is_completed,
  completed_at: is_completed ? `${scheduled_date}T10:00:00.000Z` : null,
  notes: '',
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
});

const makeTask = (
  id: number,
  title: string,
  due_date: string | null,
  priority: RoadmapTask['priority'] = 'medium',
  estimated_minutes = 30,
  is_completed = 0,
  completed_at: string | null = null
): RoadmapTask => ({
  id,
  milestone_id: 1,
  subject_id: 1,
  chapter_id: null,
  title,
  notes: '',
  due_date,
  due_time: null,
  estimated_minutes,
  priority,
  repeat_rule: 'none',
  reminder_enabled: 0,
  is_completed,
  completed_at,
  sort_order: 0,
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
});

test('motivationLogic: 36 bundled lines, zero emojis, deterministic daily line, no-repeat full cycle', () => {
  assert.equal(MOTIVATION_LINES.length, 36);
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const line of MOTIVATION_LINES) {
    assert.ok(line.en.length > 0 && line.hinglish.length > 0);
    assert.equal(emojiRegex.test(line.en), false, `Emoji found in EN line ${line.id}`);
    assert.equal(emojiRegex.test(line.hinglish), false, `Emoji found in Hinglish line ${line.id}`);
  }

  const d1 = getDailyMotivationLine('2026-12-20');
  const d2 = getDailyMotivationLine('2026-12-20');
  assert.equal(d1.id, d2.id);

  const shown: number[] = [];
  for (let i = 0; i < 36; i++) {
    const res = pickNextNoRepeatLine(shown, () => 0);
    assert.equal(res.resetCycle, false);
    assert.equal(shown.includes(res.line.id), false);
    shown.push(res.line.id);
  }
  const reset = pickNextNoRepeatLine(shown, () => 0);
  assert.equal(reset.resetCycle, true);

  assert.equal(formatMotivationDisplay(d1, 'en').secondary, null);
  assert.equal(formatMotivationDisplay(d1, 'hinglish').primary, d1.hinglish);
  assert.equal(formatMotivationDisplay(d1, 'both').secondary, d1.hinglish);
});

test('examEngines: computeStudyCapacity blends observed sessions with onboarding target', () => {
  const today = '2026-12-20';
  const sparse = computeStudyCapacity({ sessions: [], onboardingDailyHours: 3, todayKey: today });
  assert.equal(sparse.averageDailyMinutes, 180);

  const sessions = [
    makeSession('2026-12-18T08:00:00.000Z', 7200, 1),
    makeSession('2026-12-19T08:00:00.000Z', 3600, 2),
    makeSession('2026-12-20T08:00:00.000Z', 5400, 3),
  ];
  const blended = computeStudyCapacity({ sessions, onboardingDailyHours: 2, todayKey: today });
  assert.equal(blended.sessionsCounted, 3);
  assert.ok(blended.averageDailyMinutes > 0);
});

test('examEngines: computeReadinessScore excludes missing components and renormalizes weights', () => {
  const empty = computeReadinessScore({
    chapters: [],
    topics: [],
    revisions: [],
    tests: [],
    sessions: [],
    todayKey: '2026-12-20',
  });
  assert.equal(empty.score, null);
  assert.equal(empty.activeCount, 0);

  const partial = computeReadinessScore({
    chapters: [makeChapter(1, 1, 'Ch1', 'completed'), makeChapter(2, 1, 'Ch2', 'not_started')],
    topics: [],
    revisions: [],
    tests: [
      {
        id: 1,
        subject_id: 1,
        title: 'Mock 1',
        test_date: '2026-12-15',
        marks_obtained: 80,
        total_marks: 100,
        duration_minutes: 180,
        test_type: 'mock',
        remarks: '',
        created_at: '',
        updated_at: '',
      } satisfies TestRecord,
    ],
    sessions: [],
    todayKey: '2026-12-20',
  });
  assert.equal(partial.activeCount, 2);
  const effectiveSum = partial.components.reduce((acc, c) => acc + c.effectiveWeight, 0);
  assert.ok(Math.abs(effectiveSum - 1) < 0.001);
  assert.ok(partial.score !== null && partial.score >= 50 && partial.score <= 80);
});

test('examEngines: computeNextAction follows explicit priority order', () => {
  const subj = makeSubject(1, 'Physics');
  const chap = makeChapter(1, 1, 'Electrostatics', 'in_progress', 'hard');

  const revFirst = computeNextAction({
    todayKey: '2026-12-20',
    revisions: [makeRevision(10, 1, 1, '2026-12-18', 0)],
    roadmapTasks: [makeTask(1, 'Due task', '2026-12-20', 'urgent')],
    chapters: [chap],
    subjects: [subj],
  });
  assert.equal(revFirst.kind, 'revision');
  assert.equal(revFirst.id, 10);

  const taskNext = computeNextAction({
    todayKey: '2026-12-20',
    revisions: [],
    roadmapTasks: [
      makeTask(1, 'Low priority', '2026-12-20', 'low'),
      makeTask(2, 'Urgent task', '2026-12-20', 'urgent'),
    ],
    chapters: [chap],
    subjects: [subj],
  });
  assert.equal(taskNext.kind, 'task');
  assert.equal(taskNext.id, 2);
});

test('examEngines: buildRecoveryPlan, computeWeakAreas, computeExamPace, and widget snapshot', () => {
  const recovery = buildRecoveryPlan({
    tasks: [makeTask(1, 'Missed 1', '2026-12-18', 'high', 60), makeTask(2, 'Missed 2', '2026-12-19', 'medium', 60)],
    todayKey: '2026-12-20',
    dailyCapacityMinutes: 90,
  });
  assert.equal(recovery.moves.length, 2);
  assert.ok(recovery.moves.every((m) => m.newDate >= '2026-12-20'));

  const weak = computeWeakAreas({
    subjects: [makeSubject(1, 'Math')],
    chapters: [makeChapter(1, 1, 'Calculus', 'in_progress', 'hard')],
    mistakes: [
      {
        id: 1,
        subject_id: 1,
        chapter_id: 1,
        test_id: null,
        question: 'Q1',
        wrong_answer: 'A',
        correct_answer: 'B',
        reason: 'Missed formula',
        category: 'concept_gap',
        image_blob_key: null,
        is_mastered: 0,
        mastered_at: null,
        review_count: 0,
        created_at: '',
        updated_at: '',
      } satisfies Mistake,
    ],
    revisions: [makeRevision(1, 1, 1, '2026-12-18', 0)],
    todayKey: '2026-12-20',
  });
  assert.equal(weak.length, 1);
  assert.ok(weak[0].score > 30);

  const pace = computeExamPace({
    examName: 'JEE',
    examDate: '2026-12-30',
    todayKey: '2026-12-20',
    chapters: [makeChapter(1, 1, 'C1', 'not_started'), makeChapter(2, 1, 'C2', 'completed')],
    topics: [makeTopic(1, 1, 'T1', 0)],
    dailyCapacityMinutes: 120,
  });
  assert.equal(pace.remainingChapters, 1);
  assert.equal(pace.daysLeft, 10);

  const emptySnap = buildWidgetSnapshot({
    nextAction: {
      kind: 'empty',
      id: null,
      title: 'Empty',
      reason: '',
      estimatedMinutes: 25,
      subjectId: null,
      chapterId: null,
      subjectColor: '#7C5CFF',
      route: 'roadmap',
    },
    todayTasks: [],
    todayMinutes: 0,
    dailyGoalMinutes: 120,
    streakDays: 0,
    readinessScore: null,
    nearestExam: null,
    nowIso: '2026-12-20T00:00:00.000Z',
  });
  assert.ok(emptySnap.emptyMessage !== null);
});

test('gamificationEngine: XP anti-farming, levels, minimum-day streak, discipline, and vault', () => {
  assert.equal(computeFocusSessionXp(9 * 60, 0), 0); // Under 10 min earns 0 XP
  assert.equal(computeFocusSessionXp(25 * 60, 0), 20);
  assert.equal(computeFocusSessionXp(60 * 60, DAILY_FOCUS_XP_CAP - 15), 15);
  assert.equal(computeFocusSessionXp(60 * 60, DAILY_FOCUS_XP_CAP), 0);

  assert.equal(computeTaskCompletionXp('2026-12-20', '2026-12-20'), 25);
  assert.equal(computeTaskCompletionXp('2026-12-19', '2026-12-20'), 10);

  assert.ok(xpForLevel(2) > xpForLevel(1));
  const lv = computeLevelAndRank(500);
  assert.ok(lv.level >= 2);
  assert.equal(lv.rank, 'Aspirant');

  const streak = computeMinimumDayStreak({
    sessions: [
      makeSession('2026-12-18T10:00:00.000Z', 600, 1), // 10m qualifies
      makeSession('2026-12-19T10:00:00.000Z', 300, 2), // 5m does NOT qualify
      makeSession('2026-12-20T10:00:00.000Z', 900, 3), // 15m qualifies
    ],
    freezeDates: [],
    todayKey: '2026-12-20',
  });
  assert.equal(streak.todayQualified, true);
  assert.equal(streak.currentStreak, 1);
  assert.equal(streak.longestStreak, 1);

  const disc = computeDisciplineScore({
    tasks: [makeTask(1, 'On time', '2026-12-19', 'medium', 30, 1, '2026-12-19T10:00:00.000Z')],
    revisions: [makeRevision(1, 1, 1, '2026-12-19', 1)],
    sessions: [makeSession('2026-12-20T10:00:00.000Z', 1800, 1)],
    todayKey: '2026-12-20',
  });
  assert.ok(disc.score >= 50);

  assert.equal(
    evaluateVaultCondition('level', 3, { level: 3, discipline: 0, completedMilestones: 0, streak: 0 }),
    true
  );
  assert.equal(
    evaluateVaultCondition('streak', 7, { level: 1, discipline: 0, completedMilestones: 0, streak: 5 }),
    false
  );
});

test('mockAnalysisEngine: scoring, error breakdown, section flags, and trend min-3 threshold', () => {
  const analysis = analyzeMockAttempt({
    scheme: { marksCorrect: 4, marksNegative: 1 },
    sections: [],
    questions: [
      { question_number: 1, section_name: 'Physics', subject_id: 1, chapter_id: null, topic_id: null, result: 'correct', time_seconds: 60, error_type: null },
      { question_number: 2, section_name: 'Physics', subject_id: 1, chapter_id: null, topic_id: null, result: 'wrong', time_seconds: 240, error_type: 'silly_mistake' },
      { question_number: 3, section_name: 'Chemistry', subject_id: 2, chapter_id: null, topic_id: null, result: 'correct', time_seconds: 40, error_type: null },
      { question_number: 4, section_name: 'Chemistry', subject_id: 2, chapter_id: null, topic_id: null, result: 'correct', time_seconds: 50, error_type: null },
      { question_number: 5, section_name: 'Physics', subject_id: 1, chapter_id: null, topic_id: null, result: 'unattempted', time_seconds: 10, error_type: 'not_studied' },
    ],
  });

  assert.equal(analysis.correct, 3);
  assert.equal(analysis.wrong, 1);
  assert.equal(analysis.unattempted, 1);
  assert.equal(analysis.netScore, 11); // 3*4 - 1*1
  assert.equal(analysis.recoverableMarks, 5); // silly_mistake: 4 + 1
  assert.ok(analysis.sectionStats.some((s) => s.flag === 'best'));
  assert.ok(analysis.sectionStats.some((s) => s.flag === 'weakest'));

  const tooFew = computeMockTrendInsights([50, 60]);
  assert.equal(tooFew.ready, false);

  const enough = computeMockTrendInsights([50, 60, 72]);
  assert.equal(enough.ready, true);
  assert.ok(enough.latestVsAverage > 0);
  assert.equal(enough.personalBestPercent, 72);
});

test('importCenterParsers: quoted multiline Anki CSV with BOM/HTML, bounded ICS RRULE, and scores CSV', () => {
  const rows = parseDelimitedRows('\uFEFFFront,Back\n"Line 1\nLine 2","<b>Ans</b> &amp; <i>more</i>"');
  assert.equal(rows.length, 2);

  const anki = parseAnkiFlashcards('\uFEFFFront\tBack\tTags\n"Q with\nnewline"\t"<b>Answer</b>"\t"phy,em"');
  assert.equal(anki.cards.length, 1);
  assert.equal(anki.cards[0].front, 'Q with\nnewline');
  assert.equal(anki.cards[0].back, 'Answer');
  assert.deepEqual(anki.cards[0].tags, ['phy', 'em']);

  const ics = parseIcsCalendar(
    [
      'BEGIN:VCALENDAR',
      'BEGIN:VEVENT',
      'UID:mock-1',
      'DTSTART;VALUE=DATE:20270101',
      'RRULE:FREQ=WEEKLY;COUNT=5',
      'SUMMARY:Weekly Mock',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\n'),
    3
  );
  assert.equal(ics.events.length, 3);
  assert.equal(ics.events[2].truncatedRecurrence, true);

  const scores = parseTestScoresCsv('title,date,score,total,subject\nMock A,2026-12-10,180,300,JEE');
  assert.equal(scores.rows.length, 1);
  assert.equal(scores.rows[0].marks, 180);
  assert.equal(scores.rows[0].total, 300);
});

test('tutorEngine: all 7 fixed intents return structured answers', () => {
  assert.equal(TUTOR_INTENTS.length, 7);
  const ctx = {
    todayKey: '2026-12-20',
    nextAction: {
      kind: 'task' as const,
      id: 1,
      title: 'Finish Optics',
      reason: 'Due today.',
      estimatedMinutes: 45,
      subjectId: 1,
      chapterId: null,
      subjectColor: '#7C5CFF',
      route: 'timer' as const,
    },
    pace: null,
    readiness: { score: 62, components: [], activeCount: 2, summaryNote: '' },
    weakAreas: [],
    overdueTasksCount: 2,
    dueRevisionsCount: 1,
    dueRevisionNames: ['Optics'],
    weekMinutes: 180,
    weeklyGoalMinutes: 600,
    completedTasksThisWeek: 3,
    streakDays: 4,
    examDate: '2027-02-01',
    examName: 'Mock Exam',
    lastMockTitle: null,
    lastMockSummary: null,
  };
  for (const meta of TUTOR_INTENTS) {
    const answer = buildTutorAnswer(meta.key, ctx);
    assert.equal(answer.intent, meta.key);
    assert.ok(answer.title.length > 0);
    assert.ok(answer.body.length > 0);
    assert.ok(answer.actions.length > 0);
  }
});

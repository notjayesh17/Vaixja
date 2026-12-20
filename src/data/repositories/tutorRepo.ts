import { execute, queryAll } from '../db';
import { isoToLocalDateKey, nowIso, startOfWeek, toLocalDateKey } from '../../core/dates';
import {
  computeExamPace,
  computeNextAction,
  computeReadinessScore,
  computeStudyCapacity,
  computeWeakAreas,
} from '../../domain/examEngines';
import { computeMinimumDayStreak } from '../../domain/gamificationEngine';
import { analyzeMockAttempt } from '../../domain/mockAnalysisEngine';
import { buildTutorAnswer, type TutorAnswer, type TutorIntentKey } from '../../domain/tutorEngine';
import { getActiveExamProfile } from './examProfilesRepo';
import { listChapters, listSubjects, listTopics } from './subjectsRepo';
import { listActiveRoadmapTasks } from './roadmapRepo';
import { listRevisions } from './revisionsRepo';
import { listStudySessions } from './sessionsRepo';
import { listTests } from './testsRepo';
import { listMistakes } from './mistakesRepo';
import { getGoals, getUsedFreezeDateKeys } from './goalsRepo';
import { getSettings } from './settingsRepo';
import { getMockAttemptDetail, listMockAttempts } from './mockAnalysisRepo';
import type { TutorHistoryRecord } from '../../domain/models';

export function listTutorHistory(limit = 15): TutorHistoryRecord[] {
  return queryAll<TutorHistoryRecord>('SELECT * FROM tutor_history ORDER BY id DESC LIMIT ?;', [
    limit,
  ]);
}

export function clearTutorHistory(): void {
  execute('DELETE FROM tutor_history;');
}

export function askOfflineTutor(intent: TutorIntentKey): TutorAnswer {
  const todayKey = toLocalDateKey();
  const settings = getSettings();
  const goals = getGoals();
  const exam = getActiveExamProfile();
  const subjects = listSubjects();
  const chapters = listChapters();
  const topics = listTopics();
  const tasks = listActiveRoadmapTasks();
  const revisions = listRevisions();
  const sessions = listStudySessions();
  const tests = listTests();
  const mistakes = listMistakes();
  const freezes = getUsedFreezeDateKeys();

  const capacity = computeStudyCapacity({
    sessions,
    onboardingDailyHours: exam?.daily_hours ?? 3,
    todayKey,
  });
  const weakAreas = computeWeakAreas({ subjects, chapters, mistakes, revisions, todayKey });
  const readiness = computeReadinessScore({
    chapters,
    topics,
    revisions,
    tests,
    sessions,
    todayKey,
  });
  const nextAction = computeNextAction({
    todayKey,
    revisions,
    roadmapTasks: tasks,
    chapters,
    subjects,
    weakTopics: weakAreas,
  });
  const pace = exam
    ? computeExamPace({
        examName: exam.name,
        examDate: exam.exam_date,
        todayKey,
        chapters,
        topics,
        dailyCapacityMinutes: capacity.averageDailyMinutes,
      })
    : null;
  const streak = computeMinimumDayStreak({ sessions, freezeDates: freezes, todayKey });

  const weekStart = startOfWeek(todayKey, settings.week_start_day ?? 1);
  const weekMinutes = Math.round(
    sessions
      .filter((s) => {
        const dk = isoToLocalDateKey(s.started_at);
        return dk >= weekStart && dk <= todayKey;
      })
      .reduce((a, s) => a + s.duration_seconds, 0) / 60
  );
  const completedTasksThisWeek = tasks.filter(
    (t) =>
      t.is_completed === 1 &&
      t.completed_at &&
      isoToLocalDateKey(t.completed_at) >= weekStart &&
      isoToLocalDateKey(t.completed_at) <= todayKey
  ).length;
  const overdueTasksCount = tasks.filter(
    (t) => t.is_completed === 0 && t.due_date != null && t.due_date < todayKey
  ).length;
  const dueRevs = revisions.filter((r) => r.is_completed === 0 && r.scheduled_date <= todayKey);
  const chapMap = new Map(chapters.map((c) => [c.id, c.name]));

  const latestMock = listMockAttempts()[0] ?? null;
  const mockDetail = latestMock ? getMockAttemptDetail(latestMock.id) : null;
  const lastMockSummary =
    mockDetail && latestMock
      ? analyzeMockAttempt({
          scheme: {
            marksCorrect: latestMock.marks_correct,
            marksNegative: latestMock.marks_negative,
          },
          sections: mockDetail.sections,
          questions: mockDetail.questions,
        })
      : null;

  const answer = buildTutorAnswer(intent, {
    todayKey,
    nextAction,
    pace,
    readiness,
    weakAreas,
    overdueTasksCount,
    dueRevisionsCount: dueRevs.length,
    dueRevisionNames: dueRevs.map((r) => chapMap.get(r.chapter_id) ?? 'Chapter'),
    weekMinutes,
    weeklyGoalMinutes: goals.weekly_minutes,
    completedTasksThisWeek,
    streakDays: streak.currentStreak,
    examDate: exam?.exam_date ?? null,
    examName: exam?.name ?? null,
    lastMockTitle: latestMock?.title ?? null,
    lastMockSummary,
  });

  execute(
    `INSERT INTO tutor_history (intent, title, body, numbers_json, created_at)
     VALUES (?, ?, ?, ?, ?);`,
    [intent, answer.title, answer.body, JSON.stringify(answer.numbers), nowIso()]
  );

  return answer;
}

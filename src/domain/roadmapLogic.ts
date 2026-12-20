import { addDays, daysBetween, parseLocalDate } from '../core/dates';
import type { Difficulty, RoadmapTask, TaskDependency } from './models';

export interface AutoScheduleChapterInput {
  chapterId: number;
  subjectId: number;
  subjectName: string;
  subjectColor: string;
  chapterName: string;
  difficulty: Difficulty;
  estimatedHours?: number;
}

export interface AutoScheduleParams {
  chapters: AutoScheduleChapterInput[];
  startDate: string;
  endDate: string;
  availableWeekdays: number[]; // 0=Sun..6=Sat
  hoursPerWeek: number;
}

export interface ScheduledMilestoneDraft {
  title: string;
  subjectId: number;
  chapterId: number;
  targetDate: string;
  tasks: Array<{
    title: string;
    dueDate: string;
    estimatedMinutes: number;
    priority: 'low' | 'medium' | 'high';
    subjectId: number;
    chapterId: number;
  }>;
}

export interface ScheduledPhaseDraft {
  name: string;
  startDate: string;
  endDate: string;
  color: string;
  milestones: ScheduledMilestoneDraft[];
}

function difficultyWeight(d: Difficulty): number {
  if (d === 'hard') return 2.2;
  if (d === 'medium') return 1.5;
  return 1.0;
}

function difficultyPriority(d: Difficulty): 'low' | 'medium' | 'high' {
  if (d === 'hard') return 'high';
  if (d === 'medium') return 'medium';
  return 'low';
}

export function getAvailableDates(
  startDate: string,
  endDate: string,
  weekdays: number[]
): string[] {
  const allowed = new Set(weekdays.length > 0 ? weekdays : [1, 2, 3, 4, 5]);
  const span = Math.max(0, Math.min(365, daysBetween(startDate, endDate)));
  const out: string[] = [];
  for (let i = 0; i <= span; i++) {
    const key = addDays(startDate, i);
    if (allowed.has(parseLocalDate(key).getDay())) {
      out.push(key);
    }
  }
  return out.length > 0 ? out : [startDate];
}

export function generateAutoSchedule(params: AutoScheduleParams): ScheduledPhaseDraft[] {
  const { chapters, startDate, endDate, availableWeekdays, hoursPerWeek } = params;
  if (chapters.length === 0) return [];

  const dates = getAvailableDates(startDate, endDate, availableWeekdays);
  const safeDaysPerWeek = Math.max(1, availableWeekdays.length || 5);
  const dailyMinutesBudget = Math.max(30, Math.round((hoursPerWeek * 60) / safeDaysPerWeek));

  const weighted = chapters.map((ch) => ({
    ...ch,
    weight: ch.estimatedHours && ch.estimatedHours > 0 ? ch.estimatedHours : difficultyWeight(ch.difficulty),
  }));
  const totalWeight = weighted.reduce((acc, w) => acc + w.weight, 0) || 1;

  // Split chapters into Foundation (60%), Practice (25%), and Revision (15%) if enough dates exist
  const totalDates = dates.length;
  const fEndIdx = Math.max(0, Math.min(totalDates - 1, Math.floor(totalDates * 0.65) - 1));
  const pEndIdx = Math.max(fEndIdx, Math.min(totalDates - 1, Math.floor(totalDates * 0.85) - 1));

  const foundationMilestones: ScheduledMilestoneDraft[] = [];
  let cursor = 0;

  for (const ch of weighted) {
    const sliceCount = Math.max(1, Math.round((ch.weight / totalWeight) * (fEndIdx + 1)));
    const startIdx = Math.min(cursor, totalDates - 1);
    const endIdx = Math.min(totalDates - 1, startIdx + sliceCount - 1);
    const studyMinutes = Math.max(45, Math.round(ch.weight * 90));
    const sessionCount = Math.max(1, Math.min(4, Math.ceil(studyMinutes / dailyMinutesBudget)));
    const perSessionMins = Math.max(25, Math.round(studyMinutes / sessionCount));

    const tasks: ScheduledMilestoneDraft['tasks'] = [];
    for (let s = 0; s < sessionCount; s++) {
      const idx =
        sessionCount === 1
          ? endIdx
          : Math.min(totalDates - 1, startIdx + Math.round((s / (sessionCount - 1)) * (endIdx - startIdx)));
      tasks.push({
        title:
          sessionCount === 1
            ? `Study ${ch.chapterName}`
            : `${ch.chapterName} — Part ${s + 1}/${sessionCount}`,
        dueDate: dates[idx],
        estimatedMinutes: perSessionMins,
        priority: difficultyPriority(ch.difficulty),
        subjectId: ch.subjectId,
        chapterId: ch.chapterId,
      });
    }

    foundationMilestones.push({
      title: ch.chapterName,
      subjectId: ch.subjectId,
      chapterId: ch.chapterId,
      targetDate: dates[endIdx],
      tasks,
    });

    cursor = Math.min(totalDates - 1, endIdx + 1);
  }

  const phases: ScheduledPhaseDraft[] = [
    {
      name: 'Foundation',
      startDate: dates[0],
      endDate: dates[fEndIdx] || dates[totalDates - 1],
      color: '#7C5CFF',
      milestones: foundationMilestones,
    },
  ];

  if (totalDates >= 4 && pEndIdx > fEndIdx) {
    const practiceStart = dates[Math.min(totalDates - 1, fEndIdx + 1)];
    const practiceEnd = dates[pEndIdx];
    const uniqueSubjects = Array.from(new Map(chapters.map((c) => [c.subjectId, c])).values());
    phases.push({
      name: 'Practice',
      startDate: practiceStart,
      endDate: practiceEnd,
      color: '#22D3EE',
      milestones: uniqueSubjects.map((s, idx) => {
        const dIdx = Math.min(
          totalDates - 1,
          fEndIdx + 1 + Math.floor((idx / Math.max(1, uniqueSubjects.length)) * (pEndIdx - fEndIdx))
        );
        return {
          title: `${s.subjectName} Problem Sets`,
          subjectId: s.subjectId,
          chapterId: s.chapterId,
          targetDate: dates[dIdx],
          tasks: [
            {
              title: `Practice exercises: ${s.subjectName}`,
              dueDate: dates[dIdx],
              estimatedMinutes: Math.min(90, dailyMinutesBudget),
              priority: 'medium',
              subjectId: s.subjectId,
              chapterId: s.chapterId,
            },
          ],
        };
      }),
    });
  }

  if (totalDates >= 6 && totalDates - 1 > pEndIdx) {
    const revStart = dates[Math.min(totalDates - 1, pEndIdx + 1)];
    const revEnd = dates[totalDates - 1];
    phases.push({
      name: 'Revision',
      startDate: revStart,
      endDate: revEnd,
      color: '#34D399',
      milestones: [
        {
          title: 'Final Review & Consolidation',
          subjectId: chapters[0].subjectId,
          chapterId: chapters[0].chapterId,
          targetDate: revEnd,
          tasks: [
            {
              title: 'Full syllabus active recall pass',
              dueDate: revStart,
              estimatedMinutes: Math.min(120, dailyMinutesBudget),
              priority: 'high',
              subjectId: chapters[0].subjectId,
              chapterId: chapters[0].chapterId,
            },
            {
              title: 'Review mistake log and weak topics',
              dueDate: revEnd,
              estimatedMinutes: Math.min(90, dailyMinutesBudget),
              priority: 'high',
              subjectId: chapters[0].subjectId,
              chapterId: chapters[0].chapterId,
            },
          ],
        },
      ],
    });
  }

  return phases;
}

export function computeTasksPercent(tasks: Array<{ is_completed: number }>): number {
  if (tasks.length === 0) return 0;
  const done = tasks.filter((t) => t.is_completed === 1).length;
  return Math.round((done / tasks.length) * 100);
}

export interface OnTrackEvaluation {
  plannedPercent: number;
  actualPercent: number;
  deltaPercent: number;
  status: 'on_track' | 'ahead' | 'behind';
}

export function computeOnTrackStatus(
  startDate: string,
  endDate: string,
  actualPercent: number,
  todayKey: string
): OnTrackEvaluation {
  if (todayKey <= startDate) {
    return {
      plannedPercent: 0,
      actualPercent,
      deltaPercent: actualPercent,
      status: actualPercent > 0 ? 'ahead' : 'on_track',
    };
  }
  if (todayKey >= endDate) {
    return {
      plannedPercent: 100,
      actualPercent,
      deltaPercent: actualPercent - 100,
      status: actualPercent >= 100 ? 'on_track' : 'behind',
    };
  }
  const totalDays = Math.max(1, daysBetween(startDate, endDate));
  const elapsedDays = Math.max(0, daysBetween(startDate, todayKey));
  const plannedPercent = Math.round((elapsedDays / totalDays) * 100);
  const deltaPercent = actualPercent - plannedPercent;
  const status = deltaPercent >= 5 ? 'ahead' : deltaPercent <= -10 ? 'behind' : 'on_track';
  return { plannedPercent, actualPercent, deltaPercent, status };
}

export function spreadOverdueTasks(
  overdueTasks: Array<Pick<RoadmapTask, 'id' | 'due_date'>>,
  todayKey: string,
  maxPerDay = 3
): Array<{ taskId: number; newDueDate: string }> {
  const safeMax = Math.max(1, maxPerDay);
  return overdueTasks.map((task, idx) => {
    const dayOffset = Math.floor(idx / safeMax);
    return {
      taskId: task.id,
      newDueDate: addDays(todayKey, dayOffset),
    };
  });
}

export function wouldCreateDependencyCycle(
  dependencies: TaskDependency[],
  taskId: number,
  dependsOnTaskId: number
): boolean {
  if (taskId === dependsOnTaskId) return true;
  const adj = new Map<number, number[]>();
  for (const dep of dependencies) {
    const list = adj.get(dep.task_id) || [];
    list.push(dep.depends_on_task_id);
    adj.set(dep.task_id, list);
  }
  const stack = [dependsOnTaskId];
  const visited = new Set<number>();
  while (stack.length > 0) {
    const curr = stack.pop()!;
    if (curr === taskId) return true;
    if (visited.has(curr)) continue;
    visited.add(curr);
    for (const next of adj.get(curr) || []) {
      stack.push(next);
    }
  }
  return false;
}

export function getBlockingTaskIds(
  taskId: number,
  dependencies: TaskDependency[],
  completedTaskIds: Set<number>
): number[] {
  return dependencies
    .filter((d) => d.task_id === taskId && !completedTaskIds.has(d.depends_on_task_id))
    .map((d) => d.depends_on_task_id);
}

export function shiftDateByDays(dateKey: string, shiftDays: number): string {
  return addDays(dateKey, shiftDays);
}

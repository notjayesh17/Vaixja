import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeOnTrackStatus,
  computeTasksPercent,
  generateAutoSchedule,
  getAvailableDates,
  getBlockingTaskIds,
  shiftDateByDays,
  spreadOverdueTasks,
  wouldCreateDependencyCycle,
} from './roadmapLogic';

test('getAvailableDates filters strictly by allowed weekdays', () => {
  // 2026-12-14 is Monday; 2026-12-20 is Sunday
  const weekdaysOnly = getAvailableDates('2026-12-14', '2026-12-20', [1, 2, 3, 4, 5]);
  assert.equal(weekdaysOnly.length, 5);
  assert.equal(weekdaysOnly[0], '2026-12-14');
  assert.equal(weekdaysOnly[4], '2026-12-18');
});

test('generateAutoSchedule creates Foundation, Practice, and Revision phases weighted by difficulty', () => {
  const draft = generateAutoSchedule({
    chapters: [
      {
        chapterId: 1,
        subjectId: 1,
        subjectName: 'Physics',
        subjectColor: '#7C5CFF',
        chapterName: 'Electromagnetism',
        difficulty: 'hard',
      },
      {
        chapterId: 2,
        subjectId: 1,
        subjectName: 'Physics',
        subjectColor: '#7C5CFF',
        chapterName: 'Units & Dimensions',
        difficulty: 'easy',
      },
    ],
    startDate: '2026-12-01',
    endDate: '2026-12-30',
    availableWeekdays: [1, 2, 3, 4, 5],
    hoursPerWeek: 10,
  });

  assert.ok(draft.length >= 2);
  assert.equal(draft[0].name, 'Foundation');
  assert.equal(draft[0].milestones.length, 2);
  const hardTasks = draft[0].milestones[0].tasks;
  const easyTasks = draft[0].milestones[1].tasks;
  assert.equal(hardTasks[0].priority, 'high');
  assert.equal(easyTasks[0].priority, 'low');
  const hardMinutes = hardTasks.reduce((a, b) => a + b.estimatedMinutes, 0);
  const easyMinutes = easyTasks.reduce((a, b) => a + b.estimatedMinutes, 0);
  assert.ok(hardMinutes > easyMinutes);
});

test('computeTasksPercent calculates completion cleanly', () => {
  assert.equal(computeTasksPercent([]), 0);
  assert.equal(computeTasksPercent([{ is_completed: 1 }, { is_completed: 0 }]), 50);
  assert.equal(computeTasksPercent([{ is_completed: 1 }, { is_completed: 1 }]), 100);
});

test('computeOnTrackStatus classifies ahead, on_track, and behind', () => {
  assert.equal(computeOnTrackStatus('2026-12-01', '2026-12-21', 70, '2026-12-11').status, 'ahead');
  assert.equal(computeOnTrackStatus('2026-12-01', '2026-12-21', 48, '2026-12-11').status, 'on_track');
  assert.equal(computeOnTrackStatus('2026-12-01', '2026-12-21', 20, '2026-12-11').status, 'behind');
});

test('spreadOverdueTasks caps daily task load starting today', () => {
  const overdue = [1, 2, 3, 4, 5].map((id) => ({ id, due_date: '2026-12-01' }));
  const spread = spreadOverdueTasks(overdue, '2026-12-19', 2);
  assert.deepEqual(spread, [
    { taskId: 1, newDueDate: '2026-12-19' },
    { taskId: 2, newDueDate: '2026-12-19' },
    { taskId: 3, newDueDate: '2026-12-20' },
    { taskId: 4, newDueDate: '2026-12-20' },
    { taskId: 5, newDueDate: '2026-12-21' },
  ]);
});

test('dependency cycle guard and blocker resolution prevent loops', () => {
  const deps = [
    { id: 1, task_id: 2, depends_on_task_id: 1 },
    { id: 2, task_id: 3, depends_on_task_id: 2 },
  ];
  assert.equal(wouldCreateDependencyCycle(deps, 1, 1), true);
  assert.equal(wouldCreateDependencyCycle(deps, 1, 3), true);
  assert.equal(wouldCreateDependencyCycle(deps, 4, 3), false);

  assert.deepEqual(getBlockingTaskIds(2, deps, new Set()), [1]);
  assert.deepEqual(getBlockingTaskIds(2, deps, new Set([1])), []);
});

test('shiftDateByDays shifts dates forward and backward', () => {
  assert.equal(shiftDateByDays('2026-12-10', 5), '2026-12-15');
  assert.equal(shiftDateByDays('2026-12-10', -3), '2026-12-07');
});

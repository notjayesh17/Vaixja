import { execute, queryAll, queryOne, runTransaction } from '../db';
import { daysBetween, nextRepeatDate, nowIso, toLocalDateKey } from '../../core/dates';
import {
  computeTasksPercent,
  getBlockingTaskIds,
  shiftDateByDays,
  spreadOverdueTasks,
  wouldCreateDependencyCycle,
  type ScheduledPhaseDraft,
} from '../../domain/roadmapLogic';
import type {
  Milestone,
  MilestoneStatus,
  Phase,
  RepeatRule,
  Roadmap,
  RoadmapStatus,
  RoadmapTask,
  TaskDependency,
  TaskPriority,
} from '../../domain/models';

export function listRoadmaps(includeArchived = false): Roadmap[] {
  if (includeArchived) {
    return queryAll<Roadmap>('SELECT * FROM roadmaps ORDER BY (status = "archived") ASC, start_date ASC, id DESC;');
  }
  return queryAll<Roadmap>(
    "SELECT * FROM roadmaps WHERE status != 'archived' ORDER BY (status = 'active') DESC, start_date ASC, id DESC;"
  );
}

export function listPhases(roadmapId?: number): Phase[] {
  if (roadmapId != null) {
    return queryAll<Phase>(
      'SELECT * FROM phases WHERE roadmap_id = ? ORDER BY sort_order ASC, start_date ASC, id ASC;',
      [roadmapId]
    );
  }
  return queryAll<Phase>('SELECT * FROM phases ORDER BY roadmap_id ASC, sort_order ASC, id ASC;');
}

export function listMilestones(phaseId?: number): Milestone[] {
  if (phaseId != null) {
    return queryAll<Milestone>(
      'SELECT * FROM milestones WHERE phase_id = ? ORDER BY sort_order ASC, target_date ASC, id ASC;',
      [phaseId]
    );
  }
  return queryAll<Milestone>('SELECT * FROM milestones ORDER BY phase_id ASC, sort_order ASC, id ASC;');
}

export function listRoadmapTasks(milestoneId?: number): RoadmapTask[] {
  if (milestoneId != null) {
    return queryAll<RoadmapTask>(
      'SELECT * FROM roadmap_tasks WHERE milestone_id = ? ORDER BY is_completed ASC, sort_order ASC, due_date ASC, id ASC;',
      [milestoneId]
    );
  }
  return queryAll<RoadmapTask>(
    `SELECT * FROM roadmap_tasks
     ORDER BY is_completed ASC,
       CASE WHEN due_date IS NULL THEN 1 ELSE 0 END ASC,
       due_date ASC,
       sort_order ASC,
       id ASC;`
  );
}

export function listActiveRoadmapTasks(): RoadmapTask[] {
  return queryAll<RoadmapTask>(
    `SELECT rt.* FROM roadmap_tasks rt
     JOIN milestones m ON m.id = rt.milestone_id
     JOIN phases p ON p.id = m.phase_id
     JOIN roadmaps r ON r.id = p.roadmap_id
     WHERE r.status = 'active'
     ORDER BY rt.is_completed ASC,
       CASE WHEN rt.due_date IS NULL THEN 1 ELSE 0 END ASC,
       rt.due_date ASC,
       rt.sort_order ASC;`
  );
}

export function listDependencies(): TaskDependency[] {
  return queryAll<TaskDependency>('SELECT * FROM task_dependencies;');
}

export function getMilestoneProgress(milestoneId: number): number {
  return computeTasksPercent(listRoadmapTasks(milestoneId));
}

export function getPhaseProgress(phaseId: number): number {
  const tasks = queryAll<{ is_completed: number }>(
    `SELECT rt.is_completed FROM roadmap_tasks rt
     JOIN milestones m ON m.id = rt.milestone_id
     WHERE m.phase_id = ?;`,
    [phaseId]
  );
  return computeTasksPercent(tasks);
}

export function getRoadmapProgress(roadmapId: number): number {
  const tasks = queryAll<{ is_completed: number }>(
    `SELECT rt.is_completed FROM roadmap_tasks rt
     JOIN milestones m ON m.id = rt.milestone_id
     JOIN phases p ON p.id = m.phase_id
     WHERE p.roadmap_id = ?;`,
    [roadmapId]
  );
  return computeTasksPercent(tasks);
}

export function createRoadmap(input: {
  title: string;
  goal?: string;
  start_date: string;
  end_date: string;
  linked_exam_id?: number | null;
  cover_color?: string;
}): Roadmap {
  const cleanTitle = input.title.trim();
  if (!cleanTitle) throw new Error('Roadmap title is required.');
  if (input.end_date < input.start_date) throw new Error('End date must be on or after start date.');
  const now = nowIso();
  const res = execute(
    `INSERT INTO roadmaps (title, goal, start_date, end_date, linked_exam_id, status, cover_color, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?);`,
    [
      cleanTitle,
      input.goal?.trim() ?? '',
      input.start_date,
      input.end_date,
      input.linked_exam_id ?? null,
      input.cover_color || '#7C5CFF',
      now,
      now,
    ]
  );
  return queryOne<Roadmap>('SELECT * FROM roadmaps WHERE id = ?;', [res.lastId])!;
}

export function updateRoadmap(
  id: number,
  patch: Partial<{
    title: string;
    goal: string;
    start_date: string;
    end_date: string;
    linked_exam_id: number | null;
    status: RoadmapStatus;
    cover_color: string;
  }>
): void {
  const existing = queryOne<Roadmap>('SELECT * FROM roadmaps WHERE id = ?;', [id]);
  if (!existing) throw new Error('Roadmap not found.');
  const nextTitle = patch.title !== undefined ? patch.title.trim() : existing.title;
  if (!nextTitle) throw new Error('Roadmap title is required.');
  const nextStart = patch.start_date ?? existing.start_date;
  const nextEnd = patch.end_date ?? existing.end_date;
  if (nextEnd < nextStart) throw new Error('End date must be on or after start date.');
  execute(
    `UPDATE roadmaps SET title = ?, goal = ?, start_date = ?, end_date = ?, linked_exam_id = ?, status = ?, cover_color = ?, updated_at = ?
     WHERE id = ?;`,
    [
      nextTitle,
      patch.goal !== undefined ? patch.goal.trim() : existing.goal,
      nextStart,
      nextEnd,
      patch.linked_exam_id !== undefined ? patch.linked_exam_id : existing.linked_exam_id,
      patch.status ?? existing.status,
      patch.cover_color ?? existing.cover_color,
      nowIso(),
      id,
    ]
  );
}

export function deleteRoadmap(id: number): void {
  execute('DELETE FROM roadmaps WHERE id = ?;', [id]);
}

export function duplicateRoadmap(sourceRoadmapId: number, newTitle: string, newStartDate: string): Roadmap {
  const source = queryOne<Roadmap>('SELECT * FROM roadmaps WHERE id = ?;', [sourceRoadmapId]);
  if (!source) throw new Error('Source roadmap not found.');
  const shiftDays = daysBetween(source.start_date, newStartDate);
  const now = nowIso();
  return runTransaction(() => {
    const newEndDate = shiftDateByDays(source.end_date, shiftDays);
    const res = execute(
      `INSERT INTO roadmaps (title, goal, start_date, end_date, linked_exam_id, status, cover_color, created_at, updated_at)
       VALUES (?, ?, ?, ?, NULL, 'active', ?, ?, ?);`,
      [newTitle.trim() || `${source.title} (Copy)`, source.goal, newStartDate, newEndDate, source.cover_color, now, now]
    );
    const newRmId = res.lastId;
    const phases = listPhases(sourceRoadmapId);
    for (const ph of phases) {
      const pRes = execute(
        `INSERT INTO phases (roadmap_id, name, start_date, end_date, sort_order, color, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          newRmId,
          ph.name,
          shiftDateByDays(ph.start_date, shiftDays),
          shiftDateByDays(ph.end_date, shiftDays),
          ph.sort_order,
          ph.color,
          now,
          now,
        ]
      );
      const newPhId = pRes.lastId;
      const milestones = listMilestones(ph.id);
      for (const ms of milestones) {
        const mRes = execute(
          `INSERT INTO milestones (phase_id, subject_id, chapter_ids, title, target_date, status, sort_order, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'not_started', ?, ?, ?);`,
          [
            newPhId,
            ms.subject_id,
            ms.chapter_ids,
            ms.title,
            shiftDateByDays(ms.target_date, shiftDays),
            ms.sort_order,
            now,
            now,
          ]
        );
        const newMsId = mRes.lastId;
        const tasks = listRoadmapTasks(ms.id);
        for (const t of tasks) {
          execute(
            `INSERT INTO roadmap_tasks (
               milestone_id, subject_id, chapter_id, title, notes, due_date, due_time,
               estimated_minutes, priority, repeat_rule, reminder_enabled, is_completed,
               completed_at, sort_order, created_at, updated_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?, ?);`,
            [
              newMsId,
              t.subject_id,
              t.chapter_id,
              t.title,
              t.notes,
              t.due_date ? shiftDateByDays(t.due_date, shiftDays) : null,
              t.due_time,
              t.estimated_minutes,
              t.priority,
              t.repeat_rule,
              t.reminder_enabled,
              t.sort_order,
              now,
              now,
            ]
          );
        }
      }
    }
    return queryOne<Roadmap>('SELECT * FROM roadmaps WHERE id = ?;', [newRmId])!;
  });
}

export function createPhase(input: {
  roadmap_id: number;
  name: string;
  start_date: string;
  end_date: string;
  color?: string;
}): Phase {
  const cleanName = input.name.trim();
  if (!cleanName) throw new Error('Phase name is required.');
  const maxOrder = queryOne<{ m: number }>(
    'SELECT COALESCE(MAX(sort_order), -1) as m FROM phases WHERE roadmap_id = ?;',
    [input.roadmap_id]
  )?.m ?? -1;
  const now = nowIso();
  const res = execute(
    `INSERT INTO phases (roadmap_id, name, start_date, end_date, sort_order, color, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      input.roadmap_id,
      cleanName,
      input.start_date,
      input.end_date >= input.start_date ? input.end_date : input.start_date,
      maxOrder + 1,
      input.color || '#7C5CFF',
      now,
      now,
    ]
  );
  return queryOne<Phase>('SELECT * FROM phases WHERE id = ?;', [res.lastId])!;
}

export function updatePhase(
  id: number,
  patch: Partial<{ name: string; start_date: string; end_date: string; color: string }>
): void {
  const existing = queryOne<Phase>('SELECT * FROM phases WHERE id = ?;', [id]);
  if (!existing) throw new Error('Phase not found.');
  const nextStart = patch.start_date ?? existing.start_date;
  const nextEnd = patch.end_date ?? existing.end_date;
  execute(
    'UPDATE phases SET name = ?, start_date = ?, end_date = ?, color = ?, updated_at = ? WHERE id = ?;',
    [
      patch.name !== undefined ? patch.name.trim() || existing.name : existing.name,
      nextStart,
      nextEnd >= nextStart ? nextEnd : nextStart,
      patch.color ?? existing.color,
      nowIso(),
      id,
    ]
  );
}

export function deletePhase(id: number): void {
  execute('DELETE FROM phases WHERE id = ?;', [id]);
}

export function createMilestone(input: {
  phase_id: number;
  subject_id?: number | null;
  chapter_ids?: number[];
  title: string;
  target_date: string;
}): Milestone {
  const cleanTitle = input.title.trim();
  if (!cleanTitle) throw new Error('Milestone title is required.');
  const maxOrder = queryOne<{ m: number }>(
    'SELECT COALESCE(MAX(sort_order), -1) as m FROM milestones WHERE phase_id = ?;',
    [input.phase_id]
  )?.m ?? -1;
  const now = nowIso();
  const res = execute(
    `INSERT INTO milestones (phase_id, subject_id, chapter_ids, title, target_date, status, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'not_started', ?, ?, ?);`,
    [
      input.phase_id,
      input.subject_id ?? null,
      JSON.stringify(input.chapter_ids ?? []),
      cleanTitle,
      input.target_date,
      maxOrder + 1,
      now,
      now,
    ]
  );
  return queryOne<Milestone>('SELECT * FROM milestones WHERE id = ?;', [res.lastId])!;
}

export function updateMilestone(
  id: number,
  patch: Partial<{ title: string; target_date: string; status: MilestoneStatus; subject_id: number | null }>
): void {
  const existing = queryOne<Milestone>('SELECT * FROM milestones WHERE id = ?;', [id]);
  if (!existing) throw new Error('Milestone not found.');
  execute(
    'UPDATE milestones SET title = ?, target_date = ?, status = ?, subject_id = ?, updated_at = ? WHERE id = ?;',
    [
      patch.title !== undefined ? patch.title.trim() || existing.title : existing.title,
      patch.target_date ?? existing.target_date,
      patch.status ?? existing.status,
      patch.subject_id !== undefined ? patch.subject_id : existing.subject_id,
      nowIso(),
      id,
    ]
  );
}

export function deleteMilestone(id: number): void {
  execute('DELETE FROM milestones WHERE id = ?;', [id]);
}

export function createRoadmapTask(input: {
  milestone_id: number;
  subject_id?: number | null;
  chapter_id?: number | null;
  title: string;
  notes?: string;
  due_date?: string | null;
  due_time?: string | null;
  estimated_minutes?: number;
  priority?: TaskPriority;
  repeat_rule?: RepeatRule;
  reminder_enabled?: boolean;
}): RoadmapTask {
  const cleanTitle = input.title.trim();
  if (!cleanTitle) throw new Error('Task title is required.');
  const maxOrder = queryOne<{ m: number }>(
    'SELECT COALESCE(MAX(sort_order), -1) as m FROM roadmap_tasks WHERE milestone_id = ?;',
    [input.milestone_id]
  )?.m ?? -1;
  const now = nowIso();
  const res = execute(
    `INSERT INTO roadmap_tasks (
       milestone_id, subject_id, chapter_id, title, notes, due_date, due_time,
       estimated_minutes, priority, repeat_rule, reminder_enabled, is_completed,
       completed_at, sort_order, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?, ?);`,
    [
      input.milestone_id,
      input.subject_id ?? null,
      input.chapter_id ?? null,
      cleanTitle,
      input.notes?.trim() ?? '',
      input.due_date || null,
      input.due_time || null,
      Math.max(5, Math.min(720, Number(input.estimated_minutes) || 30)),
      input.priority ?? 'medium',
      input.repeat_rule ?? 'none',
      input.reminder_enabled ? 1 : 0,
      maxOrder + 1,
      now,
      now,
    ]
  );
  syncMilestoneStatus(input.milestone_id);
  return queryOne<RoadmapTask>('SELECT * FROM roadmap_tasks WHERE id = ?;', [res.lastId])!;
}

export function updateRoadmapTask(
  id: number,
  patch: Partial<{
    milestone_id: number;
    subject_id: number | null;
    chapter_id: number | null;
    title: string;
    notes: string;
    due_date: string | null;
    due_time: string | null;
    estimated_minutes: number;
    priority: TaskPriority;
    repeat_rule: RepeatRule;
    reminder_enabled: boolean;
  }>
): void {
  const existing = queryOne<RoadmapTask>('SELECT * FROM roadmap_tasks WHERE id = ?;', [id]);
  if (!existing) throw new Error('Task not found.');
  execute(
    `UPDATE roadmap_tasks SET
       milestone_id = ?, subject_id = ?, chapter_id = ?, title = ?, notes = ?,
       due_date = ?, due_time = ?, estimated_minutes = ?, priority = ?,
       repeat_rule = ?, reminder_enabled = ?, updated_at = ?
     WHERE id = ?;`,
    [
      patch.milestone_id ?? existing.milestone_id,
      patch.subject_id !== undefined ? patch.subject_id : existing.subject_id,
      patch.chapter_id !== undefined ? patch.chapter_id : existing.chapter_id,
      patch.title !== undefined ? patch.title.trim() || existing.title : existing.title,
      patch.notes !== undefined ? patch.notes.trim() : existing.notes,
      patch.due_date !== undefined ? patch.due_date || null : existing.due_date,
      patch.due_time !== undefined ? patch.due_time || null : existing.due_time,
      patch.estimated_minutes !== undefined
        ? Math.max(5, Math.min(720, Number(patch.estimated_minutes) || 30))
        : existing.estimated_minutes,
      patch.priority ?? existing.priority,
      patch.repeat_rule ?? existing.repeat_rule,
      patch.reminder_enabled !== undefined
        ? patch.reminder_enabled
          ? 1
          : 0
        : existing.reminder_enabled,
      nowIso(),
      id,
    ]
  );
  syncMilestoneStatus(existing.milestone_id);
  if (patch.milestone_id && patch.milestone_id !== existing.milestone_id) {
    syncMilestoneStatus(patch.milestone_id);
  }
}

function syncMilestoneStatus(milestoneId: number): void {
  const tasks = listRoadmapTasks(milestoneId);
  if (tasks.length === 0) return;
  const doneCount = tasks.filter((t) => t.is_completed === 1).length;
  const status: MilestoneStatus =
    doneCount === tasks.length ? 'completed' : doneCount > 0 ? 'in_progress' : 'not_started';
  execute('UPDATE milestones SET status = ?, updated_at = ? WHERE id = ?;', [status, nowIso(), milestoneId]);
}

function syncChapterStatusFromTasks(chapterId: number | null): void {
  if (chapterId == null) return;
  const linked = queryAll<{ is_completed: number }>(
    'SELECT is_completed FROM roadmap_tasks WHERE chapter_id = ?;',
    [chapterId]
  );
  if (linked.length === 0) return;
  const doneCount = linked.filter((t) => t.is_completed === 1).length;
  const nextStatus =
    doneCount === linked.length ? 'completed' : doneCount > 0 ? 'in_progress' : 'not_started';
  execute('UPDATE chapters SET status = ?, updated_at = ? WHERE id = ?;', [
    nextStatus,
    nowIso(),
    chapterId,
  ]);
}

export function toggleRoadmapTaskCompleted(id: number, isCompleted: boolean): RoadmapTask | null {
  const task = queryOne<RoadmapTask>('SELECT * FROM roadmap_tasks WHERE id = ?;', [id]);
  if (!task) return null;

  if (isCompleted) {
    const deps = listDependencies();
    const completedSet = new Set(
      queryAll<{ id: number }>('SELECT id FROM roadmap_tasks WHERE is_completed = 1;').map((r) => r.id)
    );
    const blockers = getBlockingTaskIds(id, deps, completedSet);
    if (blockers.length > 0) {
      throw new Error('Complete the prerequisite task first before finishing this task.');
    }
  }

  const now = nowIso();
  let spawned: RoadmapTask | null = null;
  runTransaction(() => {
    execute(
      'UPDATE roadmap_tasks SET is_completed = ?, completed_at = ?, updated_at = ? WHERE id = ?;',
      [isCompleted ? 1 : 0, isCompleted ? now : null, now, id]
    );
    syncMilestoneStatus(task.milestone_id);
    syncChapterStatusFromTasks(task.chapter_id);

    if (isCompleted && task.repeat_rule !== 'none' && task.due_date) {
      const nextDate = nextRepeatDate(task.due_date, task.repeat_rule);
      if (nextDate) {
        const res = execute(
          `INSERT INTO roadmap_tasks (
             milestone_id, subject_id, chapter_id, title, notes, due_date, due_time,
             estimated_minutes, priority, repeat_rule, reminder_enabled, is_completed,
             completed_at, sort_order, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?, ?);`,
          [
            task.milestone_id,
            task.subject_id,
            task.chapter_id,
            task.title,
            task.notes,
            nextDate,
            task.due_time,
            task.estimated_minutes,
            task.priority,
            task.repeat_rule,
            task.reminder_enabled,
            task.sort_order + 1,
            now,
            now,
          ]
        );
        spawned = queryOne<RoadmapTask>('SELECT * FROM roadmap_tasks WHERE id = ?;', [res.lastId]);
      }
    }
  });
  return spawned;
}

export function deleteRoadmapTask(id: number): void {
  const existing = queryOne<RoadmapTask>('SELECT milestone_id FROM roadmap_tasks WHERE id = ?;', [id]);
  execute('DELETE FROM roadmap_tasks WHERE id = ?;', [id]);
  if (existing) syncMilestoneStatus(existing.milestone_id);
}

export function reorderRoadmapTasks(milestoneId: number, orderedIds: number[]): void {
  runTransaction(() => {
    const now = nowIso();
    orderedIds.forEach((id, idx) => {
      execute(
        'UPDATE roadmap_tasks SET milestone_id = ?, sort_order = ?, updated_at = ? WHERE id = ?;',
        [milestoneId, idx, now, id]
      );
    });
    syncMilestoneStatus(milestoneId);
  });
}

export function addTaskDependency(taskId: number, dependsOnTaskId: number): void {
  const deps = listDependencies();
  if (wouldCreateDependencyCycle(deps, taskId, dependsOnTaskId)) {
    throw new Error('Cannot add dependency: this would create a circular loop.');
  }
  execute(
    'INSERT OR IGNORE INTO task_dependencies (task_id, depends_on_task_id) VALUES (?, ?);',
    [taskId, dependsOnTaskId]
  );
}

export function removeTaskDependency(taskId: number, dependsOnTaskId: number): void {
  execute('DELETE FROM task_dependencies WHERE task_id = ? AND depends_on_task_id = ?;', [
    taskId,
    dependsOnTaskId,
  ]);
}

export function rescheduleAllOverdueTasks(roadmapId?: number, maxPerDay = 3): number {
  const today = toLocalDateKey();
  const overdue = roadmapId != null
    ? queryAll<RoadmapTask>(
        `SELECT rt.* FROM roadmap_tasks rt
         JOIN milestones m ON m.id = rt.milestone_id
         JOIN phases p ON p.id = m.phase_id
         WHERE p.roadmap_id = ? AND rt.is_completed = 0 AND rt.due_date IS NOT NULL AND rt.due_date < ?
         ORDER BY rt.due_date ASC, rt.priority ASC;`,
        [roadmapId, today]
      )
    : queryAll<RoadmapTask>(
        `SELECT rt.* FROM roadmap_tasks rt
         JOIN milestones m ON m.id = rt.milestone_id
         JOIN phases p ON p.id = m.phase_id
         JOIN roadmaps r ON r.id = p.roadmap_id
         WHERE r.status = 'active' AND rt.is_completed = 0 AND rt.due_date IS NOT NULL AND rt.due_date < ?
         ORDER BY rt.due_date ASC;`,
        [today]
      );

  const updates = spreadOverdueTasks(overdue, today, maxPerDay);
  if (updates.length === 0) return 0;
  const now = nowIso();
  runTransaction(() => {
    for (const u of updates) {
      execute('UPDATE roadmap_tasks SET due_date = ?, updated_at = ? WHERE id = ?;', [
        u.newDueDate,
        now,
        u.taskId,
      ]);
    }
  });
  return updates.length;
}

export function saveGeneratedRoadmapDraft(input: {
  title: string;
  goal: string;
  startDate: string;
  endDate: string;
  linkedExamId?: number | null;
  coverColor: string;
  phases: ScheduledPhaseDraft[];
}): Roadmap {
  const now = nowIso();
  return runTransaction(() => {
    const rmRes = execute(
      `INSERT INTO roadmaps (title, goal, start_date, end_date, linked_exam_id, status, cover_color, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?);`,
      [
        input.title.trim() || 'Study Roadmap',
        input.goal.trim(),
        input.startDate,
        input.endDate,
        input.linkedExamId ?? null,
        input.coverColor || '#7C5CFF',
        now,
        now,
      ]
    );
    const roadmapId = rmRes.lastId;

    input.phases.forEach((ph, pIdx) => {
      const pRes = execute(
        `INSERT INTO phases (roadmap_id, name, start_date, end_date, sort_order, color, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
        [roadmapId, ph.name, ph.startDate, ph.endDate, pIdx, ph.color, now, now]
      );
      const phaseId = pRes.lastId;

      ph.milestones.forEach((ms, mIdx) => {
        const mRes = execute(
          `INSERT INTO milestones (phase_id, subject_id, chapter_ids, title, target_date, status, sort_order, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'not_started', ?, ?, ?);`,
          [
            phaseId,
            ms.subjectId,
            JSON.stringify([ms.chapterId]),
            ms.title,
            ms.targetDate,
            mIdx,
            now,
            now,
          ]
        );
        const milestoneId = mRes.lastId;

        ms.tasks.forEach((t, tIdx) => {
          execute(
            `INSERT INTO roadmap_tasks (
               milestone_id, subject_id, chapter_id, title, notes, due_date, due_time,
               estimated_minutes, priority, repeat_rule, reminder_enabled, is_completed,
               completed_at, sort_order, created_at, updated_at
             ) VALUES (?, ?, ?, ?, '', ?, NULL, ?, ?, 'none', 0, 0, NULL, ?, ?, ?);`,
            [
              milestoneId,
              t.subjectId,
              t.chapterId,
              t.title,
              t.dueDate,
              t.estimatedMinutes,
              t.priority,
              tIdx,
              now,
              now,
            ]
          );
        });
      });
    });

    return queryOne<Roadmap>('SELECT * FROM roadmaps WHERE id = ?;', [roadmapId])!;
  });
}

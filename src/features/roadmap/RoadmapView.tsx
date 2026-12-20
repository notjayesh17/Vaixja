import { useMemo, useState } from 'react';
import {
  Archive,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  ClipboardCopy,
  Clock,
  Copy,
  Download,
  FilePlus2,
  Link2,
  ListTree,
  Lock,
  Map as MapIcon,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  addTaskDependency,
  createMilestone,
  createPhase,
  createRoadmap,
  createRoadmapTask,
  deleteMilestone,
  deletePhase,
  deleteRoadmap,
  deleteRoadmapTask,
  duplicateRoadmap,
  getMilestoneProgress,
  getPhaseProgress,
  getRoadmapProgress,
  listDependencies,
  listMilestones,
  listPhases,
  listRoadmaps,
  listRoadmapTasks,
  removeTaskDependency,
  rescheduleAllOverdueTasks,
  toggleRoadmapTaskCompleted,
  updatePhase,
  updateRoadmap,
  updateRoadmapTask,
} from '../../data/repositories/roadmapRepo';
import { listChapters, listSubjects } from '../../data/repositories/subjectsRepo';
import { listExams } from '../../data/repositories/examsRepo';
import {
  computeOnTrackStatus,
  getBlockingTaskIds,
  shiftDateByDays,
} from '../../domain/roadmapLogic';
import { addDays, daysBetween, formatShortDate, toLocalDateKey } from '../../core/dates';
import type { ImportTarget, RepeatRule, RoadmapTask, TaskPriority } from '../../domain/models';
import { exportRoadmapAsOutline } from '../../domain/textImportParser';
import { copyTextToClipboard, downloadTextFile } from '../../core/textExport';
import {
  AppCard,
  AppChip,
  ColorPickerRow,
  IconButtonSoft,
  PrimaryButton,
  PriorityBadge,
  ProgressBar,
  ProgressRing,
  SecondaryButton,
  TonalButton,
} from '../../shared/components/ui';
import { EmptyState } from '../../shared/components/EmptyState';
import { Modal } from '../../shared/components/Modal';
import { ConfirmDialog } from '../../shared/components/ConfirmDialog';
import { TextImportModal } from '../../shared/components/TextImportModal';
import { AutoScheduleModal } from './AutoScheduleModal';
import { SUBJECT_COLOR_SWATCHES } from '../../core/theme/colors';
import { getStaggerDelayMs } from '../../core/theme/motion';

type RoadmapViewTab = 'today' | 'week' | 'list' | 'timeline';

export function RoadmapView({
  onToast,
  openNewTaskNonce,
}: {
  onToast: (
    msg: string,
    tone?: 'default' | 'success' | 'error',
    action?: { label: string; onClick: () => void }
  ) => void;
  openNewTaskNonce?: number;
}) {
  const [tick, setTick] = useState(0);
  const bump = () => setTick((t) => t + 1);

  const [tab, setTab] = useState<RoadmapViewTab>('list');
  const [showArchived, setShowArchived] = useState(false);
  const [selectedRoadmapId, setSelectedRoadmapId] = useState<number | null>(null);
  const [selectedWeekDay, setSelectedWeekDay] = useState<string>(() => toLocalDateKey());
  const [expandedPhases, setExpandedPhases] = useState<Record<number, boolean>>({});
  const [expandedMilestones, setExpandedMilestones] = useState<Record<number, boolean>>({});

  // Modals
  const [autoScheduleOpen, setAutoScheduleOpen] = useState(false);
  const [roadmapModalOpen, setRoadmapModalOpen] = useState(false);
  const [phaseModalOpen, setPhaseModalOpen] = useState(false);
  const [milestoneModalOpen, setMilestoneModalOpen] = useState<{ phaseId: number } | null>(null);
  const [taskModalState, setTaskModalState] = useState<{
    milestoneId: number;
    editing?: RoadmapTask;
  } | null>(null);
  const [duplicateOpen, setDuplicateOpen] = useState(false);
  const [depModalTask, setDepModalTask] = useState<RoadmapTask | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{
    type: 'roadmap' | 'phase' | 'milestone' | 'task';
    id: number;
    label: string;
  } | null>(null);
  const [importState, setImportState] = useState<{
    target: ImportTarget;
    contextId?: number;
  } | null>(null);

  // Forms
  const [rmTitle, setRmTitle] = useState('');
  const [rmGoal, setRmGoal] = useState('');
  const [rmStart, setRmStart] = useState(() => toLocalDateKey());
  const [rmEnd, setRmEnd] = useState(() => addDays(toLocalDateKey(), 30));
  const [rmExamId, setRmExamId] = useState('');
  const [rmColor, setRmColor] = useState<string>(SUBJECT_COLOR_SWATCHES[0]);

  const [phName, setPhName] = useState('');
  const [phStart, setPhStart] = useState(() => toLocalDateKey());
  const [phEnd, setPhEnd] = useState(() => addDays(toLocalDateKey(), 10));
  const [phColor, setPhColor] = useState<string>(SUBJECT_COLOR_SWATCHES[0]);

  const [msTitle, setMsTitle] = useState('');
  const [msTarget, setMsTarget] = useState(() => addDays(toLocalDateKey(), 7));
  const [msSubjectId, setMsSubjectId] = useState('');

  const [taskTitle, setTaskTitle] = useState('');
  const [taskNotes, setTaskNotes] = useState('');
  const [taskDueDate, setTaskDueDate] = useState(() => toLocalDateKey());
  const [taskDueTime, setTaskDueTime] = useState('');
  const [taskMinutes, setTaskMinutes] = useState(45);
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('medium');
  const [taskRepeat, setTaskRepeat] = useState<RepeatRule>('none');
  const [taskSubjectId, setTaskSubjectId] = useState('');
  const [taskChapterId, setTaskChapterId] = useState('');

  const [dupTitle, setDupTitle] = useState('');
  const [dupStart, setDupStart] = useState(() => toLocalDateKey());
  const [depPickId, setDepPickId] = useState('');

  // Quick-add trigger from FAB
  const [lastNonce, setLastNonce] = useState(0);
  const today = toLocalDateKey();

  const roadmaps = useMemo(() => listRoadmaps(showArchived), [showArchived, tick]);
  const activeRoadmap =
    roadmaps.find((r) => r.id === selectedRoadmapId) || roadmaps[0] || null;
  const phases = useMemo(
    () => (activeRoadmap ? listPhases(activeRoadmap.id) : []),
    [activeRoadmap, tick]
  );
  const allMilestones = useMemo(() => listMilestones(), [tick]);
  const allTasks = useMemo(() => listRoadmapTasks(), [tick]);
  const dependencies = useMemo(() => listDependencies(), [tick]);
  const subjects = useMemo(() => listSubjects(), [tick]);
  const chapters = useMemo(() => listChapters(), [tick]);
  const exams = useMemo(() => listExams(), [tick]);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const completedTaskIds = useMemo(
    () => new Set(allTasks.filter((t) => t.is_completed === 1).map((t) => t.id)),
    [allTasks]
  );

  // Handle FAB quick action nonce cleanly inside render check
  if (openNewTaskNonce && openNewTaskNonce !== lastNonce) {
    setLastNonce(openNewTaskNonce);
    const firstMs = activeRoadmap
      ? allMilestones.find((m) => phases.some((p) => p.id === m.phase_id))
      : null;
    if (firstMs) {
      setTaskTitle('');
      setTaskNotes('');
      setTaskDueDate(today);
      setTaskDueTime('');
      setTaskMinutes(45);
      setTaskPriority('medium');
      setTaskRepeat('none');
      setTaskSubjectId('');
      setTaskChapterId('');
      setTaskModalState({ milestoneId: firstMs.id });
    } else {
      setRmTitle('');
      setRmGoal('');
      setRmStart(today);
      setRmEnd(addDays(today, 30));
      setRmExamId('');
      setRmColor(SUBJECT_COLOR_SWATCHES[0]);
      setRoadmapModalOpen(true);
    }
  }

  const roadmapProgress = activeRoadmap ? getRoadmapProgress(activeRoadmap.id) : 0;
  const onTrack = activeRoadmap
    ? computeOnTrackStatus(
        activeRoadmap.start_date,
        activeRoadmap.end_date,
        roadmapProgress,
        today
      )
    : null;
  const linkedExam = activeRoadmap?.linked_exam_id
    ? exams.find((e) => e.id === activeRoadmap.linked_exam_id) || null
    : null;

  const roadmapTaskList = useMemo(() => {
    if (!activeRoadmap) return [];
    const phIds = new Set(phases.map((p) => p.id));
    const msIds = new Set(allMilestones.filter((m) => phIds.has(m.phase_id)).map((m) => m.id));
    return allTasks.filter((t) => msIds.has(t.milestone_id));
  }, [activeRoadmap, allMilestones, allTasks, phases]);

  const overdueTasks = roadmapTaskList.filter(
    (t) => t.is_completed === 0 && t.due_date && t.due_date < today
  );
  const todayTasks = roadmapTaskList.filter((t) => t.due_date === today);

  const weekDays = useMemo(
    () => Array.from({ length: 7 }).map((_, idx) => addDays(today, idx)),
    [today]
  );

  const openNewRoadmap = () => {
    setRmTitle('');
    setRmGoal('');
    setRmStart(today);
    setRmEnd(addDays(today, 30));
    setRmExamId('');
    setRmColor(SUBJECT_COLOR_SWATCHES[0]);
    setRoadmapModalOpen(true);
  };

  const handleSaveRoadmap = () => {
    try {
      const rm = createRoadmap({
        title: rmTitle,
        goal: rmGoal,
        start_date: rmStart,
        end_date: rmEnd,
        linked_exam_id: rmExamId ? Number(rmExamId) : null,
        cover_color: rmColor,
      });
      setSelectedRoadmapId(rm.id);
      setRoadmapModalOpen(false);
      onToast('Roadmap created.', 'success');
      bump();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to create roadmap.', 'error');
    }
  };

  const handleSavePhase = () => {
    if (!activeRoadmap) return;
    try {
      createPhase({
        roadmap_id: activeRoadmap.id,
        name: phName,
        start_date: phStart,
        end_date: phEnd,
        color: phColor,
      });
      setPhaseModalOpen(false);
      setPhName('');
      onToast('Phase added.', 'success');
      bump();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to add phase.', 'error');
    }
  };

  const handleSaveMilestone = () => {
    if (!milestoneModalOpen) return;
    try {
      createMilestone({
        phase_id: milestoneModalOpen.phaseId,
        title: msTitle,
        target_date: msTarget,
        subject_id: msSubjectId ? Number(msSubjectId) : null,
      });
      setMilestoneModalOpen(null);
      setMsTitle('');
      onToast('Milestone added.', 'success');
      bump();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to add milestone.', 'error');
    }
  };

  const openTaskModal = (milestoneId: number, editing?: RoadmapTask) => {
    setTaskTitle(editing?.title ?? '');
    setTaskNotes(editing?.notes ?? '');
    setTaskDueDate(editing?.due_date ?? today);
    setTaskDueTime(editing?.due_time ?? '');
    setTaskMinutes(editing?.estimated_minutes ?? 45);
    setTaskPriority(editing?.priority ?? 'medium');
    setTaskRepeat(editing?.repeat_rule ?? 'none');
    setTaskSubjectId(editing?.subject_id ? String(editing.subject_id) : '');
    setTaskChapterId(editing?.chapter_id ? String(editing.chapter_id) : '');
    setTaskModalState({ milestoneId, editing });
  };

  const handleSaveTask = () => {
    if (!taskModalState) return;
    try {
      if (taskModalState.editing) {
        updateRoadmapTask(taskModalState.editing.id, {
          title: taskTitle,
          notes: taskNotes,
          due_date: taskDueDate || null,
          due_time: taskDueTime || null,
          estimated_minutes: taskMinutes,
          priority: taskPriority,
          repeat_rule: taskRepeat,
          subject_id: taskSubjectId ? Number(taskSubjectId) : null,
          chapter_id: taskChapterId ? Number(taskChapterId) : null,
        });
        onToast('Task updated.', 'success');
      } else {
        createRoadmapTask({
          milestone_id: taskModalState.milestoneId,
          title: taskTitle,
          notes: taskNotes,
          due_date: taskDueDate || null,
          due_time: taskDueTime || null,
          estimated_minutes: taskMinutes,
          priority: taskPriority,
          repeat_rule: taskRepeat,
          subject_id: taskSubjectId ? Number(taskSubjectId) : null,
          chapter_id: taskChapterId ? Number(taskChapterId) : null,
        });
        onToast('Task added to milestone.', 'success');
      }
      setTaskModalState(null);
      bump();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save task.', 'error');
    }
  };

  const handleToggleTask = (task: RoadmapTask) => {
    try {
      const nextDone = task.is_completed !== 1;
      toggleRoadmapTaskCompleted(task.id, nextDone);
      onToast(
        nextDone ? 'Task completed.' : 'Task reopened.',
        nextDone ? 'success' : 'default',
        nextDone
          ? {
              label: 'Undo',
              onClick: () => {
                toggleRoadmapTaskCompleted(task.id, false);
                bump();
              },
            }
          : undefined
      );
      bump();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Blocked by prerequisite task.', 'error');
    }
  };

  const handlePostpone = (task: RoadmapTask, days: number) => {
    const base = task.due_date && task.due_date >= today ? task.due_date : today;
    updateRoadmapTask(task.id, { due_date: shiftDateByDays(base, days) });
    onToast(`Rescheduled to ${formatShortDate(shiftDateByDays(base, days))}.`, 'default');
    bump();
  };

  const handleRescheduleOverdue = () => {
    if (!activeRoadmap) return;
    const count = rescheduleAllOverdueTasks(activeRoadmap.id, 3);
    if (count === 0) {
      onToast('No overdue tasks to reschedule.', 'default');
    } else {
      onToast(`Spread ${count} overdue task${count === 1 ? '' : 's'} starting today.`, 'success');
      bump();
    }
  };

  const handleDuplicate = () => {
    if (!activeRoadmap) return;
    try {
      const copy = duplicateRoadmap(activeRoadmap.id, dupTitle, dupStart);
      setSelectedRoadmapId(copy.id);
      setDuplicateOpen(false);
      onToast('Roadmap duplicated with shifted dates.', 'success');
      bump();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to duplicate roadmap.', 'error');
    }
  };

  const handleConfirmDelete = () => {
    if (!confirmDelete) return;
    if (confirmDelete.type === 'roadmap') {
      deleteRoadmap(confirmDelete.id);
      setSelectedRoadmapId(null);
    } else if (confirmDelete.type === 'phase') {
      deletePhase(confirmDelete.id);
    } else if (confirmDelete.type === 'milestone') {
      deleteMilestone(confirmDelete.id);
    } else if (confirmDelete.type === 'task') {
      deleteRoadmapTask(confirmDelete.id);
    }
    setConfirmDelete(null);
    onToast('Deleted successfully.', 'default');
    bump();
  };

  const renderTaskRow = (t: RoadmapTask, idx = 0) => {
    const subj = t.subject_id ? subjectMap.get(t.subject_id) : null;
    const blockers = getBlockingTaskIds(t.id, dependencies, completedTaskIds);
    const isBlocked = t.is_completed === 0 && blockers.length > 0;
    const isOverdue = t.is_completed === 0 && t.due_date != null && t.due_date < today;
    return (
      <div
        key={t.id}
        style={{ animationDelay: `${getStaggerDelayMs(idx)}ms` }}
        className={`vx-animate-stagger flex flex-wrap items-center gap-3 rounded-[14px] border px-3.5 py-2.5 transition-colors ${
          t.is_completed === 1
            ? 'border-[var(--vx-border)] bg-[var(--vx-surface)]/60 opacity-75'
            : isOverdue
            ? 'border-[var(--vx-danger)]/50 bg-[var(--vx-surface-elevated)]'
            : 'border-[var(--vx-border)] bg-[var(--vx-surface-elevated)]'
        }`}
      >
        <button
          type="button"
          onClick={() => handleToggleTask(t)}
          aria-label={t.is_completed === 1 ? 'Reopen task' : 'Complete task'}
          className="shrink-0 cursor-pointer transition-transform hover:scale-110"
          style={{
            color:
              t.is_completed === 1
                ? 'var(--vx-success)'
                : isBlocked
                ? 'var(--vx-warning)'
                : 'var(--vx-text-disabled)',
          }}
        >
          {t.is_completed === 1 ? (
            <CheckCircle2 className="h-5 w-5" />
          ) : isBlocked ? (
            <Lock className="h-4.5 w-4.5" />
          ) : (
            <Circle className="h-5 w-5" />
          )}
        </button>

        <div
          className="min-w-0 flex-1 cursor-pointer"
          onClick={() => openTaskModal(t.milestone_id, t)}
        >
          <div className="flex flex-wrap items-center gap-2">
            <p
              className={`text-sm font-medium ${
                t.is_completed === 1
                  ? 'line-through text-[var(--vx-text-disabled)]'
                  : 'text-[var(--vx-text-primary)]'
              }`}
            >
              {t.title}
            </p>
            {subj ? (
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                style={{
                  backgroundColor: `color-mix(in srgb, ${subj.color} 18%, transparent)`,
                  color: subj.color,
                }}
              >
                {subj.name}
              </span>
            ) : null}
            {isBlocked ? (
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--vx-warning) 18%, transparent)',
                  color: 'var(--vx-warning)',
                }}
              >
                Blocked
              </span>
            ) : null}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2.5 text-[11px] text-[var(--vx-text-secondary)]">
            {t.due_date ? (
              <span
                className={`font-mono ${isOverdue ? 'font-semibold text-[var(--vx-danger)]' : ''}`}
              >
                {isOverdue ? 'Overdue · ' : ''}
                {formatShortDate(t.due_date)}
                {t.due_time ? ` ${t.due_time}` : ''}
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {t.estimated_minutes}m
            </span>
            <PriorityBadge priority={t.priority} />
          </div>
        </div>

        <div className="flex items-center gap-1">
          {t.is_completed === 0 ? (
            <button
              type="button"
              onClick={() => handlePostpone(t, 1)}
              title="Postpone to tomorrow"
              className="rounded-[10px] border border-[var(--vx-border)] bg-[var(--vx-surface)] px-2 py-1 text-[11px] font-medium text-[var(--vx-text-secondary)] hover:text-[var(--vx-text-primary)] cursor-pointer"
            >
              +1d
            </button>
          ) : null}
          <IconButtonSoft
            className="h-8 w-8"
            onClick={() => {
              setDepPickId('');
              setDepModalTask(t);
            }}
            aria-label="Manage dependencies"
          >
            <Link2 className="h-3.5 w-3.5" />
          </IconButtonSoft>
          <IconButtonSoft
            className="h-8 w-8"
            tone="danger"
            onClick={() =>
              setConfirmDelete({ type: 'task', id: t.id, label: t.title })
            }
            aria-label="Delete task"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </IconButtonSoft>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--vx-text-primary)]">
            Roadmap
          </h1>
          <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
            Plan phases, milestones, dependencies, and daily execution completely offline.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SecondaryButton onClick={() => setImportState({ target: 'roadmap' })}>
            <FilePlus2 className="h-4 w-4 text-[var(--vx-success)]" />
            Import Text
          </SecondaryButton>
          <SecondaryButton onClick={() => setAutoScheduleOpen(true)}>
            <Sparkles className="h-4 w-4 text-[var(--vx-accent)]" />
            Auto-Schedule
          </SecondaryButton>
          <PrimaryButton onClick={openNewRoadmap}>
            <Plus className="h-4 w-4" />
            New Roadmap
          </PrimaryButton>
        </div>
      </div>

      {/* Roadmap Selector Pills */}
      {roadmaps.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {roadmaps.map((rm) => (
              <AppChip
                key={rm.id}
                active={activeRoadmap?.id === rm.id}
                color={rm.cover_color}
                onClick={() => setSelectedRoadmapId(rm.id)}
              >
                {rm.title}
                {rm.status === 'archived' ? ' (Archived)' : ''}
              </AppChip>
            ))}
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-[var(--vx-text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="accent-[var(--vx-primary)]"
            />
            Show archived
          </label>
        </div>
      ) : null}

      {!activeRoadmap ? (
        <EmptyState
          icon={<MapIcon className="h-7 w-7" />}
          title="No roadmaps yet"
          description="Create a structured roadmap with phases and milestones, or let Auto-Schedule turn your chapters into a balanced study plan."
          actionLabel="Create First Roadmap"
          onAction={openNewRoadmap}
        />
      ) : (
        <>
          {/* Roadmap Summary Hero Card */}
          <AppCard className="relative overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 w-1.5"
              style={{ backgroundColor: activeRoadmap.cover_color }}
            />
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 pl-2">
              <div className="flex items-center gap-4 min-w-0">
                <ProgressRing percent={roadmapProgress} size={74} strokeWidth={7} />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg sm:text-xl font-bold text-[var(--vx-text-primary)] truncate">
                      {activeRoadmap.title}
                    </h2>
                    {onTrack ? (
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                        style={{
                          backgroundColor: `color-mix(in srgb, ${
                            onTrack.status === 'behind'
                              ? 'var(--vx-danger)'
                              : onTrack.status === 'ahead'
                              ? 'var(--vx-success)'
                              : 'var(--vx-info)'
                          } 16%, transparent)`,
                          color:
                            onTrack.status === 'behind'
                              ? 'var(--vx-danger)'
                              : onTrack.status === 'ahead'
                              ? 'var(--vx-success)'
                              : 'var(--vx-info)',
                        }}
                      >
                        <TrendingUp className="h-3 w-3" />
                        {onTrack.status === 'ahead'
                          ? `Ahead +${onTrack.deltaPercent}%`
                          : onTrack.status === 'behind'
                          ? `Behind ${onTrack.deltaPercent}%`
                          : 'On track'}
                      </span>
                    ) : null}
                  </div>
                  {activeRoadmap.goal ? (
                    <p className="mt-0.5 text-sm text-[var(--vx-text-secondary)]">
                      {activeRoadmap.goal}
                    </p>
                  ) : null}
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-[var(--vx-text-secondary)]">
                    <span className="font-mono">
                      {formatShortDate(activeRoadmap.start_date)} —{' '}
                      {formatShortDate(activeRoadmap.end_date)}
                    </span>
                    {linkedExam ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--vx-surface-elevated)] px-2.5 py-0.5 font-semibold text-[var(--vx-accent)]">
                        Exam: {linkedExam.title} (
                        {Math.max(0, daysBetween(today, linkedExam.exam_date))}d left)
                      </span>
                    ) : null}
                    <span className="font-mono">
                      {roadmapTaskList.filter((t) => t.is_completed === 1).length}/
                      {roadmapTaskList.length} tasks done
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {overdueTasks.length > 0 ? (
                  <TonalButton tone="warning" onClick={handleRescheduleOverdue}>
                    <CalendarClock className="h-4 w-4" />
                    Reschedule {overdueTasks.length} missed
                  </TonalButton>
                ) : null}
                <IconButtonSoft
                  title="Copy roadmap as text"
                  onClick={() => {
                    const text = exportRoadmapAsOutline(
                      activeRoadmap,
                      phases,
                      allMilestones,
                      allTasks,
                      subjects
                    );
                    void copyTextToClipboard(text).then((ok) =>
                      onToast(
                        ok ? 'Roadmap copied as text.' : 'Copy failed.',
                        ok ? 'success' : 'error'
                      )
                    );
                  }}
                >
                  <ClipboardCopy className="h-4 w-4" />
                </IconButtonSoft>
                <IconButtonSoft
                  title="Save roadmap as .txt"
                  onClick={() => {
                    const text = exportRoadmapAsOutline(
                      activeRoadmap,
                      phases,
                      allMilestones,
                      allTasks,
                      subjects
                    );
                    downloadTextFile(
                      `${activeRoadmap.title.toLowerCase().replace(/\s+/g, '-')}.txt`,
                      text
                    );
                    onToast('Saved roadmap .txt outline.', 'success');
                  }}
                >
                  <Download className="h-4 w-4" />
                </IconButtonSoft>
                <IconButtonSoft
                  title="Duplicate as template"
                  onClick={() => {
                    setDupTitle(`${activeRoadmap.title} (Copy)`);
                    setDupStart(today);
                    setDuplicateOpen(true);
                  }}
                >
                  <Copy className="h-4 w-4" />
                </IconButtonSoft>
                <IconButtonSoft
                  title={activeRoadmap.status === 'archived' ? 'Restore roadmap' : 'Archive roadmap'}
                  onClick={() => {
                    updateRoadmap(activeRoadmap.id, {
                      status: activeRoadmap.status === 'archived' ? 'active' : 'archived',
                    });
                    onToast(
                      activeRoadmap.status === 'archived'
                        ? 'Roadmap restored.'
                        : 'Roadmap archived.',
                      'default'
                    );
                    bump();
                  }}
                >
                  {activeRoadmap.status === 'archived' ? (
                    <RotateCcw className="h-4 w-4" />
                  ) : (
                    <Archive className="h-4 w-4" />
                  )}
                </IconButtonSoft>
                <IconButtonSoft
                  tone="danger"
                  title="Delete roadmap"
                  onClick={() =>
                    setConfirmDelete({
                      type: 'roadmap',
                      id: activeRoadmap.id,
                      label: activeRoadmap.title,
                    })
                  }
                >
                  <Trash2 className="h-4 w-4" />
                </IconButtonSoft>
              </div>
            </div>
          </AppCard>

          {/* View Mode Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface)] p-1">
              {(
                [
                  { key: 'list', label: 'List', icon: <ListTree className="h-3.5 w-3.5" /> },
                  { key: 'timeline', label: 'Timeline', icon: <MapIcon className="h-3.5 w-3.5" /> },
                  { key: 'today', label: 'Today', icon: <CheckCircle2 className="h-3.5 w-3.5" /> },
                  { key: 'week', label: 'Week', icon: <CalendarClock className="h-3.5 w-3.5" /> },
                ] as const
              ).map((item) => {
                const active = tab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setTab(item.key)}
                    className={`inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? 'text-white'
                        : 'text-[var(--vx-text-secondary)] hover:text-[var(--vx-text-primary)]'
                    }`}
                    style={active ? { backgroundImage: 'var(--vx-brand-gradient)' } : undefined}
                  >
                    {item.icon}
                    {item.label}
                  </button>
                );
              })}
            </div>

            {tab === 'list' || tab === 'timeline' ? (
              <div className="flex flex-wrap items-center gap-2">
                <SecondaryButton
                  className="py-1.5 px-3 text-xs"
                  onClick={() =>
                    setImportState({ target: 'roadmap_phase', contextId: activeRoadmap.id })
                  }
                >
                  <FilePlus2 className="h-3.5 w-3.5" />
                  Import Phases
                </SecondaryButton>
                <SecondaryButton
                  onClick={() => {
                    setPhName('');
                    setPhStart(activeRoadmap.start_date);
                    setPhEnd(activeRoadmap.end_date);
                    setPhColor(activeRoadmap.cover_color);
                    setPhaseModalOpen(true);
                  }}
                >
                  <Plus className="h-4 w-4" />
                  Add Phase
                </SecondaryButton>
              </div>
            ) : null}
          </div>

          {/* TODAY VIEW */}
          {tab === 'today' ? (
            <div className="space-y-4">
              {overdueTasks.length > 0 ? (
                <AppCard>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <h3 className="text-sm font-semibold text-[var(--vx-danger)]">
                      Overdue ({overdueTasks.length})
                    </h3>
                    <button
                      type="button"
                      onClick={handleRescheduleOverdue}
                      className="text-xs font-semibold text-[var(--vx-warning)] cursor-pointer"
                    >
                      Reschedule all missed
                    </button>
                  </div>
                  <div className="space-y-2">{overdueTasks.map((t, i) => renderTaskRow(t, i))}</div>
                </AppCard>
              ) : null}

              <AppCard>
                <h3 className="text-sm font-semibold text-[var(--vx-text-primary)] mb-3">
                  Due Today ({todayTasks.length})
                </h3>
                {todayTasks.length === 0 ? (
                  <EmptyState
                    bare
                    icon={<CheckCircle2 className="h-6 w-6" />}
                    title="Nothing due today"
                    description="You are clear for today in this roadmap. Check the Week or List view to pull work forward."
                  />
                ) : (
                  <div className="space-y-2">{todayTasks.map((t, i) => renderTaskRow(t, i))}</div>
                )}
              </AppCard>
            </div>
          ) : null}

          {/* WEEK VIEW */}
          {tab === 'week' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-7 gap-2">
                {weekDays.map((day) => {
                  const count = roadmapTaskList.filter((t) => t.due_date === day).length;
                  const active = selectedWeekDay === day;
                  const dt = new Date(`${day}T00:00:00`);
                  const dayShort = dt.toLocaleDateString(undefined, { weekday: 'short' });
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => setSelectedWeekDay(day)}
                      className="vx-btn-press flex flex-col items-center rounded-[16px] border py-3 px-1 cursor-pointer"
                      style={
                        active
                          ? {
                              backgroundImage: 'var(--vx-brand-gradient)',
                              borderColor: 'transparent',
                              color: '#FFFFFF',
                            }
                          : {
                              backgroundColor: 'var(--vx-surface)',
                              borderColor: 'var(--vx-border)',
                              color: 'var(--vx-text-primary)',
                            }
                      }
                    >
                      <span className="text-[10px] font-semibold opacity-80">{dayShort}</span>
                      <span className="mt-1 font-mono text-base font-bold tabular-nums">
                        {dt.getDate()}
                      </span>
                      <span
                        className={`mt-1.5 rounded-full px-1.5 text-[10px] font-bold font-mono ${
                          active
                            ? 'bg-white/20 text-white'
                            : count > 0
                            ? 'bg-[var(--vx-surface-highlight)] text-[var(--vx-accent)]'
                            : 'text-[var(--vx-text-disabled)]'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <AppCard>
                <h3 className="text-sm font-semibold text-[var(--vx-text-primary)] mb-3">
                  Tasks for {formatShortDate(selectedWeekDay)}
                </h3>
                {roadmapTaskList.filter((t) => t.due_date === selectedWeekDay).length === 0 ? (
                  <EmptyState
                    bare
                    icon={<CalendarClock className="h-6 w-6" />}
                    title="No tasks scheduled"
                    description="Enjoy the breathing room or shift upcoming tasks into this day."
                  />
                ) : (
                  <div className="space-y-2">
                    {roadmapTaskList
                      .filter((t) => t.due_date === selectedWeekDay)
                      .map((t, i) => renderTaskRow(t, i))}
                  </div>
                )}
              </AppCard>
            </div>
          ) : null}

          {/* TIMELINE (GANTT) VIEW */}
          {tab === 'timeline' ? (
            <AppCard className="overflow-x-auto">
              {phases.length === 0 ? (
                <EmptyState
                  bare
                  icon={<MapIcon className="h-6 w-6" />}
                  title="No phases yet"
                  description="Add a phase to visualize your roadmap timeline."
                />
              ) : (
                (() => {
                  const totalSpan = Math.max(
                    1,
                    daysBetween(activeRoadmap.start_date, activeRoadmap.end_date)
                  );
                  const todayPct = Math.max(
                    0,
                    Math.min(100, (daysBetween(activeRoadmap.start_date, today) / totalSpan) * 100)
                  );
                  return (
                    <div className="min-w-[600px] space-y-5 relative">
                      <div className="flex items-center justify-between text-[11px] font-mono text-[var(--vx-text-secondary)]">
                        <span>{formatShortDate(activeRoadmap.start_date)}</span>
                        <span>Today ({formatShortDate(today)})</span>
                        <span>{formatShortDate(activeRoadmap.end_date)}</span>
                      </div>
                      <div className="relative space-y-4 py-2">
                        {/* Pulsing Today Line */}
                        <div
                          className="vx-animate-today-pulse pointer-events-none absolute top-0 bottom-0 w-0.5 z-10"
                          style={{
                            left: `${todayPct}%`,
                            backgroundColor: 'var(--vx-accent)',
                          }}
                        />
                        {phases.map((ph) => {
                          const startPct = Math.max(
                            0,
                            Math.min(
                              98,
                              (daysBetween(activeRoadmap.start_date, ph.start_date) / totalSpan) *
                                100
                            )
                          );
                          const widthPct = Math.max(
                            4,
                            Math.min(
                              100 - startPct,
                              (Math.max(1, daysBetween(ph.start_date, ph.end_date)) / totalSpan) *
                                100
                            )
                          );
                          const phProg = getPhaseProgress(ph.id);
                          const msList = allMilestones.filter((m) => m.phase_id === ph.id);
                          return (
                            <div key={ph.id} className="space-y-2">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <div className="flex items-center gap-2 font-semibold text-[var(--vx-text-primary)]">
                                  <span
                                    className="h-2.5 w-2.5 rounded-full"
                                    style={{ backgroundColor: ph.color }}
                                  />
                                  {ph.name}
                                  <span className="font-mono text-[11px] text-[var(--vx-text-secondary)]">
                                    {phProg}%
                                  </span>
                                </div>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      updatePhase(ph.id, {
                                        start_date: shiftDateByDays(ph.start_date, -2),
                                        end_date: shiftDateByDays(ph.end_date, -2),
                                      });
                                      bump();
                                    }}
                                    className="rounded-md border border-[var(--vx-border)] px-1.5 py-0.5 text-[10px] text-[var(--vx-text-secondary)] cursor-pointer"
                                  >
                                    -2d
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      updatePhase(ph.id, {
                                        start_date: shiftDateByDays(ph.start_date, 2),
                                        end_date: shiftDateByDays(ph.end_date, 2),
                                      });
                                      bump();
                                    }}
                                    className="rounded-md border border-[var(--vx-border)] px-1.5 py-0.5 text-[10px] text-[var(--vx-text-secondary)] cursor-pointer"
                                  >
                                    +2d
                                  </button>
                                </div>
                              </div>
                              <div className="relative h-8 w-full rounded-[10px] bg-[var(--vx-surface-elevated)] overflow-hidden">
                                <div
                                  className="absolute top-1 bottom-1 rounded-[8px] flex items-center px-2.5 text-[11px] font-semibold text-[#0B0D17] overflow-hidden whitespace-nowrap"
                                  style={{
                                    left: `${startPct}%`,
                                    width: `${widthPct}%`,
                                    backgroundColor: ph.color,
                                  }}
                                >
                                  {formatShortDate(ph.start_date)} – {formatShortDate(ph.end_date)}
                                </div>
                              </div>
                              {msList.length > 0 ? (
                                <div className="relative h-4 w-full">
                                  {msList.map((ms) => {
                                    const pos = Math.max(
                                      1,
                                      Math.min(
                                        99,
                                        (daysBetween(activeRoadmap.start_date, ms.target_date) /
                                          totalSpan) *
                                          100
                                      )
                                    );
                                    return (
                                      <div
                                        key={ms.id}
                                        title={`${ms.title} (${ms.target_date})`}
                                        className="absolute top-1 h-2.5 w-2.5 -translate-x-1/2 rotate-45 rounded-[2px] border border-[var(--vx-surface)]"
                                        style={{
                                          left: `${pos}%`,
                                          backgroundColor:
                                            ms.status === 'completed'
                                              ? 'var(--vx-success)'
                                              : ph.color,
                                        }}
                                      />
                                    );
                                  })}
                                </div>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()
              )}
            </AppCard>
          ) : null}

          {/* LIST HIERARCHY VIEW */}
          {tab === 'list' ? (
            <div className="space-y-4">
              {phases.length === 0 ? (
                <EmptyState
                  icon={<ListTree className="h-6 w-6" />}
                  title="No phases in this roadmap"
                  description="Add a phase (like Foundation, Practice, or Revision) to organize milestones and tasks."
                  actionLabel="Add First Phase"
                  onAction={() => {
                    setPhName('');
                    setPhStart(activeRoadmap.start_date);
                    setPhEnd(activeRoadmap.end_date);
                    setPhColor(activeRoadmap.cover_color);
                    setPhaseModalOpen(true);
                  }}
                />
              ) : (
                phases.map((ph) => {
                  const isOpen = expandedPhases[ph.id] !== false;
                  const phProg = getPhaseProgress(ph.id);
                  const msList = allMilestones.filter((m) => m.phase_id === ph.id);
                  return (
                    <AppCard key={ph.id} className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedPhases((p) => ({ ...p, [ph.id]: !isOpen }))
                          }
                          className="flex items-center gap-3 text-left min-w-0 cursor-pointer"
                        >
                          {isOpen ? (
                            <ChevronDown className="h-4 w-4 text-[var(--vx-text-secondary)]" />
                          ) : (
                            <ChevronRight className="h-4 w-4 text-[var(--vx-text-secondary)]" />
                          )}
                          <span
                            className="h-3.5 w-3.5 rounded-full shrink-0"
                            style={{ backgroundColor: ph.color }}
                          />
                          <div className="min-w-0">
                            <h3 className="text-base font-bold text-[var(--vx-text-primary)] truncate">
                              {ph.name}
                            </h3>
                            <p className="text-xs font-mono text-[var(--vx-text-secondary)]">
                              {formatShortDate(ph.start_date)} — {formatShortDate(ph.end_date)} ·{' '}
                              {phProg}%
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-2">
                          <SecondaryButton
                            className="py-1.5 px-3 text-xs"
                            onClick={() => {
                              setMsTitle('');
                              setMsTarget(ph.end_date);
                              setMsSubjectId('');
                              setMilestoneModalOpen({ phaseId: ph.id });
                            }}
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Milestone
                          </SecondaryButton>
                          <IconButtonSoft
                            className="h-8 w-8"
                            tone="danger"
                            onClick={() =>
                              setConfirmDelete({ type: 'phase', id: ph.id, label: ph.name })
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </IconButtonSoft>
                        </div>
                      </div>

                      <ProgressBar percent={phProg} color={ph.color} useGradient={false} height={6} />

                      {isOpen ? (
                        <div className="space-y-3 pl-2 sm:pl-4">
                          {msList.length === 0 ? (
                            <p className="text-xs text-[var(--vx-text-disabled)]">
                              No milestones yet. Add one above to start breaking down tasks.
                            </p>
                          ) : (
                            msList.map((ms) => {
                              const msOpen = expandedMilestones[ms.id] !== false;
                              const msTasks = allTasks.filter((t) => t.milestone_id === ms.id);
                              const msProg = getMilestoneProgress(ms.id);
                              return (
                                <div
                                  key={ms.id}
                                  className="rounded-[16px] border border-[var(--vx-border)] bg-[var(--vx-surface)] p-3.5 space-y-3"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedMilestones((m) => ({
                                          ...m,
                                          [ms.id]: !msOpen,
                                        }))
                                      }
                                      className="flex items-center gap-2 text-left cursor-pointer min-w-0"
                                    >
                                      {msOpen ? (
                                        <ChevronDown className="h-4 w-4 text-[var(--vx-text-secondary)]" />
                                      ) : (
                                        <ChevronRight className="h-4 w-4 text-[var(--vx-text-secondary)]" />
                                      )}
                                      <div className="min-w-0">
                                        <p className="text-sm font-semibold text-[var(--vx-text-primary)] truncate">
                                          {ms.title}
                                        </p>
                                        <p className="text-[11px] font-mono text-[var(--vx-text-secondary)]">
                                          Target {formatShortDate(ms.target_date)} · {msProg}%
                                        </p>
                                      </div>
                                    </button>
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        title="Import tasks from text"
                                        onClick={() =>
                                          setImportState({
                                            target: 'roadmap_milestone',
                                            contextId: ms.id,
                                          })
                                        }
                                        className="inline-flex items-center gap-1 rounded-[10px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-2 py-1 text-xs font-semibold text-[var(--vx-success)] cursor-pointer"
                                      >
                                        <FilePlus2 className="h-3.5 w-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => openTaskModal(ms.id)}
                                        className="inline-flex items-center gap-1 rounded-[10px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-2.5 py-1 text-xs font-semibold text-[var(--vx-primary-soft)] cursor-pointer"
                                      >
                                        <Plus className="h-3.5 w-3.5" />
                                        Task
                                      </button>
                                      <IconButtonSoft
                                        className="h-7 w-7"
                                        tone="danger"
                                        onClick={() =>
                                          setConfirmDelete({
                                            type: 'milestone',
                                            id: ms.id,
                                            label: ms.title,
                                          })
                                        }
                                      >
                                        <Trash2 className="h-3 w-3" />
                                      </IconButtonSoft>
                                    </div>
                                  </div>
                                  {msOpen ? (
                                    <div className="space-y-2">
                                      {msTasks.length === 0 ? (
                                        <p className="text-xs text-[var(--vx-text-disabled)] pl-6">
                                          No tasks yet.
                                        </p>
                                      ) : (
                                        msTasks.map((t, i) => renderTaskRow(t, i))
                                      )}
                                    </div>
                                  ) : null}
                                </div>
                              );
                            })
                          )}
                        </div>
                      ) : null}
                    </AppCard>
                  );
                })
              )}
            </div>
          ) : null}
        </>
      )}

      {/* Auto Schedule Modal */}
      <AutoScheduleModal
        open={autoScheduleOpen}
        onClose={() => setAutoScheduleOpen(false)}
        onSaved={(id) => {
          setSelectedRoadmapId(id);
          bump();
        }}
        onToast={(msg, tone) => onToast(msg, tone)}
      />

      <TextImportModal
        open={importState !== null}
        target={importState?.target ?? 'roadmap'}
        contextId={importState?.contextId}
        onClose={() => setImportState(null)}
        onImported={({ summaryText }) => {
          bump();
          onToast(`Roadmap imported: ${summaryText}`, 'success');
        }}
      />

      {/* New Roadmap Modal */}
      <Modal
        open={roadmapModalOpen}
        title="Create Roadmap"
        onClose={() => setRoadmapModalOpen(false)}
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
              Title
            </label>
            <input
              type="text"
              value={rmTitle}
              onChange={(e) => setRmTitle(e.target.value)}
              placeholder="e.g. Semester 2 Preparation"
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
              Goal
            </label>
            <input
              type="text"
              value={rmGoal}
              onChange={(e) => setRmGoal(e.target.value)}
              placeholder="Optional study objective"
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={rmStart}
                onChange={(e) => setRmStart(e.target.value)}
                className="vx-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                End Date
              </label>
              <input
                type="date"
                value={rmEnd}
                onChange={(e) => setRmEnd(e.target.value)}
                className="vx-input w-full px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
              Linked Exam (optional)
            </label>
            <select
              value={rmExamId}
              onChange={(e) => setRmExamId(e.target.value)}
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            >
              <option value="">None</option>
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.title} ({ex.exam_date})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1.5">
              Color
            </label>
            <ColorPickerRow value={rmColor} onChange={setRmColor} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton onClick={() => setRoadmapModalOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton onClick={handleSaveRoadmap}>Create</PrimaryButton>
          </div>
        </div>
      </Modal>

      {/* New Phase Modal */}
      <Modal
        open={phaseModalOpen}
        title="Add Phase"
        onClose={() => setPhaseModalOpen(false)}
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
              Phase Name
            </label>
            <input
              type="text"
              value={phName}
              onChange={(e) => setPhName(e.target.value)}
              placeholder="e.g. Foundation, Practice, Revision"
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={phStart}
                onChange={(e) => setPhStart(e.target.value)}
                className="vx-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                End Date
              </label>
              <input
                type="date"
                value={phEnd}
                onChange={(e) => setPhEnd(e.target.value)}
                className="vx-input w-full px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1.5">
              Color
            </label>
            <ColorPickerRow value={phColor} onChange={setPhColor} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton onClick={() => setPhaseModalOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton onClick={handleSavePhase}>Add Phase</PrimaryButton>
          </div>
        </div>
      </Modal>

      {/* New Milestone Modal */}
      <Modal
        open={Boolean(milestoneModalOpen)}
        title="Add Milestone"
        onClose={() => setMilestoneModalOpen(null)}
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
              Milestone Title
            </label>
            <input
              type="text"
              value={msTitle}
              onChange={(e) => setMsTitle(e.target.value)}
              placeholder="e.g. Complete Mechanics"
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                Target Date
              </label>
              <input
                type="date"
                value={msTarget}
                onChange={(e) => setMsTarget(e.target.value)}
                className="vx-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                Subject (optional)
              </label>
              <select
                value={msSubjectId}
                onChange={(e) => setMsSubjectId(e.target.value)}
                className="vx-input w-full px-3 py-2 text-sm"
              >
                <option value="">None</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton onClick={() => setMilestoneModalOpen(null)}>Cancel</SecondaryButton>
            <PrimaryButton onClick={handleSaveMilestone}>Add Milestone</PrimaryButton>
          </div>
        </div>
      </Modal>

      {/* Task Modal */}
      <Modal
        open={Boolean(taskModalState)}
        title={taskModalState?.editing ? 'Edit Roadmap Task' : 'New Roadmap Task'}
        onClose={() => setTaskModalState(null)}
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
              Task Title
            </label>
            <input
              type="text"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="e.g. Solve 20 kinematics problems"
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                Due Date
              </label>
              <input
                type="date"
                value={taskDueDate}
                onChange={(e) => setTaskDueDate(e.target.value)}
                className="vx-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                Due Time
              </label>
              <input
                type="time"
                value={taskDueTime}
                onChange={(e) => setTaskDueTime(e.target.value)}
                className="vx-input w-full px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                Minutes
              </label>
              <input
                type="number"
                min={5}
                max={720}
                value={taskMinutes}
                onChange={(e) => setTaskMinutes(Number(e.target.value) || 30)}
                className="vx-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                Priority
              </label>
              <select
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
                className="vx-input w-full px-3 py-2 text-sm"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                Repeat
              </label>
              <select
                value={taskRepeat}
                onChange={(e) => setTaskRepeat(e.target.value as RepeatRule)}
                className="vx-input w-full px-3 py-2 text-sm"
              >
                <option value="none">None</option>
                <option value="daily">Daily</option>
                <option value="weekdays">Weekdays</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                Subject
              </label>
              <select
                value={taskSubjectId}
                onChange={(e) => {
                  setTaskSubjectId(e.target.value);
                  setTaskChapterId('');
                }}
                className="vx-input w-full px-3 py-2 text-sm"
              >
                <option value="">None</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                Chapter
              </label>
              <select
                value={taskChapterId}
                onChange={(e) => setTaskChapterId(e.target.value)}
                disabled={!taskSubjectId}
                className="vx-input w-full px-3 py-2 text-sm disabled:opacity-50"
              >
                <option value="">None</option>
                {chapters
                  .filter((c) => String(c.subject_id) === taskSubjectId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
              Notes
            </label>
            <textarea
              rows={2}
              value={taskNotes}
              onChange={(e) => setTaskNotes(e.target.value)}
              placeholder="Optional details..."
              className="vx-input w-full px-3.5 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton onClick={() => setTaskModalState(null)}>Cancel</SecondaryButton>
            <PrimaryButton onClick={handleSaveTask}>Save Task</PrimaryButton>
          </div>
        </div>
      </Modal>

      {/* Dependency Manager Modal */}
      <Modal
        open={Boolean(depModalTask)}
        title="Task Prerequisites"
        onClose={() => setDepModalTask(null)}
        maxWidthClass="max-w-md"
      >
        {depModalTask ? (
          <div className="space-y-4">
            <p className="text-xs text-[var(--vx-text-secondary)]">
              Require other tasks to be completed before{' '}
              <span className="font-semibold text-[var(--vx-text-primary)]">
                {depModalTask.title}
              </span>{' '}
              can be marked done.
            </p>
            <div className="space-y-2">
              {dependencies
                .filter((d) => d.task_id === depModalTask.id)
                .map((d) => {
                  const req = allTasks.find((t) => t.id === d.depends_on_task_id);
                  if (!req) return null;
                  return (
                    <div
                      key={d.id}
                      className="flex items-center justify-between gap-2 rounded-[12px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-3 py-2 text-sm"
                    >
                      <span className="truncate">{req.title}</span>
                      <button
                        type="button"
                        onClick={() => {
                          removeTaskDependency(depModalTask.id, req.id);
                          bump();
                        }}
                        className="text-xs font-semibold text-[var(--vx-danger)] cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  );
                })}
            </div>
            <div className="flex gap-2">
              <select
                value={depPickId}
                onChange={(e) => setDepPickId(e.target.value)}
                className="vx-input flex-1 px-3 py-2 text-sm"
              >
                <option value="">Pick prerequisite task...</option>
                {roadmapTaskList
                  .filter((t) => t.id !== depModalTask.id)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
              </select>
              <PrimaryButton
                onClick={() => {
                  if (!depPickId) return;
                  try {
                    addTaskDependency(depModalTask.id, Number(depPickId));
                    setDepPickId('');
                    onToast('Prerequisite linked.', 'success');
                    bump();
                  } catch (err) {
                    onToast(err instanceof Error ? err.message : 'Cannot link task.', 'error');
                  }
                }}
              >
                Add
              </PrimaryButton>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Duplicate Modal */}
      <Modal
        open={duplicateOpen}
        title="Duplicate Roadmap as Template"
        onClose={() => setDuplicateOpen(false)}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
              New Title
            </label>
            <input
              type="text"
              value={dupTitle}
              onChange={(e) => setDupTitle(e.target.value)}
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
              New Start Date (all phases & tasks shift automatically)
            </label>
            <input
              type="date"
              value={dupStart}
              onChange={(e) => setDupStart(e.target.value)}
              className="vx-input w-full px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton onClick={() => setDuplicateOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton onClick={handleDuplicate}>Duplicate</PrimaryButton>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={`Delete ${confirmDelete?.type ?? 'item'}?`}
        message={`This will permanently remove "${confirmDelete?.label ?? ''}" and any items nested inside it.`}
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}

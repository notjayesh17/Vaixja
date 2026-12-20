import { useMemo, useState } from 'react';
import { Gauge, RefreshCw, Sparkles } from 'lucide-react';
import {
  buildRecoveryPlan,
  computeExamPace,
  computeStudyCapacity,
} from '../../domain/examEngines';
import { getActiveExamProfile } from '../../data/repositories/examProfilesRepo';
import { listChapters, listTopics } from '../../data/repositories/subjectsRepo';
import { listStudySessions } from '../../data/repositories/sessionsRepo';
import {
  listActiveRoadmapTasks,
  updateRoadmapTask,
} from '../../data/repositories/roadmapRepo';
import { toLocalDateKey } from '../../core/dates';
import type { RouteKey } from '../../domain/models';
import { AppCard, PrimaryButton, SecondaryButton } from '../../shared/components/ui';
import { EmptyState } from '../../shared/components/EmptyState';

export function PaceCalculatorView({
  onNavigate,
  onToast,
  refreshKey,
}: {
  onNavigate: (route: RouteKey) => void;
  onToast: (msg: string, tone?: 'default' | 'success' | 'error') => void;
  refreshKey: number;
}) {
  const todayKey = toLocalDateKey();
  const [appliedCount, setAppliedCount] = useState(0);

  const data = useMemo(() => {
    void refreshKey;
    void appliedCount;
    const exam = getActiveExamProfile();
    const sessions = listStudySessions();
    const capacity = computeStudyCapacity({
      sessions,
      onboardingDailyHours: exam?.daily_hours ?? 3,
      todayKey,
    });
    const pace = exam
      ? computeExamPace({
          examName: exam.name,
          examDate: exam.exam_date,
          todayKey,
          chapters: listChapters(),
          topics: listTopics(),
          dailyCapacityMinutes: capacity.averageDailyMinutes,
        })
      : null;
    const recovery = buildRecoveryPlan({
      tasks: listActiveRoadmapTasks(),
      todayKey,
      dailyCapacityMinutes: capacity.averageDailyMinutes,
    });
    return { exam, capacity, pace, recovery };
  }, [refreshKey, appliedCount, todayKey]);

  const handleApplyRecovery = () => {
    if (data.recovery.moves.length === 0) return;
    for (const move of data.recovery.moves) {
      updateRoadmapTask(move.taskId, { due_date: move.newDate });
    }
    setAppliedCount((c) => c + 1);
    onToast(`Recovered ${data.recovery.moves.length} task(s) within your capacity.`, 'success');
  };

  if (!data.exam || !data.pace) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--vx-text-primary)]">
          Pace Calculator
        </h1>
        <EmptyState
          icon={<Gauge className="h-6 w-6" />}
          title="Set up an exam profile first"
          description="Add your exam date and daily study hours in Profile so VAIXJA can calculate your real pace and capacity gap."
          actionLabel="Open Profile"
          onAction={() => onNavigate('profile')}
        />
      </div>
    );
  }

  const statusColor =
    data.pace.status === 'on_track' || data.pace.status === 'complete'
      ? 'var(--vx-success)'
      : data.pace.status === 'slightly_behind'
        ? 'var(--vx-warning)'
        : 'var(--vx-danger)';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--vx-text-primary)]">
          Pace Calculator
        </h1>
        <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
          Real study capacity vs. syllabus remaining for {data.exam.name}.
        </p>
      </div>

      <AppCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--vx-text-disabled)]">
              Status
            </p>
            <h2 className="mt-0.5 text-xl font-bold capitalize" style={{ color: statusColor }}>
              {data.pace.status.replace('_', ' ')}
            </h2>
          </div>
          <span className="font-mono text-sm font-bold text-[var(--vx-text-primary)]">
            {data.pace.daysLeft} days left
          </span>
        </div>

        <p className="text-sm text-[var(--vx-text-secondary)]">{data.pace.explanation}</p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3">
            <p className="text-[10px] font-semibold uppercase text-[var(--vx-text-disabled)]">
              Chapters Left
            </p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[var(--vx-text-primary)]">
              {data.pace.remainingChapters}
            </p>
          </div>
          <div className="rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3">
            <p className="text-[10px] font-semibold uppercase text-[var(--vx-text-disabled)]">
              Required / Day
            </p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[var(--vx-text-primary)]">
              {data.pace.requiredMinutesPerDay} min
            </p>
          </div>
          <div className="rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3">
            <p className="text-[10px] font-semibold uppercase text-[var(--vx-text-disabled)]">
              Real Capacity
            </p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[var(--vx-accent)]">
              {data.capacity.averageDailyMinutes} min
            </p>
          </div>
          <div className="rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3">
            <p className="text-[10px] font-semibold uppercase text-[var(--vx-text-disabled)]">
              Max Safe Load
            </p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[var(--vx-text-primary)]">
              {data.capacity.maxRecommendedMinutes} min
            </p>
          </div>
        </div>
        <p className="text-xs text-[var(--vx-text-disabled)]">{data.capacity.explanation}</p>
      </AppCard>

      {/* Guilt-free Recovery Engine */}
      <AppCard className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--vx-accent)]" />
            <h2 className="text-base font-bold text-[var(--vx-text-primary)]">
              Guilt-Free Plan Recovery
            </h2>
          </div>
          {data.recovery.moves.length > 0 ? (
            <PrimaryButton onClick={handleApplyRecovery} className="py-1.5 px-3 text-xs">
              <RefreshCw className="h-3.5 w-3.5" />
              Recover {data.recovery.moves.length} Task(s)
            </PrimaryButton>
          ) : null}
        </div>
        <p className="text-xs text-[var(--vx-text-secondary)]">{data.recovery.message}</p>

        {data.recovery.moves.length > 0 ? (
          <div className="space-y-1.5 max-h-64 overflow-y-auto">
            {data.recovery.moves.map((m) => (
              <div
                key={m.taskId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-3.5 py-2 text-xs"
              >
                <span className="font-medium text-[var(--vx-text-primary)] truncate">
                  {m.title}
                </span>
                <span className="font-mono text-[var(--vx-text-secondary)]">
                  {m.oldDate} to {m.newDate}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <SecondaryButton onClick={() => onNavigate('roadmap')} className="text-xs">
            Open Roadmap
          </SecondaryButton>
        )}
      </AppCard>
    </div>
  );
}

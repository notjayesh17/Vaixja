import { useMemo } from 'react';
import { AlertTriangle, Play, RefreshCw } from 'lucide-react';
import { computeWeakAreas } from '../../domain/examEngines';
import { listChapters, listSubjects } from '../../data/repositories/subjectsRepo';
import { listMistakes } from '../../data/repositories/mistakesRepo';
import { listRevisions } from '../../data/repositories/revisionsRepo';
import { toLocalDateKey } from '../../core/dates';
import type { RouteKey } from '../../domain/models';
import { AppCard, SecondaryButton } from '../../shared/components/ui';
import { EmptyState } from '../../shared/components/EmptyState';

export function WeakAreasView({
  onNavigate,
  refreshKey,
}: {
  onNavigate: (route: RouteKey) => void;
  refreshKey: number;
}) {
  const todayKey = toLocalDateKey();
  const weakAreas = useMemo(() => {
    void refreshKey;
    return computeWeakAreas({
      subjects: listSubjects(),
      chapters: listChapters(),
      mistakes: listMistakes(),
      revisions: listRevisions(),
      todayKey,
    });
  }, [refreshKey, todayKey]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--vx-text-primary)]">
          Weak Areas
        </h1>
        <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
          Ranked deterministically by unmastered mistakes, overdue revisions, and chapter difficulty.
        </p>
      </div>

      {weakAreas.length === 0 ? (
        <EmptyState
          icon={<AlertTriangle className="h-6 w-6" />}
          title="No weak areas flagged"
          description="Log mistakes in the Mistake Book, mark difficult chapters, or schedule revisions to see transparent rankings here."
          actionLabel="Open Subjects"
          onAction={() => onNavigate('subjects')}
        />
      ) : (
        <div className="space-y-3">
          {weakAreas.map((item) => (
            <AppCard
              key={item.chapterId}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: item.subjectColor }}
                  />
                  <h2 className="text-base font-bold text-[var(--vx-text-primary)]">
                    {item.chapterName}
                  </h2>
                  <span className="text-xs text-[var(--vx-text-secondary)]">
                    {item.subjectName}
                  </span>
                </div>
                <p className="text-xs text-[var(--vx-text-secondary)]">
                  {item.reasons.join(' · ')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span
                  className="font-mono text-sm font-bold tabular-nums px-2.5 py-1 rounded-[10px]"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--vx-danger) 16%, transparent)',
                    color: 'var(--vx-danger)',
                  }}
                >
                  {item.score}/100
                </span>
                <SecondaryButton
                  className="py-1.5 px-3 text-xs"
                  onClick={() => onNavigate('revisions')}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Revise
                </SecondaryButton>
                <SecondaryButton
                  className="py-1.5 px-3 text-xs"
                  onClick={() => onNavigate('timer')}
                >
                  <Play className="h-3.5 w-3.5" />
                  Focus
                </SecondaryButton>
              </div>
            </AppCard>
          ))}
        </div>
      )}
    </div>
  );
}

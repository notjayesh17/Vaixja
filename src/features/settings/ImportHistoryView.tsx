import { useMemo } from 'react';
import { History, Undo2 } from 'lucide-react';
import { listImportHistory, undoImport, type ImportSummary } from '../../data/repositories/importRepo';
import { formatShortDate } from '../../core/dates';
import { AppCard, AppChip, TonalButton } from '../../shared/components/ui';
import { EmptyState } from '../../shared/components/EmptyState';

export function ImportHistoryView({
  onToast,
  refreshKey,
}: {
  onToast: (msg: string, tone?: 'default' | 'success' | 'error') => void;
  refreshKey: number;
}) {
  const rows = useMemo(() => {
    void refreshKey;
    return listImportHistory();
  }, [refreshKey]);

  const handleUndo = (id: number) => {
    const ok = undoImport(id);
    if (ok) {
      onToast('Import undone. Created items were removed.', 'success');
    } else {
      onToast('This import was already undone.', 'default');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[var(--vx-text-primary)]">Import History</h1>
        <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
          Inspect past text imports and undo created records atomically
        </p>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<History className="h-6 w-6" />}
          title="No imports recorded yet"
          description="Use Import from text on Subjects, Roadmap, Exams, Flashcards, or Mistakes."
        />
      ) : (
        <div className="space-y-3">
          {rows.map((r) => {
            let summary: ImportSummary = { created: 0, merged: 0, skipped: 0, counts: {} };
            try {
              summary = JSON.parse(r.summary_json) as ImportSummary;
            } catch {
              // ignore
            }
            const undone = r.is_undone === 1;
            return (
              <AppCard key={r.id} className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--vx-text-primary)] capitalize">
                      {r.target.replace(/_/g, ' ')}
                    </span>
                    <AppChip color="var(--vx-accent)">{r.source_format}</AppChip>
                    {undone ? <AppChip color="var(--vx-danger)">Undone</AppChip> : null}
                  </div>
                  <p className="text-xs text-[var(--vx-text-secondary)]">
                    {r.source_name} · {formatShortDate(r.created_at.slice(0, 10))} ·{' '}
                    {summary.created} created, {summary.merged} merged, {summary.skipped} skipped
                  </p>
                </div>
                {!undone ? (
                  <TonalButton
                    tone="warning"
                    className="py-1.5 px-3 text-xs"
                    onClick={() => handleUndo(r.id)}
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    Undo
                  </TonalButton>
                ) : null}
              </AppCard>
            );
          })}
        </div>
      )}
    </div>
  );
}

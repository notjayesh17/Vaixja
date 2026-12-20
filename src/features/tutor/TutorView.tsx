import { useMemo, useState } from 'react';
import { ArrowRight, Compass, History, Trash2 } from 'lucide-react';
import { TUTOR_INTENTS, type TutorAnswer, type TutorIntentKey } from '../../domain/tutorEngine';
import {
  askOfflineTutor,
  clearTutorHistory,
  listTutorHistory,
} from '../../data/repositories/tutorRepo';
import type { RouteKey } from '../../domain/models';
import { AppCard, PrimaryButton, SecondaryButton } from '../../shared/components/ui';
import { getStaggerDelayMs, triggerHaptic } from '../../core/theme/motion';

export function TutorView({
  onNavigate,
  refreshKey,
}: {
  onNavigate: (route: RouteKey) => void;
  refreshKey: number;
}) {
  const [answer, setAnswer] = useState<TutorAnswer | null>(null);
  const [historyVersion, setHistoryVersion] = useState(0);

  const history = useMemo(() => {
    void refreshKey;
    void historyVersion;
    return listTutorHistory(12);
  }, [refreshKey, historyVersion]);

  const handleAsk = (intent: TutorIntentKey) => {
    triggerHaptic('light');
    const result = askOfflineTutor(intent);
    setAnswer(result);
    setHistoryVersion((v) => v + 1);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--vx-text-primary)]">
          Offline Tutor
        </h1>
        <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
          Guided rule-based advice built strictly from your own SQLite data. Zero AI, zero network.
        </p>
      </div>

      {/* Fixed Intent Menu */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {TUTOR_INTENTS.map((item, idx) => (
          <button
            key={item.key}
            type="button"
            onClick={() => handleAsk(item.key)}
            style={{ animationDelay: `${getStaggerDelayMs(idx)}ms` }}
            className={`vx-animate-stagger text-left rounded-[18px] border p-4 transition-colors cursor-pointer ${
              answer?.intent === item.key
                ? 'border-[var(--vx-primary)] bg-[var(--vx-primary)]/12'
                : 'border-[var(--vx-border)] bg-[var(--vx-surface)] hover:border-[var(--vx-primary)]/60'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-sm font-semibold text-[var(--vx-text-primary)]">
                {item.label}
              </span>
              <Compass className="h-4 w-4 shrink-0 text-[var(--vx-accent)]" />
            </div>
            <p className="mt-1.5 text-xs text-[var(--vx-text-secondary)] leading-relaxed">
              {item.description}
            </p>
          </button>
        ))}
      </div>

      {/* Active Answer Card */}
      {answer ? (
        <AppCard
          className="space-y-4 vx-animate-stagger"
          style={{ borderColor: 'color-mix(in srgb, var(--vx-primary) 45%, var(--vx-border))' }}
        >
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-[var(--vx-accent)]">
              Rule-Based Analysis
            </p>
            <h2 className="mt-1 text-xl font-bold text-[var(--vx-text-primary)]">{answer.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--vx-text-secondary)]">
              {answer.body}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {answer.numbers.map((n) => (
              <div
                key={n.label}
                className="rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3"
              >
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--vx-text-disabled)]">
                  {n.label}
                </p>
                <p className="mt-1 font-mono text-base font-bold tabular-nums text-[var(--vx-text-primary)]">
                  {n.value}
                </p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            {answer.actions.map((act, i) =>
              i === 0 ? (
                <PrimaryButton key={act.label} onClick={() => onNavigate(act.route)}>
                  {act.label}
                  <ArrowRight className="h-4 w-4" />
                </PrimaryButton>
              ) : (
                <SecondaryButton key={act.label} onClick={() => onNavigate(act.route)}>
                  {act.label}
                </SecondaryButton>
              )
            )}
          </div>
        </AppCard>
      ) : null}

      {/* Past Sessions */}
      {history.length > 0 ? (
        <AppCard className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--vx-text-primary)]">
              <History className="h-4 w-4 text-[var(--vx-text-secondary)]" />
              Recent Tutor Checks
            </div>
            <button
              type="button"
              onClick={() => {
                clearTutorHistory();
                setHistoryVersion((v) => v + 1);
              }}
              className="inline-flex items-center gap-1 text-xs text-[var(--vx-text-secondary)] hover:text-[var(--vx-danger)] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          </div>
          <div className="space-y-2">
            {history.map((h) => (
              <div
                key={h.id}
                className="rounded-[12px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-3.5 py-2.5"
              >
                <p className="text-xs font-semibold text-[var(--vx-text-primary)]">{h.title}</p>
                <p className="mt-0.5 text-[11px] text-[var(--vx-text-secondary)] line-clamp-2">
                  {h.body}
                </p>
              </div>
            ))}
          </div>
        </AppCard>
      ) : null}
    </div>
  );
}

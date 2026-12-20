import { CheckCircle2, Shield, Sparkles } from 'lucide-react';
import type { RankName } from '../../domain/gamificationEngine';
import { getStaggerDelayMs } from '../../core/theme/motion';

export function RankBadge({ rank, level }: { rank: RankName | string; level: number }) {
  const color =
    rank === 'Legend'
      ? '#FBBF24'
      : rank === 'Topper'
        ? '#22D3EE'
        : rank === 'Warrior'
          ? '#34D399'
          : rank === 'Challenger'
            ? '#A78BFA'
            : '#9AA3C7';

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-[10px] border px-2.5 py-1 text-xs font-semibold font-mono tabular-nums"
      style={{
        color,
        borderColor: `color-mix(in srgb, ${color} 40%, transparent)`,
        backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)`,
      }}
    >
      <Shield className="h-3.5 w-3.5" />
      Lv {level} · {rank}
    </span>
  );
}

export function XPBar({
  xpIntoLevel,
  xpForNextLevel,
  progressPercent,
  level,
  rank,
}: {
  xpIntoLevel: number;
  xpForNextLevel: number;
  progressPercent: number;
  level: number;
  rank: RankName | string;
}) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <RankBadge rank={rank} level={level} />
        <span className="text-xs font-mono tabular-nums text-[var(--vx-text-secondary)]">
          {xpIntoLevel} / {xpForNextLevel} XP
        </span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--vx-surface-highlight)]">
        <div
          className="h-full rounded-full transition-all duration-700 ease-out"
          style={{
            width: `${Math.max(2, Math.min(100, progressPercent))}%`,
            backgroundImage: 'var(--vx-brand-gradient)',
          }}
        />
      </div>
    </div>
  );
}

export function ReadinessGauge({
  score,
  size = 116,
  strokeWidth = 10,
}: {
  score: number | null;
  size?: number;
  strokeWidth?: number;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = score !== null ? Math.max(0, Math.min(100, score)) : 0;
  const offset = circumference * (1 - pct / 100);
  const strokeColor =
    score === null
      ? 'var(--vx-text-disabled)'
      : score >= 75
        ? 'var(--vx-success)'
        : score >= 45
          ? 'var(--vx-warning)'
          : 'var(--vx-danger)';

  return (
    <div
      className="relative flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--vx-surface-highlight)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-mono text-2xl font-bold tabular-nums text-[var(--vx-text-primary)]">
          {score !== null ? score : '--'}
        </span>
        <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--vx-text-secondary)]">
          {score !== null ? 'Readiness' : 'No data'}
        </span>
      </div>
    </div>
  );
}

export function QuestCard({
  title,
  scope,
  current,
  target,
  xpReward,
  completed,
  index = 0,
}: {
  title: string;
  scope: 'daily' | 'weekly';
  current: number;
  target: number;
  xpReward: number;
  completed: boolean;
  index?: number;
}) {
  const pct = target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0;
  return (
    <div
      className="vx-animate-stagger rounded-[16px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3.5 space-y-2.5"
      style={{ animationDelay: `${getStaggerDelayMs(index)}ms` }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="text-[10px] font-semibold uppercase tracking-widest text-[var(--vx-text-disabled)]">
            {scope === 'weekly' ? 'Weekly Challenge' : 'Daily Quest'}
          </span>
          <p className="mt-0.5 text-sm font-semibold text-[var(--vx-text-primary)]">{title}</p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {completed ? (
            <CheckCircle2 className="h-4 w-4" style={{ color: 'var(--vx-success)' }} />
          ) : (
            <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--vx-accent)' }} />
          )}
          <span className="font-mono text-xs font-bold tabular-nums text-[var(--vx-primary-soft)]">
            +{xpReward} XP
          </span>
        </div>
      </div>
      <div className="flex items-center gap-2.5">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--vx-surface-highlight)]">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${pct}%`,
              backgroundColor: completed ? 'var(--vx-success)' : 'var(--vx-primary)',
            }}
          />
        </div>
        <span className="font-mono text-[11px] tabular-nums text-[var(--vx-text-secondary)]">
          {current}/{target}
        </span>
      </div>
    </div>
  );
}

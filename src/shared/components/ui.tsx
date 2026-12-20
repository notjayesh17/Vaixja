import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { SUBJECT_COLOR_SWATCHES, SUBJECT_ICON_KEYS } from '../../core/theme/colors';
import { isReducedMotionActive, MOTION_CURVE, MOTION_DURATION, triggerHaptic } from '../../core/theme/motion';
import { SubjectIcon } from './SubjectIcon';
import type { TaskPriority } from '../../domain/models';

export function AppCard({
  className = '',
  children,
  interactive = false,
  ...props
}: HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return (
    <div
      className={`vx-card p-4 sm:p-5 ${
        interactive ? 'cursor-pointer hover:border-[var(--vx-primary)] vx-btn-press' : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function GradientCard({
  className = '',
  children,
  animate = true,
  ...props
}: HTMLAttributes<HTMLDivElement> & { animate?: boolean }) {
  return (
    <div
      className={`relative overflow-hidden rounded-[20px] p-5 sm:p-6 text-white vx-glow ${
        animate ? 'vx-animate-hero-bg' : ''
      } ${className}`}
      style={{
        backgroundImage:
          'linear-gradient(135deg, var(--vx-grad-start) 0%, var(--vx-grad-end) 100%)',
      }}
      {...props}
    >
      <div
        className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full opacity-25 blur-2xl"
        style={{ background: 'radial-gradient(circle, #FFFFFF 0%, transparent 70%)' }}
      />
      <div
        className="pointer-events-none absolute -bottom-16 -left-12 h-44 w-44 rounded-full opacity-20 blur-2xl"
        style={{ background: 'radial-gradient(circle, var(--vx-accent) 0%, transparent 70%)' }}
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
}

export function AnimatedNumber({
  value,
  suffix = '',
  prefix = '',
  decimals = 0,
  className = '',
}: {
  value: number;
  suffix?: string;
  prefix?: string;
  decimals?: number;
  className?: string;
}) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(0);

  useEffect(() => {
    if (isReducedMotionActive()) {
      setDisplay(value);
      prevRef.current = value;
      return;
    }
    const startVal = prevRef.current;
    const diff = value - startVal;
    if (Math.abs(diff) < 0.01) {
      setDisplay(value);
      return;
    }
    const duration = MOTION_DURATION.hero;
    const startMs = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startMs) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(startVal + diff * eased);
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        prevRef.current = value;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  const formatted =
    decimals > 0 ? display.toFixed(decimals) : Math.round(display).toLocaleString();

  return (
    <span className={`font-mono tabular-nums font-bold ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

export function StatTile({
  icon,
  label,
  value,
  numericValue,
  suffix = '',
  trend,
  accentColor,
  onClick,
  className = '',
}: {
  icon: ReactNode;
  label: string;
  value?: string;
  numericValue?: number;
  suffix?: string;
  trend?: string;
  accentColor?: string;
  onClick?: () => void;
  className?: string;
}) {
  const color = accentColor || 'var(--vx-primary)';
  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`vx-card flex flex-col justify-between p-4 ${
        onClick ? 'cursor-pointer hover:border-[var(--vx-primary)] vx-btn-press' : ''
      } ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--vx-text-secondary)] truncate">
          {label}
        </span>
        <div
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[12px]"
          style={{
            backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)`,
            color,
          }}
        >
          {icon}
        </div>
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-2">
        <div className="text-2xl font-bold tracking-tight text-[var(--vx-text-primary)] font-mono tabular-nums">
          {numericValue !== undefined ? (
            <AnimatedNumber value={numericValue} suffix={suffix} />
          ) : (
            value
          )}
        </div>
        {trend ? (
          <span className="text-xs font-medium text-[var(--vx-text-secondary)] truncate">
            {trend}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function PrimaryButton({
  className = '',
  children,
  onClick,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      onClick={(e) => {
        triggerHaptic('light');
        onClick?.(e);
      }}
      className={`vx-btn-press inline-flex items-center justify-center gap-2 rounded-[14px] px-4 py-2.5 text-sm font-semibold text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
      style={{
        backgroundImage: 'var(--vx-brand-gradient)',
        boxShadow: '0 6px 20px var(--vx-glow)',
      }}
      {...props}
    >
      {children}
    </button>
  );
}

export function SecondaryButton({
  className = '',
  children,
  onClick,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      onClick={(e) => {
        triggerHaptic('light');
        onClick?.(e);
      }}
      className={`vx-btn-press inline-flex items-center justify-center gap-2 rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-4 py-2.5 text-sm font-medium text-[var(--vx-text-primary)] hover:border-[var(--vx-primary)] hover:bg-[var(--vx-surface-highlight)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function TonalButton({
  className = '',
  tone = 'primary',
  children,
  onClick,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: 'primary' | 'success' | 'warning' | 'danger' | 'info';
}) {
  const toneVar =
    tone === 'success'
      ? 'var(--vx-success)'
      : tone === 'warning'
      ? 'var(--vx-warning)'
      : tone === 'danger'
      ? 'var(--vx-danger)'
      : tone === 'info'
      ? 'var(--vx-info)'
      : 'var(--vx-primary)';

  return (
    <button
      onClick={(e) => {
        triggerHaptic('light');
        onClick?.(e);
      }}
      className={`vx-btn-press inline-flex items-center justify-center gap-2 rounded-[14px] px-3.5 py-2 text-sm font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
      style={{
        backgroundColor: `color-mix(in srgb, ${toneVar} 16%, transparent)`,
        color: toneVar,
      }}
      {...props}
    >
      {children}
    </button>
  );
}

export function IconButtonSoft({
  className = '',
  tone = 'default',
  children,
  onClick,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: 'default' | 'primary' | 'danger' | 'success';
}) {
  const colorVar =
    tone === 'primary'
      ? 'var(--vx-primary)'
      : tone === 'danger'
      ? 'var(--vx-danger)'
      : tone === 'success'
      ? 'var(--vx-success)'
      : 'var(--vx-text-secondary)';

  return (
    <button
      onClick={(e) => {
        triggerHaptic('light');
        onClick?.(e);
      }}
      className={`vx-btn-press inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] hover:bg-[var(--vx-surface-highlight)] cursor-pointer disabled:opacity-40 ${className}`}
      style={{ color: colorVar }}
      {...props}
    >
      {children}
    </button>
  );
}

export function AppChip({
  active = false,
  color,
  children,
  onClick,
  className = '',
}: {
  active?: boolean;
  color?: string;
  children: ReactNode;
  onClick?: () => void;
  className?: string;
}) {
  const accent = color || 'var(--vx-primary)';
  const sharedClass = `inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
    onClick ? 'cursor-pointer vx-btn-press' : ''
  } ${className}`;

  if (onClick) {
    return (
      <button
        type="button"
        onClick={() => {
          triggerHaptic('light');
          onClick();
        }}
        className={sharedClass}
        style={
          active
            ? {
                backgroundColor: `color-mix(in srgb, ${accent} 22%, transparent)`,
                color: accent,
                border: `1px solid ${accent}`,
              }
            : {
                backgroundColor: 'var(--vx-surface-elevated)',
                color: 'var(--vx-text-secondary)',
                border: '1px solid var(--vx-border)',
              }
        }
      >
        {children}
      </button>
    );
  }

  return (
    <span
      className={sharedClass}
      style={{
        backgroundColor: color
          ? `color-mix(in srgb, ${color} 16%, transparent)`
          : 'var(--vx-surface-elevated)',
        color: color || 'var(--vx-text-secondary)',
        border: `1px solid ${color ? `color-mix(in srgb, ${color} 35%, transparent)` : 'var(--vx-border)'}`,
      }}
    >
      {children}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  const map: Record<TaskPriority, { label: string; color: string }> = {
    urgent: { label: 'Urgent', color: 'var(--vx-danger)' },
    high: { label: 'High', color: 'var(--vx-danger)' },
    medium: { label: 'Medium', color: 'var(--vx-warning)' },
    low: { label: 'Low', color: 'var(--vx-info)' },
  };
  const cfg = map[priority] || map.medium;
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
      style={{
        backgroundColor: `color-mix(in srgb, ${cfg.color} 16%, transparent)`,
        color: cfg.color,
      }}
    >
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: cfg.color }}
      />
      {cfg.label}
    </span>
  );
}

export function ProgressRing({
  percent,
  size = 76,
  strokeWidth = 7,
  color,
  trackColor,
  useGradient = true,
  label,
  sublabel,
  className = '',
  breathing = false,
}: {
  percent: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  useGradient?: boolean;
  label?: ReactNode;
  sublabel?: string;
  className?: string;
  breathing?: boolean;
}) {
  const gradId = useId();
  const safePercent = Math.max(0, Math.min(100, percent));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (safePercent / 100) * circumference;

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full ${
        breathing ? 'vx-animate-glow-pulse' : ''
      } ${className}`}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        {useGradient ? (
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="var(--vx-grad-start)" />
              <stop offset="100%" stopColor="var(--vx-grad-end)" />
            </linearGradient>
          </defs>
        ) : null}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor || 'var(--vx-surface-highlight)'}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={useGradient ? `url(#${gradId})` : color || 'var(--vx-primary)'}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{
            transition: `stroke-dashoffset ${MOTION_DURATION.progress}ms ${MOTION_CURVE.standard}`,
          }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        {label !== undefined ? (
          label
        ) : (
          <span className="font-mono text-sm font-bold tabular-nums text-[var(--vx-text-primary)]">
            {Math.round(safePercent)}%
          </span>
        )}
        {sublabel ? (
          <span className="text-[10px] font-medium text-[var(--vx-text-secondary)]">
            {sublabel}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function ProgressBar({
  percent,
  color,
  height = 8,
  useGradient = true,
  shimmer = false,
  className = '',
}: {
  percent: number;
  color?: string;
  height?: number;
  useGradient?: boolean;
  shimmer?: boolean;
  className?: string;
}) {
  const safePercent = Math.max(0, Math.min(100, percent));
  return (
    <div
      className={`w-full overflow-hidden rounded-full bg-[var(--vx-surface-highlight)] ${className}`}
      style={{ height }}
    >
      <div
        className={`h-full rounded-full ${shimmer ? 'vx-shimmer' : ''}`}
        style={{
          width: `${safePercent}%`,
          backgroundImage: !shimmer && useGradient ? 'var(--vx-brand-gradient)' : undefined,
          backgroundColor: !shimmer && !useGradient ? color || 'var(--vx-primary)' : undefined,
          transition: `width ${MOTION_DURATION.progress}ms ${MOTION_CURVE.standard}`,
        }}
      />
    </div>
  );
}

export function SectionHeader({
  title,
  subtitle,
  actionLabel,
  onAction,
  rightSlot,
  className = '',
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  rightSlot?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex items-end justify-between gap-3 ${className}`}>
      <div className="min-w-0">
        <h2 className="text-base sm:text-lg font-semibold text-[var(--vx-text-primary)] truncate">
          {title}
        </h2>
        {subtitle ? (
          <p className="mt-0.5 text-xs text-[var(--vx-text-secondary)]">{subtitle}</p>
        ) : null}
      </div>
      {rightSlot ? (
        <div className="shrink-0">{rightSlot}</div>
      ) : actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold text-[var(--vx-primary-soft)] hover:text-[var(--vx-accent)] transition-colors cursor-pointer"
        >
          {actionLabel}
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </div>
  );
}

export function SkeletonList({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="vx-card p-4">
          <div className="h-4 w-2/5 rounded-md vx-shimmer" />
          <div className="mt-2.5 h-3 w-4/5 rounded-md vx-shimmer" />
        </div>
      ))}
    </div>
  );
}

export function ColorPickerRow({
  value,
  onChange,
}: {
  value: string;
  onChange: (color: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {SUBJECT_COLOR_SWATCHES.map((hex) => {
        const selected = value.toLowerCase() === hex.toLowerCase();
        return (
          <button
            key={hex}
            type="button"
            onClick={() => {
              triggerHaptic('light');
              onChange(hex);
            }}
            aria-label={`Select color ${hex}`}
            className="flex h-8 w-8 items-center justify-center rounded-full transition-transform hover:scale-110 cursor-pointer"
            style={{
              backgroundColor: hex,
              boxShadow: selected ? `0 0 0 3px var(--vx-surface), 0 0 0 5px ${hex}` : undefined,
            }}
          >
            {selected ? <Check className="h-4 w-4 text-[#0B0D17]" strokeWidth={3} /> : null}
          </button>
        );
      })}
    </div>
  );
}

export function IconPickerGrid({
  value,
  color,
  onChange,
}: {
  value: string;
  color: string;
  onChange: (key: string) => void;
}) {
  return (
    <div className="grid grid-cols-6 gap-2">
      {SUBJECT_ICON_KEYS.map((key) => {
        const selected = value === key;
        return (
          <button
            key={key}
            type="button"
            onClick={() => {
              triggerHaptic('light');
              onChange(key);
            }}
            aria-label={`Select icon ${key}`}
            className="flex h-10 w-full items-center justify-center rounded-[12px] border transition-all cursor-pointer vx-btn-press"
            style={{
              borderColor: selected ? color : 'var(--vx-border)',
              backgroundColor: selected
                ? `color-mix(in srgb, ${color} 18%, transparent)`
                : 'var(--vx-surface-elevated)',
            }}
          >
            <SubjectIcon
              iconKey={key}
              className="h-4 w-4"
              color={selected ? color : 'var(--vx-text-secondary)'}
            />
          </button>
        );
      })}
    </div>
  );
}

import type { ReactNode } from 'react';
import { PrimaryButton } from './ui';

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  bare = false,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  bare?: boolean;
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center px-6 py-10 ${
        bare ? '' : 'vx-card border-dashed'
      }`}
    >
      <div
        className="vx-animate-float flex h-14 w-14 items-center justify-center rounded-[18px]"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--vx-primary) 16%, transparent)',
          color: 'var(--vx-primary-soft)',
          boxShadow: '0 0 24px var(--vx-glow)',
        }}
      >
        {icon}
      </div>
      <h3 className="mt-4 text-base font-semibold text-[var(--vx-text-primary)]">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm text-[var(--vx-text-secondary)]">{description}</p>
      {actionLabel && onAction ? (
        <PrimaryButton onClick={onAction} className="mt-5">
          {actionLabel}
        </PrimaryButton>
      ) : null}
    </div>
  );
}

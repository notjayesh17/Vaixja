import { CheckCircle2, Info, XCircle } from 'lucide-react';

export interface ToastItem {
  id: number;
  message: string;
  tone: 'default' | 'success' | 'error';
  actionLabel?: string;
  onAction?: () => void;
}

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-[60] flex flex-col gap-2 w-[92vw] max-w-md pointer-events-none">
      {toasts.map((t) => {
        const color =
          t.tone === 'success'
            ? 'var(--vx-success)'
            : t.tone === 'error'
            ? 'var(--vx-danger)'
            : 'var(--vx-primary-soft)';
        return (
          <div
            key={t.id}
            onClick={() => onDismiss(t.id)}
            className={`vx-animate-sheet pointer-events-auto flex items-center gap-3 rounded-[16px] border px-4 py-3 text-sm font-medium shadow-xl cursor-pointer ${
              t.tone === 'error' ? 'vx-animate-shake' : ''
            }`}
            style={{
              backgroundColor: 'var(--vx-surface-elevated)',
              borderColor: `color-mix(in srgb, ${color} 45%, var(--vx-border))`,
              color: 'var(--vx-text-primary)',
            }}
          >
            {t.tone === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color }} />
            ) : t.tone === 'error' ? (
              <XCircle className="h-4 w-4 shrink-0" style={{ color }} />
            ) : (
              <Info className="h-4 w-4 shrink-0" style={{ color }} />
            )}
            <span className="flex-1 min-w-0 truncate">{t.message}</span>
            {t.actionLabel && t.onAction ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  t.onAction?.();
                  onDismiss(t.id);
                }}
                className="shrink-0 rounded-[10px] px-2.5 py-1 text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: `color-mix(in srgb, ${color} 20%, transparent)`,
                  color,
                }}
              >
                {t.actionLabel}
              </button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

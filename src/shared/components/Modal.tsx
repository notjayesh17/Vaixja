import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { IconButtonSoft } from './ui';

export function Modal({
  open,
  title,
  onClose,
  children,
  maxWidthClass = 'max-w-lg',
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  maxWidthClass?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#060812]/70 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={`vx-animate-sheet w-full ${maxWidthClass} max-h-[90vh] flex flex-col overflow-hidden rounded-t-[28px] sm:rounded-[24px] border border-[var(--vx-border)] bg-[var(--vx-surface)] shadow-2xl`}
      >
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[var(--vx-border)] sm:hidden" />
        <div className="flex items-center justify-between gap-3 border-b border-[var(--vx-border)] px-5 py-4">
          <h3 className="text-base sm:text-lg font-semibold text-[var(--vx-text-primary)] truncate">
            {title}
          </h3>
          <IconButtonSoft onClick={onClose} aria-label="Close modal">
            <X className="h-4 w-4" />
          </IconButtonSoft>
        </div>
        <div className="overflow-y-auto px-5 py-4 pb-safe">{children}</div>
      </div>
    </div>,
    document.body
  );
}

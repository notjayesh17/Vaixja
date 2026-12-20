import { AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';
import { SecondaryButton, TonalButton } from './ui';

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Delete',
  destructive = true,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} title={title} onClose={onCancel} maxWidthClass="max-w-md">
      <div className="flex items-start gap-3.5">
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px]"
          style={{
            backgroundColor: `color-mix(in srgb, ${destructive ? 'var(--vx-danger)' : 'var(--vx-warning)'} 16%, transparent)`,
            color: destructive ? 'var(--vx-danger)' : 'var(--vx-warning)',
          }}
        >
          <AlertTriangle className="h-5 w-5" />
        </div>
        <p className="text-sm leading-relaxed text-[var(--vx-text-secondary)]">{message}</p>
      </div>
      <div className="mt-6 flex items-center justify-end gap-2.5">
        <SecondaryButton onClick={onCancel}>Cancel</SecondaryButton>
        <TonalButton
          tone={destructive ? 'danger' : 'warning'}
          onClick={onConfirm}
        >
          {confirmLabel}
        </TonalButton>
      </div>
    </Modal>
  );
}

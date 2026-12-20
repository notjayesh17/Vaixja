import { useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../../core/usePWAInstall';
import { Modal } from './Modal';
import { PrimaryButton, SecondaryButton } from './ui';
import { triggerHaptic } from '../../core/theme/motion';

export function PWAInstallButton({
  variant = 'sidebar',
}: {
  variant?: 'sidebar' | 'header' | 'settings';
}) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'settings') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--vx-surface-elevated)] px-3 py-1 text-xs font-semibold text-[var(--vx-success)]">
          Installed on this device
        </span>
      );
    }
    return null;
  }

  const handleInstall = async () => {
    triggerHaptic('light');
    await install();
  };

  if (isInstallable) {
    if (variant === 'header') {
      return (
        <button
          type="button"
          onClick={() => void handleInstall()}
          aria-label="Install app"
          title="Install VAIXJA"
          className="flex h-9 w-9 items-center justify-center rounded-[12px] border border-[var(--vx-primary)]/40 bg-[var(--vx-primary)]/15 text-[var(--vx-primary-soft)] cursor-pointer vx-btn-press"
        >
          <Download className="h-4 w-4" />
        </button>
      );
    }
    if (variant === 'settings') {
      return (
        <PrimaryButton type="button" onClick={() => void handleInstall()}>
          <Download className="h-4 w-4" />
          Install App
        </PrimaryButton>
      );
    }
    return (
      <button
        type="button"
        onClick={() => void handleInstall()}
        className="w-full flex items-center justify-center gap-2 rounded-[12px] px-3 py-2 text-xs font-semibold text-white cursor-pointer vx-btn-press"
        style={{ backgroundImage: 'var(--vx-brand-gradient)' }}
      >
        <Download className="h-3.5 w-3.5" />
        Install App
      </button>
    );
  }

  if (isIOS || variant === 'settings') {
    return (
      <>
        {variant === 'header' ? (
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            aria-label="Install instructions"
            title="Install VAIXJA"
            className="flex h-9 w-9 items-center justify-center rounded-[12px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] text-[var(--vx-text-secondary)] cursor-pointer"
          >
            <Smartphone className="h-4 w-4" />
          </button>
        ) : (
          <SecondaryButton
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className={variant === 'sidebar' ? 'w-full !py-2 text-xs' : ''}
          >
            <Smartphone className="h-3.5 w-3.5" />
            {isIOS ? 'Install on iOS' : 'How to Install'}
          </SecondaryButton>
        )}

        <Modal
          open={showIOSGuide}
          title={isIOS ? 'Install on iPhone or iPad' : 'Install VAIXJA App'}
          onClose={() => setShowIOSGuide(false)}
        >
          <div className="space-y-3 text-sm text-[var(--vx-text-secondary)]">
            {isIOS ? (
              <ol className="list-decimal list-inside space-y-1.5">
                <li>Tap the <strong className="text-[var(--vx-text-primary)]">Share</strong> button in Safari.</li>
                <li>Scroll down and tap <strong className="text-[var(--vx-text-primary)]">Add to Home Screen</strong>.</li>
                <li>Tap <strong className="text-[var(--vx-text-primary)]">Add</strong> to launch VAIXJA offline.</li>
              </ol>
            ) : (
              <p>
                Open your browser menu and select <strong className="text-[var(--vx-text-primary)]">Install app</strong> or <strong className="text-[var(--vx-text-primary)]">Add to Home Screen</strong>. Once installed, VAIXJA opens standalone and runs offline.
              </p>
            )}
            <div className="flex justify-end pt-2">
              <PrimaryButton type="button" onClick={() => setShowIOSGuide(false)}>
                Got it
              </PrimaryButton>
            </div>
          </div>
        </Modal>
      </>
    );
  }

  return null;
}

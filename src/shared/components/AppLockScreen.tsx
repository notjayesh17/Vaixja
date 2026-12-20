import { useState } from 'react';
import { Delete, Fingerprint, Lock } from 'lucide-react';
import { verifyPin } from '../../domain/pinCrypto';
import { triggerHaptic } from '../../core/theme/motion';

export function AppLockScreen({
  pinHash,
  pinSalt,
  biometricEnabled,
  onUnlock,
}: {
  pinHash: string;
  pinSalt: string;
  biometricEnabled: boolean;
  onUnlock: () => void;
}) {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState('');
  const [shake, setShake] = useState(false);
  const [checking, setChecking] = useState(false);

  const attemptVerify = async (value: string) => {
    setChecking(true);
    try {
      const ok = await verifyPin(value, pinSalt, pinHash);
      if (ok) {
        triggerHaptic('success');
        onUnlock();
      } else {
        setError('Incorrect PIN');
        setShake(true);
        setTimeout(() => {
          setShake(false);
          setDigits('');
        }, 360);
      }
    } finally {
      setChecking(false);
    }
  };

  const pushDigit = (d: string) => {
    if (checking || digits.length >= 6) return;
    triggerHaptic('light');
    setError('');
    setDigits((prev) => prev + d);
  };

  const handleBiometric = async () => {
    try {
      if (
        typeof window !== 'undefined' &&
        'PublicKeyCredential' in window &&
        typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function'
      ) {
        const available =
          await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
        if (!available) {
          setError('Biometric authentication is not available on this device.');
          return;
        }
        setError('Enter your PIN to unlock this browser session.');
      } else {
        setError('Biometrics unavailable. Please use your PIN.');
      }
    } catch {
      setError('Biometrics unavailable. Please use your PIN.');
    }
  };

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[var(--vx-bg)] px-6 text-center">
      <div
        className="mb-5 flex h-16 w-16 items-center justify-center rounded-[20px] text-white vx-glow"
        style={{ backgroundImage: 'var(--vx-brand-gradient)' }}
      >
        <Lock className="h-7 w-7" />
      </div>
      <h1 className="text-xl font-bold text-[var(--vx-text-primary)]">VAIXJA is Locked</h1>
      <p className="mt-1 text-xs text-[var(--vx-text-secondary)]">
        Enter your 4 to 6 digit PIN to continue
      </p>

      {/* PIN Dots */}
      <div className={`my-6 flex items-center gap-3 ${shake ? 'vx-animate-shake' : ''}`}>
        {Array.from({ length: 6 }).map((_, idx) => {
          const filled = idx < digits.length;
          return (
            <span
              key={idx}
              className={`h-3.5 w-3.5 rounded-full border transition-all ${
                filled ? 'vx-pin-fill border-transparent' : 'border-[var(--vx-border)]'
              }`}
              style={{
                backgroundColor: filled ? 'var(--vx-primary)' : 'transparent',
                boxShadow: filled ? '0 0 12px var(--vx-glow)' : undefined,
              }}
            />
          );
        })}
      </div>

      {error ? (
        <p className="mb-3 text-xs font-medium text-[var(--vx-danger)]">{error}</p>
      ) : (
        <div className="mb-3 h-4" />
      )}

      {/* Keypad */}
      <div className="grid w-full max-w-[260px] grid-cols-3 gap-3">
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => pushDigit(k)}
            className="vx-btn-press flex h-14 items-center justify-center rounded-[16px] border border-[var(--vx-border)] bg-[var(--vx-surface)] font-mono text-xl font-bold text-[var(--vx-text-primary)] cursor-pointer hover:border-[var(--vx-primary)]"
          >
            {k}
          </button>
        ))}

        <button
          type="button"
          onClick={() => {
            if (biometricEnabled) void handleBiometric();
          }}
          disabled={!biometricEnabled}
          aria-label="Biometric unlock"
          className="vx-btn-press flex h-14 items-center justify-center rounded-[16px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] text-[var(--vx-accent)] cursor-pointer disabled:opacity-30"
        >
          <Fingerprint className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={() => pushDigit('0')}
          className="vx-btn-press flex h-14 items-center justify-center rounded-[16px] border border-[var(--vx-border)] bg-[var(--vx-surface)] font-mono text-xl font-bold text-[var(--vx-text-primary)] cursor-pointer hover:border-[var(--vx-primary)]"
        >
          0
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic('light');
            setDigits((d) => d.slice(0, -1));
            setError('');
          }}
          aria-label="Backspace"
          className="vx-btn-press flex h-14 items-center justify-center rounded-[16px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] text-[var(--vx-text-secondary)] cursor-pointer"
        >
          <Delete className="h-5 w-5" />
        </button>
      </div>

      <button
        type="button"
        disabled={digits.length < 4 || checking}
        onClick={() => void attemptVerify(digits)}
        className="vx-btn-press mt-6 w-full max-w-[260px] rounded-[14px] px-4 py-3 text-sm font-semibold text-white cursor-pointer disabled:opacity-40"
        style={{
          backgroundImage: 'var(--vx-brand-gradient)',
          boxShadow: '0 6px 20px var(--vx-glow)',
        }}
      >
        Unlock
      </button>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { BookOpenCheck } from 'lucide-react';
import { isReducedMotionActive } from '../../core/theme/motion';

export function SplashScreen({ onDone }: { onDone: () => void }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const ms = isReducedMotionActive() ? 180 : 950;
    const t = window.setTimeout(() => {
      setVisible(false);
      onDone();
    }, ms);
    return () => window.clearTimeout(t);
  }, [onDone]);

  if (!visible) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[var(--vx-bg)]"
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 45%, color-mix(in srgb, var(--vx-primary) 22%, transparent), transparent 60%)',
      }}
    >
      <div className="vx-animate-splash flex flex-col items-center gap-4">
        <div
          className="flex h-20 w-20 items-center justify-center rounded-[26px] text-white vx-glow"
          style={{ backgroundImage: 'var(--vx-brand-gradient)' }}
        >
          <BookOpenCheck className="h-10 w-10" strokeWidth={2.2} />
        </div>
        <div className="text-center">
          <h1 className="text-3xl font-bold tracking-tight text-[var(--vx-text-primary)]">
            VAIXJA
          </h1>
          <p className="mt-1 text-xs font-medium tracking-widest uppercase text-[var(--vx-text-secondary)]">
            Offline Study Studio
          </p>
        </div>
      </div>
    </div>
  );
}

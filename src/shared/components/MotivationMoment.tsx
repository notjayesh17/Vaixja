import { useEffect, useState } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import {
  formatMotivationDisplay,
  type MotivationLanguage,
  type MotivationLine,
} from '../../domain/motivationLogic';
import { isReducedMotionActive } from '../../core/theme/motion';

export function MotivationMoment({
  line,
  language,
  onDone,
}: {
  line: MotivationLine;
  language: MotivationLanguage;
  onDone: () => void;
}) {
  const [closing, setClosing] = useState(false);
  const { primary, secondary } = formatMotivationDisplay(line, language);
  const reduced = isReducedMotionActive();

  useEffect(() => {
    const t = window.setTimeout(() => {
      setClosing(true);
      onDone();
    }, reduced ? 1200 : 2500);
    return () => window.clearTimeout(t);
  }, [onDone, reduced]);

  if (closing) return null;

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Skip motivation moment"
      onClick={() => {
        setClosing(true);
        onDone();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
          setClosing(true);
          onDone();
        }
      }}
      className="fixed inset-0 z-[95] flex flex-col items-center justify-center p-8 text-center cursor-pointer select-none bg-[var(--vx-bg)]"
      style={{
        backgroundImage:
          'radial-gradient(circle at 25% 25%, color-mix(in srgb, var(--vx-primary) 26%, transparent), transparent 55%), radial-gradient(circle at 80% 80%, color-mix(in srgb, var(--vx-accent) 18%, transparent), transparent 55%)',
      }}
    >
      <div
        className={`max-w-xl space-y-5 ${reduced ? '' : 'vx-animate-stagger'}`}
      >
        <div
          className="mx-auto flex h-12 w-12 items-center justify-center rounded-[16px]"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--vx-primary) 20%, transparent)',
            color: 'var(--vx-primary-soft)',
          }}
        >
          <Sparkles className="h-6 w-6" />
        </div>
        <p className="text-2xl sm:text-3xl font-bold tracking-tight leading-snug text-[var(--vx-text-primary)]">
          {primary}
        </p>
        {secondary ? (
          <p className="text-sm sm:text-base font-medium leading-relaxed text-[var(--vx-text-secondary)]">
            {secondary}
          </p>
        ) : null}
        <div className="pt-4 inline-flex items-center gap-2 text-xs font-semibold text-[var(--vx-accent)]">
          Continue
          <ArrowRight className="h-3.5 w-3.5" />
        </div>
      </div>
    </div>
  );
}

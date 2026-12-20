export const MOTION_DURATION = {
  instant: 100,
  fast: 200,
  normal: 300,
  slow: 500,
  hero: 700,
  progress: 800,
} as const;

export const MOTION_CURVE = {
  standard: 'cubic-bezier(0.22, 1, 0.36, 1)',
  emphasized: 'cubic-bezier(0.4, 0, 0.2, 1)',
  spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
  exit: 'cubic-bezier(0.32, 0, 0.67, 0)',
} as const;

export const STAGGER_STEP_MS = 40;
export const STAGGER_MAX_ITEMS = 8;

let globalReduceMotion = false;
let globalHapticsEnabled = true;

export function setMotionPreferences(reduceMotion: boolean, hapticsEnabled: boolean): void {
  globalReduceMotion = reduceMotion;
  globalHapticsEnabled = hapticsEnabled;
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('reduce-motion', reduceMotion);
  }
}

export function isReducedMotionActive(): boolean {
  if (globalReduceMotion) return true;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  return false;
}

export function getStaggerDelayMs(index: number): number {
  if (isReducedMotionActive()) return 0;
  return Math.min(index, STAGGER_MAX_ITEMS) * STAGGER_STEP_MS;
}

export function triggerHaptic(kind: 'light' | 'medium' | 'success' = 'light'): void {
  if (!globalHapticsEnabled) return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(kind === 'success' ? [14, 40, 22] : kind === 'medium' ? 28 : 10);
    } catch {
      // Ignore environments disallowing vibration
    }
  }
}

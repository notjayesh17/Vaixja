import { useEffect, useRef } from 'react';
import { Award, X } from 'lucide-react';
import type { Achievement } from '../../domain/models';
import { isReducedMotionActive } from '../../core/theme/motion';
import { PrimaryButton } from './ui';

export function AchievementCelebration({
  achievements,
  onClose,
}: {
  achievements: Achievement[];
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (achievements.length === 0 || isReducedMotionActive()) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = (canvas.width = window.innerWidth);
    const h = (canvas.height = window.innerHeight);
    const palette = ['#7C5CFF', '#22D3EE', '#34D399', '#FBBF24', '#F472B6', '#A78BFA'];

    const particles = Array.from({ length: 64 }).map(() => {
      const angle = Math.random() * Math.PI * 2;
      const speed = 3 + Math.random() * 8;
      return {
        x: w / 2,
        y: h / 2 - 40,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 3,
        size: 4 + Math.random() * 6,
        color: palette[Math.floor(Math.random() * palette.length)],
        life: 1,
        rotation: Math.random() * Math.PI,
      };
    });

    let raf = 0;
    const frame = () => {
      ctx.clearRect(0, 0, w, h);
      let alive = false;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.22;
        p.life -= 0.018;
        p.rotation += 0.08;
        if (p.life > 0) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = Math.max(0, p.life);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
          ctx.restore();
        }
      }
      if (alive) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [achievements]);

  if (achievements.length === 0) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[#060812]/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 z-0" />
      <div
        onClick={(e) => e.stopPropagation()}
        className="vx-animate-sheet relative z-10 w-full max-w-sm rounded-[28px] border border-[var(--vx-border)] bg-[var(--vx-surface)] p-6 text-center vx-glow"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close celebration"
          className="absolute right-4 top-4 rounded-full p-1.5 text-[var(--vx-text-secondary)] hover:bg-[var(--vx-surface-elevated)] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
        <div
          className="mx-auto flex h-16 w-16 items-center justify-center rounded-[22px] text-white vx-glow"
          style={{ backgroundImage: 'var(--vx-brand-gradient)' }}
        >
          <Award className="h-8 w-8" />
        </div>
        <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-[var(--vx-accent)]">
          Achievement Unlocked
        </p>
        <h3 className="mt-1.5 text-xl font-bold text-[var(--vx-text-primary)]">
          {achievements[0].title}
        </h3>
        <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
          {achievements[0].description}
        </p>
        {achievements.length > 1 ? (
          <p className="mt-2 text-xs font-medium text-[var(--vx-primary-soft)]">
            Plus {achievements.length - 1} more unlocked
          </p>
        ) : null}
        <PrimaryButton onClick={onClose} className="mt-5 w-full">
          Continue Studying
        </PrimaryButton>
      </div>
    </div>
  );
}

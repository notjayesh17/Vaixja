import type { FlashcardRating } from './models';
import { addDays } from '../core/dates';

export interface Sm2State {
  interval_days: number;
  ease_factor: number;
  repetitions: number;
}

export interface Sm2Result extends Sm2State {
  due_date: string;
}

/**
 * Pure offline SM-2-style spaced repetition scheduler for flashcards.
 * Deterministic and completely local.
 */
export function scheduleFlashcardReview(
  current: Sm2State,
  rating: FlashcardRating,
  todayKey: string
): Sm2Result {
  const ease = Math.max(1.3, Number.isFinite(current.ease_factor) ? current.ease_factor : 2.5);
  const reps = Math.max(0, Math.floor(current.repetitions || 0));
  const prevInterval = Math.max(0, Math.floor(current.interval_days || 0));

  if (rating === 'again') {
    const nextEase = Math.max(1.3, Math.round((ease - 0.2) * 100) / 100);
    return {
      interval_days: 1,
      ease_factor: nextEase,
      repetitions: 0,
      due_date: todayKey,
    };
  }

  if (rating === 'hard') {
    const nextInterval = reps === 0 ? 1 : Math.max(1, Math.round(prevInterval * 1.2));
    const nextEase = Math.max(1.3, Math.round((ease - 0.15) * 100) / 100);
    return {
      interval_days: nextInterval,
      ease_factor: nextEase,
      repetitions: reps + 1,
      due_date: addDays(todayKey, nextInterval),
    };
  }

  if (rating === 'good') {
    let nextInterval: number;
    if (reps === 0) nextInterval = 1;
    else if (reps === 1) nextInterval = 4;
    else nextInterval = Math.max(2, Math.round(prevInterval * ease));
    return {
      interval_days: nextInterval,
      ease_factor: Math.round(ease * 100) / 100,
      repetitions: reps + 1,
      due_date: addDays(todayKey, nextInterval),
    };
  }

  // 'easy'
  let nextInterval: number;
  if (reps === 0) nextInterval = 4;
  else if (reps === 1) nextInterval = 7;
  else nextInterval = Math.max(4, Math.round(prevInterval * ease * 1.3));
  const nextEase = Math.min(3.2, Math.round((ease + 0.15) * 100) / 100);
  return {
    interval_days: nextInterval,
    ease_factor: nextEase,
    repetitions: reps + 1,
    due_date: addDays(todayKey, nextInterval),
  };
}

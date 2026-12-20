import type { ActiveTimerState, PomodoroPhase, TimerMode } from './models';

export interface TimerSettingsInput {
  pomodoroFocusMinutes: number;
  pomodoroShortBreakMinutes: number;
  pomodoroLongBreakMinutes: number;
  pomodoroRoundsBeforeLong: number;
}

export function getPhaseTargetSeconds(phase: PomodoroPhase, settings: TimerSettingsInput): number {
  if (phase === 'focus') return Math.max(60, settings.pomodoroFocusMinutes * 60);
  if (phase === 'short_break') return Math.max(60, settings.pomodoroShortBreakMinutes * 60);
  return Math.max(60, settings.pomodoroLongBreakMinutes * 60);
}

export function computeElapsedSeconds(state: ActiveTimerState, nowMs: number = Date.now()): number {
  const base = Math.max(0, Math.floor(state.accumulated_seconds));
  if (state.is_running === 1 && state.is_paused === 0 && state.started_at_ms != null) {
    const delta = Math.max(0, Math.floor((nowMs - state.started_at_ms) / 1000));
    return base + delta;
  }
  return base;
}

export function computeDisplaySeconds(state: ActiveTimerState, nowMs: number = Date.now()): number {
  const elapsed = computeElapsedSeconds(state, nowMs);
  if (state.mode === 'stopwatch') {
    return elapsed;
  }
  return Math.max(0, state.target_seconds - elapsed);
}

export function isPomodoroComplete(state: ActiveTimerState, nowMs: number = Date.now()): boolean {
  if (state.mode !== 'pomodoro') return false;
  if (state.is_running !== 1 || state.is_paused === 1) return false;
  return computeElapsedSeconds(state, nowMs) >= state.target_seconds;
}

export function getNextPomodoroPhase(
  currentPhase: PomodoroPhase,
  currentRound: number,
  roundsBeforeLong: number
): { nextPhase: PomodoroPhase; nextRound: number } {
  const safeRounds = Math.max(1, roundsBeforeLong);
  if (currentPhase === 'focus') {
    if (currentRound % safeRounds === 0) {
      return { nextPhase: 'long_break', nextRound: currentRound };
    }
    return { nextPhase: 'short_break', nextRound: currentRound };
  }
  return { nextPhase: 'focus', nextRound: currentRound + 1 };
}

export function createIdleTimerState(
  mode: TimerMode,
  settings: TimerSettingsInput,
  overrides: Partial<Pick<ActiveTimerState, 'subject_id' | 'chapter_id' | 'task_id' | 'roadmap_task_id'>> = {}
): Omit<ActiveTimerState, 'id' | 'updated_at'> {
  return {
    is_running: 0,
    is_paused: 0,
    mode,
    phase: 'focus',
    subject_id: overrides.subject_id ?? null,
    chapter_id: overrides.chapter_id ?? null,
    task_id: overrides.task_id ?? null,
    roadmap_task_id: overrides.roadmap_task_id ?? null,
    started_at_ms: null,
    accumulated_seconds: 0,
    target_seconds: mode === 'pomodoro' ? getPhaseTargetSeconds('focus', settings) : 0,
    pomodoro_round: 1,
  };
}

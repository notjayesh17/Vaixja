import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  createStudySession,
  getActiveTimerState,
  saveActiveTimerState,
} from '../data/repositories/sessionsRepo';
import { getSettings } from '../data/repositories/settingsRepo';
import { evaluateAndUnlockAchievements } from '../data/repositories/achievementsRepo';
import { listTracks, listTracksInPlaylist } from '../data/repositories/musicRepo';
import {
  computeDisplaySeconds,
  computeElapsedSeconds,
  getNextPomodoroPhase,
  getPhaseTargetSeconds,
  isPomodoroComplete,
} from '../domain/timerLogic';
import type { Achievement, ActiveTimerState, PomodoroPhase, TimerMode } from '../domain/models';
import { useAudioEngine } from './audioEngine';
import { showLocalNotification } from './notifications';
import { triggerHaptic } from './theme/motion';

interface TimerContextValue {
  timerState: ActiveTimerState;
  displaySeconds: number;
  elapsedSeconds: number;
  start: () => void;
  pause: () => void;
  resume: () => void;
  stopAndSave: (
    notes?: string,
    focusRating?: number | null,
    isInterrupted?: boolean
  ) => number;
  skipBreak: () => void;
  reset: () => void;
  setMode: (mode: TimerMode) => void;
  setPhase: (phase: PomodoroPhase) => void;
  setLinks: (links: {
    subject_id?: number | null;
    chapter_id?: number | null;
    task_id?: number | null;
    roadmap_task_id?: number | null;
  }) => void;
  reloadFromDb: () => void;
}

const TimerEngineContext = createContext<TimerContextValue | null>(null);

export function TimerEngineProvider({
  children,
  onToast,
  onAchievementUnlocked,
}: {
  children: ReactNode;
  onToast: (msg: string, tone?: 'default' | 'success' | 'error') => void;
  onAchievementUnlocked?: (items: Achievement[]) => void;
}) {
  const audio = useAudioEngine();
  const [timerState, setTimerState] = useState<ActiveTimerState>(() => getActiveTimerState());
  const [nowMs, setNowMs] = useState(() => Date.now());

  const reloadFromDb = useCallback(() => {
    setTimerState(getActiveTimerState());
    setNowMs(Date.now());
  }, []);

  const toSettingsInput = () => {
    const s = getSettings();
    return {
      pomodoroFocusMinutes: s.pomodoro_focus_minutes,
      pomodoroShortBreakMinutes: s.pomodoro_short_break_minutes,
      pomodoroLongBreakMinutes: s.pomodoro_long_break_minutes,
      pomodoroRoundsBeforeLong: s.pomodoro_rounds_before_long,
    };
  };

  const maybeStartFocusMusic = useCallback(() => {
    const s = getSettings();
    if (!s.play_music_during_focus) return;
    if (audio.isPlaying) return;
    if (audio.currentTrack) {
      void audio.togglePlayPause();
      return;
    }
    const tracks =
      s.default_playlist_id != null
        ? listTracksInPlaylist(s.default_playlist_id)
        : listTracks();
    if (tracks.length > 0) {
      void audio.playQueue(tracks, 0);
    }
  }, [audio]);

  const persistAndSet = useCallback(
    (next: Omit<ActiveTimerState, 'id' | 'updated_at'>) => {
      const saved = saveActiveTimerState(next);
      setTimerState(saved);
      setNowMs(Date.now());
    },
    []
  );

  const commitSession = useCallback(
    (
      state: ActiveTimerState,
      elapsedSec: number,
      notes = '',
      focusRating: number | null = null,
      isInterrupted = false
    ) => {
      if (elapsedSec < 5) return 0;
      const endedMs = Date.now();
      const startedMs = endedMs - elapsedSec * 1000;
      createStudySession({
        subject_id: state.subject_id,
        chapter_id: state.chapter_id,
        task_id: state.task_id,
        roadmap_task_id: state.roadmap_task_id ?? null,
        mode: state.mode,
        started_at: new Date(startedMs).toISOString(),
        ended_at: new Date(endedMs).toISOString(),
        duration_seconds: elapsedSec,
        notes,
        focus_rating: focusRating,
        is_manual: false,
        is_interrupted: isInterrupted,
      });
      const unlocked = evaluateAndUnlockAchievements();
      if (unlocked.length > 0) {
        triggerHaptic('success');
        if (onAchievementUnlocked) {
          onAchievementUnlocked(unlocked);
        } else {
          onToast(`Achievement unlocked: ${unlocked.map((u) => u.title).join(', ')}`, 'success');
        }
      }
      return elapsedSec;
    },
    [onAchievementUnlocked, onToast]
  );

  const start = useCallback(() => {
    const sInput = toSettingsInput();
    const target =
      timerState.mode === 'pomodoro'
        ? timerState.target_seconds > 0
          ? timerState.target_seconds
          : getPhaseTargetSeconds(timerState.phase, sInput)
        : 0;
    triggerHaptic('light');
    persistAndSet({
      ...timerState,
      is_running: 1,
      is_paused: 0,
      started_at_ms: Date.now(),
      accumulated_seconds: timerState.accumulated_seconds,
      target_seconds: target,
    });
    if (timerState.phase === 'focus' || timerState.mode === 'stopwatch') {
      maybeStartFocusMusic();
    }
  }, [maybeStartFocusMusic, persistAndSet, timerState]);

  const pause = useCallback(() => {
    if (timerState.is_running !== 1 || timerState.is_paused === 1) return;
    triggerHaptic('light');
    const elapsed = computeElapsedSeconds(timerState, Date.now());
    persistAndSet({
      ...timerState,
      is_running: 1,
      is_paused: 1,
      started_at_ms: null,
      accumulated_seconds: elapsed,
    });
    if (getSettings().play_music_during_focus && audio.isPlaying) {
      audio.pause();
    }
  }, [audio, persistAndSet, timerState]);

  const resume = useCallback(() => {
    if (timerState.is_running !== 1 || timerState.is_paused !== 1) return;
    triggerHaptic('light');
    persistAndSet({
      ...timerState,
      is_running: 1,
      is_paused: 0,
      started_at_ms: Date.now(),
    });
    if (timerState.phase === 'focus' || timerState.mode === 'stopwatch') {
      maybeStartFocusMusic();
    }
  }, [maybeStartFocusMusic, persistAndSet, timerState]);

  const stopAndSave = useCallback(
    (
      notes = '',
      focusRating: number | null = null,
      isInterrupted = false
    ): number => {
      const elapsed = computeElapsedSeconds(timerState, Date.now());
      let logged = 0;
      if (timerState.phase === 'focus' || timerState.mode === 'stopwatch') {
        logged = commitSession(timerState, elapsed, notes, focusRating, isInterrupted);
      }
      const sInput = toSettingsInput();
      persistAndSet({
        ...timerState,
        is_running: 0,
        is_paused: 0,
        started_at_ms: null,
        accumulated_seconds: 0,
        target_seconds:
          timerState.mode === 'pomodoro'
            ? getPhaseTargetSeconds(timerState.phase, sInput)
            : 0,
      });
      if (getSettings().play_music_during_focus && audio.isPlaying) {
        audio.pause();
      }
      if (logged > 0) {
        triggerHaptic('medium');
        const mins = Math.max(1, Math.round(logged / 60));
        onToast(`Study session saved (${mins} min).`, 'success');
      }
      return logged;
    },
    [audio, commitSession, onToast, persistAndSet, timerState]
  );

  const skipBreak = useCallback(() => {
    if (timerState.mode !== 'pomodoro' || timerState.phase === 'focus') return;
    const sInput = toSettingsInput();
    triggerHaptic('light');
    persistAndSet({
      ...timerState,
      is_running: 0,
      is_paused: 0,
      phase: 'focus',
      started_at_ms: null,
      accumulated_seconds: 0,
      target_seconds: getPhaseTargetSeconds('focus', sInput),
    });
    onToast('Break skipped. Ready for focus.', 'default');
  }, [onToast, persistAndSet, timerState]);

  const reset = useCallback(() => {
    const sInput = toSettingsInput();
    persistAndSet({
      ...timerState,
      is_running: 0,
      is_paused: 0,
      started_at_ms: null,
      accumulated_seconds: 0,
      target_seconds:
        timerState.mode === 'pomodoro'
          ? getPhaseTargetSeconds(timerState.phase, sInput)
          : 0,
    });
  }, [persistAndSet, timerState]);

  const setMode = useCallback(
    (mode: TimerMode) => {
      if (timerState.is_running === 1) return;
      const sInput = toSettingsInput();
      persistAndSet({
        ...timerState,
        mode,
        phase: 'focus',
        accumulated_seconds: 0,
        started_at_ms: null,
        target_seconds: mode === 'pomodoro' ? getPhaseTargetSeconds('focus', sInput) : 0,
      });
    },
    [persistAndSet, timerState]
  );

  const setPhase = useCallback(
    (phase: PomodoroPhase) => {
      if (timerState.is_running === 1) return;
      const sInput = toSettingsInput();
      persistAndSet({
        ...timerState,
        mode: 'pomodoro',
        phase,
        accumulated_seconds: 0,
        started_at_ms: null,
        target_seconds: getPhaseTargetSeconds(phase, sInput),
      });
    },
    [persistAndSet, timerState]
  );

  const setLinks = useCallback(
    (links: {
      subject_id?: number | null;
      chapter_id?: number | null;
      task_id?: number | null;
      roadmap_task_id?: number | null;
    }) => {
      persistAndSet({
        ...timerState,
        subject_id: links.subject_id !== undefined ? links.subject_id : timerState.subject_id,
        chapter_id: links.chapter_id !== undefined ? links.chapter_id : timerState.chapter_id,
        task_id: links.task_id !== undefined ? links.task_id : timerState.task_id,
        roadmap_task_id:
          links.roadmap_task_id !== undefined
            ? links.roadmap_task_id
            : timerState.roadmap_task_id,
      });
    },
    [persistAndSet, timerState]
  );

  useEffect(() => {
    if (timerState.is_running !== 1 || timerState.is_paused === 1) return;
    const id = window.setInterval(() => {
      const currentNow = Date.now();
      setNowMs(currentNow);
      if (isPomodoroComplete(timerState, currentNow)) {
        const sInput = toSettingsInput();
        const completedPhase = timerState.phase;
        if (completedPhase === 'focus') {
          commitSession(timerState, timerState.target_seconds, 'Pomodoro focus block');
        }
        const { nextPhase, nextRound } = getNextPomodoroPhase(
          completedPhase,
          timerState.pomodoro_round,
          sInput.pomodoroRoundsBeforeLong
        );
        const nextTarget = getPhaseTargetSeconds(nextPhase, sInput);
        persistAndSet({
          ...timerState,
          is_running: 0,
          is_paused: 0,
          phase: nextPhase,
          pomodoro_round: nextRound,
          started_at_ms: null,
          accumulated_seconds: 0,
          target_seconds: nextTarget,
        });
        const label =
          completedPhase === 'focus'
            ? 'Focus session complete. Time for a break.'
            : 'Break finished. Ready to focus.';
        triggerHaptic('success');
        onToast(label, 'success');
        if (getSettings().notifications_enabled) {
          showLocalNotification('VAIXJA Timer', label);
        }
        if (completedPhase === 'focus' && getSettings().play_music_during_focus && audio.isPlaying) {
          audio.pause();
        }
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [audio, commitSession, onToast, persistAndSet, timerState]);

  const elapsedSeconds = computeElapsedSeconds(timerState, nowMs);
  const displaySeconds = computeDisplaySeconds(timerState, nowMs);

  return (
    <TimerEngineContext.Provider
      value={{
        timerState,
        displaySeconds,
        elapsedSeconds,
        start,
        pause,
        resume,
        stopAndSave,
        skipBreak,
        reset,
        setMode,
        setPhase,
        setLinks,
        reloadFromDb,
      }}
    >
      {children}
    </TimerEngineContext.Provider>
  );
}

export function useTimerEngine(): TimerContextValue {
  const ctx = useContext(TimerEngineContext);
  if (!ctx) throw new Error('useTimerEngine must be used inside TimerEngineProvider');
  return ctx;
}

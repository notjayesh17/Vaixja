import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Edit2,
  Maximize2,
  Music2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Square,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useTimerEngine } from '../../core/timerEngine';
import { useAudioEngine } from '../../core/audioEngine';
import {
  createStudySession,
  deleteStudySession,
  listStudySessions,
  updateStudySession,
} from '../../data/repositories/sessionsRepo';
import { listChapters, listSubjects } from '../../data/repositories/subjectsRepo';
import { listActiveRoadmapTasks } from '../../data/repositories/roadmapRepo';
import { listPlaylists, listTracksInPlaylist } from '../../data/repositories/musicRepo';
import { evaluateAndUnlockAchievements } from '../../data/repositories/achievementsRepo';
import {
  formatDurationSeconds,
  formatFullDate,
  formatMinutesCompact,
  isoToLocalDateKey,
  toLocalDateKey,
} from '../../core/dates';
import type { PomodoroPhase, StudySession, TimerMode } from '../../domain/models';
import { Modal } from '../../shared/components/Modal';
import { ConfirmDialog } from '../../shared/components/ConfirmDialog';
import { EmptyState } from '../../shared/components/EmptyState';
import {
  AppCard,
  IconButtonSoft,
  PrimaryButton,
  ProgressRing,
  SecondaryButton,
  TonalButton,
} from '../../shared/components/ui';

export function TimerView({
  onToast,
  refreshKey,
}: {
  onToast: (msg: string, tone?: 'default' | 'success' | 'error') => void;
  refreshKey: number;
}) {
  const timer = useTimerEngine();
  const audio = useAudioEngine();
  const { timerState, displaySeconds, elapsedSeconds } = timer;

  const data = useMemo(() => {
    void refreshKey;
    const subjects = listSubjects();
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));
    const chapters = listChapters();
    const chapterMap = new Map(chapters.map((c) => [c.id, c]));
    const roadmapTasks = listActiveRoadmapTasks().filter((t) => t.is_completed === 0);
    const sessions = listStudySessions();
    const playlists = listPlaylists();
    return { subjects, subjectMap, chapters, chapterMap, roadmapTasks, sessions, playlists };
  }, [refreshKey]);

  const [sessionNote, setSessionNote] = useState('');
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [summaryRating, setSummaryRating] = useState<number>(4);
  const [summaryNote, setSummaryNote] = useState('');
  const [summaryInterrupted, setSummaryInterrupted] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [confirmLeaveFocus, setConfirmLeaveFocus] = useState(false);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>('');
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  useEffect(() => {
    if (!focusMode) {
      if (wakeLockRef.current) {
        void wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
      return;
    }
    const nav = navigator as unknown as {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    if (nav.wakeLock) {
      void nav.wakeLock
        .request('screen')
        .then((sentinel) => {
          wakeLockRef.current = sentinel;
        })
        .catch(() => {});
    }
    return () => {
      if (wakeLockRef.current) {
        void wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, [focusMode]);

  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<StudySession | null>(null);
  const [mDate, setMDate] = useState(toLocalDateKey());
  const [mTime, setMTime] = useState('09:00');
  const [mDurationMins, setMDurationMins] = useState('45');
  const [mSubjectId, setMSubjectId] = useState('');
  const [mChapterId, setMChapterId] = useState('');
  const [mMode, setMMode] = useState<TimerMode>('stopwatch');
  const [mRating, setMRating] = useState<number>(4);
  const [mNotes, setMNotes] = useState('');
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const isRunning = timerState.is_running === 1;
  const isPaused = timerState.is_paused === 1;
  const isBreak = timerState.mode === 'pomodoro' && timerState.phase !== 'focus';
  const linkedChapters = timerState.subject_id
    ? data.chapters.filter((c) => c.subject_id === timerState.subject_id)
    : [];

  const ringPercent =
    timerState.mode === 'pomodoro' && timerState.target_seconds > 0
      ? Math.max(0, Math.min(100, (1 - elapsedSeconds / timerState.target_seconds) * 100))
      : Math.min(100, ((elapsedSeconds % 3600) / 3600) * 100);

  const groupedSessions = useMemo(() => {
    const map = new Map<string, StudySession[]>();
    for (const s of data.sessions) {
      const key = isoToLocalDateKey(s.started_at);
      const list = map.get(key) || [];
      list.push(s);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [data.sessions]);

  const openManualNew = () => {
    setEditingSession(null);
    setMDate(toLocalDateKey());
    setMTime('09:00');
    setMDurationMins('45');
    setMSubjectId('');
    setMChapterId('');
    setMMode('stopwatch');
    setMRating(4);
    setMNotes('');
    setManualModalOpen(true);
  };

  const openManualEdit = (s: StudySession) => {
    setEditingSession(s);
    const dt = new Date(s.started_at);
    setMDate(isoToLocalDateKey(s.started_at));
    setMTime(`${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`);
    setMDurationMins(String(Math.max(1, Math.round(s.duration_seconds / 60))));
    setMSubjectId(s.subject_id != null ? String(s.subject_id) : '');
    setMChapterId(s.chapter_id != null ? String(s.chapter_id) : '');
    setMMode(s.mode);
    setMRating(s.focus_rating ?? 4);
    setMNotes(s.notes);
    setManualModalOpen(true);
  };

  const handleSaveManual = (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Number(mDurationMins);
    if (!Number.isFinite(mins) || mins < 1) {
      onToast('Duration must be at least 1 minute.', 'error');
      return;
    }
    const startDt = new Date(`${mDate}T${mTime}:00`);
    const safeStart = Number.isNaN(startDt.getTime()) ? new Date() : startDt;
    const durationSec = Math.round(mins * 60);
    const endDt = new Date(safeStart.getTime() + durationSec * 1000);

    if (editingSession) {
      updateStudySession(editingSession.id, {
        subject_id: mSubjectId ? Number(mSubjectId) : null,
        chapter_id: mChapterId ? Number(mChapterId) : null,
        task_id: editingSession.task_id,
        roadmap_task_id: editingSession.roadmap_task_id,
        duration_seconds: durationSec,
        started_at: safeStart.toISOString(),
        ended_at: endDt.toISOString(),
        notes: mNotes,
        focus_rating: mRating,
      });
      onToast('Session updated.', 'success');
    } else {
      createStudySession({
        subject_id: mSubjectId ? Number(mSubjectId) : null,
        chapter_id: mChapterId ? Number(mChapterId) : null,
        mode: mMode,
        started_at: safeStart.toISOString(),
        ended_at: endDt.toISOString(),
        duration_seconds: durationSec,
        notes: mNotes,
        focus_rating: mRating,
        is_manual: true,
      });
      const unlocked = evaluateAndUnlockAchievements();
      if (unlocked.length > 0) {
        onToast(`Achievement unlocked: ${unlocked.map((u) => u.title).join(', ')}`, 'success');
      } else {
        onToast('Manual session logged.', 'success');
      }
    }
    setManualModalOpen(false);
  };

  const handleOpenFinishSummary = (interrupted = false) => {
    if (isBreak) {
      timer.stopAndSave();
      setFocusMode(false);
      return;
    }
    setSummaryInterrupted(interrupted);
    setSummaryNote(sessionNote);
    setSummaryRating(4);
    setSummaryOpen(true);
  };

  const handleConfirmFinish = () => {
    timer.stopAndSave(summaryNote, summaryRating, summaryInterrupted);
    setSessionNote('');
    setSummaryNote('');
    setSummaryInterrupted(false);
    setSummaryOpen(false);
    setFocusMode(false);
  };

  const handleSelectPlaylist = (playlistIdStr: string) => {
    setSelectedPlaylistId(playlistIdStr);
    if (!playlistIdStr) return;
    const tracks = listTracksInPlaylist(Number(playlistIdStr));
    if (tracks.length > 0) {
      void audio.playQueue(tracks, 0);
      onToast('Playing selected focus playlist.', 'default');
    } else {
      onToast('Selected playlist has no tracks.', 'default');
    }
  };

  const manualChapters = mSubjectId
    ? data.chapters.filter((c) => c.subject_id === Number(mSubjectId))
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--vx-text-primary)]">
            Focus Timer
          </h1>
          <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
            Crash-safe Pomodoro and Stopwatch sessions with focus ratings.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <TonalButton
            tone="primary"
            onClick={() => {
              setFocusMode(true);
              if (!isRunning) timer.start();
            }}
          >
            <Maximize2 className="h-4 w-4" />
            Focus Mode
          </TonalButton>
          <SecondaryButton onClick={openManualNew}>
            <Plus className="h-4 w-4" />
            Log Session
          </SecondaryButton>
        </div>
      </div>

      {/* Main Circular Timer Card */}
      <AppCard className="p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-center gap-3 mb-8">
          <div className="inline-flex rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-1">
            {(
              [
                { key: 'pomodoro', label: 'Pomodoro' },
                { key: 'stopwatch', label: 'Stopwatch' },
              ] as const
            ).map((m) => {
              const active = timerState.mode === m.key;
              return (
                <button
                  key={m.key}
                  type="button"
                  disabled={isRunning}
                  onClick={() => timer.setMode(m.key)}
                  className={`rounded-[10px] px-4 py-1.5 text-xs font-semibold transition-all disabled:opacity-50 cursor-pointer ${
                    active ? 'text-white' : 'text-[var(--vx-text-secondary)]'
                  }`}
                  style={active ? { backgroundImage: 'var(--vx-brand-gradient)' } : undefined}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {timerState.mode === 'pomodoro' ? (
            <div className="inline-flex rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-1">
              {(
                [
                  { key: 'focus', label: 'Focus' },
                  { key: 'short_break', label: 'Short Break' },
                  { key: 'long_break', label: 'Long Break' },
                ] as Array<{ key: PomodoroPhase; label: string }>
              ).map((p) => (
                <button
                  key={p.key}
                  type="button"
                  disabled={isRunning}
                  onClick={() => timer.setPhase(p.key)}
                  className={`rounded-[10px] px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors disabled:opacity-50 cursor-pointer ${
                    timerState.phase === p.key
                      ? 'bg-[var(--vx-surface-highlight)] text-[var(--vx-text-primary)]'
                      : 'text-[var(--vx-text-secondary)]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="flex flex-col items-center">
          <ProgressRing
            percent={ringPercent}
            size={260}
            strokeWidth={12}
            useGradient={!isBreak}
            color={isBreak ? 'var(--vx-success)' : undefined}
            breathing={isRunning && !isPaused}
            label={
              <div className="flex flex-col items-center">
                <span
                  data-testid="timer-display"
                  className="font-mono text-5xl font-bold tracking-tight tabular-nums text-[var(--vx-text-primary)]"
                >
                  {formatDurationSeconds(displaySeconds)}
                </span>
                <span
                  className="mt-2 text-xs font-semibold uppercase tracking-widest"
                  style={{ color: isBreak ? 'var(--vx-success)' : 'var(--vx-accent)' }}
                >
                  {timerState.mode === 'stopwatch'
                    ? 'Stopwatch'
                    : timerState.phase.replace('_', ' ')}
                </span>
                {timerState.mode === 'pomodoro' ? (
                  <span className="mt-0.5 text-[11px] font-mono text-[var(--vx-text-secondary)]">
                    Round {timerState.pomodoro_round}
                  </span>
                ) : null}
              </div>
            }
          />

          {/* Controls */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {!isRunning ? (
              <PrimaryButton onClick={timer.start} className="px-7 py-3 text-sm">
                <Play className="h-4 w-4 fill-current" />
                Start
              </PrimaryButton>
            ) : isPaused ? (
              <PrimaryButton onClick={timer.resume} className="px-7 py-3 text-sm">
                <Play className="h-4 w-4 fill-current" />
                Resume
              </PrimaryButton>
            ) : (
              <SecondaryButton onClick={timer.pause} className="px-7 py-3 text-sm">
                <Pause className="h-4 w-4" />
                Pause
              </SecondaryButton>
            )}

            {isBreak ? (
              <TonalButton tone="success" onClick={timer.skipBreak} className="px-5 py-3">
                <SkipForward className="h-4 w-4" />
                Skip Break
              </TonalButton>
            ) : null}

            {isRunning || elapsedSeconds > 0 ? (
              <TonalButton tone="info" onClick={() => handleOpenFinishSummary(false)} className="px-5 py-3">
                <Square className="h-4 w-4" />
                Finish & Save
              </TonalButton>
            ) : null}

            <IconButtonSoft onClick={timer.reset} aria-label="Reset timer" className="h-11 w-11">
              <RotateCcw className="h-4 w-4" />
            </IconButtonSoft>
          </div>
        </div>

        {/* Link Session */}
        <div className="mt-8 pt-6 border-t border-[var(--vx-border)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
              Subject
            </label>
            <select
              value={timerState.subject_id ?? ''}
              onChange={(e) =>
                timer.setLinks({
                  subject_id: e.target.value ? Number(e.target.value) : null,
                  chapter_id: null,
                })
              }
              className="vx-input w-full px-3 py-2 text-sm"
            >
              <option value="">Unlinked</option>
              {data.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
              Chapter
            </label>
            <select
              value={timerState.chapter_id ?? ''}
              disabled={!timerState.subject_id}
              onChange={(e) =>
                timer.setLinks({ chapter_id: e.target.value ? Number(e.target.value) : null })
              }
              className="vx-input w-full px-3 py-2 text-sm disabled:opacity-50"
            >
              <option value="">None</option>
              {linkedChapters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
              Roadmap Task
            </label>
            <select
              value={timerState.roadmap_task_id ?? ''}
              onChange={(e) =>
                timer.setLinks({
                  roadmap_task_id: e.target.value ? Number(e.target.value) : null,
                })
              }
              className="vx-input w-full px-3 py-2 text-sm"
            >
              <option value="">None</option>
              {data.roadmapTasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
              Session Note
            </label>
            <input
              type="text"
              value={sessionNote}
              onChange={(e) => setSessionNote(e.target.value)}
              placeholder="What are you focusing on?"
              className="vx-input w-full px-3 py-2 text-sm"
            />
          </div>
        </div>
      </AppCard>

      {/* Grouped Session History */}
      <AppCard>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base sm:text-lg font-semibold text-[var(--vx-text-primary)]">
            Session History
          </h2>
          <span className="text-xs font-mono text-[var(--vx-text-secondary)]">
            {data.sessions.length} total
          </span>
        </div>

        {groupedSessions.length === 0 ? (
          <EmptyState
            bare
            icon={<Clock className="h-6 w-6" />}
            title="No sessions logged yet"
            description="Complete a focus session or add one manually to build your study history."
            actionLabel="Log Manual Session"
            onAction={openManualNew}
          />
        ) : (
          <div className="space-y-5">
            {groupedSessions.map(([dateKey, sessions]) => (
              <div key={dateKey} className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-[var(--vx-text-secondary)]">
                  <span>{formatFullDate(dateKey)}</span>
                  <span className="font-mono">
                    {formatMinutesCompact(
                      Math.round(
                        sessions.reduce((acc, s) => acc + s.duration_seconds, 0) / 60
                      )
                    )}
                  </span>
                </div>
                <div className="space-y-2">
                  {sessions.map((s) => {
                    const subj = s.subject_id ? data.subjectMap.get(s.subject_id) : null;
                    const ch = s.chapter_id ? data.chapterMap.get(s.chapter_id) : null;
                    return (
                      <div
                        key={s.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-3.5 py-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className="text-sm font-semibold"
                              style={{ color: subj?.color || 'var(--vx-text-primary)' }}
                            >
                              {subj?.name || 'General Study'}
                            </span>
                            {ch ? (
                              <span className="text-xs text-[var(--vx-text-secondary)]">
                                · {ch.name}
                              </span>
                            ) : null}
                            <span className="rounded-full bg-[var(--vx-surface-highlight)] px-2 py-0.5 text-[10px] font-semibold capitalize text-[var(--vx-text-secondary)]">
                              {s.mode}
                            </span>
                            {s.is_interrupted === 1 ? (
                              <span
                                className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                                style={{
                                  backgroundColor: 'color-mix(in srgb, var(--vx-warning) 18%, transparent)',
                                  color: 'var(--vx-warning)',
                                }}
                              >
                                Interrupted
                              </span>
                            ) : null}
                            {s.focus_rating ? (
                              <span className="inline-flex items-center gap-0.5 text-[11px] font-mono text-[var(--vx-warning)]">
                                <Star className="h-3 w-3 fill-current" />
                                {s.focus_rating}/5
                              </span>
                            ) : null}
                          </div>
                          {s.notes ? (
                            <p className="mt-0.5 truncate text-xs text-[var(--vx-text-secondary)]">
                              {s.notes}
                            </p>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-bold tabular-nums text-[var(--vx-text-primary)]">
                            {formatMinutesCompact(Math.max(1, Math.round(s.duration_seconds / 60)))}
                          </span>
                          <IconButtonSoft className="h-8 w-8" onClick={() => openManualEdit(s)}>
                            <Edit2 className="h-3.5 w-3.5" />
                          </IconButtonSoft>
                          <IconButtonSoft
                            className="h-8 w-8"
                            tone="danger"
                            onClick={() => setDeleteId(s.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </IconButtonSoft>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </AppCard>

      {/* Session Summary Sheet */}
      <Modal
        open={summaryOpen}
        title="Session Summary"
        onClose={() => setSummaryOpen(false)}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="rounded-[16px] bg-[var(--vx-surface-elevated)] p-4 text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--vx-text-secondary)]">
              Time Focused
            </p>
            <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-[var(--vx-accent)]">
              {formatDurationSeconds(elapsedSeconds)}
            </p>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-2">
              How focused were you?
            </label>
            <div className="flex items-center justify-center gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setSummaryRating(n)}
                  aria-label={`Rate focus ${n} of 5`}
                  className="flex h-11 w-11 items-center justify-center rounded-[12px] border cursor-pointer transition-transform hover:scale-105"
                  style={
                    n <= summaryRating
                      ? {
                          backgroundColor: 'color-mix(in srgb, var(--vx-warning) 18%, transparent)',
                          borderColor: 'var(--vx-warning)',
                          color: 'var(--vx-warning)',
                        }
                      : {
                          backgroundColor: 'var(--vx-surface-elevated)',
                          borderColor: 'var(--vx-border)',
                          color: 'var(--vx-text-disabled)',
                        }
                  }
                >
                  <Star className={`h-5 w-5 ${n <= summaryRating ? 'fill-current' : ''}`} />
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
              Session Notes
            </label>
            <textarea
              rows={2}
              value={summaryNote}
              onChange={(e) => setSummaryNote(e.target.value)}
              placeholder="Key takeaways or what to review next..."
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setSummaryOpen(false)}>Keep Going</SecondaryButton>
            <PrimaryButton onClick={handleConfirmFinish}>Save Session</PrimaryButton>
          </div>
        </div>
      </Modal>

      {/* Manual Entry / Edit Modal */}
      <Modal
        open={manualModalOpen}
        title={editingSession ? 'Edit Study Session' : 'Log Manual Session'}
        onClose={() => setManualModalOpen(false)}
      >
        <form onSubmit={handleSaveManual} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                Date
              </label>
              <input
                type="date"
                required
                value={mDate}
                onChange={(e) => setMDate(e.target.value)}
                className="vx-input w-full px-2.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                Start
              </label>
              <input
                type="time"
                required
                value={mTime}
                onChange={(e) => setMTime(e.target.value)}
                className="vx-input w-full px-2.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                Minutes
              </label>
              <input
                type="number"
                min={1}
                max={1440}
                required
                value={mDurationMins}
                onChange={(e) => setMDurationMins(e.target.value)}
                className="vx-input w-full px-2.5 py-2 text-sm font-mono"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                Subject
              </label>
              <select
                value={mSubjectId}
                onChange={(e) => {
                  setMSubjectId(e.target.value);
                  setMChapterId('');
                }}
                className="vx-input w-full px-3 py-2 text-sm"
              >
                <option value="">General</option>
                {data.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                Chapter
              </label>
              <select
                value={mChapterId}
                disabled={!mSubjectId}
                onChange={(e) => setMChapterId(e.target.value)}
                className="vx-input w-full px-3 py-2 text-sm disabled:opacity-50"
              >
                <option value="">None</option>
                {manualChapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
              Focus Rating (1–5)
            </label>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setMRating(n)}
                  className="flex h-9 w-9 items-center justify-center rounded-[10px] border cursor-pointer"
                  style={
                    n <= mRating
                      ? {
                          borderColor: 'var(--vx-warning)',
                          color: 'var(--vx-warning)',
                          backgroundColor: 'color-mix(in srgb, var(--vx-warning) 16%, transparent)',
                        }
                      : { borderColor: 'var(--vx-border)', color: 'var(--vx-text-disabled)' }
                  }
                >
                  <Star className={`h-4 w-4 ${n <= mRating ? 'fill-current' : ''}`} />
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
              Notes
            </label>
            <textarea
              rows={2}
              value={mNotes}
              onChange={(e) => setMNotes(e.target.value)}
              className="vx-input w-full px-3.5 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton type="button" onClick={() => setManualModalOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit">Save</PrimaryButton>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteId != null}
        title="Delete Study Session?"
        message="This will remove the session from your history and analytics totals."
        onConfirm={() => {
          if (deleteId != null) {
            deleteStudySession(deleteId);
            setDeleteId(null);
            onToast('Session deleted.', 'default');
          }
        }}
        onCancel={() => setDeleteId(null)}
      />

      {/* Distraction-Free Focus Mode Overlay */}
      {focusMode ? (
        <div className="fixed inset-0 z-[80] flex flex-col items-center justify-between bg-[var(--vx-bg)] px-6 py-8">
          <div className="flex w-full max-w-xl items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-widest text-[var(--vx-accent)]">
              Focus Mode
            </span>
            <button
              type="button"
              onClick={() => {
                if (isRunning && elapsedSeconds >= 5) setConfirmLeaveFocus(true);
                else setFocusMode(false);
              }}
              aria-label="Exit focus mode"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--vx-border)] bg-[var(--vx-surface)] text-[var(--vx-text-secondary)] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex flex-col items-center gap-6">
            <ProgressRing
              percent={ringPercent}
              size={280}
              strokeWidth={12}
              useGradient={!isBreak}
              color={isBreak ? 'var(--vx-success)' : undefined}
              breathing={isRunning && !isPaused}
              label={
                <div className="flex flex-col items-center">
                  <span className="font-mono text-6xl font-bold tabular-nums text-[var(--vx-text-primary)]">
                    {formatDurationSeconds(displaySeconds)}
                  </span>
                  <span className="mt-2 text-xs font-semibold uppercase tracking-widest text-[var(--vx-text-secondary)]">
                    {timerState.subject_id
                      ? data.subjectMap.get(timerState.subject_id)?.name ?? 'Focus'
                      : 'Deep Focus'}
                  </span>
                </div>
              }
            />

            <div className="flex items-center gap-3">
              {!isRunning ? (
                <PrimaryButton onClick={timer.start} className="px-7 py-3">
                  <Play className="h-4 w-4 fill-current" />
                  Start
                </PrimaryButton>
              ) : isPaused ? (
                <PrimaryButton onClick={timer.resume} className="px-7 py-3">
                  <Play className="h-4 w-4 fill-current" />
                  Resume
                </PrimaryButton>
              ) : (
                <SecondaryButton onClick={timer.pause} className="px-7 py-3">
                  <Pause className="h-4 w-4" />
                  Pause
                </SecondaryButton>
              )}
              <TonalButton
                tone="success"
                onClick={() => handleOpenFinishSummary(false)}
                className="px-5 py-3"
              >
                <Square className="h-4 w-4" />
                Finish
              </TonalButton>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            {data.playlists.length > 0 ? (
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--vx-border)] bg-[var(--vx-surface)] px-3 py-1.5 text-xs">
                <Music2 className="h-3.5 w-3.5 text-[var(--vx-accent)]" />
                <select
                  value={selectedPlaylistId}
                  onChange={(e) => handleSelectPlaylist(e.target.value)}
                  className="bg-transparent text-xs text-[var(--vx-text-primary)] outline-none"
                >
                  <option value="">No playlist</option>
                  {data.playlists.map((pl) => (
                    <option key={pl.id} value={pl.id}>
                      {pl.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmLeaveFocus}
        title="Leave Focus Mode?"
        message="Stop and save this session as interrupted, or keep focusing."
        confirmLabel="Stop & Save Interrupted"
        onConfirm={() => {
          setConfirmLeaveFocus(false);
          handleOpenFinishSummary(true);
        }}
        onCancel={() => setConfirmLeaveFocus(false)}
      />
    </div>
  );
}

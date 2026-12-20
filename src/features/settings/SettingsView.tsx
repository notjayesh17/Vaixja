import { useMemo, useState } from 'react';
import {
  Bell,
  Check,
  Database,
  Download,
  FilePlus2,
  FolderOutput,
  HelpCircle,
  History,
  LayoutGrid,
  Lock,
  Palette,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tag,
  Target,
  Trash2,
  Upload,
} from 'lucide-react';
import { getSettings, updateSettings } from '../../data/repositories/settingsRepo';
import { listPlaylists } from '../../data/repositories/musicRepo';
import { getAvailableStreakFreezes, getGoals, updateGoals } from '../../data/repositories/goalsRepo';
import { listChapters, listSubjects, listTopics } from '../../data/repositories/subjectsRepo';
import { listRevisions } from '../../data/repositories/revisionsRepo';
import { listActiveRoadmapTasks } from '../../data/repositories/roadmapRepo';
import { getTodayStudyMinutes, listStudySessions } from '../../data/repositories/sessionsRepo';
import { listTests } from '../../data/repositories/testsRepo';
import { listUpcomingExams } from '../../data/repositories/examsRepo';
import { getCurrentDisciplineAndStreak } from '../../data/repositories/progressRepo';
import {
  buildWidgetSnapshot,
  computeNextAction,
  computeReadinessScore,
} from '../../domain/examEngines';
import {
  createLocalBackupSnapshot,
  deleteBackupSnapshot,
  exportBackupToChosenFolder,
  listBackups,
  restoreBackupSnapshot,
  supportsDirectoryBackup,
} from '../../data/repositories/backupsRepo';
import { generatePinSalt, hashPin, isValidPinFormat } from '../../domain/pinCrypto';
import {
  exportAllTablesJson,
  exportDatabaseBytes,
  getSchemaVersion,
  importDatabaseBytes,
  wipeAllData,
} from '../../data/db';
import { buildAllTablesCsvBundle } from '../../domain/csvExport';
import { ACCENT_PRESETS, applyTheme } from '../../core/theme/colors';
import { setMotionPreferences } from '../../core/theme/motion';
import { requestNotificationPermission } from '../../core/notifications';
import { daysBetween, formatBytes, formatShortDate, nowIso, toLocalDateKey } from '../../core/dates';
import type { AccentKey, RouteKey, ThemeMode } from '../../domain/models';
import { ConfirmDialog } from '../../shared/components/ConfirmDialog';
import { Modal } from '../../shared/components/Modal';
import { PWAInstallButton } from '../../shared/components/PWAInstallButton';
import {
  AppCard,
  AppChip,
  PrimaryButton,
  SecondaryButton,
  TonalButton,
} from '../../shared/components/ui';
import { useTimerEngine } from '../../core/timerEngine';
import { useAudioEngine } from '../../core/audioEngine';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function SettingsView({
  onNavigate,
  onToast,
  refreshKey,
}: {
  onNavigate: (route: RouteKey) => void;
  onToast: (msg: string, tone?: 'default' | 'success' | 'error') => void;
  refreshKey: number;
}) {
  const timer = useTimerEngine();
  const audio = useAudioEngine();

  const settings = useMemo(() => {
    void refreshKey;
    return getSettings();
  }, [refreshKey]);

  const playlists = useMemo(() => {
    void refreshKey;
    return listPlaylists();
  }, [refreshKey]);

  const goals = useMemo(() => {
    void refreshKey;
    return getGoals();
  }, [refreshKey]);

  const availableFreezes = useMemo(() => {
    void refreshKey;
    return getAvailableStreakFreezes().length;
  }, [refreshKey]);

  const backups = useMemo(() => {
    void refreshKey;
    return listBackups();
  }, [refreshKey]);

  const widgetSnapshot = useMemo(() => {
    void refreshKey;
    const todayKey = toLocalDateKey();
    const subjects = listSubjects();
    const chapters = listChapters();
    const topics = listTopics();
    const revisions = listRevisions();
    const roadmapTasks = listActiveRoadmapTasks();
    const sessions = listStudySessions();
    const tests = listTests();
    const upcoming = listUpcomingExams(todayKey);
    const nextAction = computeNextAction({
      todayKey,
      revisions,
      roadmapTasks,
      chapters,
      subjects,
    });
    const readiness = computeReadinessScore({
      chapters,
      topics,
      revisions,
      tests,
      sessions,
      todayKey,
    });
    const { streak } = getCurrentDisciplineAndStreak(todayKey);
    const todayTasks = roadmapTasks.filter(
      (t) => t.due_date === todayKey || (t.is_completed === 0 && t.due_date != null && t.due_date < todayKey)
    );
    return buildWidgetSnapshot({
      nextAction,
      todayTasks,
      todayMinutes: getTodayStudyMinutes(todayKey),
      dailyGoalMinutes: goals.daily_minutes,
      streakDays: streak.currentStreak,
      readinessScore: readiness.score,
      nearestExam: upcoming[0]
        ? { title: upcoming[0].title, daysLeft: Math.max(0, daysBetween(todayKey, upcoming[0].exam_date)) }
        : null,
      nowIso: nowIso(),
    });
  }, [refreshKey, goals.daily_minutes]);

  const [focusMins, setFocusMins] = useState(String(settings.pomodoro_focus_minutes));
  const [shortBreak, setShortBreak] = useState(String(settings.pomodoro_short_break_minutes));
  const [longBreak, setLongBreak] = useState(String(settings.pomodoro_long_break_minutes));
  const [rounds, setRounds] = useState(String(settings.pomodoro_rounds_before_long));
  const [intervals, setIntervals] = useState(settings.revision_intervals);
  const [dailyGoal, setDailyGoal] = useState(String(goals.daily_minutes));
  const [dailyTasksGoal, setDailyTasksGoal] = useState(String(goals.daily_tasks));
  const [weeklyGoal, setWeeklyGoal] = useState(String(goals.weekly_minutes));
  const [weeklyTasksGoal, setWeeklyTasksGoal] = useState(String(goals.weekly_tasks));
  const [wipeOpen, setWipeOpen] = useState(false);

  // App Lock state
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [biometricAvailable, setBiometricAvailable] = useState<boolean | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [restoreSnapshotId, setRestoreSnapshotId] = useState<number | null>(null);

  const checkBiometricAvailability = async () => {
    try {
      if (
        typeof window !== 'undefined' &&
        'PublicKeyCredential' in window &&
        typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function'
      ) {
        const ok = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
        setBiometricAvailable(ok);
        return ok;
      }
    } catch {
      // Unsupported
    }
    setBiometricAvailable(false);
    return false;
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError('');
    if (!isValidPinFormat(newPin)) {
      setPinError('Enter a 4 to 6 digit numeric PIN.');
      return;
    }
    if (newPin !== confirmPin) {
      setPinError('PIN entries do not match.');
      return;
    }
    const salt = generatePinSalt();
    const hash = await hashPin(newPin, salt);
    updateSettings({
      app_lock_enabled: 1,
      pin_hash: hash,
      pin_salt: salt,
    });
    setNewPin('');
    setConfirmPin('');
    setPinModalOpen(false);
    onToast('App Lock PIN saved.', 'success');
  };

  const handleToggleAppLock = (enabled: boolean) => {
    if (enabled && (!settings.pin_hash || !settings.pin_salt)) {
      setPinError('');
      setNewPin('');
      setConfirmPin('');
      setPinModalOpen(true);
      return;
    }
    updateSettings({ app_lock_enabled: enabled ? 1 : 0 });
    onToast(enabled ? 'App Lock enabled.' : 'App Lock disabled.', 'success');
  };

  const handleToggleBiometric = async (enabled: boolean) => {
    if (enabled) {
      const ok = await checkBiometricAvailability();
      if (!ok) {
        onToast('No platform biometric authenticator detected on this device.', 'error');
        return;
      }
    }
    updateSettings({ biometric_enabled: enabled ? 1 : 0 });
    onToast(enabled ? 'Biometric hint enabled.' : 'Biometric hint disabled.', 'success');
  };

  const handleSaveGoals = (e: React.FormEvent) => {
    e.preventDefault();
    const saved = updateGoals({
      daily_minutes: Number(dailyGoal) || 120,
      daily_tasks: Number(dailyTasksGoal) || 4,
      weekly_minutes: Number(weeklyGoal) || 840,
      weekly_tasks: Number(weeklyTasksGoal) || 25,
    });
    setDailyGoal(String(saved.daily_minutes));
    setDailyTasksGoal(String(saved.daily_tasks));
    setWeeklyGoal(String(saved.weekly_minutes));
    setWeeklyTasksGoal(String(saved.weekly_tasks));
    onToast('Study goals updated.', 'success');
  };

  const handleSnapshotNow = async () => {
    setBackupBusy(true);
    try {
      await createLocalBackupSnapshot('manual');
      onToast('Local backup snapshot created.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Backup snapshot failed.', 'error');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleFolderExport = async () => {
    try {
      const name = await exportBackupToChosenFolder();
      if (name) {
        onToast(`Saved ${name} to chosen folder.`, 'success');
      }
    } catch (err) {
      if (err instanceof Error && err.name !== 'AbortError') {
        onToast(err.message || 'Folder backup failed.', 'error');
      }
    }
  };

  const handleRestoreSnapshot = async () => {
    if (restoreSnapshotId == null) return;
    try {
      await restoreBackupSnapshot(restoreSnapshotId);
      const next = getSettings();
      setMotionPreferences(next.reduce_motion === 1, next.haptics_enabled === 1);
      applyTheme(next.theme_mode, next.accent_color, next.reduce_motion === 1);
      const nextGoals = getGoals();
      setDailyGoal(String(nextGoals.daily_minutes));
      setDailyTasksGoal(String(nextGoals.daily_tasks));
      setWeeklyGoal(String(nextGoals.weekly_minutes));
      setWeeklyTasksGoal(String(nextGoals.weekly_tasks));
      timer.reloadFromDb();
      setRestoreSnapshotId(null);
      onToast('Snapshot restored.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Snapshot restore failed.', 'error');
    }
  };

  const handleTheme = (mode: ThemeMode) => {
    const next = updateSettings({ theme_mode: mode });
    applyTheme(next.theme_mode, next.accent_color, next.reduce_motion === 1);
  };

  const handleAccent = (accent: AccentKey) => {
    const next = updateSettings({ accent_color: accent });
    applyTheme(next.theme_mode, next.accent_color, next.reduce_motion === 1);
  };

  const handleReduceMotion = (checked: boolean) => {
    const next = updateSettings({ reduce_motion: checked ? 1 : 0 });
    setMotionPreferences(next.reduce_motion === 1, next.haptics_enabled === 1);
    applyTheme(next.theme_mode, next.accent_color, next.reduce_motion === 1);
  };

  const handleHaptics = (checked: boolean) => {
    const next = updateSettings({ haptics_enabled: checked ? 1 : 0 });
    setMotionPreferences(next.reduce_motion === 1, next.haptics_enabled === 1);
  };

  const handleToggleNotifications = async (checked: boolean) => {
    if (checked) {
      const perm = await requestNotificationPermission();
      if (perm === 'unsupported') {
        onToast('Browser notifications are not supported here.', 'error');
        return;
      }
      if (perm === 'denied') {
        onToast('Notification permission denied in browser settings.', 'error');
        return;
      }
      updateSettings({ notifications_enabled: 1 });
      onToast('Local reminders enabled.', 'success');
    } else {
      updateSettings({ notifications_enabled: 0 });
      onToast('Local reminders disabled.', 'success');
    }
  };

  const handleSaveStudyDefaults = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      pomodoro_focus_minutes: Number(focusMins) || 25,
      pomodoro_short_break_minutes: Number(shortBreak) || 5,
      pomodoro_long_break_minutes: Number(longBreak) || 15,
      pomodoro_rounds_before_long: Number(rounds) || 4,
      revision_intervals: intervals.trim() || '1,3,7,14,30',
      daily_study_goal_minutes: Number(dailyGoal) || 120,
    });
    updateGoals({ daily_minutes: Number(dailyGoal) || 120 });
    timer.reloadFromDb();
    onToast('Study defaults saved.', 'success');
  };

  const handleBackupSqlite = () => {
    const bytes = exportDatabaseBytes();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    triggerDownload(
      new Blob([copy], { type: 'application/x-sqlite3' }),
      `vaixja-backup-${toLocalDateKey()}.sqlite`
    );
    onToast('SQLite backup exported.', 'success');
  };

  const handleRestoreSqlite = async (file: File | undefined) => {
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      await importDatabaseBytes(new Uint8Array(buf));
      const next = getSettings();
      setMotionPreferences(next.reduce_motion === 1, next.haptics_enabled === 1);
      applyTheme(next.theme_mode, next.accent_color, next.reduce_motion === 1);
      setFocusMins(String(next.pomodoro_focus_minutes));
      setShortBreak(String(next.pomodoro_short_break_minutes));
      setLongBreak(String(next.pomodoro_long_break_minutes));
      setRounds(String(next.pomodoro_rounds_before_long));
      setIntervals(next.revision_intervals);
      setDailyGoal(String(next.daily_study_goal_minutes));
      timer.reloadFromDb();
      onToast('Database backup restored successfully.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Invalid SQLite backup file.', 'error');
    }
  };

  const handleExportJson = () => {
    const data = exportAllTablesJson();
    triggerDownload(
      new Blob(
        [
          JSON.stringify(
            {
              app: 'VAIXJA',
              exported_at: new Date().toISOString(),
              schema_version: getSchemaVersion(),
              data,
            },
            null,
            2
          ),
        ],
        { type: 'application/json' }
      ),
      `vaixja-export-${toLocalDateKey()}.json`
    );
    onToast('JSON export downloaded.', 'success');
  };

  const handleExportCsv = () => {
    const data = exportAllTablesJson();
    const csv = buildAllTablesCsvBundle(data);
    triggerDownload(
      new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
      `vaixja-export-${toLocalDateKey()}.csv`
    );
    onToast('CSV export downloaded.', 'success');
  };

  const handleWipeAll = async () => {
    audio.clearQueue();
    await wipeAllData();
    const next = getSettings();
    setMotionPreferences(next.reduce_motion === 1, next.haptics_enabled === 1);
    applyTheme(next.theme_mode, next.accent_color, next.reduce_motion === 1);
    setFocusMins(String(next.pomodoro_focus_minutes));
    setShortBreak(String(next.pomodoro_short_break_minutes));
    setLongBreak(String(next.pomodoro_long_break_minutes));
    setRounds(String(next.pomodoro_rounds_before_long));
    setIntervals(next.revision_intervals);
    setDailyGoal(String(next.daily_study_goal_minutes));
    timer.reloadFromDb();
    setWipeOpen(false);
    onToast('All local data cleared.', 'success');
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--vx-text-primary)]">
            Settings
          </h1>
          <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
            Every preference and record stays in your local SQLite database.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <SecondaryButton type="button" onClick={() => onNavigate('import_center')}>
            <FilePlus2 className="h-4 w-4" />
            Import Center
          </SecondaryButton>
          <SecondaryButton type="button" onClick={() => onNavigate('tags')}>
            <Tag className="h-4 w-4" />
            Tags
          </SecondaryButton>
          <SecondaryButton type="button" onClick={() => onNavigate('import_history')}>
            <History className="h-4 w-4" />
            Import History
          </SecondaryButton>
          <SecondaryButton type="button" onClick={() => onNavigate('guide')}>
            <HelpCircle className="h-4 w-4" />
            User Guide
          </SecondaryButton>
        </div>
      </div>

      {/* Appearance & 8 Accent Presets */}
      <AppCard className="space-y-5">
        <div className="flex items-center gap-2">
          <Palette className="h-4 w-4 text-[var(--vx-accent)]" />
          <h2 className="text-base font-semibold text-[var(--vx-text-primary)]">Appearance</h2>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-medium text-[var(--vx-text-secondary)]">Theme Mode</div>
          <div className="flex flex-wrap gap-2">
            {(['dark', 'light', 'system'] as ThemeMode[]).map((m) => (
              <AppChip
                key={m}
                active={settings.theme_mode === m}
                onClick={() => handleTheme(m)}
                className="capitalize"
              >
                {m}
              </AppChip>
            ))}
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="text-xs font-medium text-[var(--vx-text-secondary)]">
            Accent Theme (8 presets, updates live)
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {ACCENT_PRESETS.map((p) => {
              const selected = settings.accent_color === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => handleAccent(p.key)}
                  className="vx-btn-press flex items-center gap-2.5 rounded-[14px] border px-3 py-2.5 text-left cursor-pointer"
                  style={{
                    borderColor: selected ? p.darkPrimary : 'var(--vx-border)',
                    backgroundColor: selected
                      ? `color-mix(in srgb, ${p.darkPrimary} 16%, var(--vx-surface-elevated))`
                      : 'var(--vx-surface-elevated)',
                  }}
                >
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
                    style={{
                      backgroundImage: `linear-gradient(135deg, ${p.darkPrimary}, ${p.darkAccent})`,
                    }}
                  >
                    {selected ? <Check className="h-3.5 w-3.5 text-[#0B0D17]" strokeWidth={3} /> : null}
                  </span>
                  <span className="text-xs font-semibold text-[var(--vx-text-primary)] truncate">
                    {p.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-medium text-[var(--vx-text-secondary)]">Week Starts On</div>
          <div className="flex gap-2">
            {[
              { val: 1, label: 'Monday' },
              { val: 0, label: 'Sunday' },
            ].map((opt) => (
              <AppChip
                key={opt.val}
                active={settings.week_start_day === opt.val}
                onClick={() => updateSettings({ week_start_day: opt.val })}
              >
                {opt.label}
              </AppChip>
            ))}
          </div>
        </div>
      </AppCard>

      {/* Motivation Settings */}
      <AppCard className="space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[var(--vx-accent)]" />
          <h2 className="text-base font-semibold text-[var(--vx-text-primary)]">
            Motivation
          </h2>
        </div>
        <div className="space-y-3 text-sm">
          <div className="space-y-2">
            <div className="text-xs font-medium text-[var(--vx-text-secondary)]">
              Language (36 bundled offline lines, no repeats until full cycle)
            </div>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { key: 'en', label: 'English' },
                  { key: 'hinglish', label: 'Hinglish' },
                  { key: 'both', label: 'Both' },
                ] as const
              ).map((opt) => (
                <AppChip
                  key={opt.key}
                  active={(settings.motivation_language ?? 'both') === opt.key}
                  onClick={() => updateSettings({ motivation_language: opt.key })}
                >
                  {opt.label}
                </AppChip>
              ))}
            </div>
          </div>
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <div className="font-medium text-[var(--vx-text-primary)]">
                Show pre-home motivation line
              </div>
              <div className="text-xs text-[var(--vx-text-secondary)]">
                Shows one calm line briefly when opening the app (tap anytime to skip).
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.show_pre_home_motivation !== 0}
              onChange={(e) =>
                updateSettings({ show_pre_home_motivation: e.target.checked ? 1 : 0 })
              }
              className="h-4 w-4 accent-[var(--vx-primary)]"
            />
          </label>
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <div className="font-medium text-[var(--vx-text-primary)]">
                Show Line of the Day card on Home
              </div>
              <div className="text-xs text-[var(--vx-text-secondary)]">
                Tap the card on Home anytime to draw the next non-repeating line.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.show_daily_line_card !== 0}
              onChange={(e) =>
                updateSettings({ show_daily_line_card: e.target.checked ? 1 : 0 })
              }
              className="h-4 w-4 accent-[var(--vx-primary)]"
            />
          </label>
        </div>
      </AppCard>

      {/* Motion & Haptics */}
      <AppCard className="space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[var(--vx-primary-soft)]" />
          <h2 className="text-base font-semibold text-[var(--vx-text-primary)]">
            Motion & Haptics
          </h2>
        </div>
        <div className="space-y-3 text-sm">
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <div className="font-medium text-[var(--vx-text-primary)]">Reduce motion</div>
              <div className="text-xs text-[var(--vx-text-secondary)]">
                Disables ambient glow pulses, stagger entrances, and 3D flips.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.reduce_motion === 1}
              onChange={(e) => handleReduceMotion(e.target.checked)}
              className="h-4 w-4 accent-[var(--vx-primary)]"
            />
          </label>
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <div className="font-medium text-[var(--vx-text-primary)]">Haptic feedback</div>
              <div className="text-xs text-[var(--vx-text-secondary)]">
                Subtle vibration on supported mobile devices when completing actions.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.haptics_enabled === 1}
              onChange={(e) => handleHaptics(e.target.checked)}
              className="h-4 w-4 accent-[var(--vx-primary)]"
            />
          </label>
        </div>
      </AppCard>

      {/* Timer & Study Defaults */}
      <form onSubmit={handleSaveStudyDefaults}>
        <AppCard className="space-y-4">
          <h2 className="text-base font-semibold text-[var(--vx-text-primary)]">
            Timer, Goals & Spaced Repetition
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label
                htmlFor="s-focus"
                className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
              >
                Focus (min)
              </label>
              <input
                id="s-focus"
                type="number"
                min="1"
                max="180"
                value={focusMins}
                onChange={(e) => setFocusMins(e.target.value)}
                className="vx-input w-full px-3.5 py-2.5 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="s-short"
                className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
              >
                Short Break
              </label>
              <input
                id="s-short"
                type="number"
                min="1"
                max="60"
                value={shortBreak}
                onChange={(e) => setShortBreak(e.target.value)}
                className="vx-input w-full px-3.5 py-2.5 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="s-long"
                className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
              >
                Long Break
              </label>
              <input
                id="s-long"
                type="number"
                min="1"
                max="90"
                value={longBreak}
                onChange={(e) => setLongBreak(e.target.value)}
                className="vx-input w-full px-3.5 py-2.5 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="s-rounds"
                className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
              >
                Rounds / Cycle
              </label>
              <input
                id="s-rounds"
                type="number"
                min="1"
                max="12"
                value={rounds}
                onChange={(e) => setRounds(e.target.value)}
                className="vx-input w-full px-3.5 py-2.5 text-sm font-mono tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="s-rev"
                className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
              >
                Revision Intervals (days)
              </label>
              <input
                id="s-rev"
                type="text"
                value={intervals}
                onChange={(e) => setIntervals(e.target.value)}
                placeholder="1,3,7,14,30"
                className="vx-input w-full px-3.5 py-2.5 text-sm font-mono"
              />
            </div>
            <div>
              <label
                htmlFor="s-goal"
                className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
              >
                Daily Study Goal (min)
              </label>
              <input
                id="s-goal"
                type="number"
                min="5"
                max="1440"
                value={dailyGoal}
                onChange={(e) => setDailyGoal(e.target.value)}
                className="vx-input w-full px-3.5 py-2.5 text-sm font-mono tabular-nums"
              />
            </div>
          </div>
          <div>
            <label
              htmlFor="s-pl"
              className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
            >
              Default Focus Playlist
            </label>
            <select
              id="s-pl"
              value={settings.default_playlist_id ?? ''}
              onChange={(e) =>
                updateSettings({
                  default_playlist_id: e.target.value ? Number(e.target.value) : null,
                })
              }
              className="vx-input w-full sm:w-72 px-3.5 py-2.5 text-sm"
            >
              <option value="">All Tracks</option>
              {playlists.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end">
            <PrimaryButton type="submit">Save Defaults</PrimaryButton>
          </div>
        </AppCard>
      </form>

      {/* Study Goals & Streak Protection */}
      <form onSubmit={handleSaveGoals}>
        <AppCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-[var(--vx-success)]" />
              <h2 className="text-base font-semibold text-[var(--vx-text-primary)]">
                Study Goals & Streak Protection
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--vx-surface-elevated)] px-3 py-1 text-xs font-mono font-semibold text-[var(--vx-accent)]">
              <ShieldCheck className="h-3.5 w-3.5" />
              {availableFreezes} freeze{availableFreezes === 1 ? '' : 's'} ready
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label htmlFor="g-dm" className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5">
                Daily Minutes
              </label>
              <input
                id="g-dm"
                type="number"
                min="5"
                max="1440"
                value={dailyGoal}
                onChange={(e) => setDailyGoal(e.target.value)}
                className="vx-input w-full px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="g-dt" className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5">
                Daily Tasks
              </label>
              <input
                id="g-dt"
                type="number"
                min="1"
                max="100"
                value={dailyTasksGoal}
                onChange={(e) => setDailyTasksGoal(e.target.value)}
                className="vx-input w-full px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="g-wm" className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5">
                Weekly Minutes
              </label>
              <input
                id="g-wm"
                type="number"
                min="15"
                max="10080"
                value={weeklyGoal}
                onChange={(e) => setWeeklyGoal(e.target.value)}
                className="vx-input w-full px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="g-wt" className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5">
                Weekly Tasks
              </label>
              <input
                id="g-wt"
                type="number"
                min="1"
                max="500"
                value={weeklyTasksGoal}
                onChange={(e) => setWeeklyTasksGoal(e.target.value)}
                className="vx-input w-full px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-[var(--vx-text-secondary)]">
              Streak freezes are earned automatically when you unlock achievements.
            </p>
            <PrimaryButton type="submit">Save Goals</PrimaryButton>
          </div>
        </AppCard>
      </form>

      {/* App Lock & Privacy */}
      <AppCard className="space-y-4">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-[var(--vx-primary-soft)]" />
          <h2 className="text-base font-semibold text-[var(--vx-text-primary)]">
            App Lock & Privacy
          </h2>
        </div>
        <div className="space-y-3 text-sm">
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <div className="font-medium text-[var(--vx-text-primary)]">Enable PIN lock</div>
              <div className="text-xs text-[var(--vx-text-secondary)]">
                Hashes your 4 to 6 digit PIN locally with salted PBKDF2-SHA256 and blurs the screen when hidden.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.app_lock_enabled === 1}
              onChange={(e) => handleToggleAppLock(e.target.checked)}
              className="h-4 w-4 accent-[var(--vx-primary)]"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <SecondaryButton
              type="button"
              onClick={() => {
                setPinError('');
                setNewPin('');
                setConfirmPin('');
                setPinModalOpen(true);
              }}
            >
              {settings.pin_hash ? 'Change PIN' : 'Set PIN'}
            </SecondaryButton>
            {settings.pin_hash ? (
              <TonalButton
                type="button"
                tone="danger"
                onClick={() => {
                  updateSettings({ app_lock_enabled: 0, pin_hash: null, pin_salt: null });
                  onToast('PIN removed.', 'success');
                }}
              >
                Remove PIN
              </TonalButton>
            ) : null}
          </div>
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <div className="font-medium text-[var(--vx-text-primary)]">Biometric availability check</div>
              <div className="text-xs text-[var(--vx-text-secondary)]">
                {biometricAvailable === false
                  ? 'Not available on this browser or device.'
                  : 'Checks for a platform authenticator when available.'}
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.biometric_enabled === 1}
              onChange={(e) => void handleToggleBiometric(e.target.checked)}
              className="h-4 w-4 accent-[var(--vx-primary)]"
            />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-medium text-[var(--vx-text-secondary)]">
              Lock delay after leaving app
            </span>
            <select
              value={settings.lock_delay_seconds}
              onChange={(e) => updateSettings({ lock_delay_seconds: Number(e.target.value) })}
              className="vx-input px-3 py-1.5 text-xs"
            >
              <option value={0}>Immediately</option>
              <option value={30}>After 30 seconds</option>
              <option value={60}>After 1 minute</option>
              <option value={300}>After 5 minutes</option>
            </select>
          </div>
        </div>
      </AppCard>

      {/* Notifications */}
      <AppCard className="space-y-3">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-[var(--vx-warning)]" />
          <h2 className="text-base font-semibold text-[var(--vx-text-primary)]">
            Local Reminders
          </h2>
        </div>
        <div className="space-y-2.5 text-sm">
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span className="text-[var(--vx-text-primary)]">Enable local notifications</span>
            <input
              type="checkbox"
              checked={settings.notifications_enabled === 1}
              onChange={(e) => void handleToggleNotifications(e.target.checked)}
              className="h-4 w-4 accent-[var(--vx-primary)]"
            />
          </label>
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span className="text-[var(--vx-text-secondary)]">Exam countdown reminders</span>
            <input
              type="checkbox"
              checked={settings.exam_reminders_enabled === 1}
              onChange={(e) =>
                updateSettings({ exam_reminders_enabled: e.target.checked ? 1 : 0 })
              }
              className="h-4 w-4 accent-[var(--vx-primary)]"
            />
          </label>
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span className="text-[var(--vx-text-secondary)]">Revision due reminders</span>
            <input
              type="checkbox"
              checked={settings.revision_reminders_enabled === 1}
              onChange={(e) =>
                updateSettings({ revision_reminders_enabled: e.target.checked ? 1 : 0 })
              }
              className="h-4 w-4 accent-[var(--vx-primary)]"
            />
          </label>
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span className="text-[var(--vx-text-secondary)]">Task reminders</span>
            <input
              type="checkbox"
              checked={settings.task_reminders_enabled === 1}
              onChange={(e) =>
                updateSettings({ task_reminders_enabled: e.target.checked ? 1 : 0 })
              }
              className="h-4 w-4 accent-[var(--vx-primary)]"
            />
          </label>
          <div className="pt-3 mt-2 border-t border-[var(--vx-border)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--vx-text-secondary)]">
                Reminder style
              </span>
              <div className="flex gap-1.5">
                {(['few', 'balanced', 'none'] as const).map((styleOpt) => (
                  <AppChip
                    key={styleOpt}
                    active={(settings.notification_style ?? 'balanced') === styleOpt}
                    onClick={() => updateSettings({ notification_style: styleOpt })}
                    className="capitalize !text-xs !py-1 !px-2.5"
                  >
                    {styleOpt}
                  </AppChip>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1">
                  Quiet hours start
                </label>
                <input
                  type="time"
                  value={settings.quiet_hours_start || '22:30'}
                  onChange={(e) => updateSettings({ quiet_hours_start: e.target.value })}
                  className="vx-input w-full px-3 py-1.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1">
                  Quiet hours end
                </label>
                <input
                  type="time"
                  value={settings.quiet_hours_end || '07:00'}
                  onChange={(e) => updateSettings({ quiet_hours_end: e.target.value })}
                  className="vx-input w-full px-3 py-1.5 text-xs font-mono"
                />
              </div>
            </div>
          </div>
        </div>
      </AppCard>

      {/* Home Screen Widgets (Android Preview / Graceful Web Fallback) */}
      <AppCard className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <LayoutGrid className="h-4 w-4 text-[var(--vx-primary-soft)]" />
            <h2 className="text-base font-semibold text-[var(--vx-text-primary)]">
              Home Screen Widgets (Android)
            </h2>
          </div>
          <span className="text-[11px] font-mono text-[var(--vx-text-secondary)]">
            Live SQLite Snapshot
          </span>
        </div>
        <p className="text-xs text-[var(--vx-text-secondary)]">
          Preview of the offline widget snapshots generated directly from your SQLite database. Native Android home-screen widgets require an Android APK wrapper; on web and desktop builds, this live preview serves as the local fallback.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="rounded-[16px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3.5 space-y-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-[var(--vx-accent)]">
              Next Action (4x2)
            </p>
            <p className="text-sm font-semibold text-[var(--vx-text-primary)] truncate">
              {widgetSnapshot.nextActionTitle}
            </p>
            <p className="text-xs font-mono text-[var(--vx-text-secondary)]">
              ~{widgetSnapshot.nextActionMinutes} min
            </p>
          </div>
          <div className="rounded-[16px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3.5 space-y-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-[var(--vx-primary-soft)]">
              Today (4x2)
            </p>
            {widgetSnapshot.emptyMessage ? (
              <p className="text-xs text-[var(--vx-text-secondary)]">
                {widgetSnapshot.emptyMessage}
              </p>
            ) : (
              <p className="text-xs font-medium text-[var(--vx-text-primary)]">
                {widgetSnapshot.todayTopTasks.length} queued · {widgetSnapshot.todayMinutes}/
                {widgetSnapshot.dailyGoalMinutes} min
              </p>
            )}
          </div>
          <div className="rounded-[16px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3.5 space-y-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-[var(--vx-warning)]">
              Streak & Readiness (2x2)
            </p>
            <p className="text-sm font-mono font-bold text-[var(--vx-text-primary)]">
              {widgetSnapshot.streakDays}d streak ·{' '}
              {widgetSnapshot.readinessScore !== null ? `${widgetSnapshot.readinessScore}%` : '--'}
            </p>
            {widgetSnapshot.nearestExamTitle ? (
              <p className="text-[11px] text-[var(--vx-text-secondary)] truncate">
                {widgetSnapshot.nearestExamTitle} in {widgetSnapshot.nearestExamDaysLeft}d
              </p>
            ) : null}
          </div>
        </div>
      </AppCard>

      {/* Backup & Restore */}
      <AppCard className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[var(--vx-text-primary)] inline-flex items-center gap-2">
            <Database className="h-4 w-4 text-[var(--vx-accent)]" />
            Backup, Restore & Export
          </h2>
          <span className="font-mono text-xs text-[var(--vx-text-secondary)]">
            SQLite v{getSchemaVersion()}
          </span>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <PrimaryButton type="button" onClick={handleBackupSqlite}>
            <Download className="h-4 w-4" />
            Backup SQLite
          </PrimaryButton>
          <label className="vx-btn-press inline-flex items-center justify-center gap-2 rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-4 py-2.5 text-sm font-medium text-[var(--vx-text-primary)] hover:border-[var(--vx-primary)] cursor-pointer">
            <Upload className="h-4 w-4" />
            Restore Backup
            <input
              type="file"
              accept=".sqlite,.db,application/x-sqlite3,application/octet-stream"
              className="sr-only"
              onChange={(e) => {
                void handleRestoreSqlite(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
          <SecondaryButton type="button" onClick={handleExportJson}>
            <Download className="h-4 w-4" />
            Export JSON
          </SecondaryButton>
          <SecondaryButton type="button" onClick={handleExportCsv}>
            <Download className="h-4 w-4" />
            Export CSV
          </SecondaryButton>
          {supportsDirectoryBackup() ? (
            <SecondaryButton type="button" onClick={() => void handleFolderExport()}>
              <FolderOutput className="h-4 w-4" />
              Save to Folder
            </SecondaryButton>
          ) : null}
        </div>

        <div className="border-t border-[var(--vx-border)] pt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--vx-text-primary)]">
                Automatic Local Backup
              </h3>
              <p className="text-xs text-[var(--vx-text-secondary)]">
                {settings.last_backup_at
                  ? `Last backup: ${formatShortDate(settings.last_backup_at.slice(0, 10))}`
                  : 'No automatic backup recorded yet.'}
              </p>
            </div>
            <SecondaryButton
              type="button"
              disabled={backupBusy}
              onClick={() => void handleSnapshotNow()}
            >
              <Database className="h-3.5 w-3.5" />
              {backupBusy ? 'Saving...' : 'Backup Now'}
            </SecondaryButton>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="flex items-center justify-between gap-2 rounded-[12px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-3 py-2 cursor-pointer">
              <span className="font-medium text-[var(--vx-text-primary)]">Auto-backup</span>
              <input
                type="checkbox"
                checked={settings.auto_backup_enabled === 1}
                onChange={(e) => updateSettings({ auto_backup_enabled: e.target.checked ? 1 : 0 })}
                className="h-4 w-4 accent-[var(--vx-primary)]"
              />
            </label>
            <select
              aria-label="Auto-backup frequency"
              value={settings.auto_backup_frequency}
              onChange={(e) =>
                updateSettings({ auto_backup_frequency: e.target.value as 'daily' | 'weekly' })
              }
              className="vx-input px-3 py-2 text-xs"
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
            </select>
            <select
              aria-label="Snapshots to keep"
              value={settings.auto_backup_keep_count}
              onChange={(e) => updateSettings({ auto_backup_keep_count: Number(e.target.value) })}
              className="vx-input px-3 py-2 text-xs"
            >
              <option value={3}>Keep last 3</option>
              <option value={7}>Keep last 7</option>
              <option value={14}>Keep last 14</option>
              <option value={30}>Keep last 30</option>
            </select>
          </div>

          {backups.length > 0 ? (
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {backups.map((b) => (
                <div
                  key={b.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--vx-text-primary)] truncate">
                      {b.label}
                    </p>
                    <p className="text-[11px] font-mono text-[var(--vx-text-secondary)]">
                      {formatShortDate(b.created_at.slice(0, 10))} · {formatBytes(b.file_size)} · {b.source}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {b.source !== 'folder' ? (
                      <TonalButton
                        type="button"
                        className="!px-2.5 !py-1 text-xs"
                        onClick={() => setRestoreSnapshotId(b.id)}
                      >
                        <RotateCcw className="h-3 w-3" />
                        Restore
                      </TonalButton>
                    ) : null}
                    <TonalButton
                      type="button"
                      tone="danger"
                      className="!px-2.5 !py-1 text-xs"
                      onClick={() =>
                        void deleteBackupSnapshot(b.id).then(() =>
                          onToast('Snapshot deleted.', 'default')
                        )
                      }
                    >
                      <Trash2 className="h-3 w-3" />
                    </TonalButton>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </AppCard>

      {/* Danger Zone */}
      <AppCard
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        style={{ borderColor: 'color-mix(in srgb, var(--vx-danger) 42%, var(--vx-border))' }}
      >
        <div>
          <h2 className="text-base font-semibold" style={{ color: 'var(--vx-danger)' }}>
            Delete All Data
          </h2>
          <p className="text-xs text-[var(--vx-text-secondary)] mt-0.5">
            Permanently erases all roadmaps, subjects, sessions, notes, PDFs, audio tracks, and resets preferences.
          </p>
        </div>
        <TonalButton
          type="button"
          tone="danger"
          onClick={() => setWipeOpen(true)}
          className="self-start sm:self-auto"
        >
          <Trash2 className="h-4 w-4" />
          Delete All Data
        </TonalButton>
      </AppCard>

      {/* Install Offline App (PWA) */}
      <AppCard className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px]"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--vx-primary) 16%, transparent)',
              color: 'var(--vx-primary-soft)',
            }}
          >
            <Smartphone className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[var(--vx-text-primary)]">
              Install Offline App
            </h2>
            <p className="text-xs text-[var(--vx-text-secondary)] mt-0.5">
              Install VAIXJA on your home screen or desktop for instant standalone offline access.
            </p>
          </div>
        </div>
        <div className="self-start sm:self-auto shrink-0">
          <PWAInstallButton variant="settings" />
        </div>
      </AppCard>

      {/* About */}
      <AppCard className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--vx-text-secondary)]">
        <span className="font-semibold text-[var(--vx-text-primary)]">
          VAIXJA Offline Study Studio
        </span>
        <span className="font-mono">100% Local · SQLite Schema v{getSchemaVersion()}</span>
      </AppCard>

      <ConfirmDialog
        open={wipeOpen}
        title="Delete All VAIXJA Data?"
        message="This cannot be undone. Export a SQLite backup first if you want to keep a copy of your records."
        confirmLabel="Erase Everything"
        onConfirm={() => void handleWipeAll()}
        onCancel={() => setWipeOpen(false)}
      />

      <ConfirmDialog
        open={restoreSnapshotId != null}
        title="Restore Local Snapshot?"
        message="This will replace your current database with the selected local snapshot."
        confirmLabel="Restore Snapshot"
        onConfirm={() => void handleRestoreSnapshot()}
        onCancel={() => setRestoreSnapshotId(null)}
      />

      <Modal
        open={pinModalOpen}
        title={settings.pin_hash ? 'Change App Lock PIN' : 'Set App Lock PIN'}
        onClose={() => setPinModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSavePin(e)} className="space-y-4">
          <p className="text-xs text-[var(--vx-text-secondary)]">
            Choose a 4 to 6 digit numeric PIN. It is salted and hashed locally using PBKDF2-SHA256.
          </p>
          <div>
            <label htmlFor="pin-new" className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1">
              New PIN
            </label>
            <input
              id="pin-new"
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
              placeholder="4-6 digits"
              className="vx-input w-full px-3.5 py-2.5 text-sm font-mono tracking-widest"
            />
          </div>
          <div>
            <label htmlFor="pin-confirm" className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1">
              Confirm PIN
            </label>
            <input
              id="pin-confirm"
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
              placeholder="Repeat PIN"
              className="vx-input w-full px-3.5 py-2.5 text-sm font-mono tracking-widest"
            />
          </div>
          {pinError ? (
            <p className="text-xs font-medium" style={{ color: 'var(--vx-danger)' }}>
              {pinError}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <SecondaryButton type="button" onClick={() => setPinModalOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit">Save PIN</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { initDatabase, subscribeDbChanges, flushDatabaseNow } from './data/db';
import { getSettings } from './data/repositories/settingsRepo';
import { listExams } from './data/repositories/examsRepo';
import { listRevisions } from './data/repositories/revisionsRepo';
import { listTasks } from './data/repositories/tasksRepo';
import { maybeRunScheduledBackup } from './data/repositories/backupsRepo';
import { syncStreakFreezesFromAchievements } from './data/repositories/goalsRepo';
import { getWeeklyReview } from './data/repositories/weeklyReviewRepo';
import { startOfWeek, toLocalDateKey } from './core/dates';
import { applyTheme } from './core/theme/colors';
import { setMotionPreferences } from './core/theme/motion';
import { checkAndNotifyDueItems } from './core/notifications';
import { AudioEngineProvider } from './core/audioEngine';
import { TimerEngineProvider } from './core/timerEngine';
import type { Achievement, RouteKey } from './domain/models';
import { AppShell } from './shared/components/AppShell';
import { ToastContainer, type ToastItem } from './shared/components/Toast';
import { SplashScreen } from './shared/components/SplashScreen';
import { AchievementCelebration } from './shared/components/AchievementCelebration';
import { GlobalSearchModal } from './shared/components/GlobalSearchModal';
import { QuickCaptureSheet } from './shared/components/QuickCaptureSheet';
import { TextImportModal } from './shared/components/TextImportModal';
import { AppLockScreen } from './shared/components/AppLockScreen';
import { MotivationMoment } from './shared/components/MotivationMoment';
import { WelcomeOnboarding } from './shared/components/WelcomeOnboarding';
import { getUserProfile } from './data/repositories/examProfilesRepo';
import { drawNextMotivationLine } from './data/repositories/motivationRepo';
import type { MotivationLine } from './domain/motivationLogic';
import { DashboardView } from './features/dashboard/DashboardView';
import { RoadmapView } from './features/roadmap/RoadmapView';
import { LibraryView } from './features/library/LibraryView';
import { MoreView } from './features/more/MoreView';
import { SubjectsView } from './features/subjects/SubjectsView';
import { TimerView } from './features/timer/TimerView';
import { CalendarView } from './features/calendar/CalendarView';
import { RevisionsView } from './features/revisions/RevisionsView';
import { TestsView } from './features/tests/TestsView';
import { MockTestView } from './features/tests/MockTestView';
import { MockAnalysisView } from './features/tests/MockAnalysisView';
import { ImportCenterView } from './features/import/ImportCenterView';
import { FlashcardsView } from './features/flashcards/FlashcardsView';
import { MistakesView } from './features/mistakes/MistakesView';
import { NotesView } from './features/notes/NotesView';
import { AnalyticsView } from './features/analytics/AnalyticsView';
import { WeeklyReviewView } from './features/analytics/WeeklyReviewView';
import { MusicView } from './features/music/MusicView';
import { TutorView } from './features/tutor/TutorView';
import { ProfileView } from './features/profile/ProfileView';
import { WeakAreasView } from './features/insights/WeakAreasView';
import { PaceCalculatorView } from './features/insights/PaceCalculatorView';
import { LevelRewardsView } from './features/rewards/LevelRewardsView';
import { SettingsView } from './features/settings/SettingsView';
import { TagsManagerView } from './features/settings/TagsManagerView';
import { ImportHistoryView } from './features/settings/ImportHistoryView';
import { UserGuideView } from './features/settings/UserGuideView';

const VALID_ROUTES: RouteKey[] = [
  'dashboard',
  'roadmap',
  'planner',
  'timer',
  'library',
  'tutor',
  'more',
  'subjects',
  'calendar',
  'revisions',
  'flashcards',
  'tests',
  'mock_test',
  'mock_analysis',
  'import_center',
  'weak_areas',
  'pace_calculator',
  'level_rewards',
  'profile',
  'mistakes',
  'notes',
  'analytics',
  'weekly_review',
  'achievements',
  'music',
  'settings',
  'tags',
  'import_history',
  'guide',
];

function readHashRoute(): RouteKey {
  const raw = window.location.hash.replace(/^#\/?/, '').trim() as RouteKey;
  return VALID_ROUTES.includes(raw) ? raw : 'dashboard';
}

function isAutoStartMode(): boolean {
  try {
    return window.location.search.includes('autostart=1');
  } catch {
    return false;
  }
}

function shouldSkipSplash(): boolean {
  try {
    if (isAutoStartMode()) return true;
    return sessionStorage.getItem('vx_splash_seen') === '1';
  } catch {
    return false;
  }
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [showSplash, setShowSplash] = useState(() => !shouldSkipSplash());
  const [motivationLine, setMotivationLine] = useState<MotivationLine | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [addExamOpen, setAddExamOpen] = useState(false);
  const [route, setRoute] = useState<RouteKey>(() => readHashRoute());
  const [refreshKey, setRefreshKey] = useState(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [celebrations, setCelebrations] = useState<Achievement[]>([]);
  const [newTaskNonce, setNewTaskNonce] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [quickImportOpen, setQuickImportOpen] = useState(false);
  const [appLocked, setAppLocked] = useState(false);
  const [privacyBlur, setPrivacyBlur] = useState(false);
  const hiddenAtRef = useRef<number | null>(null);

  const pushToast = useCallback(
    (
      message: string,
      tone: ToastItem['tone'] = 'default',
      action?: { label: string; onClick: () => void }
    ) => {
      const id = Date.now() + Math.random();
      setToasts((prev) => [
        ...prev,
        {
          id,
          message,
          tone,
          actionLabel: action?.label,
          onAction: action?.onClick,
        },
      ]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, action ? 6000 : 3800);
    },
    []
  );

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleAchievements = useCallback((items: Achievement[]) => {
    if (items.length > 0) {
      try {
        syncStreakFreezesFromAchievements();
      } catch {
        // Ignore if DB unavailable
      }
      setCelebrations((prev) => [...prev, ...items]);
    }
  }, []);

  const navigate = useCallback((next: RouteKey) => {
    window.location.hash = `#/${next}`;
    setRoute(next);
    window.scrollTo({ top: 0 });
  }, []);

  const handleOpenAddTask = useCallback(() => {
    setNewTaskNonce((n) => n + 1);
    navigate('roadmap');
  }, [navigate]);

  const handleOpenAddNote = useCallback(() => {
    navigate('notes');
  }, [navigate]);

  const handleSplashDone = useCallback(() => {
    try {
      sessionStorage.setItem('vx_splash_seen', '1');
    } catch {
      // Ignore storage errors
    }
    setShowSplash(false);
    if (!isAutoStartMode()) {
      try {
        const s = getSettings();
        if (s.show_pre_home_motivation !== 0) {
          setMotivationLine(drawNextMotivationLine());
        } else if (getUserProfile().onboarding_completed === 0) {
          setShowOnboarding(true);
        }
      } catch {
        // Ignore if DB not ready
      }
    }
  }, []);

  const handleMotivationDone = useCallback(() => {
    setMotivationLine(null);
    if (!isAutoStartMode()) {
      try {
        if (getUserProfile().onboarding_completed === 0) {
          setShowOnboarding(true);
        }
      } catch {
        // Ignore
      }
    }
  }, []);

  useEffect(() => {
    const onHash = () => setRoute(readHashRoute());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    let active = true;
    initDatabase()
      .then(() => {
        if (!active) return;
        const s = getSettings();
        setMotionPreferences(s.reduce_motion === 1, s.haptics_enabled === 1);
        applyTheme(s.theme_mode, s.accent_color, s.reduce_motion === 1);
        checkAndNotifyDueItems({
          settings: s,
          exams: listExams(),
          revisions: listRevisions(),
          tasks: listTasks(),
        });
        syncStreakFreezesFromAchievements();
        if (s.app_lock_enabled === 1 && s.pin_hash && s.pin_salt) {
          setAppLocked(true);
        }
        void maybeRunScheduledBackup();
        const today = toLocalDateKey();
        const weekday = new Date().getDay();
        const weekStart = startOfWeek(today, s.week_start_day ?? 1);
        if (weekday === (s.weekly_review_day ?? 0) && !getWeeklyReview(weekStart)) {
          pushToast('Weekly Review is ready for this week.', 'default', {
            label: 'Open',
            onClick: () => navigate('weekly_review'),
          });
        }
        if (!isAutoStartMode() && !showSplash) {
          if (s.show_pre_home_motivation !== 0) {
            setMotivationLine(drawNextMotivationLine());
          } else if (getUserProfile().onboarding_completed === 0) {
            setShowOnboarding(true);
          }
        }
        setReady(true);
      })
      .catch((err) => {
        if (!active) return;
        setInitError(
          err instanceof Error ? err.message : 'Failed to initialize local SQLite database.'
        );
      });

    const unsub = subscribeDbChanges(() => {
      setRefreshKey((k) => k + 1);
      try {
        const s = getSettings();
        setMotionPreferences(s.reduce_motion === 1, s.haptics_enabled === 1);
        applyTheme(s.theme_mode, s.accent_color, s.reduce_motion === 1);
      } catch {
        // DB not ready yet
      }
    });

    const onBeforeUnload = () => {
      void flushDatabaseNow();
    };
    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      active = false;
      unsub();
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, []);

  useEffect(() => {
    if (!ready || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      const s = getSettings();
      if (s.theme_mode === 'system') {
        applyTheme('system', s.accent_color, s.reduce_motion === 1);
      }
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [ready]);

  // Global search keyboard shortcut (Ctrl/Cmd + K)
  useEffect(() => {
    if (!ready) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!appLocked) setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [ready, appLocked]);

  // Privacy blur & timed App Lock on background/visibility change
  useEffect(() => {
    if (!ready) return;
    const isLockConfigured = () => {
      const s = getSettings();
      return s.app_lock_enabled === 1 && Boolean(s.pin_hash) && Boolean(s.pin_salt);
    };
    const onVisibilityChange = () => {
      if (!isLockConfigured()) {
        setPrivacyBlur(false);
        return;
      }
      if (document.hidden) {
        hiddenAtRef.current = Date.now();
        setPrivacyBlur(true);
      } else {
        setPrivacyBlur(false);
        const s = getSettings();
        const delayMs = Math.max(0, (s.lock_delay_seconds ?? 0) * 1000);
        if (hiddenAtRef.current != null && Date.now() - hiddenAtRef.current >= delayMs) {
          setAppLocked(true);
        }
        hiddenAtRef.current = null;
      }
    };
    const onBlur = () => {
      if (isLockConfigured()) setPrivacyBlur(true);
    };
    const onFocus = () => {
      setPrivacyBlur(false);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, [ready]);

  if (initError) {
    return (
      <div className="min-h-screen bg-[var(--vx-bg)] text-[var(--vx-text-primary)] flex items-center justify-center p-6">
        <div
          className="max-w-md rounded-[20px] border bg-[var(--vx-surface)] p-6 space-y-2"
          style={{ borderColor: 'color-mix(in srgb, var(--vx-danger) 40%, transparent)' }}
        >
          <h1 className="text-base font-semibold" style={{ color: 'var(--vx-danger)' }}>
            Local Database Error
          </h1>
          <p className="text-sm text-[var(--vx-text-secondary)]">{initError}</p>
        </div>
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="min-h-screen bg-[var(--vx-bg)] text-[var(--vx-text-primary)] flex items-center justify-center p-6">
        <div className="text-sm text-[var(--vx-text-secondary)]">
          Loading local SQLite workspace...
        </div>
      </div>
    );
  }

  const activeSettings = getSettings();
  const showLockScreen =
    appLocked &&
    activeSettings.app_lock_enabled === 1 &&
    Boolean(activeSettings.pin_hash) &&
    Boolean(activeSettings.pin_salt);

  return (
    <AudioEngineProvider>
      <TimerEngineProvider onToast={pushToast} onAchievementUnlocked={handleAchievements}>
        {showSplash ? <SplashScreen onDone={handleSplashDone} /> : null}
        {!showSplash && motivationLine ? (
          <MotivationMoment
            line={motivationLine}
            language={activeSettings.motivation_language ?? 'both'}
            onDone={handleMotivationDone}
          />
        ) : null}
        {!showSplash && !motivationLine && showOnboarding ? (
          <WelcomeOnboarding
            mode="first_launch"
            language={activeSettings.motivation_language ?? 'both'}
            onClose={() => setShowOnboarding(false)}
            onCompleted={(examName) => {
              setShowOnboarding(false);
              pushToast(`Exam profile "${examName}" saved.`, 'success');
            }}
          />
        ) : null}
        {addExamOpen ? (
          <WelcomeOnboarding
            mode="add_exam"
            language={activeSettings.motivation_language ?? 'both'}
            onClose={() => setAddExamOpen(false)}
            onCompleted={(examName) => {
              setAddExamOpen(false);
              pushToast(`Exam profile "${examName}" added.`, 'success');
            }}
          />
        ) : null}
        <div className={privacyBlur && !showLockScreen ? 'blur-md pointer-events-none select-none' : ''}>
          <AppShell
            route={route}
            onNavigate={navigate}
            onOpenSearch={() => setSearchOpen(true)}
            onOpenQuickCapture={() => setQuickCaptureOpen(true)}
          >
            {route === 'dashboard' && (
              <DashboardView
                onNavigate={navigate}
                onToast={pushToast}
                refreshKey={refreshKey}
                onOpenSearch={() => setSearchOpen(true)}
                onOpenQuickCapture={() => setQuickCaptureOpen(true)}
                onOpenQuickImport={() => setQuickImportOpen(true)}
                onOpenAddTask={handleOpenAddTask}
                onOpenAddNote={handleOpenAddNote}
                onOpenAddExam={() => setAddExamOpen(true)}
              />
            )}
            {(route === 'roadmap' || route === 'planner') && (
              <RoadmapView onToast={pushToast} openNewTaskNonce={newTaskNonce} />
            )}
            {route === 'library' && <LibraryView onNavigate={navigate} />}
            {route === 'tutor' && <TutorView onNavigate={navigate} refreshKey={refreshKey} />}
            {route === 'more' && (
              <MoreView onNavigate={navigate} onOpenSearch={() => setSearchOpen(true)} />
            )}
            {route === 'subjects' && (
              <SubjectsView onToast={pushToast} refreshKey={refreshKey} />
            )}
            {route === 'timer' && (
              <TimerView onToast={pushToast} refreshKey={refreshKey} />
            )}
            {route === 'calendar' && (
              <CalendarView onToast={pushToast} refreshKey={refreshKey} />
            )}
            {route === 'revisions' && (
              <RevisionsView
                onNavigate={navigate}
                onToast={pushToast}
                onAchievementUnlocked={handleAchievements}
                refreshKey={refreshKey}
              />
            )}
            {route === 'flashcards' && (
              <FlashcardsView onToast={pushToast} refreshKey={refreshKey} />
            )}
            {route === 'tests' && (
              <TestsView
                onToast={pushToast}
                onAchievementUnlocked={handleAchievements}
                refreshKey={refreshKey}
              />
            )}
            {route === 'mock_test' && (
              <MockTestView onNavigate={navigate} onToast={pushToast} />
            )}
            {route === 'mock_analysis' && (
              <MockAnalysisView onNavigate={navigate} onToast={pushToast} refreshKey={refreshKey} />
            )}
            {route === 'import_center' && (
              <ImportCenterView onNavigate={navigate} onToast={pushToast} />
            )}
            {route === 'weak_areas' && (
              <WeakAreasView onNavigate={navigate} refreshKey={refreshKey} />
            )}
            {route === 'pace_calculator' && (
              <PaceCalculatorView
                onNavigate={navigate}
                onToast={pushToast}
                refreshKey={refreshKey}
              />
            )}
            {route === 'level_rewards' && (
              <LevelRewardsView onToast={pushToast} refreshKey={refreshKey} />
            )}
            {route === 'profile' && (
              <ProfileView
                onNavigate={navigate}
                onOpenAddExam={() => setAddExamOpen(true)}
                onToast={pushToast}
                refreshKey={refreshKey}
              />
            )}
            {route === 'mistakes' && (
              <MistakesView
                onToast={pushToast}
                onAchievementUnlocked={handleAchievements}
                refreshKey={refreshKey}
              />
            )}
            {route === 'notes' && (
              <NotesView
                onToast={pushToast}
                onAchievementUnlocked={handleAchievements}
                refreshKey={refreshKey}
              />
            )}
            {route === 'analytics' && (
              <AnalyticsView key="analytics" refreshKey={refreshKey} initialTab="analytics" />
            )}
            {route === 'weekly_review' && (
              <WeeklyReviewView onToast={pushToast} refreshKey={refreshKey} />
            )}
            {route === 'achievements' && (
              <AnalyticsView key="achievements" refreshKey={refreshKey} initialTab="achievements" />
            )}
            {route === 'music' && (
              <MusicView onToast={pushToast} refreshKey={refreshKey} />
            )}
            {route === 'settings' && (
              <SettingsView onNavigate={navigate} onToast={pushToast} refreshKey={refreshKey} />
            )}
            {route === 'tags' && (
              <TagsManagerView onToast={pushToast} refreshKey={refreshKey} />
            )}
            {route === 'import_history' && (
              <ImportHistoryView onToast={pushToast} refreshKey={refreshKey} />
            )}
            {route === 'guide' && <UserGuideView onNavigate={navigate} />}
          </AppShell>
        </div>

        <GlobalSearchModal
          open={searchOpen && !showLockScreen}
          onClose={() => setSearchOpen(false)}
          onNavigate={navigate}
        />
        <QuickCaptureSheet
          open={quickCaptureOpen && !showLockScreen}
          onClose={() => setQuickCaptureOpen(false)}
          onToast={pushToast}
        />
        <TextImportModal
          open={quickImportOpen && !showLockScreen}
          target="roadmap"
          onClose={() => setQuickImportOpen(false)}
          onImported={({ summaryText, undo }) => {
            pushToast(summaryText, 'success', {
              label: 'Undo',
              onClick: undo,
            });
          }}
        />
        {showLockScreen && activeSettings.pin_hash && activeSettings.pin_salt ? (
          <AppLockScreen
            pinHash={activeSettings.pin_hash}
            pinSalt={activeSettings.pin_salt}
            biometricEnabled={activeSettings.biometric_enabled === 1}
            onUnlock={() => setAppLocked(false)}
          />
        ) : null}
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        <AchievementCelebration
          achievements={celebrations}
          onClose={() => setCelebrations([])}
        />
      </TimerEngineProvider>
    </AudioEngineProvider>
  );
}

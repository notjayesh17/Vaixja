import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  BookOpenCheck,
  Calendar,
  CalendarCheck2,
  Compass,
  FilePlus2,
  FileText,
  Gauge,
  HelpCircle,
  History,
  Home,
  Layers,
  Library,
  Map,
  Menu,
  Music2,
  Pause,
  Play,
  RefreshCw,
  Search,
  Settings,
  SkipForward,
  Tag,
  Timer,
  TimerReset,
  TrendingUp,
  Trophy,
  User,
  X,
} from 'lucide-react';
import type { RouteKey } from '../../domain/models';
import { formatDurationSeconds } from '../../core/dates';
import { useTimerEngine } from '../../core/timerEngine';
import { useAudioEngine } from '../../core/audioEngine';
import { triggerHaptic } from '../../core/theme/motion';
import { PWAInstallButton } from './PWAInstallButton';
import { OfflineIndicator } from './OfflineIndicator';

interface NavEntry {
  key: RouteKey;
  label: string;
  icon: ReactNode;
}

const PRIMARY_TABS: NavEntry[] = [
  { key: 'dashboard', label: 'Home', icon: <Home className="h-5 w-5" /> },
  { key: 'roadmap', label: 'Roadmap', icon: <Map className="h-5 w-5" /> },
  { key: 'timer', label: 'Timer', icon: <Timer className="h-5 w-5" /> },
  { key: 'library', label: 'Library', icon: <Library className="h-5 w-5" /> },
  { key: 'tutor', label: 'Tutor', icon: <Compass className="h-5 w-5" /> },
];

const LIBRARY_ROUTES: RouteKey[] = [
  'library',
  'subjects',
  'notes',
  'flashcards',
  'mistakes',
  'tests',
  'mock_test',
  'mock_analysis',
  'import_center',
];

const SIDEBAR_GROUPS: Array<{ title: string; items: NavEntry[] }> = [
  {
    title: 'Core',
    items: [
      { key: 'dashboard', label: 'Home', icon: <Home className="h-4 w-4" /> },
      { key: 'roadmap', label: 'Roadmap', icon: <Map className="h-4 w-4" /> },
      { key: 'timer', label: 'Focus Timer', icon: <Timer className="h-4 w-4" /> },
      { key: 'tutor', label: 'Offline Tutor', icon: <Compass className="h-4 w-4" /> },
    ],
  },
  {
    title: 'Library',
    items: [
      { key: 'subjects', label: 'Subjects', icon: <BookOpen className="h-4 w-4" /> },
      { key: 'flashcards', label: 'Flashcards', icon: <Layers className="h-4 w-4" /> },
      { key: 'notes', label: 'Notes & PDFs', icon: <FileText className="h-4 w-4" /> },
      { key: 'mistakes', label: 'Mistake Book', icon: <AlertTriangle className="h-4 w-4" /> },
      { key: 'tests', label: 'Tests & Marks', icon: <TrendingUp className="h-4 w-4" /> },
      { key: 'mock_test', label: 'Mock Test', icon: <TimerReset className="h-4 w-4" /> },
      { key: 'mock_analysis', label: 'Mock Analysis', icon: <BarChart3 className="h-4 w-4" /> },
      { key: 'import_center', label: 'Import Center', icon: <FilePlus2 className="h-4 w-4" /> },
    ],
  },
  {
    title: 'Exam & Insights',
    items: [
      { key: 'calendar', label: 'Exams & Calendar', icon: <Calendar className="h-4 w-4" /> },
      { key: 'weak_areas', label: 'Weak Areas', icon: <AlertTriangle className="h-4 w-4" /> },
      { key: 'pace_calculator', label: 'Pace Calculator', icon: <Gauge className="h-4 w-4" /> },
      { key: 'revisions', label: 'Revisions', icon: <RefreshCw className="h-4 w-4" /> },
      { key: 'weekly_review', label: 'Weekly Review', icon: <CalendarCheck2 className="h-4 w-4" /> },
      { key: 'analytics', label: 'Analytics', icon: <BarChart3 className="h-4 w-4" /> },
      { key: 'level_rewards', label: 'Level & Rewards', icon: <Trophy className="h-4 w-4" /> },
      { key: 'achievements', label: 'Achievements', icon: <Award className="h-4 w-4" /> },
      { key: 'music', label: 'Focus Audio', icon: <Music2 className="h-4 w-4" /> },
    ],
  },
  {
    title: 'Account & App',
    items: [
      { key: 'profile', label: 'Profile & Exams', icon: <User className="h-4 w-4" /> },
      { key: 'tags', label: 'Tags', icon: <Tag className="h-4 w-4" /> },
      { key: 'import_history', label: 'Import History', icon: <History className="h-4 w-4" /> },
      { key: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
      { key: 'guide', label: 'User Guide', icon: <HelpCircle className="h-4 w-4" /> },
    ],
  },
];

const DRAWER_GROUPS: Array<{ title: string; items: NavEntry[] }> = [
  {
    title: 'Exam & Progress',
    items: [
      { key: 'profile', label: 'Profile & Exams', icon: <User className="h-4 w-4" /> },
      { key: 'calendar', label: 'Exams & Calendar', icon: <Calendar className="h-4 w-4" /> },
      { key: 'weak_areas', label: 'Weak Areas', icon: <AlertTriangle className="h-4 w-4" /> },
      { key: 'pace_calculator', label: 'Pace Calculator', icon: <Gauge className="h-4 w-4" /> },
      { key: 'revisions', label: 'Revisions', icon: <RefreshCw className="h-4 w-4" /> },
      { key: 'weekly_review', label: 'Weekly Review', icon: <CalendarCheck2 className="h-4 w-4" /> },
      { key: 'analytics', label: 'Analytics', icon: <BarChart3 className="h-4 w-4" /> },
      { key: 'level_rewards', label: 'Level & Rewards', icon: <Trophy className="h-4 w-4" /> },
      { key: 'achievements', label: 'Achievements', icon: <Award className="h-4 w-4" /> },
    ],
  },
  {
    title: 'Tools & Imports',
    items: [
      { key: 'mock_analysis', label: 'Mock Analysis', icon: <BarChart3 className="h-4 w-4" /> },
      { key: 'import_center', label: 'Import Center', icon: <FilePlus2 className="h-4 w-4" /> },
      { key: 'music', label: 'Focus Audio', icon: <Music2 className="h-4 w-4" /> },
      { key: 'tags', label: 'Tags', icon: <Tag className="h-4 w-4" /> },
      { key: 'import_history', label: 'Import History', icon: <History className="h-4 w-4" /> },
    ],
  },
  {
    title: 'App',
    items: [
      { key: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
      { key: 'guide', label: 'User Guide', icon: <HelpCircle className="h-4 w-4" /> },
    ],
  },
];

export function AppShell({
  route,
  onNavigate,
  onOpenSearch,
  onOpenQuickCapture,
  children,
}: {
  route: RouteKey;
  onNavigate: (next: RouteKey) => void;
  onOpenSearch: () => void;
  onOpenQuickCapture: () => void;
  children: ReactNode;
}) {
  const timer = useTimerEngine();
  const audio = useAudioEngine();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressFired = useRef(false);

  const timerActive = timer.timerState.is_running === 1;
  const isTabActive = (tabKey: RouteKey): boolean => {
    if (tabKey === 'dashboard') return route === 'dashboard';
    if (tabKey === 'roadmap') return route === 'roadmap' || route === 'planner';
    if (tabKey === 'timer') return route === 'timer';
    if (tabKey === 'library') return LIBRARY_ROUTES.includes(route);
    if (tabKey === 'tutor') return route === 'tutor';
    return route === tabKey;
  };

  // Close drawer on Escape & switch primary tabs with keys 1-5 on desktop
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && drawerOpen) {
        setDrawerOpen(false);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      const keyMap: Record<string, RouteKey> = {
        '1': 'dashboard',
        '2': 'roadmap',
        '3': 'timer',
        '4': 'library',
        '5': 'tutor',
      };
      if (keyMap[e.key]) {
        onNavigate(keyMap[e.key]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, onNavigate]);

  const handleNavigate = (next: RouteKey) => {
    setDrawerOpen(false);
    triggerHaptic('light');
    onNavigate(next);
  };

  const clearLongPress = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  const handleLibraryPointerDown = () => {
    longPressFired.current = false;
    clearLongPress();
    longPressTimer.current = setTimeout(() => {
      longPressFired.current = true;
      triggerHaptic('medium');
      onOpenQuickCapture();
    }, 550);
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[var(--vx-bg)] text-[var(--vx-text-primary)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:fixed lg:inset-y-0 border-r border-[var(--vx-border)] bg-[var(--vx-surface)] z-30">
        <div className="px-5 pt-5 pb-3 space-y-3">
          <button
            type="button"
            onClick={() => handleNavigate('dashboard')}
            className="flex items-center gap-3 text-left cursor-pointer group"
          >
            <div
              className="flex h-10 w-10 items-center justify-center rounded-[14px] text-white vx-glow transition-transform group-hover:scale-105"
              style={{ backgroundImage: 'var(--vx-brand-gradient)' }}
            >
              <BookOpenCheck className="h-5 w-5" strokeWidth={2.2} />
            </div>
            <div>
              <span className="block text-base font-bold tracking-tight text-[var(--vx-text-primary)]">
                VAIXJA
              </span>
              <span className="block text-[11px] font-medium text-[var(--vx-text-secondary)]">
                Offline Study Studio
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              onOpenSearch();
            }}
            className="w-full flex items-center gap-2 rounded-[12px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-3 py-2 text-xs text-[var(--vx-text-disabled)] hover:text-[var(--vx-text-primary)] hover:border-[var(--vx-primary)] transition-colors cursor-pointer"
          >
            <Search className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate flex-1 text-left">Search everything...</span>
            <span className="font-mono text-[10px] opacity-70">Ctrl+K</span>
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-4 space-y-5">
          {SIDEBAR_GROUPS.map((group) => (
            <div key={group.title}>
              <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-[var(--vx-text-disabled)]">
                {group.title}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active =
                    route === item.key ||
                    (item.key === 'roadmap' && route === 'planner');
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => handleNavigate(item.key)}
                      className={`vx-btn-press w-full flex items-center gap-3 rounded-[14px] px-3 py-2 text-sm font-medium cursor-pointer ${
                        active
                          ? 'text-white'
                          : 'text-[var(--vx-text-secondary)] hover:bg-[var(--vx-surface-elevated)] hover:text-[var(--vx-text-primary)]'
                      }`}
                      style={
                        active
                          ? {
                              backgroundColor: 'color-mix(in srgb, var(--vx-primary) 20%, transparent)',
                              color: 'var(--vx-primary-soft)',
                              border: '1px solid color-mix(in srgb, var(--vx-primary) 40%, transparent)',
                            }
                          : { border: '1px solid transparent' }
                      }
                    >
                      {item.icon}
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Desktop Sidebar Footer: Active Timer & Audio Mini Player */}
        <div className="border-t border-[var(--vx-border)] p-3 space-y-2.5">
          {timerActive ? (
            <button
              type="button"
              onClick={() => handleNavigate('timer')}
              className="w-full flex items-center justify-between gap-2 rounded-[14px] px-3 py-2.5 text-xs font-semibold cursor-pointer vx-btn-press"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--vx-primary) 16%, transparent)',
                border: '1px solid color-mix(in srgb, var(--vx-primary) 45%, transparent)',
                color: 'var(--vx-primary-soft)',
              }}
            >
              <span className="flex items-center gap-2 truncate">
                <span className="h-2 w-2 rounded-full bg-[var(--vx-accent)] vx-animate-today-pulse" />
                {timer.timerState.is_paused === 1 ? 'Paused' : 'Focusing'}
              </span>
              <span className="font-mono tabular-nums font-bold text-[var(--vx-text-primary)]">
                {formatDurationSeconds(timer.displaySeconds)}
              </span>
            </button>
          ) : null}

          {audio.currentTrack ? (
            <div className="rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-2.5">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => handleNavigate('music')}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-white cursor-pointer"
                  style={{ backgroundImage: 'var(--vx-brand-gradient)' }}
                >
                  <Music2 className={`h-4 w-4 ${audio.isPlaying ? 'vx-animate-spin-slow' : ''}`} />
                </button>
                <div
                  className="min-w-0 flex-1 cursor-pointer"
                  onClick={() => handleNavigate('music')}
                >
                  <p className="truncate text-xs font-semibold text-[var(--vx-text-primary)]">
                    {audio.currentTrack.title}
                  </p>
                  <p className="truncate text-[10px] text-[var(--vx-text-secondary)]">
                    {audio.currentTrack.artist || 'Local Audio'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void audio.togglePlayPause()}
                  aria-label={audio.isPlaying ? 'Pause audio' : 'Play audio'}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--vx-surface-highlight)] text-[var(--vx-text-primary)] cursor-pointer"
                >
                  {audio.isPlaying ? (
                    <Pause className="h-3.5 w-3.5" />
                  ) : (
                    <Play className="h-3.5 w-3.5 ml-0.5" />
                  )}
                </button>
              </div>
            </div>
          ) : null}

          <PWAInstallButton variant="sidebar" />
        </div>
      </aside>

      {/* Mobile Header with Hamburger Side Drawer trigger */}
      <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[var(--vx-border)] bg-[var(--vx-surface)]/92 backdrop-blur-md px-3.5 py-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              setDrawerOpen(true);
            }}
            aria-label="Open menu"
            aria-expanded={drawerOpen}
            className="flex h-9 w-9 items-center justify-center rounded-[12px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] text-[var(--vx-text-primary)] cursor-pointer"
          >
            <Menu className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => handleNavigate('dashboard')}
            className="flex items-center gap-2 cursor-pointer"
          >
            <div
              className="flex h-8 w-8 items-center justify-center rounded-[11px] text-white vx-glow"
              style={{ backgroundImage: 'var(--vx-brand-gradient)' }}
            >
              <BookOpenCheck className="h-4 w-4" strokeWidth={2.2} />
            </div>
            <span className="text-base font-bold tracking-tight text-[var(--vx-text-primary)]">
              VAIXJA
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {timerActive ? (
            <button
              type="button"
              onClick={() => handleNavigate('timer')}
              className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold font-mono tabular-nums"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--vx-primary) 18%, transparent)',
                color: 'var(--vx-primary-soft)',
              }}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--vx-accent)] vx-animate-today-pulse" />
              {formatDurationSeconds(timer.displaySeconds)}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              onOpenSearch();
            }}
            aria-label="Global search"
            className="flex h-9 w-9 items-center justify-center rounded-[12px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] text-[var(--vx-text-secondary)] cursor-pointer"
          >
            <Search className="h-4 w-4" />
          </button>
          <PWAInstallButton variant="header" />
          <button
            type="button"
            onClick={() => handleNavigate('settings')}
            aria-label="Open settings"
            className="flex h-9 w-9 items-center justify-center rounded-[12px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] text-[var(--vx-text-secondary)] cursor-pointer"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Mobile Animated Side Drawer */}
      <div
        aria-hidden={!drawerOpen}
        className={`lg:hidden fixed inset-0 z-50 transition-opacity duration-200 ${
          drawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div
          className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
          onClick={() => setDrawerOpen(false)}
        />
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          className={`absolute inset-y-0 left-0 w-[290px] max-w-[84vw] flex flex-col border-r border-[var(--vx-border)] bg-[var(--vx-surface)] shadow-2xl transition-transform duration-250 ease-out ${
            drawerOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="flex items-center justify-between gap-3 px-4 py-4 border-b border-[var(--vx-border)]">
            <div className="flex items-center gap-2.5">
              <div
                className="flex h-9 w-9 items-center justify-center rounded-[12px] text-white"
                style={{ backgroundImage: 'var(--vx-brand-gradient)' }}
              >
                <BookOpenCheck className="h-4 w-4" strokeWidth={2.2} />
              </div>
              <div>
                <p className="text-sm font-bold text-[var(--vx-text-primary)]">VAIXJA</p>
                <p className="text-[11px] text-[var(--vx-text-secondary)]">Offline Study Studio</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close menu"
              className="flex h-8 w-8 items-center justify-center rounded-[10px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] text-[var(--vx-text-secondary)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
            {DRAWER_GROUPS.map((group) => (
              <div key={group.title}>
                <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-[var(--vx-text-disabled)]">
                  {group.title}
                </p>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const active = route === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => handleNavigate(item.key)}
                        className={`w-full flex items-center gap-3 rounded-[13px] px-3 py-2.5 text-sm font-medium cursor-pointer ${
                          active
                            ? 'text-[var(--vx-primary-soft)]'
                            : 'text-[var(--vx-text-secondary)] hover:bg-[var(--vx-surface-elevated)] hover:text-[var(--vx-text-primary)]'
                        }`}
                        style={
                          active
                            ? {
                                backgroundColor:
                                  'color-mix(in srgb, var(--vx-primary) 18%, transparent)',
                                border:
                                  '1px solid color-mix(in srgb, var(--vx-primary) 40%, transparent)',
                              }
                            : { border: '1px solid transparent' }
                        }
                      >
                        {item.icon}
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>

          <div className="border-t border-[var(--vx-border)] p-3">
            <PWAInstallButton variant="sidebar" />
          </div>
        </aside>
      </div>

      {/* Main Content */}
      <main
        className={`flex-1 lg:pl-64 min-w-0 ${
          audio.currentTrack ? 'pb-36 lg:pb-10' : 'pb-24 lg:pb-10'
        }`}
      >
        <div
          key={route}
          className="vx-animate-page mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 pt-5 sm:pt-7"
        >
          {children}
        </div>
      </main>

      {/* Mobile Docked Mini Audio Player */}
      {audio.currentTrack ? (
        <div className="lg:hidden fixed left-3 right-3 bottom-[72px] z-30 rounded-[16px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)]/95 backdrop-blur-md px-3 py-2 shadow-xl">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleNavigate('music')}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] text-white cursor-pointer"
              style={{ backgroundImage: 'var(--vx-brand-gradient)' }}
            >
              <Music2 className={`h-4 w-4 ${audio.isPlaying ? 'vx-animate-spin-slow' : ''}`} />
            </button>
            <div
              className="min-w-0 flex-1 cursor-pointer"
              onClick={() => handleNavigate('music')}
            >
              <p className="truncate text-xs font-semibold text-[var(--vx-text-primary)]">
                {audio.currentTrack.title}
              </p>
              <p className="truncate text-[10px] text-[var(--vx-text-secondary)]">
                {audio.currentTrack.artist || 'Local Audio'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void audio.togglePlayPause()}
              aria-label={audio.isPlaying ? 'Pause' : 'Play'}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--vx-surface-highlight)] text-[var(--vx-text-primary)] cursor-pointer"
            >
              {audio.isPlaying ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5 ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void audio.next()}
              aria-label="Next track"
              className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--vx-text-secondary)] cursor-pointer"
            >
              <SkipForward className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Clean Equal-Spacing 5-Tab Mobile Bottom Navigation (Home, Roadmap, Timer, Library, Tutor) */}
      <nav
        aria-label="Primary navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--vx-border)] bg-[var(--vx-surface)]/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-5 h-16 px-1">
          {PRIMARY_TABS.map((tab) => {
            const active = isTabActive(tab.key);
            const isLibrary = tab.key === 'library';
            return (
              <button
                key={tab.key}
                type="button"
                title={isLibrary ? 'Hold for Quick Capture' : tab.label}
                onPointerDown={isLibrary ? handleLibraryPointerDown : undefined}
                onPointerUp={isLibrary ? clearLongPress : undefined}
                onPointerLeave={isLibrary ? clearLongPress : undefined}
                onPointerCancel={isLibrary ? clearLongPress : undefined}
                onContextMenu={
                  isLibrary
                    ? (e) => {
                        e.preventDefault();
                        clearLongPress();
                        triggerHaptic('medium');
                        onOpenQuickCapture();
                      }
                    : undefined
                }
                onClick={() => {
                  if (isLibrary && longPressFired.current) {
                    longPressFired.current = false;
                    return;
                  }
                  handleNavigate(tab.key);
                }}
                className="flex flex-col items-center justify-center gap-1 cursor-pointer vx-btn-press select-none"
                style={{
                  color: active ? 'var(--vx-primary-soft)' : 'var(--vx-text-disabled)',
                }}
              >
                <div
                  className="flex h-7 w-12 items-center justify-center rounded-full transition-all duration-200"
                  style={
                    active
                      ? {
                          backgroundColor: 'color-mix(in srgb, var(--vx-primary) 20%, transparent)',
                        }
                      : undefined
                  }
                >
                  {tab.icon}
                </div>
                <span className="text-[10px] font-semibold leading-none">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <OfflineIndicator />
    </div>
  );
}

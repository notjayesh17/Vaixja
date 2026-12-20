import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Calendar,
  CalendarCheck2,
  CheckCircle2,
  Circle,
  Compass,
  FilePlus2,
  FileText,
  Flame,
  Layers,
  Map as MapIcon,
  Moon,
  Play,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Sun,
  Target,
  Timer,
  X,
  Zap,
} from 'lucide-react';
import type { RouteKey } from '../../domain/models';
import {
  addDays,
  daysBetween,
  formatCountdown,
  formatFullDate,
  formatMinutesCompact,
  formatShortDate,
  isoToLocalDateKey,
  startOfWeek,
  toLocalDateKey,
} from '../../core/dates';
import {
  listActiveRoadmapTasks,
  toggleRoadmapTaskCompleted,
} from '../../data/repositories/roadmapRepo';
import { getTodayStudyMinutes, listStudySessions } from '../../data/repositories/sessionsRepo';
import { listUpcomingExams } from '../../data/repositories/examsRepo';
import {
  completeRevision,
  listDueRevisions,
  listRevisions,
} from '../../data/repositories/revisionsRepo';
import {
  getOverallSyllabusProgress,
  listChapters,
  listSubjects,
  listSubjectsWithStats,
  listTopics,
} from '../../data/repositories/subjectsRepo';
import { getSettings, updateSettings } from '../../data/repositories/settingsRepo';
import {
  getAvailableStreakFreezes,
  getGoals,
  getUsedFreezeDateKeys,
  useStreakFreezeForDate,
} from '../../data/repositories/goalsRepo';
import { countDueFlashcardsToday } from '../../data/repositories/flashcardsRepo';
import { evaluateAndUnlockAchievements } from '../../data/repositories/achievementsRepo';
import { listTests } from '../../data/repositories/testsRepo';
import { listMistakes } from '../../data/repositories/mistakesRepo';
import {
  getActiveExamProfile,
  listExamProfiles,
} from '../../data/repositories/examProfilesRepo';
import {
  getRitualForDate,
  getWeeklyPledge,
} from '../../data/repositories/progressRepo';
import {
  drawNextMotivationLine,
  getTodayMotivationLine,
} from '../../data/repositories/motivationRepo';
import { formatMotivationDisplay, type MotivationLine } from '../../domain/motivationLogic';
import {
  computeNextAction,
  computeReadinessScore,
  computeWeakAreas,
} from '../../domain/examEngines';
import { calculateDailyMinutesSeries } from '../../domain/calculations';
import { calculateProtectedStreaks } from '../../domain/streakProtection';
import { EmptyState } from '../../shared/components/EmptyState';
import { ReadinessGauge } from '../../shared/components/ExamWidgets';
import { RitualModal } from '../../shared/components/RitualModal';
import {
  AppCard,
  GradientCard,
  PriorityBadge,
  ProgressBar,
  ProgressRing,
  SectionHeader,
  StatTile,
  TonalButton,
} from '../../shared/components/ui';
import { SubjectIcon } from '../../shared/components/SubjectIcon';
import { getStaggerDelayMs, triggerHaptic } from '../../core/theme/motion';

export function DashboardView({
  onNavigate,
  onOpenSearch,
  onOpenQuickCapture,
  onOpenQuickImport,
  onOpenAddTask,
  onOpenAddNote,
  onOpenAddExam,
  onToast,
  refreshKey,
}: {
  onNavigate: (route: RouteKey) => void;
  onOpenSearch: () => void;
  onOpenQuickCapture: () => void;
  onOpenQuickImport: () => void;
  onOpenAddTask: () => void;
  onOpenAddNote: () => void;
  onOpenAddExam?: () => void;
  onToast: (msg: string, tone?: 'default' | 'success' | 'error') => void;
  refreshKey: number;
}) {
  const todayKey = toLocalDateKey();
  const [ritualModal, setRitualModal] = useState<'morning' | 'evening' | null>(null);
  const [customDailyLine, setCustomDailyLine] = useState<MotivationLine | null>(null);

  const data = useMemo(() => {
    void refreshKey;
    const settings = getSettings();
    const goals = getGoals();
    const subjects = listSubjects();
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));
    const chapters = listChapters();
    const chapterMap = new Map(chapters.map((c) => [c.id, c]));
    const topics = listTopics();
    const subjectStats = listSubjectsWithStats();
    const roadmapTasks = listActiveRoadmapTasks();
    const todayTasks = roadmapTasks.filter(
      (t) =>
        t.is_completed === 0 &&
        (t.due_date === todayKey || (t.due_date != null && t.due_date < todayKey))
    );
    const completedTodayTasks = roadmapTasks.filter(
      (t) => t.is_completed === 1 && t.completed_at && isoToLocalDateKey(t.completed_at) === todayKey
    ).length;

    const weekStart = startOfWeek(todayKey, settings.week_start_day ?? 1);
    const completedWeekTasks = roadmapTasks.filter(
      (t) =>
        t.is_completed === 1 &&
        t.completed_at &&
        isoToLocalDateKey(t.completed_at) >= weekStart &&
        isoToLocalDateKey(t.completed_at) <= todayKey
    ).length;

    const sessions = listStudySessions();
    const todayMinutes = getTodayStudyMinutes(todayKey);
    const weekMinutes = Math.round(
      sessions
        .filter((s) => {
          const dk = isoToLocalDateKey(s.started_at);
          return dk >= weekStart && dk <= todayKey;
        })
        .reduce((acc, s) => acc + s.duration_seconds, 0) / 60
    );

    const usedFreezes = getUsedFreezeDateKeys();
    const availableFreezes = getAvailableStreakFreezes();
    const streaks = calculateProtectedStreaks(
      sessions.map((s) => s.started_at),
      usedFreezes,
      todayKey
    );

    const upcomingExams = listUpcomingExams(todayKey).slice(0, 4);
    const allRevisions = listRevisions();
    const dueRevisions = listDueRevisions(todayKey);
    const dueFlashcards = countDueFlashcardsToday(todayKey);
    const overallProgress = getOverallSyllabusProgress();
    const tests = listTests();
    const mistakes = listMistakes();
    const examProfiles = listExamProfiles();
    const activeExam = getActiveExamProfile();
    const weeklySeries = calculateDailyMinutesSeries(sessions, todayKey, 7).map((item) => ({
      ...item,
      label: formatShortDate(item.date),
    }));

    const weakAreas = computeWeakAreas({
      subjects,
      chapters,
      mistakes,
      revisions: allRevisions,
      todayKey,
    });
    const nextAction = computeNextAction({
      todayKey,
      revisions: allRevisions,
      roadmapTasks,
      chapters,
      subjects,
      weakTopics: weakAreas,
    });
    const readiness = computeReadinessScore({
      chapters,
      topics,
      revisions: allRevisions,
      tests,
      sessions,
      todayKey,
    });
    const morningDone = getRitualForDate(todayKey, 'morning') != null;
    const eveningDone = getRitualForDate(todayKey, 'evening') != null;
    const weeklyPledge = getWeeklyPledge(weekStart);
    const dailyLine = getTodayMotivationLine(0, todayKey);

    return {
      settings,
      goals,
      subjectMap,
      chapterMap,
      subjectStats,
      todayTasks,
      completedTodayTasks,
      completedWeekTasks,
      todayMinutes,
      weekMinutes,
      streaks,
      availableFreezes,
      upcomingExams,
      dueRevisions,
      dueFlashcards,
      overallProgress,
      weeklySeries,
      examProfiles,
      activeExam,
      nextAction,
      readiness,
      morningDone,
      eveningDone,
      weeklyPledge,
      dailyLine,
    };
  }, [refreshKey, todayKey]);

  const dailyMinPct =
    data.goals.daily_minutes > 0
      ? Math.min(100, Math.round((data.todayMinutes / data.goals.daily_minutes) * 100))
      : 0;
  const dailyTaskPct =
    data.goals.daily_tasks > 0
      ? Math.min(100, Math.round((data.completedTodayTasks / data.goals.daily_tasks) * 100))
      : 0;
  const weeklyMinPct =
    data.goals.weekly_minutes > 0
      ? Math.min(100, Math.round((data.weekMinutes / data.goals.weekly_minutes) * 100))
      : 0;
  const weeklyTaskPct =
    data.goals.weekly_tasks > 0
      ? Math.min(100, Math.round((data.completedWeekTasks / data.goals.weekly_tasks) * 100))
      : 0;

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const handleCompleteTask = (taskId: number) => {
    try {
      toggleRoadmapTaskCompleted(taskId, true);
      const unlocked = evaluateAndUnlockAchievements();
      if (unlocked.length > 0) {
        onToast(`Achievement unlocked: ${unlocked.map((u) => u.title).join(', ')}`, 'success');
      } else {
        onToast('Task completed.', 'success');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Complete prerequisite first.', 'error');
    }
  };

  const handleCompleteRevision = (revId: number) => {
    completeRevision(revId);
    const unlocked = evaluateAndUnlockAchievements();
    if (unlocked.length > 0) {
      onToast(`Achievement unlocked: ${unlocked.map((u) => u.title).join(', ')}`, 'success');
    } else {
      onToast('Revision marked complete.', 'success');
    }
  };

  const handleUseFreeze = () => {
    try {
      useStreakFreezeForDate(addDays(todayKey, -1));
      triggerHaptic('success');
      onToast('Streak freeze applied to protect yesterday.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'No freeze available.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Greeting + Search Bar + Streak */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--vx-text-primary)]">
            {greeting}
          </h1>
          <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
            {formatFullDate(todayKey)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenSearch}
            className="vx-btn-press inline-flex items-center gap-2 rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface)] px-3.5 py-2 text-xs text-[var(--vx-text-secondary)] hover:border-[var(--vx-primary)] hover:text-[var(--vx-text-primary)] cursor-pointer"
          >
            <Search className="h-3.5 w-3.5" />
            Search library & tasks
          </button>

          <div
            className="inline-flex items-center gap-2 rounded-full border border-[var(--vx-border)] bg-[var(--vx-surface)] px-3.5 py-2"
            style={{
              boxShadow:
                data.streaks.currentStreak > 0 ? '0 0 18px rgba(251, 191, 36, 0.16)' : undefined,
            }}
          >
            <Flame
              className={`h-4 w-4 ${data.streaks.currentStreak > 0 ? 'vx-animate-flicker' : ''}`}
              style={{
                color:
                  data.streaks.currentStreak > 0 ? 'var(--vx-warning)' : 'var(--vx-text-disabled)',
              }}
            />
            <span className="font-mono text-sm font-bold tabular-nums text-[var(--vx-text-primary)]">
              {data.streaks.currentStreak}
            </span>
            <span className="text-xs font-medium text-[var(--vx-text-secondary)]">day streak</span>
            {data.availableFreezes.length > 0 ? (
              <span
                className="inline-flex items-center gap-1 border-l border-[var(--vx-border)] pl-2 text-[11px] font-semibold"
                style={{ color: 'var(--vx-info)' }}
                title="Streak freezes earned from achievements"
              >
                <Shield className="h-3 w-3" />
                {data.availableFreezes.length}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {/* Streak Freeze Prompt if Yesterday Missed */}
      {data.streaks.missedYesterdayCanFreeze && data.availableFreezes.length > 0 ? (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border px-4 py-3"
          style={{
            borderColor: 'color-mix(in srgb, var(--vx-info) 45%, transparent)',
            backgroundColor: 'color-mix(in srgb, var(--vx-info) 10%, transparent)',
          }}
        >
          <div className="flex items-center gap-3">
            <Shield className="h-5 w-5 shrink-0" style={{ color: 'var(--vx-info)' }} />
            <div>
              <p className="text-sm font-semibold text-[var(--vx-text-primary)]">
                Protect your streak
              </p>
              <p className="text-xs text-[var(--vx-text-secondary)]">
                You missed yesterday, and you have {data.availableFreezes.length} streak freeze
                {data.availableFreezes.length === 1 ? '' : 's'} available.
              </p>
            </div>
          </div>
          <TonalButton tone="info" onClick={handleUseFreeze} className="px-3.5 py-2 text-xs">
            Use Freeze
          </TonalButton>
        </div>
      ) : null}

      {/* Dismissible Exam Profile Setup Prompt */}
      {data.examProfiles.length === 0 && !data.settings.setup_prompt_dismissed ? (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border px-4 py-3"
          style={{
            borderColor: 'color-mix(in srgb, var(--vx-accent) 40%, transparent)',
            backgroundColor: 'color-mix(in srgb, var(--vx-accent) 8%, transparent)',
          }}
        >
          <div className="min-w-0 flex items-center gap-3">
            <Target className="h-5 w-5 shrink-0" style={{ color: 'var(--vx-accent)' }} />
            <div>
              <p className="text-sm font-semibold text-[var(--vx-text-primary)]">
                Set up your exam profile
              </p>
              <p className="text-xs text-[var(--vx-text-secondary)]">
                Add your exam date, sections, marking scheme, and daily hours to personalize pace & mock analysis.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <TonalButton
              tone="info"
              onClick={() => (onOpenAddExam ? onOpenAddExam() : onNavigate('profile'))}
              className="px-3.5 py-2 text-xs"
            >
              Set up exam
            </TonalButton>
            <button
              type="button"
              aria-label="Dismiss exam setup prompt"
              onClick={() => {
                updateSettings({ setup_prompt_dismissed: 1 });
                onToast('You can add an exam anytime in Profile.', 'default');
              }}
              className="flex h-8 w-8 items-center justify-center rounded-[10px] text-[var(--vx-text-secondary)] hover:bg-[var(--vx-surface-highlight)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Line of the Day Card (respects show_daily_line_card & motivation_language) */}
      {data.settings.show_daily_line_card !== 0
        ? (() => {
            const activeLine = customDailyLine ?? data.dailyLine;
            const formatted = formatMotivationDisplay(
              activeLine,
              data.settings.motivation_language ?? 'both'
            );
            return (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  setCustomDailyLine(drawNextMotivationLine());
                }}
                className="vx-btn-press w-full text-left rounded-[18px] border border-[var(--vx-border)] bg-[var(--vx-surface)] px-4 py-3.5 flex items-start justify-between gap-3 cursor-pointer hover:border-[var(--vx-primary)]/60"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] mt-0.5"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--vx-primary) 16%, transparent)',
                      color: 'var(--vx-primary-soft)',
                    }}
                  >
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-[var(--vx-accent)]">
                      Line of the day
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-[var(--vx-text-primary)] leading-snug">
                      {formatted.primary}
                    </p>
                    {formatted.secondary ? (
                      <p className="mt-0.5 text-xs text-[var(--vx-text-secondary)] leading-relaxed">
                        {formatted.secondary}
                      </p>
                    ) : null}
                  </div>
                </div>
                <span className="shrink-0 text-[10px] font-semibold text-[var(--vx-text-disabled)] pt-1">
                  Tap next
                </span>
              </button>
            );
          })()
        : null}

      {/* Hero Gradient Focus Card */}
      <GradientCard>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            <ProgressRing
              percent={dailyMinPct}
              size={84}
              strokeWidth={8}
              useGradient={false}
              color="#FFFFFF"
              trackColor="rgba(255, 255, 255, 0.24)"
              label={
                <span className="font-mono text-base font-bold tabular-nums text-white">
                  {dailyMinPct}%
                </span>
              }
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-widest text-white/80">
                Daily Study Goal
              </p>
              <h2 className="mt-1 text-xl sm:text-2xl font-bold text-white font-mono tabular-nums">
                {formatMinutesCompact(data.todayMinutes)}
                <span className="text-sm font-sans font-medium text-white/75">
                  {' '}
                  / {formatMinutesCompact(data.goals.daily_minutes)}
                </span>
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-white/85">
                {data.todayTasks.length === 0
                  ? 'Clear queue today. Start a focus block or capture a new note.'
                  : `${data.todayTasks.length} roadmap task${data.todayTasks.length === 1 ? '' : 's'} queued for today.`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('timer')}
            className="vx-btn-press inline-flex items-center justify-center gap-2 rounded-[14px] bg-white px-5 py-3 text-sm font-bold text-[#151833] shadow-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            <Play className="h-4 w-4 fill-current" />
            Start Focus
          </button>
        </div>
      </GradientCard>

      {/* One Next Action + Readiness Score Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <AppCard className="lg:col-span-7 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-[var(--vx-accent)]">
                <Compass className="h-3.5 w-3.5" />
                One Next Action
              </span>
              <span className="font-mono text-xs text-[var(--vx-text-secondary)]">
                ~{data.nextAction.estimatedMinutes} min
              </span>
            </div>
            <h3 className="text-lg font-bold text-[var(--vx-text-primary)] leading-snug">
              {data.nextAction.title}
            </h3>
            <p className="text-xs sm:text-sm text-[var(--vx-text-secondary)] leading-relaxed">
              {data.nextAction.reason}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setRitualModal('morning')}
                className="inline-flex items-center gap-1.5 rounded-[11px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--vx-text-primary)] hover:border-[var(--vx-warning)] cursor-pointer"
              >
                <Sun
                  className="h-3.5 w-3.5"
                  style={{ color: data.morningDone ? 'var(--vx-success)' : 'var(--vx-warning)' }}
                />
                {data.morningDone ? 'Morning done' : 'Morning ritual'}
              </button>
              <button
                type="button"
                onClick={() => setRitualModal('evening')}
                className="inline-flex items-center gap-1.5 rounded-[11px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--vx-text-primary)] hover:border-[var(--vx-accent)] cursor-pointer"
              >
                <Moon
                  className="h-3.5 w-3.5"
                  style={{ color: data.eveningDone ? 'var(--vx-success)' : 'var(--vx-accent)' }}
                />
                {data.eveningDone ? 'Evening done' : 'Evening check-in'}
              </button>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(data.nextAction.route)}
              className="vx-btn-press inline-flex items-center gap-1.5 rounded-[12px] px-4 py-2 text-xs font-bold text-white cursor-pointer"
              style={{ backgroundImage: 'var(--vx-brand-gradient)' }}
            >
              Start now
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </AppCard>

        <AppCard className="lg:col-span-5 flex items-center gap-4">
          <ReadinessGauge score={data.readiness.score} size={104} strokeWidth={9} />
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-[var(--vx-primary-soft)]">
              {data.activeExam ? `${data.activeExam.name} Readiness` : 'Exam Readiness'}
            </p>
            <p className="text-xs text-[var(--vx-text-secondary)] leading-relaxed">
              {data.readiness.summaryNote}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('weak_areas')}
                className="text-xs font-semibold text-[var(--vx-accent)] hover:underline cursor-pointer"
              >
                Weak Areas
              </button>
              <button
                type="button"
                onClick={() => onNavigate('pace_calculator')}
                className="text-xs font-semibold text-[var(--vx-primary-soft)] hover:underline cursor-pointer"
              >
                Pace & Recovery
              </button>
            </div>
          </div>
        </AppCard>
      </div>

      {/* Weekly Pledge Strip (if user saved one) */}
      {data.weeklyPledge?.statement ? (
        <div className="rounded-[16px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-4 py-2.5 flex items-center justify-between gap-3">
          <p className="text-xs text-[var(--vx-text-primary)] truncate">
            <span className="font-semibold text-[var(--vx-accent)] mr-2">Weekly Pledge:</span>
            {data.weeklyPledge.statement}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('level_rewards')}
            className="text-[11px] font-semibold text-[var(--vx-primary-soft)] hover:underline shrink-0 cursor-pointer"
          >
            Edit
          </button>
        </div>
      ) : null}

      {/* Inline Quick Actions (replaces removed FAB) */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <button
          type="button"
          onClick={() => onNavigate('timer')}
          className="vx-btn-press flex items-center justify-center gap-2 rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface)] px-3 py-2.5 text-xs font-semibold text-[var(--vx-text-primary)] hover:border-[var(--vx-primary)] cursor-pointer"
        >
          <Play className="h-3.5 w-3.5" style={{ color: 'var(--vx-accent)' }} />
          Start focus
        </button>
        <button
          type="button"
          onClick={onOpenAddTask}
          className="vx-btn-press flex items-center justify-center gap-2 rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface)] px-3 py-2.5 text-xs font-semibold text-[var(--vx-text-primary)] hover:border-[var(--vx-primary)] cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" style={{ color: 'var(--vx-primary-soft)' }} />
          Add task
        </button>
        <button
          type="button"
          onClick={onOpenAddNote}
          className="vx-btn-press flex items-center justify-center gap-2 rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface)] px-3 py-2.5 text-xs font-semibold text-[var(--vx-text-primary)] hover:border-[var(--vx-primary)] cursor-pointer"
        >
          <FileText className="h-3.5 w-3.5" style={{ color: 'var(--vx-info)' }} />
          Add note
        </button>
        <button
          type="button"
          onClick={onOpenQuickImport}
          className="vx-btn-press flex items-center justify-center gap-2 rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface)] px-3 py-2.5 text-xs font-semibold text-[var(--vx-text-primary)] hover:border-[var(--vx-primary)] cursor-pointer"
        >
          <FilePlus2 className="h-3.5 w-3.5" style={{ color: 'var(--vx-success)' }} />
          Import text
        </button>
        <button
          type="button"
          onClick={onOpenQuickCapture}
          className="vx-btn-press col-span-2 sm:col-span-1 flex items-center justify-center gap-2 rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface)] px-3 py-2.5 text-xs font-semibold text-[var(--vx-text-primary)] hover:border-[var(--vx-primary)] cursor-pointer"
        >
          <Zap className="h-3.5 w-3.5" style={{ color: 'var(--vx-warning)' }} />
          Quick capture
        </button>
      </div>

      {/* KPI Stat Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <StatTile
          icon={<Target className="h-4 w-4" />}
          label="Syllabus"
          numericValue={data.overallProgress}
          suffix="%"
          accentColor="var(--vx-primary)"
          onClick={() => onNavigate('subjects')}
        />
        <StatTile
          icon={<Timer className="h-4 w-4" />}
          label="Studied Today"
          numericValue={data.todayMinutes}
          suffix="m"
          accentColor="var(--vx-accent)"
          onClick={() => onNavigate('timer')}
        />
        <StatTile
          icon={<MapIcon className="h-4 w-4" />}
          label="Tasks Due"
          numericValue={data.todayTasks.length}
          accentColor={data.todayTasks.length > 0 ? 'var(--vx-warning)' : 'var(--vx-success)'}
          onClick={() => onNavigate('roadmap')}
        />
        <StatTile
          icon={<RefreshCw className="h-4 w-4" />}
          label="Revisions Due"
          numericValue={data.dueRevisions.length}
          accentColor={data.dueRevisions.length > 0 ? 'var(--vx-info)' : 'var(--vx-success)'}
          onClick={() => onNavigate('revisions')}
        />
        <StatTile
          icon={<Layers className="h-4 w-4" />}
          label="Cards Due"
          numericValue={data.dueFlashcards}
          accentColor={data.dueFlashcards > 0 ? 'var(--vx-primary-soft)' : 'var(--vx-success)'}
          onClick={() => onNavigate('flashcards')}
        />
      </div>

      {/* Daily & Weekly Goals Rings */}
      <AppCard>
        <SectionHeader
          title="Study Goals"
          subtitle="Daily and weekly targets tracked offline"
          actionLabel="Edit Goals"
          onAction={() => onNavigate('settings')}
          className="mb-4"
        />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            {
              label: 'Daily Minutes',
              pct: dailyMinPct,
              color: 'var(--vx-accent)',
              detail: `${formatMinutesCompact(data.todayMinutes)} / ${formatMinutesCompact(data.goals.daily_minutes)}`,
            },
            {
              label: 'Daily Tasks',
              pct: dailyTaskPct,
              color: 'var(--vx-success)',
              detail: `${data.completedTodayTasks} / ${data.goals.daily_tasks}`,
            },
            {
              label: 'Weekly Minutes',
              pct: weeklyMinPct,
              color: 'var(--vx-primary)',
              detail: `${formatMinutesCompact(data.weekMinutes)} / ${formatMinutesCompact(data.goals.weekly_minutes)}`,
            },
            {
              label: 'Weekly Tasks',
              pct: weeklyTaskPct,
              color: 'var(--vx-warning)',
              detail: `${data.completedWeekTasks} / ${data.goals.weekly_tasks}`,
            },
          ].map((g) => (
            <div
              key={g.label}
              className="flex flex-col items-center gap-2 rounded-[16px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3.5 text-center"
            >
              <ProgressRing
                percent={g.pct}
                size={68}
                strokeWidth={7}
                useGradient={false}
                color={g.color}
                label={
                  <span className="font-mono text-xs font-bold tabular-nums text-[var(--vx-text-primary)]">
                    {g.pct}%
                  </span>
                }
              />
              <div>
                <p className="text-xs font-semibold text-[var(--vx-text-primary)]">{g.label}</p>
                <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--vx-text-secondary)]">
                  {g.detail}
                </p>
              </div>
            </div>
          ))}
        </div>
      </AppCard>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Weekly Chart + Today's Tasks */}
        <div className="lg:col-span-7 space-y-5">
          <AppCard>
            <SectionHeader
              title="Weekly Study Rhythm"
              subtitle="Minutes logged over the past 7 days"
              actionLabel="Weekly Review"
              onAction={() => onNavigate('weekly_review')}
              className="mb-4"
            />
            {data.weeklySeries.every((d) => d.minutes === 0) ? (
              <div className="flex h-40 flex-col items-center justify-center rounded-[16px] border border-dashed border-[var(--vx-border)] px-4 text-center">
                <p className="text-sm font-medium text-[var(--vx-text-primary)]">
                  No study sessions logged this week
                </p>
                <p className="mt-1 text-xs text-[var(--vx-text-secondary)]">
                  Start the focus timer or log a manual session to visualize your rhythm.
                </p>
              </div>
            ) : (
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.weeklySeries}>
                    <XAxis
                      dataKey="label"
                      stroke="var(--vx-text-disabled)"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      stroke="var(--vx-text-disabled)"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      width={32}
                    />
                    <Tooltip
                      cursor={{ fill: 'color-mix(in srgb, var(--vx-primary) 10%, transparent)' }}
                      contentStyle={{
                        backgroundColor: 'var(--vx-surface-elevated)',
                        border: '1px solid var(--vx-border)',
                        borderRadius: 12,
                        color: 'var(--vx-text-primary)',
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="minutes" fill="var(--vx-primary)" radius={[8, 8, 4, 4]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </AppCard>

          <AppCard>
            <SectionHeader
              title="Today's Roadmap Tasks"
              actionLabel="Roadmap"
              onAction={() => onNavigate('roadmap')}
              className="mb-4"
            />
            {data.todayTasks.length === 0 ? (
              <EmptyState
                bare
                icon={<CheckCircle2 className="h-6 w-6" />}
                title="No tasks due today"
                description="Create a roadmap or schedule tasks to keep your momentum moving."
                actionLabel="Open Roadmap"
                onAction={() => onNavigate('roadmap')}
              />
            ) : (
              <div className="space-y-2.5">
                {data.todayTasks.slice(0, 5).map((task, idx) => {
                  const subj = task.subject_id ? data.subjectMap.get(task.subject_id) : null;
                  const overdue = task.due_date != null && task.due_date < todayKey;
                  return (
                    <div
                      key={task.id}
                      style={{ animationDelay: `${getStaggerDelayMs(idx)}ms` }}
                      className="vx-animate-stagger flex items-center gap-3 rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-3.5 py-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => handleCompleteTask(task.id)}
                        aria-label={`Complete ${task.title}`}
                        className="shrink-0 text-[var(--vx-text-disabled)] hover:text-[var(--vx-success)] cursor-pointer transition-colors"
                      >
                        <Circle className="h-5 w-5" />
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-[var(--vx-text-primary)]">
                          {task.title}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--vx-text-secondary)]">
                          {subj ? (
                            <span style={{ color: subj.color }} className="font-semibold">
                              {subj.name}
                            </span>
                          ) : null}
                          {overdue ? (
                            <span className="font-semibold text-[var(--vx-danger)]">Overdue</span>
                          ) : null}
                          <PriorityBadge priority={task.priority} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </AppCard>
        </div>

        {/* Right: Weekly Review Shortcut + Upcoming Exams + Revisions Due + Subject Progress */}
        <div className="lg:col-span-5 space-y-5">
          <button
            type="button"
            onClick={() => onNavigate('weekly_review')}
            className="vx-btn-press w-full text-left rounded-[20px] border border-[var(--vx-border)] bg-[var(--vx-surface)] p-4 flex items-center justify-between gap-3 cursor-pointer hover:border-[var(--vx-primary)]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px]"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--vx-primary) 16%, transparent)',
                  color: 'var(--vx-primary-soft)',
                }}
              >
                <CalendarCheck2 className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--vx-text-primary)]">
                  Weekly Review
                </p>
                <p className="text-xs text-[var(--vx-text-secondary)] truncate">
                  Reflect on this week and review progress delta
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold shrink-0" style={{ color: 'var(--vx-primary-soft)' }}>
              Open
            </span>
          </button>

          <AppCard>
            <SectionHeader
              title="Upcoming Exams"
              actionLabel="Calendar"
              onAction={() => onNavigate('calendar')}
              className="mb-4"
            />
            {data.upcomingExams.length === 0 ? (
              <EmptyState
                bare
                icon={<Calendar className="h-6 w-6" />}
                title="No upcoming exams"
                description="Add exam dates to unlock live countdowns and link roadmaps."
                actionLabel="Add Exam"
                onAction={() => onNavigate('calendar')}
              />
            ) : (
              <div className="space-y-2.5">
                {data.upcomingExams.map((exam) => {
                  const daysLeft = daysBetween(todayKey, exam.exam_date);
                  const isSoon = daysLeft <= 1;
                  const subj = exam.subject_id ? data.subjectMap.get(exam.subject_id) : null;
                  return (
                    <div
                      key={exam.id}
                      className="flex items-center justify-between gap-3 rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--vx-text-primary)]">
                          {exam.title}
                        </p>
                        <p className="text-xs text-[var(--vx-text-secondary)]">
                          {subj ? `${subj.name} · ` : ''}
                          {formatShortDate(exam.exam_date)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-mono font-bold ${
                          isSoon ? 'vx-animate-today-pulse' : ''
                        }`}
                        style={{
                          backgroundColor: `color-mix(in srgb, ${
                            isSoon ? 'var(--vx-danger)' : 'var(--vx-accent)'
                          } 18%, transparent)`,
                          color: isSoon ? 'var(--vx-danger)' : 'var(--vx-accent)',
                        }}
                      >
                        {formatCountdown(exam.exam_date, todayKey)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </AppCard>

          <AppCard>
            <SectionHeader
              title="Revisions Due"
              actionLabel="Review"
              onAction={() => onNavigate('revisions')}
              className="mb-4"
            />
            {data.dueRevisions.length === 0 ? (
              <EmptyState
                bare
                icon={<RefreshCw className="h-6 w-6" />}
                title="All caught up"
                description="No spaced repetition reviews due right now."
              />
            ) : (
              <div className="space-y-2.5">
                {data.dueRevisions.slice(0, 4).map((rev) => {
                  const ch = data.chapterMap.get(rev.chapter_id);
                  const subj = data.subjectMap.get(rev.subject_id);
                  return (
                    <div
                      key={rev.id}
                      className="flex items-center justify-between gap-3 rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[var(--vx-text-primary)]">
                          {ch?.name || 'Chapter'}
                        </p>
                        <p className="text-xs text-[var(--vx-text-secondary)]">
                          {subj?.name || ''} · Day {rev.interval_day}
                        </p>
                      </div>
                      <TonalButton
                        tone="success"
                        className="px-3 py-1 text-xs"
                        onClick={() => handleCompleteRevision(rev.id)}
                      >
                        Done
                      </TonalButton>
                    </div>
                  );
                })}
              </div>
            )}
          </AppCard>

          {data.subjectStats.length > 0 ? (
            <AppCard>
              <SectionHeader
                title="Subject Progress"
                actionLabel="Library"
                onAction={() => onNavigate('subjects')}
                className="mb-4"
              />
              <div className="space-y-3">
                {data.subjectStats.slice(0, 4).map((s) => (
                  <div key={s.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 font-semibold text-[var(--vx-text-primary)] truncate">
                        <SubjectIcon iconKey={s.icon} color={s.color} className="h-3.5 w-3.5" />
                        {s.name}
                      </span>
                      <span className="font-mono font-bold tabular-nums text-[var(--vx-text-secondary)]">
                        {s.progressPercent}%
                      </span>
                    </div>
                    <ProgressBar
                      percent={s.progressPercent}
                      color={s.color}
                      useGradient={false}
                      height={6}
                    />
                  </div>
                ))}
              </div>
            </AppCard>
          ) : null}
        </div>
      </div>

      {ritualModal ? (
        <RitualModal
          open
          kind={ritualModal}
          onClose={() => setRitualModal(null)}
          onSaved={(msg) => onToast(msg, 'success')}
        />
      ) : null}
    </div>
  );
}

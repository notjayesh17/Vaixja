import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, CheckCircle2, Flame, Lock, Target, Timer } from 'lucide-react';
import { listStudySessions } from '../../data/repositories/sessionsRepo';
import { listSubjects } from '../../data/repositories/subjectsRepo';
import { listTasks } from '../../data/repositories/tasksRepo';
import { listRoadmapTasks } from '../../data/repositories/roadmapRepo';
import { listTests } from '../../data/repositories/testsRepo';
import {
  evaluateAndUnlockAchievements,
  getActivitySnapshot,
  listAchievements,
} from '../../data/repositories/achievementsRepo';
import { getAchievementMetric } from '../../domain/achievementsLogic';
import {
  calculateBestStudyHours,
  calculateDailyMinutesSeries,
  calculateScoreSummary,
  calculateStreaks,
  calculateTestPercentage,
} from '../../domain/calculations';
import {
  addDays,
  formatMinutesCompact,
  formatShortDate,
  isoToLocalDateKey,
  toLocalDateKey,
} from '../../core/dates';
import {
  AppCard,
  AppChip,
  ProgressBar,
  StatTile,
} from '../../shared/components/ui';
import { getStaggerDelayMs } from '../../core/theme/motion';

export function AnalyticsView({
  refreshKey,
  initialTab = 'analytics',
}: {
  refreshKey: number;
  initialTab?: 'analytics' | 'achievements';
}) {
  const [rangeDays, setRangeDays] = useState<7 | 30 | 90 | 365>(30);
  const [tab, setTab] = useState<'analytics' | 'achievements'>(initialTab);
  const todayKey = toLocalDateKey();

  const data = useMemo(() => {
    void refreshKey;
    evaluateAndUnlockAchievements();
    const snapshot = getActivitySnapshot();
    const subjects = listSubjects();
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));
    const allSessions = listStudySessions();
    const cutoff = addDays(todayKey, -(rangeDays - 1));
    const sessions = allSessions.filter((s) => isoToLocalDateKey(s.started_at) >= cutoff);

    const totalMinutes = Math.round(
      sessions.reduce((acc, s) => acc + s.duration_seconds, 0) / 60
    );
    const streaks = calculateStreaks(
      allSessions.map((s) => s.started_at),
      todayKey
    );

    const subjectMinutesMap = new Map<string, { name: string; color: string; minutes: number }>();
    for (const s of sessions) {
      const subj = s.subject_id != null ? subjectMap.get(s.subject_id) : null;
      const key = subj ? String(subj.id) : 'general';
      const current = subjectMinutesMap.get(key) || {
        name: subj ? subj.name : 'General',
        color: subj ? subj.color : '#7C5CFF',
        minutes: 0,
      };
      current.minutes += s.duration_seconds / 60;
      subjectMinutesMap.set(key, current);
    }
    const perSubject = Array.from(subjectMinutesMap.values())
      .map((x) => ({ ...x, minutes: Math.round(x.minutes) }))
      .sort((a, b) => b.minutes - a.minutes);

    const trendDays = Math.min(rangeDays, 30);
    const trend = calculateDailyMinutesSeries(sessions, todayKey, trendDays).map((d) => ({
      ...d,
      label: formatShortDate(d.date),
    }));

    const heatmapSeries = calculateDailyMinutesSeries(allSessions, todayKey, 84);
    const maxHeat = Math.max(60, ...heatmapSeries.map((h) => h.minutes));

    const bestHours = calculateBestStudyHours(sessions);
    const legacyTasks = listTasks();
    const roadmapTasks = listRoadmapTasks();
    const totalTasks = legacyTasks.length + roadmapTasks.length;
    const completedTasks =
      legacyTasks.filter((t) => t.is_completed === 1).length +
      roadmapTasks.filter((t) => t.is_completed === 1).length;
    const taskRate = {
      total: totalTasks,
      completed: completedTasks,
      ratePercent: totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
    };

    const tests = listTests().filter((t) => t.test_date >= cutoff);
    const scoreSummary = calculateScoreSummary(tests);
    const scoreTrend = [...tests]
      .sort((a, b) => a.test_date.localeCompare(b.test_date))
      .map((t) => ({
        label: formatShortDate(t.test_date),
        percent: calculateTestPercentage(t.marks_obtained, t.total_marks),
      }));

    const achievements = listAchievements();
    const unlockedCount = achievements.filter((a) => a.unlocked_at != null).length;

    return {
      snapshot,
      totalMinutes,
      sessionCount: sessions.length,
      streaks,
      perSubject,
      trend,
      heatmapSeries,
      maxHeat,
      bestHours,
      taskRate,
      scoreSummary,
      scoreTrend,
      achievements,
      unlockedCount,
    };
  }, [rangeDays, refreshKey, todayKey]);

  const getHeatLevel = (minutes: number): string => {
    if (minutes <= 0) return 'var(--vx-surface-elevated)';
    const ratio = minutes / data.maxHeat;
    if (ratio < 0.25) return 'color-mix(in srgb, var(--vx-primary) 26%, var(--vx-surface))';
    if (ratio < 0.5) return 'color-mix(in srgb, var(--vx-primary) 50%, var(--vx-surface))';
    if (ratio < 0.78) return 'color-mix(in srgb, var(--vx-primary) 78%, var(--vx-surface))';
    return 'var(--vx-accent)';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--vx-text-primary)]">
            {tab === 'analytics' ? 'Analytics' : 'Achievements'}
          </h1>
          <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
            Computed locally from your study sessions, roadmap tasks, and test scores.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <AppChip active={tab === 'analytics'} onClick={() => setTab('analytics')}>
            Analytics
          </AppChip>
          <AppChip
            active={tab === 'achievements'}
            color="var(--vx-accent)"
            onClick={() => setTab('achievements')}
          >
            Badges ({data.unlockedCount}/{data.achievements.length})
          </AppChip>
        </div>
      </div>

      {tab === 'analytics' ? (
        <div className="space-y-6">
          {/* Date range filter */}
          <div className="flex flex-wrap items-center gap-2">
            {([7, 30, 90, 365] as const).map((days) => (
              <AppChip
                key={days}
                active={rangeDays === days}
                onClick={() => setRangeDays(days)}
              >
                {days === 365 ? '1 Year' : `${days} Days`}
              </AppChip>
            ))}
          </div>

          {/* KPI Summary */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <StatTile
              icon={<Timer className="h-4 w-4" />}
              label="Time Studied"
              value={formatMinutesCompact(data.totalMinutes)}
              trend={`${data.sessionCount} sessions`}
              accentColor="var(--vx-primary)"
            />
            <StatTile
              icon={<Flame className="h-4 w-4" />}
              label="Longest Streak"
              numericValue={data.streaks.longestStreak}
              suffix="d"
              trend={`Now ${data.streaks.currentStreak}d`}
              accentColor="var(--vx-warning)"
            />
            <StatTile
              icon={<CheckCircle2 className="h-4 w-4" />}
              label="Task Completion"
              numericValue={data.taskRate.ratePercent}
              suffix="%"
              trend={`${data.taskRate.completed}/${data.taskRate.total}`}
              accentColor="var(--vx-success)"
            />
            <StatTile
              icon={<Target className="h-4 w-4" />}
              label="Average Score"
              value={data.scoreSummary.count > 0 ? `${data.scoreSummary.averagePercent}%` : '—'}
              trend={`${data.scoreSummary.count} tests`}
              accentColor="var(--vx-accent)"
            />
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Daily Trend */}
            <AppCard>
              <h2 className="text-base font-semibold text-[var(--vx-text-primary)] mb-4">
                Daily Study Trend
              </h2>
              {data.trend.every((d) => d.minutes === 0) ? (
                <p className="py-12 text-center text-sm text-[var(--vx-text-secondary)]">
                  No study time recorded in this period.
                </p>
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.trend} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                      <defs>
                        <linearGradient id="vxAnalyticsBar" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--vx-accent)" />
                          <stop offset="100%" stopColor="var(--vx-primary)" />
                        </linearGradient>
                      </defs>
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: 'var(--vx-text-secondary)' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: 'var(--vx-text-secondary)' }}
                        axisLine={false}
                        tickLine={false}
                        unit="m"
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--vx-surface-elevated)',
                          borderColor: 'var(--vx-border)',
                          borderRadius: '14px',
                          color: 'var(--vx-text-primary)',
                          fontSize: '12px',
                        }}
                        formatter={(v: unknown) => [`${v} min`, 'Studied']}
                      />
                      <Bar dataKey="minutes" fill="url(#vxAnalyticsBar)" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </AppCard>

            {/* Time per Subject Donut */}
            <AppCard>
              <h2 className="text-base font-semibold text-[var(--vx-text-primary)] mb-4">
                Time per Subject
              </h2>
              {data.perSubject.length === 0 ? (
                <p className="py-12 text-center text-sm text-[var(--vx-text-secondary)]">
                  No subject sessions in this period.
                </p>
              ) : (
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <div className="h-52 w-52 shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={data.perSubject}
                          dataKey="minutes"
                          nameKey="name"
                          innerRadius={56}
                          outerRadius={84}
                          paddingAngle={3}
                          stroke="none"
                        >
                          {data.perSubject.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            backgroundColor: 'var(--vx-surface-elevated)',
                            borderColor: 'var(--vx-border)',
                            borderRadius: '14px',
                            color: 'var(--vx-text-primary)',
                            fontSize: '12px',
                          }}
                          formatter={(v: unknown) => [`${v} min`, 'Time']}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex-1 w-full space-y-2.5 min-w-0">
                    {data.perSubject.slice(0, 6).map((item) => {
                      const pct =
                        data.totalMinutes > 0
                          ? Math.round((item.minutes / data.totalMinutes) * 100)
                          : 0;
                      return (
                        <div key={item.name} className="space-y-1">
                          <div className="flex items-center justify-between text-xs gap-2">
                            <span className="inline-flex items-center gap-2 text-[var(--vx-text-primary)] truncate">
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: item.color }}
                              />
                              <span className="truncate">{item.name}</span>
                            </span>
                            <span className="font-mono font-bold tabular-nums text-[var(--vx-text-secondary)] shrink-0">
                              {formatMinutesCompact(item.minutes)} · {pct}%
                            </span>
                          </div>
                          <ProgressBar
                            percent={pct}
                            color={item.color}
                            useGradient={false}
                            height={5}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </AppCard>

            {/* Best Study Hours */}
            <AppCard>
              <h2 className="text-base font-semibold text-[var(--vx-text-primary)] mb-4">
                Peak Focus Hours
              </h2>
              {data.bestHours.every((h) => h.minutes === 0) ? (
                <p className="py-12 text-center text-sm text-[var(--vx-text-secondary)]">
                  Log sessions to discover your peak focus hours.
                </p>
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.bestHours}
                      margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                    >
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 10, fill: 'var(--vx-text-secondary)' }}
                        interval={3}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: 'var(--vx-text-secondary)' }}
                        axisLine={false}
                        tickLine={false}
                        unit="m"
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--vx-surface-elevated)',
                          borderColor: 'var(--vx-border)',
                          borderRadius: '14px',
                          color: 'var(--vx-text-primary)',
                          fontSize: '12px',
                        }}
                        formatter={(v: unknown) => [`${v} min`, 'Logged']}
                      />
                      <Bar dataKey="minutes" fill="var(--vx-success)" radius={[5, 5, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </AppCard>

            {/* Score Trend */}
            <AppCard>
              <h2 className="text-base font-semibold text-[var(--vx-text-primary)] mb-4">
                Score Trend
              </h2>
              {data.scoreTrend.length === 0 ? (
                <p className="py-12 text-center text-sm text-[var(--vx-text-secondary)]">
                  No test scores in this range.
                </p>
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={data.scoreTrend}
                      margin={{ top: 8, right: 16, left: -16, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--vx-border)" />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: 'var(--vx-text-secondary)' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, 100]}
                        unit="%"
                        tick={{ fontSize: 11, fill: 'var(--vx-text-secondary)' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--vx-surface-elevated)',
                          borderColor: 'var(--vx-border)',
                          borderRadius: '14px',
                          color: 'var(--vx-text-primary)',
                          fontSize: '12px',
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="percent"
                        stroke="var(--vx-primary)"
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: 'var(--vx-accent)', strokeWidth: 0 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </AppCard>
          </div>

          {/* 12-week Violet Intensity Heatmap */}
          <AppCard>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2 className="text-base font-semibold text-[var(--vx-text-primary)]">
                Consistency Heatmap (12 Weeks)
              </h2>
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--vx-text-secondary)]">
                <span>Less</span>
                <span className="h-3 w-3 rounded-[4px]" style={{ backgroundColor: 'var(--vx-surface-elevated)' }} />
                <span className="h-3 w-3 rounded-[4px]" style={{ backgroundColor: 'color-mix(in srgb, var(--vx-primary) 26%, var(--vx-surface))' }} />
                <span className="h-3 w-3 rounded-[4px]" style={{ backgroundColor: 'color-mix(in srgb, var(--vx-primary) 50%, var(--vx-surface))' }} />
                <span className="h-3 w-3 rounded-[4px]" style={{ backgroundColor: 'color-mix(in srgb, var(--vx-primary) 78%, var(--vx-surface))' }} />
                <span className="h-3 w-3 rounded-[4px]" style={{ backgroundColor: 'var(--vx-accent)' }} />
                <span>More</span>
              </div>
            </div>
            <div className="grid grid-cols-12 sm:grid-cols-14 md:grid-cols-21 lg:grid-cols-28 gap-1.5">
              {data.heatmapSeries.map((cell) => (
                <div
                  key={cell.date}
                  title={`${cell.date}: ${cell.minutes} min`}
                  className="aspect-square rounded-[5px] border border-[var(--vx-border)]/40 transition-transform hover:scale-110"
                  style={{ backgroundColor: getHeatLevel(cell.minutes) }}
                />
              ))}
            </div>
          </AppCard>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.achievements.map((a, idx) => {
            const unlocked = a.unlocked_at != null;
            const currentVal = Math.min(
              a.threshold,
              getAchievementMetric(a.key, data.snapshot)
            );
            const pct = Math.min(100, Math.round((currentVal / Math.max(1, a.threshold)) * 100));

            return (
              <AppCard
                key={a.key}
                className={`vx-animate-stagger flex flex-col gap-3 ${
                  unlocked ? 'vx-glow border-[var(--vx-primary)]' : 'opacity-80'
                }`}
                style={{ animationDelay: `${getStaggerDelayMs(idx)}ms` }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div
                    className="flex h-11 w-11 items-center justify-center rounded-[14px]"
                    style={
                      unlocked
                        ? {
                            backgroundImage: 'var(--vx-brand-gradient)',
                            color: '#FFFFFF',
                            boxShadow: '0 0 18px var(--vx-glow)',
                          }
                        : {
                            backgroundColor: 'var(--vx-surface-elevated)',
                            color: 'var(--vx-text-disabled)',
                          }
                    }
                  >
                    {unlocked ? <Award className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
                  </div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vx-text-secondary)]">
                    {a.category}
                  </span>
                </div>
                <div>
                  <h3 className="text-base font-semibold text-[var(--vx-text-primary)]">
                    {a.title}
                  </h3>
                  <p className="mt-1 text-xs text-[var(--vx-text-secondary)]">{a.description}</p>
                </div>
                {unlocked ? (
                  <div
                    className="mt-auto pt-2 text-xs font-semibold inline-flex items-center gap-1.5"
                    style={{ color: 'var(--vx-success)' }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Unlocked {formatShortDate(isoToLocalDateKey(a.unlocked_at!))}
                  </div>
                ) : (
                  <div className="mt-auto space-y-1.5 pt-2">
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[var(--vx-text-secondary)]">
                      <span>Progress</span>
                      <span>
                        {Math.floor(currentVal)} / {a.threshold}
                      </span>
                    </div>
                    <ProgressBar percent={pct} shimmer height={6} />
                  </div>
                )}
              </AppCard>
            );
          })}
        </div>
      )}
    </div>
  );
}

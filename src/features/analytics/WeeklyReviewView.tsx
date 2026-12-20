import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck2,
  CheckCircle2,
  Flame,
  Save,
  Timer,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  computeWeeklyReviewStats,
  deleteWeeklyReview,
  getWeeklyReview,
  listWeeklyReviews,
  upsertWeeklyReview,
} from '../../data/repositories/weeklyReviewRepo';
import { getSettings, updateSettings } from '../../data/repositories/settingsRepo';
import { formatMinutesCompact, formatShortDate, startOfWeek, toLocalDateKey } from '../../core/dates';
import { AppCard, PrimaryButton, StatTile, TonalButton } from '../../shared/components/ui';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function WeeklyReviewView({
  onToast,
  refreshKey,
}: {
  onToast: (msg: string, tone?: 'default' | 'success' | 'error') => void;
  refreshKey: number;
}) {
  const settings = useMemo(() => {
    void refreshKey;
    return getSettings();
  }, [refreshKey]);

  const currentWeekStart = startOfWeek(toLocalDateKey(), settings.week_start_day ?? 1);
  const [selectedWeek, setSelectedWeek] = useState(currentWeekStart);

  const stats = useMemo(() => {
    void refreshKey;
    return computeWeeklyReviewStats(selectedWeek);
  }, [selectedWeek, refreshKey]);

  const saved = useMemo(() => {
    void refreshKey;
    return getWeeklyReview(selectedWeek);
  }, [selectedWeek, refreshKey]);

  const history = useMemo(() => {
    void refreshKey;
    return listWeeklyReviews();
  }, [refreshKey]);

  const [wentWell, setWentWell] = useState(saved?.went_well ?? '');
  const [toImprove, setToImprove] = useState(saved?.to_improve ?? '');

  useEffect(() => {
    setWentWell(saved?.went_well ?? '');
    setToImprove(saved?.to_improve ?? '');
  }, [saved, selectedWeek]);

  const handleSave = () => {
    upsertWeeklyReview({
      weekStart: selectedWeek,
      went_well: wentWell,
      to_improve: toImprove,
    });
    onToast('Weekly review saved.', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--vx-text-primary)]">Weekly Review</h1>
          <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
            {formatShortDate(stats.week_start)} to {formatShortDate(stats.week_end)}
          </p>
        </div>

        <label className="flex items-center gap-2 text-xs text-[var(--vx-text-secondary)]">
          <span>Reminder day</span>
          <select
            value={settings.weekly_review_day}
            onChange={(e) => {
              updateSettings({ weekly_review_day: Number(e.target.value) });
              onToast('Review reminder day updated.', 'success');
            }}
            className="vx-input px-2.5 py-1.5 text-xs"
          >
            {DAY_NAMES.map((day, idx) => (
              <option key={day} value={idx}>
                {day}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Auto-generated Summary Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <StatTile
          icon={<Timer className="h-4 w-4" />}
          label="Total Time"
          value={formatMinutesCompact(stats.total_minutes)}
          accentColor="var(--vx-accent)"
        />
        <StatTile
          icon={<CheckCircle2 className="h-4 w-4" />}
          label="Tasks Done"
          value={`${stats.tasks_completed} / ${stats.tasks_planned}`}
          accentColor="var(--vx-success)"
        />
        <StatTile
          icon={<TrendingUp className="h-4 w-4" />}
          label="Roadmap Delta"
          numericValue={stats.roadmap_progress_delta}
          suffix="%"
          accentColor="var(--vx-primary)"
        />
        <StatTile
          icon={<Flame className="h-4 w-4" />}
          label="Streak"
          numericValue={stats.streak_days}
          suffix="d"
          accentColor="var(--vx-warning)"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <AppCard className="p-4">
          <p className="text-xs text-[var(--vx-text-secondary)]">Tests Taken</p>
          <p className="mt-1 font-mono text-xl font-bold text-[var(--vx-text-primary)]">
            {stats.tests_taken}
          </p>
        </AppCard>
        <AppCard className="p-4">
          <p className="text-xs text-[var(--vx-text-secondary)]">Mistakes Mastered</p>
          <p className="mt-1 font-mono text-xl font-bold text-[var(--vx-success)]">
            {stats.mistakes_mastered}
          </p>
        </AppCard>
        <AppCard className="p-4">
          <p className="text-xs text-[var(--vx-text-secondary)]">Best Study Day</p>
          <p className="mt-1 text-base font-bold text-[var(--vx-text-primary)]">
            {stats.best_day
              ? `${formatShortDate(stats.best_day)} (${formatMinutesCompact(stats.best_day_minutes)})`
              : 'No sessions yet'}
          </p>
        </AppCard>
      </div>

      {/* Reflection Editor */}
      <AppCard className="space-y-4">
        <h2 className="text-base font-semibold text-[var(--vx-text-primary)] flex items-center gap-2">
          <CalendarCheck2 className="h-4 w-4 text-[var(--vx-primary-soft)]" />
          Reflection Notes
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--vx-text-secondary)]">
              What went well?
            </label>
            <textarea
              value={wentWell}
              onChange={(e) => setWentWell(e.target.value)}
              rows={4}
              placeholder="Wins, consistency, tough topics cleared..."
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--vx-text-secondary)]">
              What to improve next week?
            </label>
            <textarea
              value={toImprove}
              onChange={(e) => setToImprove(e.target.value)}
              rows={4}
              placeholder="Pacing, distractions, weak chapters..."
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <PrimaryButton onClick={handleSave}>
            <Save className="h-4 w-4" />
            Save Review
          </PrimaryButton>
        </div>
      </AppCard>

      {/* Past Reviews */}
      {history.length > 0 ? (
        <AppCard className="space-y-3">
          <h2 className="text-base font-semibold text-[var(--vx-text-primary)]">Past Reviews</h2>
          <div className="space-y-2">
            {history.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-3.5 py-2.5"
              >
                <button
                  type="button"
                  onClick={() => setSelectedWeek(r.week_start)}
                  className="text-left cursor-pointer min-w-0 flex-1"
                >
                  <p className="text-sm font-semibold text-[var(--vx-text-primary)]">
                    {formatShortDate(r.week_start)} - {formatShortDate(r.week_end)}
                  </p>
                  <p className="text-xs text-[var(--vx-text-secondary)]">
                    {formatMinutesCompact(r.total_minutes)} · {r.tasks_completed} tasks ·{' '}
                    {r.tests_taken} tests
                  </p>
                </button>
                <TonalButton
                  tone="danger"
                  className="py-1 px-2.5 text-xs"
                  onClick={() => {
                    deleteWeeklyReview(r.id);
                    onToast('Review deleted.', 'success');
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </TonalButton>
              </div>
            ))}
          </div>
        </AppCard>
      ) : (
        <div className="flex items-center gap-2 text-xs text-[var(--vx-text-disabled)]">
          <AlertTriangle className="h-3.5 w-3.5" />
          Save this week&rsquo;s reflection to start building your review archive.
        </div>
      )}
    </div>
  );
}

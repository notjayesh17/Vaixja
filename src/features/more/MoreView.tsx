import { useMemo } from 'react';
import {
  Award,
  BarChart3,
  Calendar,
  CalendarCheck2,
  ChevronRight,
  HelpCircle,
  History,
  Music2,
  RefreshCw,
  Search,
  Settings,
  Tag,
} from 'lucide-react';
import type { RouteKey } from '../../domain/models';
import { listExams } from '../../data/repositories/examsRepo';
import { listDueRevisions } from '../../data/repositories/revisionsRepo';
import { listAchievements } from '../../data/repositories/achievementsRepo';
import { listTracks } from '../../data/repositories/musicRepo';
import { listWeeklyReviews } from '../../data/repositories/weeklyReviewRepo';
import { listTags } from '../../data/repositories/tagsRepo';
import { listImportHistory } from '../../data/repositories/importRepo';
import { AppCard } from '../../shared/components/ui';
import { getStaggerDelayMs } from '../../core/theme/motion';

export function MoreView({
  onNavigate,
  onOpenSearch,
}: {
  onNavigate: (route: RouteKey) => void;
  onOpenSearch?: () => void;
}) {
  const stats = useMemo(() => {
    const exams = listExams().length;
    const dueRevisions = listDueRevisions().length;
    const achievements = listAchievements();
    const unlocked = achievements.filter((a) => a.unlocked_at != null).length;
    const tracks = listTracks().length;
    const reviews = listWeeklyReviews().length;
    const tags = listTags().length;
    const imports = listImportHistory().length;
    return { exams, dueRevisions, unlocked, totalAch: achievements.length, tracks, reviews, tags, imports };
  }, []);

  const items = [
    {
      key: 'calendar' as RouteKey,
      title: 'Exams & Calendar',
      subtitle: 'Month, week, and agenda views with exam countdowns.',
      meta: `${stats.exams} exams`,
      color: '#60A5FA',
      icon: <Calendar className="h-5 w-5" />,
    },
    {
      key: 'revisions' as RouteKey,
      title: 'Revision Planner',
      subtitle: 'Spaced repetition intervals with quick hard/revised actions.',
      meta: `${stats.dueRevisions} due now`,
      color: '#FBBF24',
      icon: <RefreshCw className="h-5 w-5" />,
    },
    {
      key: 'analytics' as RouteKey,
      title: 'Analytics',
      subtitle: 'Study heatmap, subject donut chart, and score trends.',
      meta: 'Insights',
      color: '#7C5CFF',
      icon: <BarChart3 className="h-5 w-5" />,
    },
    {
      key: 'weekly_review' as RouteKey,
      title: 'Weekly Review',
      subtitle: 'Auto-summarized study stats, reflection notes, and weekly archive.',
      meta: `${stats.reviews} archived`,
      color: '#2DD4BF',
      icon: <CalendarCheck2 className="h-5 w-5" />,
    },
    {
      key: 'tags' as RouteKey,
      title: 'Tag Manager',
      subtitle: 'Organize notes, tasks, mistakes, and cards with shared color tags.',
      meta: `${stats.tags} tags`,
      color: '#FB923C',
      icon: <Tag className="h-5 w-5" />,
    },
    {
      key: 'import_history' as RouteKey,
      title: 'Import History',
      subtitle: 'Review past text imports and undo created records atomically.',
      meta: `${stats.imports} imports`,
      color: '#A3E635',
      icon: <History className="h-5 w-5" />,
    },
    {
      key: 'achievements' as RouteKey,
      title: 'Achievements',
      subtitle: 'Unlock badges as your consistency and mastery grow.',
      meta: `${stats.unlocked}/${stats.totalAch} unlocked`,
      color: '#34D399',
      icon: <Award className="h-5 w-5" />,
    },
    {
      key: 'music' as RouteKey,
      title: 'Focus Audio',
      subtitle: 'Offline study playlists and background audio playback.',
      meta: `${stats.tracks} tracks`,
      color: '#F472B6',
      icon: <Music2 className="h-5 w-5" />,
    },
    {
      key: 'settings' as RouteKey,
      title: 'Settings',
      subtitle: 'Theme, 8 accent presets, motion, timers, and backups.',
      meta: 'Preferences',
      color: '#22D3EE',
      icon: <Settings className="h-5 w-5" />,
    },
    {
      key: 'guide' as RouteKey,
      title: 'User Guide',
      subtitle: 'Searchable offline reference for every VAIXJA feature.',
      meta: 'Help',
      color: '#A78BFA',
      icon: <HelpCircle className="h-5 w-5" />,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--vx-text-primary)]">
            More
          </h1>
          <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
            Planning tools, analytics, badges, focus audio, and app preferences.
          </p>
        </div>
        {onOpenSearch ? (
          <button
            type="button"
            onClick={onOpenSearch}
            className="vx-btn-press inline-flex items-center gap-2 rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--vx-text-secondary)] hover:border-[var(--vx-primary)] hover:text-[var(--vx-text-primary)] cursor-pointer self-start sm:self-auto"
          >
            <Search className="h-3.5 w-3.5" />
            Global Search
          </button>
        ) : null}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {items.map((item, idx) => (
          <AppCard
            key={item.key}
            interactive
            onClick={() => onNavigate(item.key)}
            style={{ animationDelay: `${getStaggerDelayMs(idx)}ms` }}
            className="vx-animate-stagger flex items-center gap-3.5"
          >
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px]"
              style={{
                backgroundColor: `color-mix(in srgb, ${item.color} 16%, transparent)`,
                color: item.color,
              }}
            >
              {item.icon}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--vx-text-primary)] truncate">
                  {item.title}
                </h2>
                <ChevronRight className="h-4 w-4 shrink-0 text-[var(--vx-text-disabled)]" />
              </div>
              <p className="mt-0.5 text-xs text-[var(--vx-text-secondary)] line-clamp-1">
                {item.subtitle}
              </p>
              <p className="mt-1 text-[11px] font-mono font-semibold" style={{ color: item.color }}>
                {item.meta}
              </p>
            </div>
          </AppCard>
        ))}
      </div>
    </div>
  );
}

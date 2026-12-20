import { useMemo, useState } from 'react';
import { Award, CheckCircle2, Plus, Trash2, User } from 'lucide-react';
import {
  deleteExamProfile,
  getUserProfile,
  listExamProfiles,
  parseExamSections,
  updateUserProfile,
} from '../../data/repositories/examProfilesRepo';
import {
  getCurrentDisciplineAndStreak,
  getUserProgress,
} from '../../data/repositories/progressRepo';
import { computeLevelAndRank } from '../../domain/gamificationEngine';
import { listAchievements } from '../../data/repositories/achievementsRepo';
import { daysBetween, toLocalDateKey } from '../../core/dates';
import type { RouteKey } from '../../domain/models';
import {
  AppCard,
  ColorPickerRow,
  IconButtonSoft,
  PrimaryButton,
  SecondaryButton,
} from '../../shared/components/ui';
import { RankBadge, XPBar } from '../../shared/components/ExamWidgets';

export function ProfileView({
  onNavigate,
  onOpenAddExam,
  onToast,
  refreshKey,
}: {
  onNavigate: (route: RouteKey) => void;
  onOpenAddExam: () => void;
  onToast: (msg: string, tone?: 'default' | 'success' | 'error') => void;
  refreshKey: number;
}) {
  const todayKey = toLocalDateKey();
  const data = useMemo(() => {
    void refreshKey;
    const profile = getUserProfile();
    const exams = listExamProfiles();
    const progress = getUserProgress();
    const levelInfo = computeLevelAndRank(progress.xp);
    const { discipline, streak } = getCurrentDisciplineAndStreak(todayKey);
    const unlockedAch = listAchievements().filter((a) => a.unlocked_at != null).length;
    const totalAch = listAchievements().length;
    return { profile, exams, progress, levelInfo, discipline, streak, unlockedAch, totalAch };
  }, [refreshKey, todayKey]);

  const [name, setName] = useState(data.profile.name);
  const [avatarColor, setAvatarColor] = useState(data.profile.avatar_color);

  const handleSaveProfile = () => {
    updateUserProfile({ name: name.trim(), avatar_color: avatarColor });
    onToast('Profile saved.', 'success');
  };

  const initials = (name || data.profile.name || 'V').trim().slice(0, 1).toUpperCase();

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--vx-text-primary)]">
            Profile & Exam Profiles
          </h1>
          <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
            Manage your study identity, rank, discipline, and target exams.
          </p>
        </div>
        <PrimaryButton onClick={onOpenAddExam}>
          <Plus className="h-4 w-4" />
          Add Exam
        </PrimaryButton>
      </div>

      {/* Hero Profile Card */}
      <AppCard className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[20px] text-2xl font-bold text-white shadow-lg"
            style={{
              backgroundColor: avatarColor,
              boxShadow: `0 0 24px color-mix(in srgb, ${avatarColor} 35%, transparent)`,
            }}
          >
            {initials}
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold text-[var(--vx-text-primary)]">
                {data.profile.name || 'Student'}
              </h2>
              <RankBadge rank={data.levelInfo.rank} level={data.levelInfo.level} />
            </div>
            <XPBar
              level={data.levelInfo.level}
              rank={data.levelInfo.rank}
              xpIntoLevel={data.levelInfo.xpIntoLevel}
              xpForNextLevel={data.levelInfo.xpForNextLevel}
              progressPercent={data.levelInfo.progressPercent}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--vx-text-disabled)]">
              Total XP
            </p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[var(--vx-text-primary)]">
              {data.progress.xp}
            </p>
          </div>
          <div className="rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--vx-text-disabled)]">
              Discipline
            </p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[var(--vx-accent)]">
              {data.discipline.score}/100
            </p>
          </div>
          <div className="rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--vx-text-disabled)]">
              Streak
            </p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[var(--vx-warning)]">
              {data.streak.currentStreak}d
            </p>
          </div>
          <div className="rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--vx-text-disabled)]">
              Achievements
            </p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[var(--vx-success)]">
              {data.unlockedAch}/{data.totalAch}
            </p>
          </div>
        </div>

        <div className="border-t border-[var(--vx-border)] pt-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
                Display Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="vx-input w-full px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--vx-text-secondary)]">
                Avatar Color
              </label>
              <ColorPickerRow value={avatarColor} onChange={setAvatarColor} />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <PrimaryButton onClick={handleSaveProfile}>Save Profile</PrimaryButton>
            <SecondaryButton onClick={() => onNavigate('level_rewards')}>
              <Award className="h-4 w-4" />
              Level & Rewards
            </SecondaryButton>
          </div>
        </div>
      </AppCard>

      {/* Exam Profiles */}
      <AppCard className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[var(--vx-text-primary)]">
            Your Exam Profiles ({data.exams.length})
          </h2>
        </div>
        {data.exams.length === 0 ? (
          <div className="rounded-[14px] border border-dashed border-[var(--vx-border)] p-6 text-center space-y-3">
            <User className="mx-auto h-6 w-6 text-[var(--vx-text-disabled)]" />
            <p className="text-sm text-[var(--vx-text-secondary)]">
              No exam profile yet. Add your exam date, sections, and marking scheme to unlock Readiness Score and Pace Calculator.
            </p>
            <PrimaryButton onClick={onOpenAddExam}>
              <Plus className="h-4 w-4" />
              Set up Exam Profile
            </PrimaryButton>
          </div>
        ) : (
          <div className="space-y-2.5">
            {data.exams.map((ex) => {
              const selected = data.profile.selected_exam_id === ex.id;
              const daysLeft = Math.max(0, daysBetween(todayKey, ex.exam_date));
              const sections = parseExamSections(ex);
              return (
                <div
                  key={ex.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-[var(--vx-text-primary)]">{ex.name}</p>
                      {selected ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--vx-primary)]/20 px-2 py-0.5 text-[10px] font-semibold text-[var(--vx-primary-soft)]">
                          <CheckCircle2 className="h-3 w-3" /> Active
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--vx-text-secondary)] font-mono">
                      {ex.exam_date} ({daysLeft}d left) · +{ex.marking_correct} / -{ex.marking_negative} · {ex.daily_hours}h/day
                    </p>
                    {sections.length > 0 ? (
                      <p className="mt-0.5 text-[11px] text-[var(--vx-text-disabled)]">
                        Sections: {sections.join(', ')}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {!selected ? (
                      <SecondaryButton
                        className="py-1.5 px-3 text-xs"
                        onClick={() => {
                          updateUserProfile({ selected_exam_id: ex.id });
                          onToast(`Switched active exam to ${ex.name}.`, 'success');
                        }}
                      >
                        Set Active
                      </SecondaryButton>
                    ) : null}
                    <IconButtonSoft
                      tone="danger"
                      aria-label={`Delete ${ex.name}`}
                      onClick={() => {
                        deleteExamProfile(ex.id);
                        onToast('Exam profile removed.', 'default');
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </IconButtonSoft>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </AppCard>
    </div>
  );
}

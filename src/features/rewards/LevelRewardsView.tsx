import { useEffect, useMemo, useState } from 'react';
import { Award, CheckCircle2, Lock, Plus, Trash2, Trophy } from 'lucide-react';
import {
  claimRewardVaultItem,
  createRewardVaultItem,
  deleteRewardVaultItem,
  getCurrentDisciplineAndStreak,
  getUnlockedRewardKeys,
  getUserProgress,
  getWeeklyPledge,
  listCurrentQuests,
  listRewardVault,
  listXpEvents,
  saveWeeklyPledge,
  syncQuestsAndGetCurrent,
} from '../../data/repositories/progressRepo';
import {
  computeLevelAndRank,
  UNLOCKABLE_REWARDS,
} from '../../domain/gamificationEngine';
import { startOfWeek, toLocalDateKey } from '../../core/dates';
import { getSettings } from '../../data/repositories/settingsRepo';
import type { RewardVaultItem } from '../../domain/models';
import {
  AppCard,
  IconButtonSoft,
  PrimaryButton,
  TonalButton,
} from '../../shared/components/ui';
import { QuestCard, XPBar } from '../../shared/components/ExamWidgets';

export function LevelRewardsView({
  onToast,
  refreshKey,
}: {
  onToast: (msg: string, tone?: 'default' | 'success' | 'error') => void;
  refreshKey: number;
}) {
  const todayKey = toLocalDateKey();

  useEffect(() => {
    syncQuestsAndGetCurrent(todayKey);
  }, [todayKey, refreshKey]);

  const data = useMemo(() => {
    void refreshKey;
    const settings = getSettings();
    const weekStart = startOfWeek(todayKey, settings.week_start_day ?? 1);
    const progress = getUserProgress();
    const levelInfo = computeLevelAndRank(progress.xp);
    const { discipline, streak } = getCurrentDisciplineAndStreak(todayKey);
    const quests = listCurrentQuests(todayKey);
    const unlockedKeys = new Set(getUnlockedRewardKeys());
    const vault = listRewardVault();
    const events = listXpEvents(12);
    const pledge = getWeeklyPledge(weekStart);
    return { weekStart, progress, levelInfo, discipline, streak, quests, unlockedKeys, vault, events, pledge };
  }, [refreshKey, todayKey]);

  const [vaultTitle, setVaultTitle] = useState('');
  const [condType, setCondType] = useState<RewardVaultItem['condition_type']>('level');
  const [condTarget, setCondTarget] = useState(5);
  const [pledgeText, setPledgeText] = useState(data.pledge?.statement ?? '');

  const handleAddVault = () => {
    try {
      createRewardVaultItem({
        title: vaultTitle,
        condition_type: condType,
        condition_target: Math.max(1, condTarget),
      });
      setVaultTitle('');
      onToast('Added to Reward Vault.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to add reward.', 'error');
    }
  };

  const handleSavePledge = () => {
    if (!pledgeText.trim()) return;
    saveWeeklyPledge(data.weekStart, pledgeText.trim());
    onToast('Weekly pledge saved.', 'success');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--vx-text-primary)]">
          Level & Rewards
        </h1>
        <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
          XP is earned strictly from verified study actions, never from edits or deletes.
        </p>
      </div>

      {/* XP & Discipline Summary */}
      <AppCard className="space-y-4">
        <XPBar
          level={data.levelInfo.level}
          rank={data.levelInfo.rank}
          xpIntoLevel={data.levelInfo.xpIntoLevel}
          xpForNextLevel={data.levelInfo.xpForNextLevel}
          progressPercent={data.levelInfo.progressPercent}
        />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-[12px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3">
            <span className="text-[var(--vx-text-disabled)] uppercase font-semibold">
              Discipline Score
            </span>
            <p className="mt-1 font-mono text-lg font-bold text-[var(--vx-accent)]">
              {data.discipline.score}/100
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--vx-text-secondary)]">
              {data.discipline.explanation}
            </p>
          </div>
          <div className="rounded-[12px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3">
            <span className="text-[var(--vx-text-disabled)] uppercase font-semibold">
              Minimum-Day Streak
            </span>
            <p className="mt-1 font-mono text-lg font-bold text-[var(--vx-warning)]">
              {data.streak.currentStreak} days
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--vx-text-secondary)]">
              10 focused min keeps your streak. Weekly streak: {data.streak.weeklyStreak} wk.
            </p>
          </div>
          <div className="rounded-[12px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3">
            <span className="text-[var(--vx-text-disabled)] uppercase font-semibold">
              Weekly Pledge
            </span>
            <div className="mt-1.5 flex gap-2">
              <input
                type="text"
                value={pledgeText}
                onChange={(e) => setPledgeText(e.target.value)}
                placeholder="Write your commitment..."
                className="vx-input flex-1 min-w-0 px-2.5 py-1.5 text-xs"
              />
              <TonalButton tone="primary" onClick={handleSavePledge} className="!px-2.5 !py-1.5 text-xs">
                Save
              </TonalButton>
            </div>
          </div>
        </div>
      </AppCard>

      {/* Active Quests */}
      <div className="space-y-3">
        <h2 className="text-base font-bold text-[var(--vx-text-primary)]">
          Quests & Weekly Challenge
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {data.quests.map((q, i) => (
            <QuestCard
              key={q.quest_key}
              title={q.title}
              scope={q.scope}
              current={q.current_value}
              target={q.target_value}
              xpReward={q.xp_reward}
              completed={q.is_completed === 1}
              index={i}
            />
          ))}
        </div>
      </div>

      {/* Reward Vault */}
      <AppCard className="space-y-4">
        <div className="flex items-center gap-2">
          <Trophy className="h-5 w-5 text-[var(--vx-warning)]" />
          <h2 className="text-base font-bold text-[var(--vx-text-primary)]">
            Personal Reward Vault
          </h2>
        </div>
        <p className="text-xs text-[var(--vx-text-secondary)]">
          Write your own real-life rewards and tie them to level, discipline, milestones, or streaks.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px_90px_auto] gap-2">
          <input
            type="text"
            value={vaultTitle}
            onChange={(e) => setVaultTitle(e.target.value)}
            placeholder="e.g., Movie night or coffee treat"
            className="vx-input px-3 py-2 text-xs"
          />
          <select
            value={condType}
            onChange={(e) => setCondType(e.target.value as RewardVaultItem['condition_type'])}
            className="vx-input px-2.5 py-2 text-xs"
          >
            <option value="level">Reach Level</option>
            <option value="discipline">Discipline Score</option>
            <option value="streak">Streak Days</option>
            <option value="milestones">Milestones Done</option>
          </select>
          <input
            type="number"
            min={1}
            value={condTarget}
            onChange={(e) => setCondTarget(Math.max(1, Number(e.target.value) || 1))}
            className="vx-input px-2.5 py-2 text-xs font-mono"
          />
          <PrimaryButton onClick={handleAddVault} className="py-2 px-3 text-xs">
            <Plus className="h-3.5 w-3.5" /> Add
          </PrimaryButton>
        </div>

        {data.vault.length > 0 ? (
          <div className="space-y-2">
            {data.vault.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {item.is_unlocked === 1 ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: 'var(--vx-success)' }} />
                  ) : (
                    <Lock className="h-4 w-4 shrink-0 text-[var(--vx-text-disabled)]" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--vx-text-primary)] truncate">
                      {item.title}
                    </p>
                    <p className="text-[11px] font-mono text-[var(--vx-text-secondary)]">
                      Condition: {item.condition_type} {item.condition_target}
                      {item.is_claimed === 1 ? ' · Claimed' : item.is_unlocked === 1 ? ' · Ready to claim' : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {item.is_unlocked === 1 && item.is_claimed === 0 ? (
                    <TonalButton
                      tone="success"
                      className="!px-2.5 !py-1 text-xs"
                      onClick={() => {
                        claimRewardVaultItem(item.id);
                        onToast('Reward claimed!', 'success');
                      }}
                    >
                      Claim
                    </TonalButton>
                  ) : null}
                  <IconButtonSoft
                    tone="danger"
                    className="h-7 w-7"
                    aria-label="Delete vault reward"
                    onClick={() => deleteRewardVaultItem(item.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </IconButtonSoft>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </AppCard>

      {/* Milestone Unlockables */}
      <AppCard className="space-y-3">
        <div className="flex items-center gap-2">
          <Award className="h-5 w-5 text-[var(--vx-primary-soft)]" />
          <h2 className="text-base font-bold text-[var(--vx-text-primary)]">
            System Unlockables
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {UNLOCKABLE_REWARDS.map((def) => {
            const status = def.check({
              level: data.levelInfo.level,
              discipline: data.discipline.score,
              streak: data.streak.currentStreak,
            });
            const unlocked = data.unlockedKeys.has(def.key) || status.unlocked;
            return (
              <div
                key={def.key}
                className="rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[var(--vx-text-primary)]">{def.title}</p>
                  {unlocked ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: 'var(--vx-success)' }} />
                  ) : (
                    <Lock className="h-4 w-4 shrink-0 text-[var(--vx-text-disabled)]" />
                  )}
                </div>
                <p className="text-xs text-[var(--vx-text-secondary)]">{def.description}</p>
                <p className="text-[11px] font-mono text-[var(--vx-accent)]">
                  {def.requirementLabel} ({status.progress}/{status.target})
                </p>
              </div>
            );
          })}
        </div>
      </AppCard>
    </div>
  );
}

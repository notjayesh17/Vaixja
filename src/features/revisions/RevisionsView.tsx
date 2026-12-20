import { useMemo, useState } from 'react';
import { Calendar, Check, ChevronRight, Flame, Layers, Plus, Repeat, Trash2 } from 'lucide-react';
import {
  completeRevision,
  deleteRevision,
  listRevisions,
  markRevisionHard,
  rescheduleRevision,
  scheduleRevisionsForStudy,
} from '../../data/repositories/revisionsRepo';
import { listChapters, listSubjects, listTopics } from '../../data/repositories/subjectsRepo';
import { getSettings } from '../../data/repositories/settingsRepo';
import { countDueFlashcardsToday, listFlashcardDecks } from '../../data/repositories/flashcardsRepo';
import { evaluateAndUnlockAchievements } from '../../data/repositories/achievementsRepo';
import { formatShortDate, toLocalDateKey } from '../../core/dates';
import { parseRevisionIntervals } from '../../domain/spacedRepetition';
import type { Achievement, RouteKey } from '../../domain/models';
import { Modal } from '../../shared/components/Modal';
import { EmptyState } from '../../shared/components/EmptyState';
import {
  AppCard,
  AppChip,
  IconButtonSoft,
  PrimaryButton,
  ProgressBar,
  SecondaryButton,
  TonalButton,
} from '../../shared/components/ui';
import { getStaggerDelayMs } from '../../core/theme/motion';

type RevisionTab = 'today' | 'overdue' | 'upcoming' | 'completed';

export function RevisionsView({
  onNavigate,
  onToast,
  onAchievementUnlocked,
  refreshKey,
}: {
  onNavigate?: (route: RouteKey) => void;
  onToast: (msg: string, tone?: 'default' | 'success' | 'error') => void;
  onAchievementUnlocked?: (items: Achievement[]) => void;
  refreshKey: number;
}) {
  const todayKey = toLocalDateKey();
  const [filter, setFilter] = useState<RevisionTab>('today');

  const data = useMemo(() => {
    void refreshKey;
    const settings = getSettings();
    const intervals = parseRevisionIntervals(settings.revision_intervals);
    const subjects = listSubjects();
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));
    const chapters = listChapters();
    const chapterMap = new Map(chapters.map((c) => [c.id, c]));
    const topics = listTopics();
    const topicMap = new Map(topics.map((t) => [t.id, t]));
    const revisions = listRevisions();
    const dueToday = revisions.filter((r) => r.is_completed === 0 && r.scheduled_date === todayKey);
    const overdue = revisions.filter((r) => r.is_completed === 0 && r.scheduled_date < todayKey);
    const upcoming = revisions.filter((r) => r.is_completed === 0 && r.scheduled_date > todayKey);
    const completed = revisions.filter((r) => r.is_completed === 1);
    const dueCards = countDueFlashcardsToday(todayKey);
    const deckCount = listFlashcardDecks().length;
    return {
      settings,
      intervals,
      subjects,
      subjectMap,
      chapters,
      chapterMap,
      topics,
      topicMap,
      dueToday,
      overdue,
      upcoming,
      completed,
      dueCards,
      deckCount,
    };
  }, [refreshKey, todayKey]);

  const [modalOpen, setModalOpen] = useState(false);
  const [subjectId, setSubjectId] = useState('');
  const [chapterId, setChapterId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [studiedDate, setStudiedDate] = useState(todayKey);
  const [notes, setNotes] = useState('');
  const [rescheduleTarget, setRescheduleTarget] = useState<{ id: number; date: string } | null>(null);

  const availableChapters = subjectId
    ? data.chapters.filter((c) => c.subject_id === Number(subjectId))
    : [];
  const availableTopics = chapterId
    ? data.topics.filter((t) => t.chapter_id === Number(chapterId))
    : [];

  const handleSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectId || !chapterId) {
      onToast('Select a subject and chapter first.', 'error');
      return;
    }
    const created = scheduleRevisionsForStudy({
      subject_id: Number(subjectId),
      chapter_id: Number(chapterId),
      topic_id: topicId ? Number(topicId) : null,
      studied_date: studiedDate,
      notes,
    });
    setModalOpen(false);
    setSubjectId('');
    setChapterId('');
    setTopicId('');
    setNotes('');
    onToast(`Generated ${created.length} spaced repetition dates.`, 'success');
  };

  const listToRender =
    filter === 'today'
      ? data.dueToday
      : filter === 'overdue'
      ? data.overdue
      : filter === 'upcoming'
      ? data.upcoming
      : data.completed;

  const totalStages = Math.max(1, data.intervals.length);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--vx-text-primary)]">
            Revision Planner
          </h1>
          <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
            Spaced intervals: {data.intervals.map((d) => `${d}d`).join(', ')} (editable in Settings)
          </p>
        </div>
        <PrimaryButton type="button" onClick={() => setModalOpen(true)} className="self-start sm:self-auto">
          <Plus className="h-4 w-4" />
          Mark Studied
        </PrimaryButton>
      </div>

      {onNavigate ? (
        <AppCard
          interactive
          onClick={() => onNavigate('flashcards')}
          className="flex items-center justify-between gap-4 py-3.5"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px]"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--vx-accent) 16%, transparent)',
                color: 'var(--vx-accent)',
              }}
            >
              <Layers className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--vx-text-primary)]">
                Flashcards Due Today
              </p>
              <p className="text-xs text-[var(--vx-text-secondary)]">
                {data.deckCount === 0
                  ? 'Create decks or import question :: answer cards for SM-2 review.'
                  : `${data.dueCards} card${data.dueCards === 1 ? '' : 's'} due across ${data.deckCount} deck${data.deckCount === 1 ? '' : 's'}`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono text-sm font-bold text-[var(--vx-accent)] tabular-nums">
              {data.dueCards}
            </span>
            <ChevronRight className="h-4 w-4 text-[var(--vx-text-disabled)]" />
          </div>
        </AppCard>
      ) : null}

      {/* Filter tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <AppChip active={filter === 'today'} onClick={() => setFilter('today')}>
          Due Today ({data.dueToday.length})
        </AppChip>
        <AppChip
          active={filter === 'overdue'}
          color={data.overdue.length > 0 ? 'var(--vx-danger)' : undefined}
          onClick={() => setFilter('overdue')}
        >
          Overdue ({data.overdue.length})
        </AppChip>
        <AppChip active={filter === 'upcoming'} onClick={() => setFilter('upcoming')}>
          Upcoming ({data.upcoming.length})
        </AppChip>
        <AppChip
          active={filter === 'completed'}
          color="var(--vx-success)"
          onClick={() => setFilter('completed')}
        >
          Completed ({data.completed.length})
        </AppChip>
      </div>

      {listToRender.length === 0 ? (
        <EmptyState
          icon={<Repeat className="h-6 w-6" />}
          title={
            filter === 'today'
              ? 'No revisions due today'
              : filter === 'overdue'
              ? 'No overdue revisions'
              : filter === 'upcoming'
              ? 'No upcoming revisions scheduled'
              : 'No completed revisions yet'
          }
          description="Mark a chapter or topic as studied to automatically generate your spaced repetition schedule."
          actionLabel={data.chapters.length > 0 ? 'Mark Chapter Studied' : undefined}
          onAction={data.chapters.length > 0 ? () => setModalOpen(true) : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {listToRender.map((rev, idx) => {
            const subj = data.subjectMap.get(rev.subject_id);
            const ch = data.chapterMap.get(rev.chapter_id);
            const topic = rev.topic_id != null ? data.topicMap.get(rev.topic_id) : null;
            const overdue = rev.is_completed === 0 && rev.scheduled_date < todayKey;
            const stageNum = Math.min(totalStages, Math.max(1, rev.interval_index + 1));
            const stagePct = (stageNum / totalStages) * 100;
            const subjColor = subj?.color || 'var(--vx-primary)';

            return (
              <AppCard
                key={rev.id}
                className="vx-animate-stagger relative overflow-hidden flex flex-col gap-3.5"
                style={{ animationDelay: `${getStaggerDelayMs(idx)}ms` }}
              >
                <div
                  className="absolute inset-y-0 left-0 w-1"
                  style={{ backgroundColor: overdue ? 'var(--vx-danger)' : subjColor }}
                />
                <div className="flex items-start justify-between gap-2 pl-2">
                  <div className="min-w-0">
                    <div className="text-base font-semibold text-[var(--vx-text-primary)] truncate">
                      {ch?.name || 'Chapter'}
                      {topic ? ` · ${topic.name}` : ''}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--vx-text-secondary)]">
                      {subj ? (
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: subjColor }}
                          />
                          {subj.name}
                        </span>
                      ) : null}
                      <span
                        className="font-semibold"
                        style={{ color: overdue ? 'var(--vx-danger)' : undefined }}
                      >
                        {overdue
                          ? `Overdue · ${formatShortDate(rev.scheduled_date)}`
                          : formatShortDate(rev.scheduled_date)}
                      </span>
                    </div>
                  </div>
                  <IconButtonSoft
                    tone="danger"
                    onClick={() => {
                      deleteRevision(rev.id);
                      onToast('Revision removed.', 'success');
                    }}
                    aria-label="Delete revision"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </IconButtonSoft>
                </div>

                {/* Stage indicator */}
                <div className="pl-2 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-medium text-[var(--vx-text-secondary)]">
                    <span>
                      Stage {stageNum} of {totalStages}
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-[var(--vx-text-primary)]">
                      Day +{rev.interval_day}
                    </span>
                  </div>
                  <ProgressBar
                    percent={rev.is_completed === 1 ? 100 : stagePct}
                    color={rev.is_completed === 1 ? 'var(--vx-success)' : subjColor}
                    useGradient={false}
                    height={6}
                  />
                </div>

                {rev.notes ? (
                  <p className="pl-2 text-xs text-[var(--vx-text-secondary)] line-clamp-2">
                    {rev.notes}
                  </p>
                ) : null}

                {rev.is_completed === 0 ? (
                  <div className="pl-2 pt-1 flex flex-wrap items-center gap-2">
                    <TonalButton
                      type="button"
                      tone="success"
                      className="flex-1 min-w-[92px]"
                      onClick={() => {
                        completeRevision(rev.id, false);
                        const unlocked = evaluateAndUnlockAchievements();
                        if (unlocked.length > 0 && onAchievementUnlocked) {
                          onAchievementUnlocked(unlocked);
                        } else if (unlocked.length > 0) {
                          onToast(
                            `Achievement unlocked: ${unlocked.map((u) => u.title).join(', ')}`,
                            'success'
                          );
                        } else {
                          onToast('Marked as revised.', 'success');
                        }
                      }}
                    >
                      <Check className="h-3.5 w-3.5" />
                      Revised
                    </TonalButton>
                    <TonalButton
                      type="button"
                      tone="warning"
                      className="flex-1 min-w-[82px]"
                      onClick={() => {
                        const updated = markRevisionHard(rev.id);
                        if (updated) {
                          onToast(
                            `Shortened interval to Day +${updated.interval_day} (${formatShortDate(updated.scheduled_date)}).`,
                            'default'
                          );
                        }
                      }}
                    >
                      <Flame className="h-3.5 w-3.5" />
                      Hard
                    </TonalButton>
                    <SecondaryButton
                      type="button"
                      className="!px-3 !py-2 text-xs"
                      onClick={() => setRescheduleTarget({ id: rev.id, date: rev.scheduled_date })}
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      Reschedule
                    </SecondaryButton>
                  </div>
                ) : (
                  <div className="pl-2 text-xs font-medium text-[var(--vx-success)] inline-flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5" />
                    Completed
                  </div>
                )}
              </AppCard>
            );
          })}
        </div>
      )}

      {/* Mark Studied Modal */}
      <Modal
        open={modalOpen}
        title="Mark Chapter or Topic Studied"
        onClose={() => setModalOpen(false)}
      >
        {data.subjects.length === 0 ? (
          <p className="text-sm text-[var(--vx-text-secondary)]">
            Add at least one subject and chapter first in Library → Subjects.
          </p>
        ) : (
          <form onSubmit={handleSchedule} className="space-y-4">
            <div>
              <label
                htmlFor="rev-subj"
                className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
              >
                Subject
              </label>
              <select
                id="rev-subj"
                required
                value={subjectId}
                onChange={(e) => {
                  setSubjectId(e.target.value);
                  setChapterId('');
                  setTopicId('');
                }}
                className="vx-input w-full px-3.5 py-2.5 text-sm"
              >
                <option value="">Select subject...</option>
                {data.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="rev-ch"
                className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
              >
                Chapter
              </label>
              <select
                id="rev-ch"
                required
                disabled={!subjectId}
                value={chapterId}
                onChange={(e) => {
                  setChapterId(e.target.value);
                  setTopicId('');
                }}
                className="vx-input w-full px-3.5 py-2.5 text-sm disabled:opacity-50"
              >
                <option value="">Select chapter...</option>
                {availableChapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="rev-topic"
                className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
              >
                Topic (optional)
              </label>
              <select
                id="rev-topic"
                disabled={!chapterId}
                value={topicId}
                onChange={(e) => setTopicId(e.target.value)}
                className="vx-input w-full px-3.5 py-2.5 text-sm disabled:opacity-50"
              >
                <option value="">Whole chapter</option>
                {availableTopics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="rev-date"
                className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
              >
                Date Studied
              </label>
              <input
                id="rev-date"
                type="date"
                required
                value={studiedDate}
                onChange={(e) => setStudiedDate(e.target.value)}
                className="vx-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="rev-notes"
                className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
              >
                Notes
              </label>
              <input
                id="rev-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Key concepts to recall"
                className="vx-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>
            <p className="text-xs text-[var(--vx-text-secondary)]">
              Generates {data.intervals.length} review dates at intervals:{' '}
              {data.intervals.join(', ')} days after the studied date.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <SecondaryButton type="button" onClick={() => setModalOpen(false)}>
                Cancel
              </SecondaryButton>
              <PrimaryButton type="submit">Generate Schedule</PrimaryButton>
            </div>
          </form>
        )}
      </Modal>

      {/* Reschedule Modal */}
      <Modal
        open={rescheduleTarget != null}
        title="Reschedule Revision"
        onClose={() => setRescheduleTarget(null)}
        maxWidthClass="max-w-xs"
      >
        {rescheduleTarget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              rescheduleRevision(rescheduleTarget.id, rescheduleTarget.date);
              setRescheduleTarget(null);
              onToast('Revision rescheduled.', 'success');
            }}
            className="space-y-4"
          >
            <input
              type="date"
              required
              value={rescheduleTarget.date}
              onChange={(e) => setRescheduleTarget({ ...rescheduleTarget, date: e.target.value })}
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            />
            <div className="flex justify-end gap-2">
              <SecondaryButton type="button" onClick={() => setRescheduleTarget(null)}>
                Cancel
              </SecondaryButton>
              <PrimaryButton type="submit">Save Date</PrimaryButton>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Edit2,
  FilePlus2,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  createChapter,
  createSubject,
  createTopic,
  deleteChapter,
  deleteSubject,
  deleteTopic,
  getChapterCascadeCounts,
  getSubjectCascadeCounts,
  listChapters,
  listSubjectsWithStats,
  listTopics,
  reorderChapters,
  reorderSubjects,
  toggleTopicCompleted,
  updateChapter,
  updateSubject,
} from '../../data/repositories/subjectsRepo';
import { scheduleRevisionsForStudy } from '../../data/repositories/revisionsRepo';
import { evaluateAndUnlockAchievements } from '../../data/repositories/achievementsRepo';
import { SUBJECT_COLOR_SWATCHES, SUBJECT_ICON_KEYS } from '../../core/theme/colors';
import { formatMinutesCompact } from '../../core/dates';
import { calculateChapterProgress } from '../../domain/calculations';
import type { Chapter, ChapterStatus, Difficulty, ImportTarget, Subject } from '../../domain/models';
import {
  exportSingleSubjectAsOutline,
  exportSubjectsAsOutline,
} from '../../domain/textImportParser';
import { copyTextToClipboard, downloadTextFile } from '../../core/textExport';
import { Modal } from '../../shared/components/Modal';
import { ConfirmDialog } from '../../shared/components/ConfirmDialog';
import { EmptyState } from '../../shared/components/EmptyState';
import { SubjectIcon } from '../../shared/components/SubjectIcon';
import { TextImportModal } from '../../shared/components/TextImportModal';
import {
  AppCard,
  AppChip,
  ColorPickerRow,
  IconButtonSoft,
  IconPickerGrid,
  PrimaryButton,
  ProgressRing,
  SecondaryButton,
} from '../../shared/components/ui';
import { getStaggerDelayMs } from '../../core/theme/motion';

const STATUS_OPTIONS: Array<{ key: ChapterStatus; label: string; color: string }> = [
  { key: 'not_started', label: 'Not started', color: 'var(--vx-text-disabled)' },
  { key: 'in_progress', label: 'In progress', color: 'var(--vx-info)' },
  { key: 'completed', label: 'Done', color: 'var(--vx-success)' },
  { key: 'revised', label: 'Revised', color: 'var(--vx-accent)' },
];

export function SubjectsView({
  onToast,
  refreshKey,
}: {
  onToast: (msg: string, tone?: 'default' | 'success' | 'error') => void;
  refreshKey: number;
}) {
  const data = useMemo(() => {
    void refreshKey;
    const subjects = listSubjectsWithStats();
    const chapters = listChapters();
    const topics = listTopics();
    return { subjects, chapters, topics };
  }, [refreshKey]);

  const [selectedSubjectId, setSelectedSubjectId] = useState<number | null>(null);
  const [expandedChapters, setExpandedChapters] = useState<Set<number>>(new Set());

  const activeSubjectId =
    selectedSubjectId != null && data.subjects.some((s) => s.id === selectedSubjectId)
      ? selectedSubjectId
      : data.subjects[0]?.id ?? null;

  const activeSubject = data.subjects.find((s) => s.id === activeSubjectId) ?? null;
  const activeChapters = data.chapters.filter((c) => c.subject_id === activeSubjectId);

  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [subjName, setSubjName] = useState('');
  const [subjColor, setSubjColor] = useState<string>(SUBJECT_COLOR_SWATCHES[0]);
  const [subjIcon, setSubjIcon] = useState<string>(SUBJECT_ICON_KEYS[0]);
  const [subjHours, setSubjHours] = useState('20');
  const [subjError, setSubjError] = useState('');

  const [chapterModalOpen, setChapterModalOpen] = useState(false);
  const [editingChapter, setEditingChapter] = useState<Chapter | null>(null);
  const [chName, setChName] = useState('');
  const [chDifficulty, setChDifficulty] = useState<Difficulty>('medium');
  const [chStatus, setChStatus] = useState<ChapterStatus>('not_started');
  const [chError, setChError] = useState('');

  const [newTopicByChapter, setNewTopicByChapter] = useState<Record<number, string>>({});

  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'subject' | 'chapter';
    id: number;
    title: string;
    message: string;
  } | null>(null);
  const [importState, setImportState] = useState<{
    target: ImportTarget;
    contextId?: number;
  } | null>(null);

  const openNewSubject = () => {
    setEditingSubject(null);
    setSubjName('');
    setSubjColor(SUBJECT_COLOR_SWATCHES[0]);
    setSubjIcon(SUBJECT_ICON_KEYS[0]);
    setSubjHours('20');
    setSubjError('');
    setSubjectModalOpen(true);
  };

  const openEditSubject = (s: Subject) => {
    setEditingSubject(s);
    setSubjName(s.name);
    setSubjColor(s.color);
    setSubjIcon(s.icon);
    setSubjHours(String(s.target_hours));
    setSubjError('');
    setSubjectModalOpen(true);
  };

  const handleSaveSubject = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const hours = Number(subjHours);
      if (!Number.isFinite(hours) || hours < 0) {
        setSubjError('Target hours must be zero or positive.');
        return;
      }
      if (editingSubject) {
        updateSubject(editingSubject.id, {
          name: subjName,
          color: subjColor,
          icon: subjIcon,
          target_hours: hours,
        });
        onToast('Subject updated.', 'success');
      } else {
        const created = createSubject({
          name: subjName,
          color: subjColor,
          icon: subjIcon,
          target_hours: hours,
        });
        setSelectedSubjectId(created.id);
        onToast(`Subject "${created.name}" created.`, 'success');
      }
      setSubjectModalOpen(false);
    } catch (err) {
      setSubjError(err instanceof Error ? err.message : 'Could not save subject.');
    }
  };

  const openNewChapter = () => {
    setEditingChapter(null);
    setChName('');
    setChDifficulty('medium');
    setChStatus('not_started');
    setChError('');
    setChapterModalOpen(true);
  };

  const openEditChapter = (c: Chapter) => {
    setEditingChapter(c);
    setChName(c.name);
    setChDifficulty(c.difficulty);
    setChStatus(c.status);
    setChError('');
    setChapterModalOpen(true);
  };

  const handleSaveChapter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubjectId) return;
    try {
      if (editingChapter) {
        updateChapter(editingChapter.id, {
          name: chName,
          difficulty: chDifficulty,
          status: chStatus,
        });
        onToast('Chapter updated.', 'success');
      } else {
        const created = createChapter({
          subject_id: activeSubjectId,
          name: chName,
          difficulty: chDifficulty,
          status: chStatus,
        });
        setExpandedChapters((prev) => new Set(prev).add(created.id));
        onToast('Chapter added.', 'success');
      }
      const unlocked = evaluateAndUnlockAchievements();
      if (unlocked.length > 0) {
        onToast(`Achievement unlocked: ${unlocked.map((u) => u.title).join(', ')}`, 'success');
      }
      setChapterModalOpen(false);
    } catch (err) {
      setChError(err instanceof Error ? err.message : 'Could not save chapter.');
    }
  };

  const handleAddTopic = (chapterId: number) => {
    const raw = newTopicByChapter[chapterId] || '';
    if (!raw.trim()) return;
    try {
      createTopic(chapterId, raw);
      setNewTopicByChapter((prev) => ({ ...prev, [chapterId]: '' }));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not add topic.', 'error');
    }
  };

  const moveSubject = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= data.subjects.length) return;
    const ids = data.subjects.map((s) => s.id);
    [ids[idx], ids[target]] = [ids[target], ids[idx]];
    reorderSubjects(ids);
  };

  const moveChapter = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= activeChapters.length) return;
    const ids = activeChapters.map((c) => c.id);
    [ids[idx], ids[target]] = [ids[target], ids[idx]];
    reorderChapters(ids);
  };

  const difficultyDots = (diff: Difficulty) => {
    const filled = diff === 'hard' ? 3 : diff === 'medium' ? 2 : 1;
    const color =
      diff === 'hard'
        ? 'var(--vx-danger)'
        : diff === 'medium'
        ? 'var(--vx-warning)'
        : 'var(--vx-success)';
    return (
      <span className="inline-flex items-center gap-0.5" title={`Difficulty: ${diff}`}>
        {[1, 2, 3].map((n) => (
          <span
            key={n}
            className="h-1.5 w-1.5 rounded-full"
            style={{
              backgroundColor: n <= filled ? color : 'var(--vx-surface-highlight)',
            }}
          />
        ))}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--vx-text-primary)]">
            Subjects & Chapters
          </h1>
          <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
            Manage syllabus chapters, topic checklists, difficulty levels, and spaced revisions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {data.subjects.length > 0 ? (
            <>
              <SecondaryButton
                onClick={() => {
                  const text = exportSubjectsAsOutline(
                    data.subjects,
                    data.chapters,
                    data.topics
                  );
                  void copyTextToClipboard(text).then((ok) =>
                    onToast(ok ? 'Subjects copied as text.' : 'Copy failed.', ok ? 'success' : 'error')
                  );
                }}
                className="py-2 px-3 text-xs"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy text
              </SecondaryButton>
              <SecondaryButton
                onClick={() => {
                  const text = exportSubjectsAsOutline(
                    data.subjects,
                    data.chapters,
                    data.topics
                  );
                  downloadTextFile('vaixja-subjects.txt', text);
                  onToast('Saved vaixja-subjects.txt.', 'success');
                }}
                className="py-2 px-3 text-xs"
              >
                <Download className="h-3.5 w-3.5" />
                Save .txt
              </SecondaryButton>
            </>
          ) : null}
          <SecondaryButton
            onClick={() => setImportState({ target: 'subjects' })}
            className="py-2 px-3 text-xs"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            Import text
          </SecondaryButton>
          <PrimaryButton onClick={openNewSubject}>
            <Plus className="h-4 w-4" />
            New Subject
          </PrimaryButton>
        </div>
      </div>

      {data.subjects.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-7 w-7" />}
          title="No subjects yet"
          description="Add your first subject to start tracking chapters, topics, roadmaps, and test scores."
          actionLabel="Add First Subject"
          onAction={openNewSubject}
        />
      ) : (
        <div className="space-y-6">
          {/* Subject Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.subjects.map((s, idx) => {
              const selected = s.id === activeSubjectId;
              return (
                <AppCard
                  key={s.id}
                  interactive
                  onClick={() => setSelectedSubjectId(s.id)}
                  style={{
                    animationDelay: `${getStaggerDelayMs(idx)}ms`,
                    borderColor: selected ? s.color : undefined,
                  }}
                  className="vx-animate-stagger relative overflow-hidden"
                >
                  <div
                    className="absolute inset-x-0 top-0 h-1"
                    style={{ backgroundColor: s.color }}
                  />
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px]"
                        style={{
                          backgroundColor: `color-mix(in srgb, ${s.color} 18%, transparent)`,
                        }}
                      >
                        <SubjectIcon iconKey={s.icon} color={s.color} className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-bold text-[var(--vx-text-primary)]">
                          {s.name}
                        </h3>
                        <p className="text-xs text-[var(--vx-text-secondary)] font-mono tabular-nums">
                          {s.completedChapters}/{s.chapterCount} ch · {formatMinutesCompact(s.loggedMinutes)}
                        </p>
                      </div>
                    </div>
                    <ProgressRing
                      percent={s.progressPercent}
                      size={50}
                      strokeWidth={5}
                      useGradient={false}
                      color={s.color}
                      label={
                        <span className="font-mono text-[11px] font-bold tabular-nums text-[var(--vx-text-primary)]">
                          {s.progressPercent}%
                        </span>
                      }
                    />
                  </div>
                  <div
                    className="mt-3 flex items-center justify-between text-[11px] text-[var(--vx-text-secondary)]"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span>Target {s.target_hours}h</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveSubject(idx, -1)}
                        className="rounded-lg p-1 hover:bg-[var(--vx-surface-elevated)] disabled:opacity-30 cursor-pointer"
                        aria-label="Move subject up"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === data.subjects.length - 1}
                        onClick={() => moveSubject(idx, 1)}
                        className="rounded-lg p-1 hover:bg-[var(--vx-surface-elevated)] disabled:opacity-30 cursor-pointer"
                        aria-label="Move subject down"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </AppCard>
              );
            })}
          </div>

          {/* Active Subject Detail */}
          {activeSubject ? (
            <AppCard className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--vx-border)] pb-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px]"
                    style={{
                      backgroundColor: `color-mix(in srgb, ${activeSubject.color} 18%, transparent)`,
                    }}
                  >
                    <SubjectIcon
                      iconKey={activeSubject.icon}
                      color={activeSubject.color}
                      className="h-6 w-6"
                    />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-xl font-bold text-[var(--vx-text-primary)] truncate">
                      {activeSubject.name}
                    </h2>
                    <p className="text-xs text-[var(--vx-text-secondary)] font-mono tabular-nums">
                      {activeSubject.progressPercent}% syllabus · {formatMinutesCompact(activeSubject.loggedMinutes)} / {activeSubject.target_hours}h
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <IconButtonSoft
                    title="Copy subject as text"
                    onClick={() => {
                      const text = exportSingleSubjectAsOutline(
                        activeSubject,
                        data.chapters,
                        data.topics
                      );
                      void copyTextToClipboard(text).then((ok) =>
                        onToast(
                          ok ? `"${activeSubject.name}" copied as text.` : 'Copy failed.',
                          ok ? 'success' : 'error'
                        )
                      );
                    }}
                    aria-label="Copy subject as text"
                  >
                    <Copy className="h-4 w-4" />
                  </IconButtonSoft>
                  <IconButtonSoft
                    title="Save subject as .txt"
                    onClick={() => {
                      const text = exportSingleSubjectAsOutline(
                        activeSubject,
                        data.chapters,
                        data.topics
                      );
                      downloadTextFile(
                        `${activeSubject.name.toLowerCase().replace(/\s+/g, '-')}.txt`,
                        text
                      );
                      onToast('Saved outline file.', 'success');
                    }}
                    aria-label="Save subject as .txt"
                  >
                    <Download className="h-4 w-4" />
                  </IconButtonSoft>
                  <SecondaryButton
                    onClick={() =>
                      setImportState({
                        target: 'subject_chapters',
                        contextId: activeSubject.id,
                      })
                    }
                    className="py-2 px-3 text-xs"
                  >
                    <FilePlus2 className="h-3.5 w-3.5" />
                    Import Chapters
                  </SecondaryButton>
                  <IconButtonSoft onClick={() => openEditSubject(activeSubject)} aria-label="Edit subject">
                    <Edit2 className="h-4 w-4" />
                  </IconButtonSoft>
                  <IconButtonSoft
                    tone="danger"
                    onClick={() => {
                      const counts = getSubjectCascadeCounts(activeSubject.id);
                      setDeleteTarget({
                        type: 'subject',
                        id: activeSubject.id,
                        title: `Delete "${activeSubject.name}"?`,
                        message: `This will permanently delete ${counts.chapters} chapters, ${counts.topics} topics, ${counts.revisions} revisions, and ${counts.tests} tests. ${counts.tasks} tasks and ${counts.notes} notes will remain unlinked.`,
                      });
                    }}
                    aria-label="Delete subject"
                  >
                    <Trash2 className="h-4 w-4" />
                  </IconButtonSoft>
                  <PrimaryButton onClick={openNewChapter} className="py-2 px-3.5 text-xs">
                    <Plus className="h-3.5 w-3.5" />
                    Add Chapter
                  </PrimaryButton>
                </div>
              </div>

              {activeChapters.length === 0 ? (
                <EmptyState
                  bare
                  icon={<BookOpen className="h-6 w-6" />}
                  title="No chapters yet"
                  description={`Break "${activeSubject.name}" into chapters and topics to calculate real progress.`}
                  actionLabel="Add First Chapter"
                  onAction={openNewChapter}
                />
              ) : (
                <div className="space-y-3">
                  {activeChapters.map((ch, idx) => {
                    const chTopics = data.topics.filter((t) => t.chapter_id === ch.id);
                    const pct = calculateChapterProgress(ch, chTopics);
                    const expanded = expandedChapters.has(ch.id);
                    return (
                      <div
                        key={ch.id}
                        className="rounded-[16px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedChapters((prev) => {
                                const next = new Set(prev);
                                if (next.has(ch.id)) next.delete(ch.id);
                                else next.add(ch.id);
                                return next;
                              })
                            }
                            className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
                          >
                            {expanded ? (
                              <ChevronDown className="h-4 w-4 text-[var(--vx-text-secondary)]" />
                            ) : (
                              <ChevronRight className="h-4 w-4 text-[var(--vx-text-secondary)]" />
                            )}
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-semibold text-[var(--vx-text-primary)]">
                                  {ch.name}
                                </span>
                                {difficultyDots(ch.difficulty)}
                                <span className="text-[11px] font-mono text-[var(--vx-text-secondary)]">
                                  {pct}%
                                </span>
                              </div>
                            </div>
                          </button>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                const created = scheduleRevisionsForStudy({
                                  subject_id: ch.subject_id,
                                  chapter_id: ch.id,
                                });
                                onToast(
                                  `Scheduled ${created.length} spaced revisions for "${ch.name}".`,
                                  'success'
                                );
                              }}
                              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                              style={{
                                backgroundColor: 'color-mix(in srgb, var(--vx-accent) 16%, transparent)',
                                color: 'var(--vx-accent)',
                              }}
                            >
                              <RefreshCw className="h-3 w-3" />
                              Revise
                            </button>
                            <IconButtonSoft className="h-8 w-8" onClick={() => moveChapter(idx, -1)} disabled={idx === 0}>
                              <ArrowUp className="h-3.5 w-3.5" />
                            </IconButtonSoft>
                            <IconButtonSoft
                              className="h-8 w-8"
                              onClick={() => moveChapter(idx, 1)}
                              disabled={idx === activeChapters.length - 1}
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </IconButtonSoft>
                            <IconButtonSoft className="h-8 w-8" onClick={() => openEditChapter(ch)}>
                              <Edit2 className="h-3.5 w-3.5" />
                            </IconButtonSoft>
                            <IconButtonSoft
                              className="h-8 w-8"
                              tone="danger"
                              onClick={() => {
                                const counts = getChapterCascadeCounts(ch.id);
                                setDeleteTarget({
                                  type: 'chapter',
                                  id: ch.id,
                                  title: `Delete "${ch.name}"?`,
                                  message: `This will remove ${counts.topics} topics and ${counts.revisions} revisions linked to this chapter.`,
                                });
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </IconButtonSoft>
                          </div>
                        </div>

                        {/* Status Chips */}
                        <div className="flex flex-wrap items-center gap-1.5 pl-6">
                          {STATUS_OPTIONS.map((opt) => (
                            <AppChip
                              key={opt.key}
                              active={ch.status === opt.key}
                              color={opt.color}
                              onClick={() => {
                                updateChapter(ch.id, { status: opt.key });
                                if (opt.key === 'completed' || opt.key === 'revised') {
                                  const unlocked = evaluateAndUnlockAchievements();
                                  if (unlocked.length > 0) {
                                    onToast(
                                      `Achievement unlocked: ${unlocked.map((u) => u.title).join(', ')}`,
                                      'success'
                                    );
                                  }
                                }
                              }}
                            >
                              {opt.label}
                            </AppChip>
                          ))}
                        </div>

                        {expanded ? (
                          <div className="pl-6 pt-2 space-y-2 border-t border-[var(--vx-border)]">
                            {chTopics.map((t) => (
                              <div key={t.id} className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => toggleTopicCompleted(t.id, t.is_completed !== 1)}
                                  className="flex items-center gap-2.5 text-sm cursor-pointer min-w-0"
                                >
                                  <span
                                    className="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-[6px] border"
                                    style={
                                      t.is_completed === 1
                                        ? {
                                            backgroundColor: 'var(--vx-success)',
                                            borderColor: 'var(--vx-success)',
                                            color: '#0B0D17',
                                          }
                                        : { borderColor: 'var(--vx-border)' }
                                    }
                                  >
                                    {t.is_completed === 1 ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
                                  </span>
                                  <span
                                    className={`truncate ${
                                      t.is_completed === 1
                                        ? 'line-through text-[var(--vx-text-disabled)]'
                                        : 'text-[var(--vx-text-primary)]'
                                    }`}
                                  >
                                    {t.name}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteTopic(t.id)}
                                  className="p-1 text-[var(--vx-text-disabled)] hover:text-[var(--vx-danger)] cursor-pointer"
                                  aria-label={`Delete topic ${t.name}`}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ))}
                            <div className="flex gap-2 pt-1">
                              <input
                                type="text"
                                value={newTopicByChapter[ch.id] || ''}
                                onChange={(e) =>
                                  setNewTopicByChapter((p) => ({ ...p, [ch.id]: e.target.value }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleAddTopic(ch.id);
                                  }
                                }}
                                placeholder="Add topic..."
                                className="vx-input flex-1 px-3 py-1.5 text-sm"
                              />
                              <SecondaryButton
                                className="py-1.5 px-3 text-xs"
                                onClick={() => handleAddTopic(ch.id)}
                              >
                                Add
                              </SecondaryButton>
                              <SecondaryButton
                                className="py-1.5 px-2.5 text-xs"
                                title="Import topics from text"
                                onClick={() =>
                                  setImportState({ target: 'chapter_topics', contextId: ch.id })
                                }
                              >
                                <FilePlus2 className="h-3.5 w-3.5" />
                              </SecondaryButton>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </AppCard>
          ) : null}
        </div>
      )}

      {/* Subject Modal */}
      <Modal
        open={subjectModalOpen}
        title={editingSubject ? 'Edit Subject' : 'New Subject'}
        onClose={() => setSubjectModalOpen(false)}
      >
        <form onSubmit={handleSaveSubject} className="space-y-4">
          {subjError ? (
            <p className="rounded-[12px] bg-[var(--vx-danger)]/15 px-3 py-2 text-xs text-[var(--vx-danger)]">
              {subjError}
            </p>
          ) : null}
          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
              Subject Name
            </label>
            <input
              type="text"
              required
              value={subjName}
              onChange={(e) => setSubjName(e.target.value)}
              placeholder="e.g. Calculus"
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
              Target Hours
            </label>
            <input
              type="number"
              min={0}
              step="0.5"
              value={subjHours}
              onChange={(e) => setSubjHours(e.target.value)}
              className="vx-input w-full px-3.5 py-2.5 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1.5">
              Color
            </label>
            <ColorPickerRow value={subjColor} onChange={setSubjColor} />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1.5">
              Icon
            </label>
            <IconPickerGrid value={subjIcon} color={subjColor} onChange={setSubjIcon} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton type="button" onClick={() => setSubjectModalOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit">Save Subject</PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Chapter Modal */}
      <Modal
        open={chapterModalOpen}
        title={editingChapter ? 'Edit Chapter' : 'Add Chapter'}
        onClose={() => setChapterModalOpen(false)}
      >
        <form onSubmit={handleSaveChapter} className="space-y-4">
          {chError ? (
            <p className="rounded-[12px] bg-[var(--vx-danger)]/15 px-3 py-2 text-xs text-[var(--vx-danger)]">
              {chError}
            </p>
          ) : null}
          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
              Chapter Name
            </label>
            <input
              type="text"
              required
              value={chName}
              onChange={(e) => setChName(e.target.value)}
              placeholder="e.g. Differential Equations"
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                Difficulty
              </label>
              <select
                value={chDifficulty}
                onChange={(e) => setChDifficulty(e.target.value as Difficulty)}
                className="vx-input w-full px-3 py-2.5 text-sm"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                Status
              </label>
              <select
                value={chStatus}
                onChange={(e) => setChStatus(e.target.value as ChapterStatus)}
                className="vx-input w-full px-3 py-2.5 text-sm"
              >
                <option value="not_started">Not started</option>
                <option value="in_progress">In progress</option>
                <option value="completed">Done</option>
                <option value="revised">Revised</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton type="button" onClick={() => setChapterModalOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit">Save Chapter</PrimaryButton>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget?.title || ''}
        message={deleteTarget?.message || ''}
        onConfirm={() => {
          if (!deleteTarget) return;
          if (deleteTarget.type === 'subject') {
            deleteSubject(deleteTarget.id);
            setSelectedSubjectId(null);
          } else {
            deleteChapter(deleteTarget.id);
          }
          setDeleteTarget(null);
          onToast('Deleted permanently.', 'default');
        }}
        onCancel={() => setDeleteTarget(null)}
      />

      <TextImportModal
        open={importState !== null}
        target={importState?.target ?? 'subjects'}
        contextId={importState?.contextId}
        onClose={() => setImportState(null)}
        onImported={({ summaryText }) => onToast(`Imported: ${summaryText}`, 'success')}
      />
    </div>
  );
}

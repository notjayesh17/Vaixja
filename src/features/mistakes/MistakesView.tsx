import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Edit2,
  Eye,
  FilePlus2,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  createMistake,
  deleteMistake,
  incrementMistakeReview,
  listMistakes,
  toggleMistakeMastered,
  updateMistake,
} from '../../data/repositories/mistakesRepo';
import { listChapters, listSubjects } from '../../data/repositories/subjectsRepo';
import { listTests } from '../../data/repositories/testsRepo';
import { evaluateAndUnlockAchievements } from '../../data/repositories/achievementsRepo';
import { generateBlobKey, loadLocalBlob, saveLocalBlob } from '../../core/storage';
import type { Achievement, Mistake, MistakeCategory } from '../../domain/models';
import { Modal } from '../../shared/components/Modal';
import { ConfirmDialog } from '../../shared/components/ConfirmDialog';
import { EmptyState } from '../../shared/components/EmptyState';
import { TextImportModal } from '../../shared/components/TextImportModal';
import {
  AppCard,
  AppChip,
  IconButtonSoft,
  PrimaryButton,
  SecondaryButton,
  TonalButton,
} from '../../shared/components/ui';
import { getStaggerDelayMs } from '../../core/theme/motion';

const CATEGORY_LABELS: Record<MistakeCategory, string> = {
  concept_gap: 'Concept Gap',
  silly_error: 'Silly Error',
  time_pressure: 'Time Pressure',
  misread: 'Misread Question',
  calculation: 'Calculation Error',
  memory: 'Memory Lapse',
};

function MistakeImagePreview({ blobKey }: { blobKey: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let active = true;
    let objUrl: string | null = null;
    loadLocalBlob(blobKey).then((blob) => {
      if (!active) return;
      if (!blob) {
        setMissing(true);
        return;
      }
      objUrl = URL.createObjectURL(blob);
      setUrl(objUrl);
    });
    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [blobKey]);

  if (missing) {
    return (
      <p className="text-xs text-[var(--vx-text-secondary)]">
        Attached image is no longer in local storage.
      </p>
    );
  }
  if (!url) return null;
  return (
    <img
      src={url}
      alt="Attached mistake reference"
      referrerPolicy="no-referrer"
      className="mt-2 max-h-56 rounded-[14px] border border-[var(--vx-border)] object-contain bg-[var(--vx-bg)]"
    />
  );
}

export function MistakesView({
  onToast,
  onAchievementUnlocked,
  refreshKey,
}: {
  onToast: (msg: string, tone?: 'default' | 'success' | 'error') => void;
  onAchievementUnlocked?: (items: Achievement[]) => void;
  refreshKey: number;
}) {
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'mastered'>('active');
  const [reviewIndex, setReviewIndex] = useState<number | null>(null);
  const [flipped, setFlipped] = useState(false);

  const data = useMemo(() => {
    void refreshKey;
    const subjects = listSubjects();
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));
    const chapters = listChapters();
    const chapterMap = new Map(chapters.map((c) => [c.id, c]));
    const tests = listTests();
    const testMap = new Map(tests.map((t) => [t.id, t]));
    const all = listMistakes();
    const filtered = all.filter((m) => {
      if (subjectFilter !== 'all' && String(m.subject_id) !== subjectFilter) return false;
      if (categoryFilter !== 'all' && m.category !== categoryFilter) return false;
      if (statusFilter === 'active' && m.is_mastered === 1) return false;
      if (statusFilter === 'mastered' && m.is_mastered === 0) return false;
      return true;
    });
    const activeForReview = all.filter((m) => m.is_mastered === 0);
    return {
      subjects,
      subjectMap,
      chapters,
      chapterMap,
      tests,
      testMap,
      all,
      filtered,
      activeForReview,
    };
  }, [categoryFilter, refreshKey, statusFilter, subjectFilter]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Mistake | null>(null);
  const [question, setQuestion] = useState('');
  const [wrongAnswer, setWrongAnswer] = useState('');
  const [correctAnswer, setCorrectAnswer] = useState('');
  const [reason, setReason] = useState('');
  const [category, setCategory] = useState<MistakeCategory>('concept_gap');
  const [subjectId, setSubjectId] = useState('');
  const [chapterId, setChapterId] = useState('');
  const [testId, setTestId] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const openNew = () => {
    setEditing(null);
    setQuestion('');
    setWrongAnswer('');
    setCorrectAnswer('');
    setReason('');
    setCategory('concept_gap');
    setSubjectId('');
    setChapterId('');
    setTestId('');
    setImageFile(null);
    setModalOpen(true);
  };

  const openEdit = (m: Mistake) => {
    setEditing(m);
    setQuestion(m.question);
    setWrongAnswer(m.wrong_answer);
    setCorrectAnswer(m.correct_answer);
    setReason(m.reason);
    setCategory(m.category);
    setSubjectId(m.subject_id != null ? String(m.subject_id) : '');
    setChapterId(m.chapter_id != null ? String(m.chapter_id) : '');
    setTestId(m.test_id != null ? String(m.test_id) : '');
    setImageFile(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      let blobKey: string | null | undefined = editing ? editing.image_blob_key : null;
      if (imageFile) {
        blobKey = generateBlobKey('mistake_img');
        await saveLocalBlob(blobKey, imageFile);
      }
      const payload = {
        subject_id: subjectId ? Number(subjectId) : null,
        chapter_id: chapterId ? Number(chapterId) : null,
        test_id: testId ? Number(testId) : null,
        question,
        wrong_answer: wrongAnswer,
        correct_answer: correctAnswer,
        reason,
        category,
        image_blob_key: blobKey,
      };
      if (editing) {
        updateMistake(editing.id, payload);
        onToast('Mistake updated.', 'success');
      } else {
        createMistake(payload);
        onToast('Mistake logged.', 'success');
      }
      setModalOpen(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not save mistake.', 'error');
    }
  };

  const handleToggleMastered = (m: Mistake) => {
    const next = m.is_mastered !== 1;
    toggleMistakeMastered(m.id, next);
    if (next) {
      const unlocked = evaluateAndUnlockAchievements();
      if (unlocked.length > 0 && onAchievementUnlocked) {
        onAchievementUnlocked(unlocked);
      } else if (unlocked.length > 0) {
        onToast(`Achievement unlocked: ${unlocked.map((u) => u.title).join(', ')}`, 'success');
      } else {
        onToast('Marked as mastered.', 'success');
      }
    }
  };

  const reviewItem =
    reviewIndex != null && data.activeForReview[reviewIndex]
      ? data.activeForReview[reviewIndex]
      : null;

  const filteredChapters = subjectId
    ? data.chapters.filter((c) => c.subject_id === Number(subjectId))
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--vx-text-primary)]">
            Mistake Book
          </h1>
          <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
            Log errors with root causes and review them with 3D flashcards until mastered.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {data.activeForReview.length > 0 && (
            <SecondaryButton
              type="button"
              onClick={() => {
                setReviewIndex(0);
                setFlipped(false);
              }}
            >
              <Eye className="h-4 w-4" />
              Flashcard Review ({data.activeForReview.length})
            </SecondaryButton>
          )}
          <SecondaryButton type="button" onClick={() => setImportOpen(true)}>
            <FilePlus2 className="h-4 w-4" />
            Import Text
          </SecondaryButton>
          <PrimaryButton type="button" onClick={openNew}>
            <Plus className="h-4 w-4" />
            Log Mistake
          </PrimaryButton>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        {(['active', 'mastered', 'all'] as const).map((s) => (
          <AppChip
            key={s}
            active={statusFilter === s}
            color={s === 'mastered' ? 'var(--vx-success)' : undefined}
            onClick={() => setStatusFilter(s)}
          >
            {s === 'active' ? 'Needs Review' : s === 'mastered' ? 'Mastered' : 'All'}
          </AppChip>
        ))}
        <select
          aria-label="Filter by subject"
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className="vx-input px-3 py-1.5 text-xs"
        >
          <option value="all">All Subjects</option>
          {data.subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="vx-input px-3 py-1.5 text-xs"
        >
          <option value="all">All Categories</option>
          {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {data.filtered.length === 0 ? (
        <EmptyState
          icon={<AlertTriangle className="h-6 w-6" />}
          title="No mistakes matching filters"
          description="Capture tricky questions, your wrong attempt, and the right reasoning to turn weak spots into strengths."
          actionLabel="Log First Mistake"
          onAction={openNew}
        />
      ) : (
        <div className="space-y-4">
          {data.filtered.map((m, idx) => {
            const subj = m.subject_id != null ? data.subjectMap.get(m.subject_id) : null;
            const ch = m.chapter_id != null ? data.chapterMap.get(m.chapter_id) : null;
            const linkedTest = m.test_id != null ? data.testMap.get(m.test_id) : null;
            const stripColor = subj?.color || 'var(--vx-danger)';

            return (
              <AppCard
                key={m.id}
                className="vx-animate-stagger relative overflow-hidden space-y-3"
                style={{ animationDelay: `${getStaggerDelayMs(idx)}ms` }}
              >
                <div
                  className="absolute inset-y-0 left-0 w-1"
                  style={{
                    backgroundColor: m.is_mastered === 1 ? 'var(--vx-success)' : stripColor,
                  }}
                />
                <div className="pl-2 flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--vx-text-secondary)]">
                    {subj ? (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--vx-text-primary)]">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: subj.color }}
                        />
                        {subj.name}
                      </span>
                    ) : null}
                    {ch ? <span>{ch.name}</span> : null}
                    <AppChip color="var(--vx-warning)">{CATEGORY_LABELS[m.category]}</AppChip>
                    {linkedTest ? <span>Test: {linkedTest.title}</span> : null}
                    <AppChip color={m.is_mastered === 1 ? 'var(--vx-success)' : 'var(--vx-danger)'}>
                      {m.is_mastered === 1 ? 'Mastered' : 'Needs Review'}
                    </AppChip>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <TonalButton
                      type="button"
                      tone={m.is_mastered === 1 ? 'primary' : 'success'}
                      className="!px-3 !py-1.5 text-xs"
                      onClick={() => handleToggleMastered(m)}
                    >
                      {m.is_mastered === 1 ? (
                        <RotateCcw className="h-3.5 w-3.5" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      {m.is_mastered === 1 ? 'Unmaster' : 'Mastered'}
                    </TonalButton>
                    <IconButtonSoft onClick={() => openEdit(m)} aria-label="Edit mistake">
                      <Edit2 className="h-3.5 w-3.5" />
                    </IconButtonSoft>
                    <IconButtonSoft
                      tone="danger"
                      onClick={() => setDeleteId(m.id)}
                      aria-label="Delete mistake"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </IconButtonSoft>
                  </div>
                </div>
                <p className="pl-2 text-sm sm:text-base font-medium text-[var(--vx-text-primary)] whitespace-pre-wrap">
                  {m.question}
                </p>
                <div className="pl-2 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div
                    className="rounded-[14px] border p-3.5"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--vx-danger) 8%, transparent)',
                      borderColor: 'color-mix(in srgb, var(--vx-danger) 28%, transparent)',
                    }}
                  >
                    <div
                      className="font-semibold mb-1"
                      style={{ color: 'var(--vx-danger)' }}
                    >
                      Wrong Answer
                    </div>
                    <p className="text-[var(--vx-text-primary)] whitespace-pre-wrap">
                      {m.wrong_answer || '—'}
                    </p>
                  </div>
                  <div
                    className="rounded-[14px] border p-3.5"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--vx-success) 8%, transparent)',
                      borderColor: 'color-mix(in srgb, var(--vx-success) 28%, transparent)',
                    }}
                  >
                    <div
                      className="font-semibold mb-1"
                      style={{ color: 'var(--vx-success)' }}
                    >
                      Correct Answer
                    </div>
                    <p className="text-[var(--vx-text-primary)] whitespace-pre-wrap">
                      {m.correct_answer || '—'}
                    </p>
                  </div>
                </div>
                {m.reason ? (
                  <p className="pl-2 text-xs text-[var(--vx-text-secondary)]">
                    <span className="font-semibold text-[var(--vx-text-primary)]">Reason: </span>
                    {m.reason}
                  </p>
                ) : null}
                {m.image_blob_key ? (
                  <div className="pl-2">
                    <MistakeImagePreview blobKey={m.image_blob_key} />
                  </div>
                ) : null}
              </AppCard>
            );
          })}
        </div>
      )}

      {/* 3D Flip Card Review Mode */}
      <Modal
        open={reviewItem != null}
        title={`Flashcard Review (${(reviewIndex ?? 0) + 1} of ${data.activeForReview.length})`}
        onClose={() => setReviewIndex(null)}
        maxWidthClass="max-w-xl"
      >
        {reviewItem && (
          <div className="space-y-5">
            <div className="flex items-center justify-between text-xs text-[var(--vx-text-secondary)]">
              <AppChip color="var(--vx-warning)">{CATEGORY_LABELS[reviewItem.category]}</AppChip>
              <span className="font-mono tabular-nums">
                Reviewed {reviewItem.review_count} times
              </span>
            </div>

            <div
              className="vx-flip-scene cursor-pointer"
              onClick={() => setFlipped((f) => !f)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setFlipped((f) => !f);
                }
              }}
              aria-label="Flip flashcard to reveal answer"
            >
              <div className={`vx-flip-card min-h-[240px] ${flipped ? 'is-flipped' : ''}`}>
                {/* Front Face */}
                <div className="vx-flip-face rounded-[20px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-6 flex flex-col justify-between min-h-[240px]">
                  <span className="text-[11px] font-semibold uppercase tracking-widest text-[var(--vx-primary-soft)]">
                    Question · Tap to Flip
                  </span>
                  <div className="my-4 space-y-3">
                    <p className="text-base sm:text-lg font-semibold text-[var(--vx-text-primary)] whitespace-pre-wrap">
                      {reviewItem.question}
                    </p>
                    {reviewItem.image_blob_key ? (
                      <MistakeImagePreview blobKey={reviewItem.image_blob_key} />
                    ) : null}
                  </div>
                  <span className="text-xs text-[var(--vx-text-secondary)]">
                    Try recalling the solution before flipping.
                  </span>
                </div>

                {/* Back Face */}
                <div
                  className="vx-flip-face vx-flip-back rounded-[20px] border p-6 flex flex-col justify-between min-h-[240px]"
                  style={{
                    backgroundColor: 'var(--vx-surface-elevated)',
                    borderColor: 'color-mix(in srgb, var(--vx-success) 45%, var(--vx-border))',
                  }}
                >
                  <span
                    className="text-[11px] font-semibold uppercase tracking-widest"
                    style={{ color: 'var(--vx-success)' }}
                  >
                    Correct Answer
                  </span>
                  <div className="my-4 space-y-3">
                    <p className="text-base font-semibold text-[var(--vx-text-primary)] whitespace-pre-wrap">
                      {reviewItem.correct_answer || 'No answer saved.'}
                    </p>
                    {reviewItem.reason ? (
                      <p className="text-xs text-[var(--vx-text-secondary)] border-t border-[var(--vx-border)] pt-3">
                        <span className="font-semibold text-[var(--vx-text-primary)]">
                          Takeaway:{' '}
                        </span>
                        {reviewItem.reason}
                      </p>
                    ) : null}
                  </div>
                  <span className="text-xs text-[var(--vx-text-secondary)]">
                    Tap card to flip back to question.
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <SecondaryButton type="button" onClick={() => setFlipped((f) => !f)}>
                <RotateCcw className="h-4 w-4" />
                {flipped ? 'Show Question' : 'Flip Card'}
              </SecondaryButton>
              <div className="flex items-center gap-2">
                <TonalButton
                  type="button"
                  tone="danger"
                  onClick={() => {
                    incrementMistakeReview(reviewItem.id);
                    setFlipped(false);
                    setReviewIndex((idx) =>
                      idx != null && idx + 1 < data.activeForReview.length ? idx + 1 : null
                    );
                    onToast('Queued for more practice.', 'default');
                  }}
                >
                  Still Wrong
                </TonalButton>
                <TonalButton
                  type="button"
                  tone="success"
                  onClick={() => {
                    handleToggleMastered(reviewItem);
                    setFlipped(false);
                    setReviewIndex((idx) =>
                      idx != null && idx < data.activeForReview.length - 1 ? idx : null
                    );
                  }}
                >
                  <Check className="h-4 w-4" />
                  Got It
                </TonalButton>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Log / Edit Modal */}
      <Modal
        open={modalOpen}
        title={editing ? 'Edit Mistake' : 'Log Mistake'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div>
            <label
              htmlFor="m-q"
              className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
            >
              Question
            </label>
            <textarea
              id="m-q"
              rows={2}
              required
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="m-wrong"
                className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
              >
                Your Wrong Answer
              </label>
              <textarea
                id="m-wrong"
                rows={2}
                value={wrongAnswer}
                onChange={(e) => setWrongAnswer(e.target.value)}
                className="vx-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="m-correct"
                className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
              >
                Correct Answer
              </label>
              <textarea
                id="m-correct"
                rows={2}
                value={correctAnswer}
                onChange={(e) => setCorrectAnswer(e.target.value)}
                className="vx-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="m-cat"
                className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
              >
                Category
              </label>
              <select
                id="m-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as MistakeCategory)}
                className="vx-input w-full px-3.5 py-2.5 text-sm"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="m-test"
                className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
              >
                Linked Test (optional)
              </label>
              <select
                id="m-test"
                value={testId}
                onChange={(e) => setTestId(e.target.value)}
                className="vx-input w-full px-3.5 py-2.5 text-sm"
              >
                <option value="">None</option>
                {data.tests.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="m-subj"
                className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
              >
                Subject
              </label>
              <select
                id="m-subj"
                value={subjectId}
                onChange={(e) => {
                  setSubjectId(e.target.value);
                  setChapterId('');
                }}
                className="vx-input w-full px-3.5 py-2.5 text-sm"
              >
                <option value="">None</option>
                {data.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="m-ch"
                className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
              >
                Chapter
              </label>
              <select
                id="m-ch"
                disabled={!subjectId}
                value={chapterId}
                onChange={(e) => setChapterId(e.target.value)}
                className="vx-input w-full px-3.5 py-2.5 text-sm disabled:opacity-50"
              >
                <option value="">None</option>
                {filteredChapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label
              htmlFor="m-reason"
              className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
            >
              Reason / Takeaway
            </label>
            <input
              id="m-reason"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="What caused this mistake?"
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label
              htmlFor="m-img"
              className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
            >
              Optional Image (stored locally)
            </label>
            <input
              id="m-img"
              type="file"
              accept="image/*"
              onChange={(e) => setImageFile(e.target.files?.[0] || null)}
              className="text-xs text-[var(--vx-text-secondary)]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton type="button" onClick={() => setModalOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit">{editing ? 'Save Changes' : 'Save Mistake'}</PrimaryButton>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteId != null}
        title="Delete Mistake?"
        message="This mistake entry and any attached local image will be deleted."
        onConfirm={() => {
          if (deleteId != null) {
            void deleteMistake(deleteId).then(() => onToast('Mistake deleted.', 'success'));
          }
          setDeleteId(null);
        }}
        onCancel={() => setDeleteId(null)}
      />

      <TextImportModal
        open={importOpen}
        target="mistakes"
        onClose={() => setImportOpen(false)}
        onImported={({ summaryText }) => {
          onToast(summaryText, 'success');
        }}
      />
    </div>
  );
}

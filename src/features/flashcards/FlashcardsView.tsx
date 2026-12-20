import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCopy,
  Download,
  Edit3,
  FilePlus2,
  ImagePlus,
  Layers,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  createFlashcard,
  createFlashcardDeck,
  deleteFlashcard,
  deleteFlashcardDeck,
  listDueFlashcards,
  listFlashcardDecksWithStats,
  listFlashcards,
  reviewFlashcard,
  updateFlashcard,
  updateFlashcardDeck,
} from '../../data/repositories/flashcardsRepo';
import { listSubjects } from '../../data/repositories/subjectsRepo';
import {
  getEntityIdsByTag,
  getTagMapForType,
  listTags,
  setTagsForEntity,
} from '../../data/repositories/tagsRepo';
import { generateBlobKey, loadLocalBlob, saveLocalBlob } from '../../core/storage';
import { toLocalDateKey } from '../../core/dates';
import { copyTextToClipboard, downloadTextFile } from '../../core/textExport';
import type { Flashcard, FlashcardDeck, FlashcardRating } from '../../domain/models';
import { EmptyState } from '../../shared/components/EmptyState';
import { Modal } from '../../shared/components/Modal';
import { ConfirmDialog } from '../../shared/components/ConfirmDialog';
import { TextImportModal } from '../../shared/components/TextImportModal';
import { TagPicker } from '../../shared/components/TagPicker';
import {
  AppCard,
  AppChip,
  ColorPickerRow,
  IconButtonSoft,
  PrimaryButton,
  SecondaryButton,
  TonalButton,
} from '../../shared/components/ui';
import { triggerHaptic } from '../../core/theme/motion';

function formatCardsAsText(cards: Flashcard[]): string {
  return cards
    .map((c) => `${c.front.replace(/\r?\n/g, ' ').trim()} :: ${c.back.replace(/\r?\n/g, ' ').trim()}`)
    .join('\n');
}

function toSafeFilename(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'flashcards';
}

function FlashcardImage({ blobKey }: { blobKey: string | null }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    let objUrl: string | null = null;
    if (!blobKey) {
      setUrl(null);
      return;
    }
    void loadLocalBlob(blobKey).then((blob) => {
      if (!active || !blob) return;
      objUrl = URL.createObjectURL(blob);
      setUrl(objUrl);
    });
    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [blobKey]);

  if (!url) return null;
  return (
    <img
      src={url}
      alt="Flashcard attachment"
      className="mx-auto mt-3 max-h-40 rounded-[12px] border border-[var(--vx-border)] object-contain"
    />
  );
}

export function FlashcardsView({
  onToast,
  refreshKey,
}: {
  onToast: (msg: string, tone?: 'default' | 'success' | 'error') => void;
  refreshKey: number;
}) {
  const todayKey = toLocalDateKey();
  const [selectedDeckId, setSelectedDeckId] = useState<number | null>(null);
  const [studyMode, setStudyMode] = useState(false);
  const [studyQueue, setStudyQueue] = useState<Flashcard[]>([]);
  const [flipped, setFlipped] = useState(false);
  const [tagFilterId, setTagFilterId] = useState<number | null>(null);

  const [deckModalOpen, setDeckModalOpen] = useState(false);
  const [editingDeck, setEditingDeck] = useState<FlashcardDeck | null>(null);
  const [deckName, setDeckName] = useState('');
  const [deckDesc, setDeckDesc] = useState('');
  const [deckColor, setDeckColor] = useState('#7C5CFF');
  const [deckSubjectId, setDeckSubjectId] = useState<number | ''>('');

  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<Flashcard | null>(null);
  const [cardFront, setCardFront] = useState('');
  const [cardBack, setCardBack] = useState('');
  const [cardImageKey, setCardImageKey] = useState<string | null>(null);
  const [cardTagIds, setCardTagIds] = useState<number[]>([]);
  const [importOpen, setImportOpen] = useState(false);
  const [deckImportPickerOpen, setDeckImportPickerOpen] = useState(false);
  const [importDeckChoice, setImportDeckChoice] = useState<string>('new');
  const [newImportDeckName, setNewImportDeckName] = useState('Imported Deck');
  const [newImportDeckSubjectId, setNewImportDeckSubjectId] = useState<number | ''>('');
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'deck' | 'card'; id: number; label: string } | null>(null);

  const swipeStartX = useRef<number | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const data = useMemo(() => {
    void refreshKey;
    const decks = listFlashcardDecksWithStats(todayKey);
    const subjects = listSubjects();
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));
    const tags = listTags();
    const tagMap = getTagMapForType('flashcard');
    const selectedDeck = decks.find((d) => d.id === selectedDeckId) ?? null;
    let cards = selectedDeck ? listFlashcards(selectedDeck.id) : [];
    if (tagFilterId !== null) {
      const allowed = new Set(getEntityIdsByTag('flashcard', tagFilterId));
      cards = cards.filter((c) => allowed.has(c.id));
    }
    return { decks, subjects, subjectMap, tags, tagMap, selectedDeck, cards };
  }, [refreshKey, todayKey, selectedDeckId, tagFilterId]);

  const openNewDeck = () => {
    setEditingDeck(null);
    setDeckName('');
    setDeckDesc('');
    setDeckColor('#7C5CFF');
    setDeckSubjectId('');
    setDeckModalOpen(true);
  };

  const openEditDeck = (deck: FlashcardDeck) => {
    setEditingDeck(deck);
    setDeckName(deck.name);
    setDeckDesc(deck.description);
    setDeckColor(deck.color);
    setDeckSubjectId(deck.subject_id ?? '');
    setDeckModalOpen(true);
  };

  const handleSaveDeck = () => {
    try {
      if (editingDeck) {
        updateFlashcardDeck(editingDeck.id, {
          name: deckName,
          description: deckDesc,
          color: deckColor,
          subject_id: deckSubjectId === '' ? null : Number(deckSubjectId),
        });
        onToast('Deck updated.', 'success');
      } else {
        const created = createFlashcardDeck({
          name: deckName,
          description: deckDesc,
          color: deckColor,
          subject_id: deckSubjectId === '' ? null : Number(deckSubjectId),
        });
        setSelectedDeckId(created.id);
        onToast('Deck created.', 'success');
      }
      setDeckModalOpen(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save deck.', 'error');
    }
  };

  const openQuickTextImport = () => {
    setImportDeckChoice(data.decks.length > 0 ? String(data.decks[0].id) : 'new');
    setNewImportDeckName('Imported Deck');
    setNewImportDeckSubjectId('');
    setDeckImportPickerOpen(true);
  };

  const handleProceedDeckImport = () => {
    try {
      let targetId: number;
      if (importDeckChoice === 'new') {
        const trimmedName = newImportDeckName.trim() || 'Imported Deck';
        const created = createFlashcardDeck({
          name: trimmedName,
          description: '',
          color: '#7C5CFF',
          subject_id: newImportDeckSubjectId === '' ? null : Number(newImportDeckSubjectId),
        });
        targetId = created.id;
      } else {
        targetId = Number(importDeckChoice);
        if (!data.decks.some((d) => d.id === targetId)) {
          onToast('Please select a valid deck.', 'error');
          return;
        }
      }
      setDeckImportPickerOpen(false);
      setSelectedDeckId(targetId);
      setImportOpen(true);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to prepare deck for import.', 'error');
    }
  };

  const handleCopyDeckText = async () => {
    if (!data.selectedDeck || data.cards.length === 0) return;
    const ok = await copyTextToClipboard(formatCardsAsText(data.cards));
    onToast(
      ok ? `Copied ${data.cards.length} cards as text.` : 'Unable to copy to clipboard.',
      ok ? 'success' : 'error'
    );
  };

  const handleDownloadDeckText = () => {
    if (!data.selectedDeck || data.cards.length === 0) return;
    downloadTextFile(
      `${toSafeFilename(data.selectedDeck.name)}.txt`,
      formatCardsAsText(data.cards)
    );
    onToast(`Saved ${data.cards.length} cards to .txt file.`, 'success');
  };

  const openNewCard = () => {
    setEditingCard(null);
    setCardFront('');
    setCardBack('');
    setCardImageKey(null);
    setCardTagIds([]);
    setCardModalOpen(true);
  };

  const openEditCard = (card: Flashcard) => {
    setEditingCard(card);
    setCardFront(card.front);
    setCardBack(card.back);
    setCardImageKey(card.image_blob_key);
    setCardTagIds((data.tagMap.get(card.id) ?? []).map((t) => t.id));
    setCardModalOpen(true);
  };

  const handlePickImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const key = generateBlobKey('fcimg');
      await saveLocalBlob(key, file);
      setCardImageKey(key);
      onToast('Image attached locally.', 'success');
    } catch {
      onToast('Failed to save image.', 'error');
    }
    e.target.value = '';
  };

  const handleSaveCard = () => {
    if (!data.selectedDeck) return;
    try {
      if (editingCard) {
        updateFlashcard(editingCard.id, {
          front: cardFront,
          back: cardBack,
          image_blob_key: cardImageKey,
        });
        setTagsForEntity('flashcard', editingCard.id, cardTagIds);
        onToast('Card updated.', 'success');
      } else {
        const created = createFlashcard({
          deck_id: data.selectedDeck.id,
          front: cardFront,
          back: cardBack,
          image_blob_key: cardImageKey,
        });
        setTagsForEntity('flashcard', created.id, cardTagIds);
        onToast('Card added.', 'success');
      }
      setCardModalOpen(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save card.', 'error');
    }
  };

  const startStudy = (deckId: number, includeAll = false) => {
    const queue = includeAll
      ? listFlashcards(deckId)
      : listDueFlashcards(deckId, todayKey);
    if (queue.length === 0) {
      onToast('No cards due in this deck today.', 'default');
      return;
    }
    setSelectedDeckId(deckId);
    setStudyQueue(queue);
    setFlipped(false);
    setStudyMode(true);
  };

  const handleRate = (rating: FlashcardRating) => {
    const current = studyQueue[0];
    if (!current) return;
    reviewFlashcard(current.id, rating, todayKey);
    triggerHaptic(rating === 'again' ? 'medium' : 'light');
    setFlipped(false);
    if (rating === 'again') {
      setStudyQueue((prev) => [...prev.slice(1), current]);
    } else {
      setStudyQueue((prev) => prev.slice(1));
    }
  };

  const currentStudyCard = studyQueue[0] ?? null;

  // Study Mode UI
  if (studyMode && data.selectedDeck) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-3">
          <SecondaryButton onClick={() => setStudyMode(false)}>
            <ArrowLeft className="h-4 w-4" />
            Exit Study
          </SecondaryButton>
          <span className="font-mono text-xs font-semibold text-[var(--vx-text-secondary)]">
            {studyQueue.length} remaining
          </span>
        </div>

        {!currentStudyCard ? (
          <AppCard className="py-12 flex flex-col items-center text-center gap-4">
            <CheckCircle2 className="h-12 w-12" style={{ color: 'var(--vx-success)' }} />
            <div>
              <h2 className="text-xl font-bold text-[var(--vx-text-primary)]">
                Deck session complete
              </h2>
              <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
                All due cards in {data.selectedDeck.name} are scheduled using SM-2 intervals.
              </p>
            </div>
            <PrimaryButton onClick={() => setStudyMode(false)}>Back to Deck</PrimaryButton>
          </AppCard>
        ) : (
          <div className="mx-auto max-w-xl space-y-5">
            <div
              className="vx-flip-scene cursor-pointer select-none"
              onClick={() => {
                triggerHaptic('light');
                setFlipped((f) => !f);
              }}
              onPointerDown={(e) => {
                swipeStartX.current = e.clientX;
              }}
              onPointerUp={(e) => {
                if (swipeStartX.current === null || !flipped) {
                  swipeStartX.current = null;
                  return;
                }
                const delta = e.clientX - swipeStartX.current;
                swipeStartX.current = null;
                if (delta < -70) handleRate('again');
                else if (delta > 70) handleRate('good');
              }}
            >
              <div
                className={`vx-flip-card relative min-h-[280px] w-full ${flipped ? 'is-flipped' : ''}`}
              >
                {/* Front */}
                <div className="vx-flip-face absolute inset-0 flex flex-col items-center justify-center rounded-[24px] border border-[var(--vx-border)] bg-[var(--vx-surface)] p-8 text-center shadow-xl">
                  <span className="mb-3 text-[11px] font-semibold uppercase tracking-widest text-[var(--vx-text-disabled)]">
                    Question · Tap to flip
                  </span>
                  <p className="text-lg sm:text-xl font-semibold text-[var(--vx-text-primary)] whitespace-pre-wrap">
                    {currentStudyCard.front}
                  </p>
                  <FlashcardImage blobKey={currentStudyCard.image_blob_key} />
                </div>

                {/* Back */}
                <div
                  className="vx-flip-face vx-flip-back absolute inset-0 flex flex-col items-center justify-center rounded-[24px] border p-8 text-center shadow-xl"
                  style={{
                    borderColor: 'color-mix(in srgb, var(--vx-primary) 50%, transparent)',
                    backgroundColor: 'var(--vx-surface-elevated)',
                  }}
                >
                  <span className="mb-3 text-[11px] font-semibold uppercase tracking-widest text-[var(--vx-accent)]">
                    Answer
                  </span>
                  <p className="text-lg sm:text-xl font-semibold text-[var(--vx-text-primary)] whitespace-pre-wrap">
                    {currentStudyCard.back}
                  </p>
                </div>
              </div>
            </div>

            {flipped ? (
              <div className="space-y-2">
                <p className="text-center text-[11px] text-[var(--vx-text-disabled)]">
                  Swipe left for Again, right for Good, or pick a rating
                </p>
                <div className="grid grid-cols-4 gap-2.5">
                  <TonalButton tone="danger" onClick={() => handleRate('again')} className="py-3 text-xs">
                    Again
                  </TonalButton>
                  <TonalButton tone="warning" onClick={() => handleRate('hard')} className="py-3 text-xs">
                    Hard
                  </TonalButton>
                  <TonalButton tone="info" onClick={() => handleRate('good')} className="py-3 text-xs">
                    Good
                  </TonalButton>
                  <TonalButton tone="success" onClick={() => handleRate('easy')} className="py-3 text-xs">
                    Easy
                  </TonalButton>
                </div>
              </div>
            ) : (
              <div className="flex justify-center">
                <PrimaryButton onClick={() => setFlipped(true)} className="px-8">
                  <RotateCcw className="h-4 w-4" />
                  Show Answer
                </PrimaryButton>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // Inside a Selected Deck
  if (data.selectedDeck) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <IconButtonSoft onClick={() => setSelectedDeckId(null)} aria-label="Back to decks">
              <ArrowLeft className="h-4 w-4" />
            </IconButtonSoft>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-[var(--vx-text-primary)] truncate">
                {data.selectedDeck.name}
              </h1>
              <p className="text-xs text-[var(--vx-text-secondary)]">
                {data.selectedDeck.cardCount} cards · {data.selectedDeck.dueCount} due today
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <IconButtonSoft
              onClick={() => void handleCopyDeckText()}
              disabled={data.cards.length === 0}
              aria-label="Copy deck cards as text"
              title="Copy cards as front :: back text"
            >
              <ClipboardCopy className="h-4 w-4" />
            </IconButtonSoft>
            <IconButtonSoft
              onClick={handleDownloadDeckText}
              disabled={data.cards.length === 0}
              aria-label="Save deck cards as text file"
              title="Download cards as .txt"
            >
              <Download className="h-4 w-4" />
            </IconButtonSoft>
            <SecondaryButton onClick={() => setImportOpen(true)} className="py-2 px-3 text-xs">
              <FilePlus2 className="h-3.5 w-3.5" />
              Import text
            </SecondaryButton>
            <SecondaryButton onClick={openNewCard} className="py-2 px-3 text-xs">
              <Plus className="h-3.5 w-3.5" />
              Add card
            </SecondaryButton>
            <PrimaryButton
              onClick={() => startStudy(data.selectedDeck!.id, data.selectedDeck!.dueCount === 0)}
              disabled={data.selectedDeck.cardCount === 0}
              className="py-2 px-3.5 text-xs"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {data.selectedDeck.dueCount > 0 ? `Study (${data.selectedDeck.dueCount})` : 'Practice All'}
            </PrimaryButton>
          </div>
        </div>

        {data.tags.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <AppChip active={tagFilterId === null} onClick={() => setTagFilterId(null)}>
              All tags
            </AppChip>
            {data.tags.map((t) => (
              <AppChip
                key={t.id}
                active={tagFilterId === t.id}
                color={t.color}
                onClick={() => setTagFilterId(tagFilterId === t.id ? null : t.id)}
              >
                {t.name}
              </AppChip>
            ))}
          </div>
        ) : null}

        {data.cards.length === 0 ? (
          <div className="space-y-3">
            <EmptyState
              icon={<Layers className="h-6 w-6" />}
              title="No flashcards yet"
              description="Create cards manually or import multiple cards using question :: answer lines."
              actionLabel="Add First Card"
              onAction={openNewCard}
            />
            <div className="flex justify-center">
              <SecondaryButton onClick={() => setImportOpen(true)}>
                <FilePlus2 className="h-4 w-4" />
                Import from text
              </SecondaryButton>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {data.cards.map((card) => {
              const cardTags = data.tagMap.get(card.id) ?? [];
              const isDue = card.due_date <= todayKey;
              return (
                <AppCard key={card.id} className="flex flex-col justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[var(--vx-text-primary)] whitespace-pre-wrap">
                      {card.front}
                    </p>
                    <p className="mt-1.5 text-xs text-[var(--vx-text-secondary)] whitespace-pre-wrap">
                      {card.back}
                    </p>
                    <FlashcardImage blobKey={card.image_blob_key} />
                    {cardTags.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {cardTags.map((t) => (
                          <AppChip key={t.id} color={t.color}>
                            {t.name}
                          </AppChip>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  <div className="flex items-center justify-between border-t border-[var(--vx-border)] pt-2.5 text-[11px]">
                    <span
                      className="font-mono font-semibold"
                      style={{ color: isDue ? 'var(--vx-warning)' : 'var(--vx-success)' }}
                    >
                      {isDue ? 'Due now' : `Next: ${card.due_date}`}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <IconButtonSoft
                        className="h-7 w-7"
                        onClick={() => openEditCard(card)}
                        aria-label="Edit card"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </IconButtonSoft>
                      <IconButtonSoft
                        className="h-7 w-7"
                        tone="danger"
                        onClick={() =>
                          setDeleteTarget({ type: 'card', id: card.id, label: card.front })
                        }
                        aria-label="Delete card"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </IconButtonSoft>
                    </div>
                  </div>
                </AppCard>
              );
            })}
          </div>
        )}

        <TextImportModal
          open={importOpen}
          target="flashcards"
          contextId={data.selectedDeck.id}
          onClose={() => setImportOpen(false)}
          onImported={({ summaryText }) => onToast(`Flashcards imported: ${summaryText}`, 'success')}
        />

        <Modal
          open={cardModalOpen}
          title={editingCard ? 'Edit Flashcard' : 'Add Flashcard'}
          onClose={() => setCardModalOpen(false)}
        >
          <div className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
                Front (Question)
              </label>
              <textarea
                value={cardFront}
                onChange={(e) => setCardFront(e.target.value)}
                rows={3}
                className="vx-input w-full px-3 py-2 text-sm"
                placeholder="Prompt or question..."
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
                Back (Answer)
              </label>
              <textarea
                value={cardBack}
                onChange={(e) => setCardBack(e.target.value)}
                rows={3}
                className="vx-input w-full px-3 py-2 text-sm"
                placeholder="Answer or explanation..."
              />
            </div>
            <div className="flex items-center gap-2">
              <SecondaryButton onClick={() => fileRef.current?.click()} className="py-1.5 px-3 text-xs">
                <ImagePlus className="h-3.5 w-3.5" />
                {cardImageKey ? 'Replace image' : 'Attach image'}
              </SecondaryButton>
              {cardImageKey ? (
                <button
                  type="button"
                  onClick={() => setCardImageKey(null)}
                  className="text-xs text-[var(--vx-danger)] cursor-pointer"
                >
                  Remove
                </button>
              ) : null}
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handlePickImage(e)}
              />
            </div>
            <TagPicker selectedIds={cardTagIds} onChange={setCardTagIds} />
            <div className="flex justify-end gap-2 pt-2">
              <SecondaryButton onClick={() => setCardModalOpen(false)}>Cancel</SecondaryButton>
              <PrimaryButton onClick={handleSaveCard}>Save Card</PrimaryButton>
            </div>
          </div>
        </Modal>

        <ConfirmDialog
          open={deleteTarget !== null}
          title={deleteTarget?.type === 'deck' ? 'Delete Deck?' : 'Delete Card?'}
          message={`Delete "${deleteTarget?.label ?? ''}" permanently?`}
          confirmLabel="Delete"
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => {
            if (!deleteTarget) return;
            if (deleteTarget.type === 'deck') {
              void deleteFlashcardDeck(deleteTarget.id);
              setSelectedDeckId(null);
            } else {
              void deleteFlashcard(deleteTarget.id);
            }
            setDeleteTarget(null);
            onToast('Deleted.', 'success');
          }}
        />
      </div>
    );
  }

  // Decks List View
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--vx-text-primary)]">Flashcards</h1>
          <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
            Spaced repetition decks powered locally by SM-2 scheduling
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SecondaryButton onClick={openQuickTextImport}>
            <FilePlus2 className="h-4 w-4" />
            Import Text
          </SecondaryButton>
          <PrimaryButton onClick={openNewDeck}>
            <Plus className="h-4 w-4" />
            New Deck
          </PrimaryButton>
        </div>
      </div>

      {data.decks.length === 0 ? (
        <div className="space-y-3">
          <EmptyState
            icon={<Layers className="h-6 w-6" />}
            title="No flashcard decks yet"
            description="Create a deck linked to a subject, or jump straight in by pasting question :: answer lines."
            actionLabel="Create First Deck"
            onAction={openNewDeck}
          />
          <div className="flex justify-center">
            <SecondaryButton onClick={openQuickTextImport}>
              <FilePlus2 className="h-4 w-4" />
              Import from text
            </SecondaryButton>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.decks.map((deck) => {
            const subj = deck.subject_id ? data.subjectMap.get(deck.subject_id) : null;
            return (
              <AppCard key={deck.id} className="flex flex-col justify-between gap-4">
                <div
                  className="cursor-pointer"
                  onClick={() => setSelectedDeckId(deck.id)}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-[12px]"
                      style={{
                        backgroundColor: `color-mix(in srgb, ${deck.color} 18%, transparent)`,
                        color: deck.color,
                      }}
                    >
                      <Layers className="h-5 w-5" />
                    </div>
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <IconButtonSoft
                        className="h-7 w-7"
                        onClick={() => openEditDeck(deck)}
                        aria-label="Edit deck"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </IconButtonSoft>
                      <IconButtonSoft
                        className="h-7 w-7"
                        tone="danger"
                        onClick={() =>
                          setDeleteTarget({ type: 'deck', id: deck.id, label: deck.name })
                        }
                        aria-label="Delete deck"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </IconButtonSoft>
                    </div>
                  </div>
                  <h3 className="mt-3 text-base font-bold text-[var(--vx-text-primary)] truncate">
                    {deck.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--vx-text-secondary)] truncate">
                    {subj ? subj.name : deck.description || 'General deck'}
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-[var(--vx-border)] pt-3">
                  <div className="text-xs">
                    <span className="font-mono font-bold text-[var(--vx-text-primary)]">
                      {deck.cardCount}
                    </span>{' '}
                    <span className="text-[var(--vx-text-secondary)]">cards</span>
                    {deck.dueCount > 0 ? (
                      <span
                        className="ml-2 font-mono font-bold"
                        style={{ color: 'var(--vx-warning)' }}
                      >
                        {deck.dueCount} due
                      </span>
                    ) : null}
                  </div>
                  <TonalButton
                    tone={deck.dueCount > 0 ? 'primary' : 'success'}
                    className="py-1.5 px-3 text-xs"
                    disabled={deck.cardCount === 0}
                    onClick={() => startStudy(deck.id, deck.dueCount === 0)}
                  >
                    {deck.dueCount > 0 ? 'Study' : 'Open'}
                  </TonalButton>
                </div>
              </AppCard>
            );
          })}
        </div>
      )}

      <Modal
        open={deckModalOpen}
        title={editingDeck ? 'Edit Deck' : 'New Flashcard Deck'}
        onClose={() => setDeckModalOpen(false)}
      >
        <div className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
              Deck Name
            </label>
            <input
              type="text"
              value={deckName}
              onChange={(e) => setDeckName(e.target.value)}
              placeholder="e.g., Physics Formulas"
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
              Description
            </label>
            <input
              type="text"
              value={deckDesc}
              onChange={(e) => setDeckDesc(e.target.value)}
              placeholder="Optional description"
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
              Subject
            </label>
            <select
              value={deckSubjectId}
              onChange={(e) =>
                setDeckSubjectId(e.target.value === '' ? '' : Number(e.target.value))
              }
              className="vx-input w-full px-3 py-2.5 text-sm"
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
            <label className="mb-1.5 block text-xs font-medium text-[var(--vx-text-secondary)]">
              Color
            </label>
            <ColorPickerRow value={deckColor} onChange={setDeckColor} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton onClick={() => setDeckModalOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton onClick={handleSaveDeck}>Save Deck</PrimaryButton>
          </div>
        </div>
      </Modal>

      <Modal
        open={deckImportPickerOpen}
        title="Import Flashcards from Text"
        onClose={() => setDeckImportPickerOpen(false)}
      >
        <div className="space-y-4">
          <p className="text-xs text-[var(--vx-text-secondary)]">
            Choose an existing deck or create a new one, then paste or load your question :: answer lines.
          </p>
          <div className="space-y-2.5">
            {data.decks.length > 0 ? (
              <label className="flex items-center gap-2.5 rounded-[12px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-3.5 py-2.5 cursor-pointer">
                <input
                  type="radio"
                  name="import-deck-mode"
                  checked={importDeckChoice !== 'new'}
                  onChange={() => setImportDeckChoice(String(data.decks[0].id))}
                />
                <span className="text-sm font-medium text-[var(--vx-text-primary)]">
                  Add to existing deck
                </span>
              </label>
            ) : null}
            {data.decks.length > 0 && importDeckChoice !== 'new' ? (
              <select
                value={importDeckChoice}
                onChange={(e) => setImportDeckChoice(e.target.value)}
                className="vx-input w-full px-3 py-2.5 text-sm"
                aria-label="Target flashcard deck"
              >
                {data.decks.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.cardCount} cards)
                  </option>
                ))}
              </select>
            ) : null}

            <label className="flex items-center gap-2.5 rounded-[12px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-3.5 py-2.5 cursor-pointer">
              <input
                type="radio"
                name="import-deck-mode"
                checked={importDeckChoice === 'new'}
                onChange={() => setImportDeckChoice('new')}
              />
              <span className="text-sm font-medium text-[var(--vx-text-primary)]">
                Create a new deck
              </span>
            </label>

            {importDeckChoice === 'new' ? (
              <div className="space-y-3 pt-1">
                <div>
                  <label
                    htmlFor="import-new-deck-name"
                    className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]"
                  >
                    New Deck Name
                  </label>
                  <input
                    id="import-new-deck-name"
                    type="text"
                    value={newImportDeckName}
                    onChange={(e) => setNewImportDeckName(e.target.value)}
                    placeholder="Imported Deck"
                    className="vx-input w-full px-3.5 py-2.5 text-sm"
                  />
                </div>
                {data.subjects.length > 0 ? (
                  <div>
                    <label
                      htmlFor="import-new-deck-subject"
                      className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]"
                    >
                      Subject (optional)
                    </label>
                    <select
                      id="import-new-deck-subject"
                      value={newImportDeckSubjectId}
                      onChange={(e) =>
                        setNewImportDeckSubjectId(
                          e.target.value === '' ? '' : Number(e.target.value)
                        )
                      }
                      className="vx-input w-full px-3 py-2.5 text-sm"
                    >
                      <option value="">None</option>
                      {data.subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton onClick={() => setDeckImportPickerOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton onClick={handleProceedDeckImport}>
              <FilePlus2 className="h-4 w-4" />
              Continue to Text Import
            </PrimaryButton>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete Deck?"
        message={`Delete "${deleteTarget?.label ?? ''}" and all cards inside it?`}
        confirmLabel="Delete"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          void deleteFlashcardDeck(deleteTarget.id);
          setDeleteTarget(null);
          onToast('Deck deleted.', 'success');
        }}
      />
    </div>
  );
}

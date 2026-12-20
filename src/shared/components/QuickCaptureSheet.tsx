import { useEffect, useState } from 'react';
import { AlertTriangle, FileText, Layers, Map as MapIcon } from 'lucide-react';
import { Modal } from './Modal';
import { PrimaryButton, SecondaryButton } from './ui';
import { createNote } from '../../data/repositories/notesRepo';
import { createMistake } from '../../data/repositories/mistakesRepo';
import {
  createFlashcard,
  createFlashcardDeck,
  listFlashcardDecks,
} from '../../data/repositories/flashcardsRepo';
import {
  createMilestone,
  createPhase,
  createRoadmap,
  createRoadmapTask,
  listMilestones,
  listPhases,
  listRoadmaps,
} from '../../data/repositories/roadmapRepo';
import { listSubjects } from '../../data/repositories/subjectsRepo';
import { addDays, toLocalDateKey } from '../../core/dates';
import { triggerHaptic } from '../../core/theme/motion';

type CaptureMode = 'note' | 'task' | 'mistake' | 'flashcard';

export function QuickCaptureSheet({
  open,
  onClose,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  onToast: (msg: string, tone?: 'default' | 'success' | 'error') => void;
}) {
  const [mode, setMode] = useState<CaptureMode>('note');
  const [primaryText, setPrimaryText] = useState('');
  const [secondaryText, setSecondaryText] = useState('');
  const [subjectId, setSubjectId] = useState<number | ''>('');
  const [dueDate, setDueDate] = useState(toLocalDateKey());

  const subjects = open ? listSubjects() : [];

  useEffect(() => {
    if (!open) {
      setPrimaryText('');
      setSecondaryText('');
      setSubjectId('');
      setDueDate(toLocalDateKey());
    }
  }, [open]);

  const handleSave = () => {
    const first = primaryText.trim();
    if (!first) {
      onToast('Please enter content before saving.', 'error');
      return;
    }

    const subjId = subjectId === '' ? null : Number(subjectId);

    if (mode === 'note') {
      createNote({
        title: first,
        body: secondaryText.trim(),
        subject_id: subjId,
        tags: '',
      });
      onToast('Note captured.', 'success');
    } else if (mode === 'task') {
      let roadmaps = listRoadmaps();
      if (roadmaps.length === 0) {
        const today = toLocalDateKey();
        const rm = createRoadmap({
          title: 'Study Roadmap',
          goal: 'Quick captured study tasks',
          start_date: today,
          end_date: addDays(today, 30),
        });
        roadmaps = [rm];
      }
      const rm = roadmaps[0];
      let phases = listPhases(rm.id);
      if (phases.length === 0) {
        phases = [
          createPhase({
            roadmap_id: rm.id,
            name: 'Inbox',
            start_date: rm.start_date,
            end_date: rm.end_date,
          }),
        ];
      }
      let milestones = listMilestones(phases[0].id);
      if (milestones.length === 0) {
        milestones = [
          createMilestone({
            phase_id: phases[0].id,
            title: 'Quick Tasks',
            target_date: rm.end_date,
          }),
        ];
      }
      createRoadmapTask({
        milestone_id: milestones[0].id,
        title: first,
        notes: secondaryText.trim(),
        subject_id: subjId,
        due_date: dueDate || null,
        priority: 'medium',
        estimated_minutes: 30,
      });
      onToast('Roadmap task captured.', 'success');
    } else if (mode === 'mistake') {
      createMistake({
        question: first,
        correct_answer: secondaryText.trim(),
        wrong_answer: '',
        reason: '',
        category: 'concept_gap',
        subject_id: subjId,
      });
      onToast('Mistake captured.', 'success');
    } else if (mode === 'flashcard') {
      if (!secondaryText.trim()) {
        onToast('Add an answer for the back of the flashcard.', 'error');
        return;
      }
      let decks = listFlashcardDecks();
      if (decks.length === 0) {
        decks = [createFlashcardDeck({ name: 'Quick Capture', subject_id: subjId })];
      }
      createFlashcard({
        deck_id: decks[0].id,
        front: first,
        back: secondaryText.trim(),
      });
      onToast('Flashcard captured.', 'success');
    }

    triggerHaptic('success');
    onClose();
  };

  const tabs: { key: CaptureMode; label: string; icon: typeof FileText; color: string }[] = [
    { key: 'note', label: 'Note', icon: FileText, color: 'var(--vx-info)' },
    { key: 'task', label: 'Task', icon: MapIcon, color: 'var(--vx-primary)' },
    { key: 'mistake', label: 'Mistake', icon: AlertTriangle, color: 'var(--vx-danger)' },
    { key: 'flashcard', label: 'Card', icon: Layers, color: 'var(--vx-success)' },
  ];

  return (
    <Modal open={open} title="Quick Capture" onClose={onClose} maxWidthClass="max-w-md">
      <div className="space-y-4">
        <div className="grid grid-cols-4 gap-2">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = mode === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  setMode(t.key);
                }}
                className="vx-btn-press flex flex-col items-center gap-1 rounded-[14px] border px-2 py-2.5 text-xs font-semibold cursor-pointer"
                style={{
                  borderColor: active ? t.color : 'var(--vx-border)',
                  backgroundColor: active
                    ? `color-mix(in srgb, ${t.color} 16%, transparent)`
                    : 'var(--vx-surface-elevated)',
                  color: active ? t.color : 'var(--vx-text-secondary)',
                }}
              >
                <Icon className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        <input
          type="text"
          value={primaryText}
          onChange={(e) => setPrimaryText(e.target.value)}
          placeholder={
            mode === 'note'
              ? 'Note title...'
              : mode === 'task'
              ? 'What needs to get done?'
              : mode === 'mistake'
              ? 'Question or problem...'
              : 'Front (question)...'
          }
          className="vx-input w-full px-3.5 py-2.5 text-sm"
          autoFocus
        />

        <textarea
          value={secondaryText}
          onChange={(e) => setSecondaryText(e.target.value)}
          rows={3}
          placeholder={
            mode === 'note'
              ? 'Details (optional)...'
              : mode === 'task'
              ? 'Notes (optional)...'
              : mode === 'mistake'
              ? 'Correct answer (optional)...'
              : 'Back (answer)...'
          }
          className="vx-input w-full resize-none px-3.5 py-2.5 text-sm"
        />

        <div className="grid grid-cols-2 gap-2.5">
          <select
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value === '' ? '' : Number(e.target.value))}
            className="vx-input px-3 py-2 text-xs"
          >
            <option value="">No subject</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          {mode === 'task' ? (
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="vx-input px-3 py-2 text-xs"
            />
          ) : (
            <div />
          )}
        </div>

        <div className="flex justify-end gap-2">
          <SecondaryButton onClick={onClose}>Cancel</SecondaryButton>
          <PrimaryButton onClick={handleSave}>Save</PrimaryButton>
        </div>
      </div>
    </Modal>
  );
}

import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { Modal } from './Modal';
import { PrimaryButton, SecondaryButton } from './ui';
import { saveRitual } from '../../data/repositories/progressRepo';
import { triggerHaptic } from '../../core/theme/motion';

export function RitualModal({
  open,
  kind,
  onClose,
  onSaved,
}: {
  open: boolean;
  kind: 'morning' | 'evening';
  onClose: () => void;
  onSaved: (xpMsg: string) => void;
}) {
  const [planNote, setPlanNote] = useState('');
  const [whereNote, setWhereNote] = useState('');
  const [rating, setRating] = useState(4);

  const handleSave = () => {
    const res = saveRitual({
      kind,
      plan_note: planNote,
      where_note: whereNote,
      rating: kind === 'evening' ? rating : null,
    });
    triggerHaptic('success');
    onSaved(
      res.awarded
        ? `${kind === 'morning' ? 'Morning' : 'Evening'} ritual saved (+15 XP).`
        : `${kind === 'morning' ? 'Morning' : 'Evening'} ritual updated.`
    );
    setPlanNote('');
    setWhereNote('');
    onClose();
  };

  return (
    <Modal
      open={open}
      title={kind === 'morning' ? 'Morning Ritual' : 'Evening Check-in'}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2.5 text-xs text-[var(--vx-text-secondary)]">
          {kind === 'morning' ? (
            <Sun className="h-4 w-4" style={{ color: 'var(--vx-warning)' }} />
          ) : (
            <Moon className="h-4 w-4" style={{ color: 'var(--vx-accent)' }} />
          )}
          <span>
            {kind === 'morning'
              ? 'Under 30 seconds: confirm your top priority and where you will study.'
              : 'Under 30 seconds: note what moved forward and rate your focus.'}
          </span>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
            {kind === 'morning' ? "Today's main priority" : 'What got done today?'}
          </label>
          <input
            type="text"
            value={planNote}
            onChange={(e) => setPlanNote(e.target.value)}
            placeholder={
              kind === 'morning'
                ? 'e.g., Finish Electrostatics revision & 20 MCQs'
                : 'e.g., Completed 2 chapters and cleared 3 revisions'
            }
            className="vx-input w-full px-3.5 py-2.5 text-sm"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
            {kind === 'morning' ? 'When & where?' : 'One line for tomorrow'}
          </label>
          <input
            type="text"
            value={whereNote}
            onChange={(e) => setWhereNote(e.target.value)}
            placeholder={
              kind === 'morning'
                ? 'e.g., 8:00 AM at study desk, phone in another room'
                : 'e.g., Start with the weakest problem set first'
            }
            className="vx-input w-full px-3.5 py-2.5 text-sm"
          />
        </div>

        {kind === 'evening' ? (
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--vx-text-secondary)]">
              Day rating (1 to 5)
            </label>
            <div className="grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  className={`rounded-[12px] border py-2 font-mono text-sm font-bold cursor-pointer ${
                    rating === n
                      ? 'border-[var(--vx-primary)] bg-[var(--vx-primary)]/20 text-[var(--vx-primary-soft)]'
                      : 'border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] text-[var(--vx-text-secondary)]'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div className="flex justify-end gap-2 pt-2">
          <SecondaryButton onClick={onClose}>Cancel</SecondaryButton>
          <PrimaryButton onClick={handleSave}>Save (+15 XP)</PrimaryButton>
        </div>
      </div>
    </Modal>
  );
}

import { useMemo, useState } from 'react';
import { Edit3, Plus, Tag as TagIcon, Trash2 } from 'lucide-react';
import {
  createTag,
  deleteTag,
  listTagsWithCounts,
  updateTag,
} from '../../data/repositories/tagsRepo';
import type { Tag } from '../../domain/models';
import {
  AppCard,
  ColorPickerRow,
  IconButtonSoft,
  PrimaryButton,
  SecondaryButton,
} from '../../shared/components/ui';
import { Modal } from '../../shared/components/Modal';
import { EmptyState } from '../../shared/components/EmptyState';

export function TagsManagerView({
  onToast,
  refreshKey,
}: {
  onToast: (msg: string, tone?: 'default' | 'success' | 'error') => void;
  refreshKey: number;
}) {
  const tags = useMemo(() => {
    void refreshKey;
    return listTagsWithCounts();
  }, [refreshKey]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Tag | null>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState('#7C5CFF');

  const openNew = () => {
    setEditing(null);
    setName('');
    setColor('#7C5CFF');
    setModalOpen(true);
  };

  const openEdit = (t: Tag) => {
    setEditing(t);
    setName(t.name);
    setColor(t.color);
    setModalOpen(true);
  };

  const handleSave = () => {
    try {
      if (editing) {
        updateTag(editing.id, name, color);
        onToast('Tag updated.', 'success');
      } else {
        createTag(name, color);
        onToast('Tag created.', 'success');
      }
      setModalOpen(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save tag.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--vx-text-primary)]">Tag Manager</h1>
          <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
            Shared tags across notes, roadmap tasks, mistakes, flashcards, and PDFs
          </p>
        </div>
        <PrimaryButton onClick={openNew}>
          <Plus className="h-4 w-4" />
          New Tag
        </PrimaryButton>
      </div>

      {tags.length === 0 ? (
        <EmptyState
          icon={<TagIcon className="h-6 w-6" />}
          title="No tags created yet"
          description="Create reusable tags to cross-filter items across VAIXJA."
          actionLabel="Create Tag"
          onAction={openNew}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {tags.map((tag) => (
            <AppCard key={tag.id} className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="h-4 w-4 shrink-0 rounded-full"
                  style={{ backgroundColor: tag.color }}
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[var(--vx-text-primary)]">
                    {tag.name}
                  </p>
                  <p className="text-xs text-[var(--vx-text-secondary)]">
                    {tag.usageCount} linked item{tag.usageCount === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <IconButtonSoft className="h-8 w-8" onClick={() => openEdit(tag)} aria-label="Edit tag">
                  <Edit3 className="h-3.5 w-3.5" />
                </IconButtonSoft>
                <IconButtonSoft
                  className="h-8 w-8"
                  tone="danger"
                  onClick={() => {
                    deleteTag(tag.id);
                    onToast('Tag deleted.', 'success');
                  }}
                  aria-label="Delete tag"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </IconButtonSoft>
              </div>
            </AppCard>
          ))}
        </div>
      )}

      <Modal open={modalOpen} title={editing ? 'Edit Tag' : 'New Tag'} onClose={() => setModalOpen(false)}>
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
              Tag Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., high-yield"
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--vx-text-secondary)]">
              Color
            </label>
            <ColorPickerRow value={color} onChange={setColor} />
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setModalOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton onClick={handleSave}>Save Tag</PrimaryButton>
          </div>
        </div>
      </Modal>
    </div>
  );
}

import { useState } from 'react';
import { Plus, Tag as TagIcon } from 'lucide-react';
import { createTag, listTags } from '../../data/repositories/tagsRepo';
import { AppChip } from './ui';

export function TagPicker({
  selectedIds,
  onChange,
}: {
  selectedIds: number[];
  onChange: (nextIds: number[]) => void;
}) {
  const [newName, setNewName] = useState('');
  const tags = listTags();

  const toggle = (id: number) => {
    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter((x) => x !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  };

  const handleQuickAdd = () => {
    const clean = newName.trim();
    if (!clean) return;
    const tag = createTag(clean);
    if (!selectedIds.includes(tag.id)) {
      onChange([...selectedIds, tag.id]);
    }
    setNewName('');
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--vx-text-secondary)]">
        <TagIcon className="h-3.5 w-3.5" />
        Tags
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {tags.map((tag) => {
          const active = selectedIds.includes(tag.id);
          return (
            <AppChip
              key={tag.id}
              active={active}
              color={tag.color}
              onClick={() => toggle(tag.id)}
            >
              {tag.name}
            </AppChip>
          );
        })}
        <div className="inline-flex items-center gap-1">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleQuickAdd();
              }
            }}
            placeholder="New tag"
            className="vx-input w-24 px-2 py-1 text-xs"
          />
          <button
            type="button"
            onClick={handleQuickAdd}
            aria-label="Add tag"
            className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] text-[var(--vx-text-secondary)] hover:text-[var(--vx-primary)] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

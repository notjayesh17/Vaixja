import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Calendar,
  Clock,
  FileText,
  Layers,
  Map as MapIcon,
  Search,
  Trash2,
  Trophy,
} from 'lucide-react';
import { Modal } from './Modal';
import {
  addRecentSearch,
  clearRecentSearches,
  getRecentSearches,
  globalSearch,
  type SearchResultItem,
  type SearchResultType,
} from '../../data/repositories/searchRepo';
import type { RouteKey } from '../../domain/models';

const GROUP_LABELS: Record<SearchResultType, { label: string; icon: typeof Search }> = {
  subject: { label: 'Subjects', icon: BookOpen },
  chapter: { label: 'Chapters', icon: BookOpen },
  topic: { label: 'Topics', icon: BookOpen },
  roadmap_task: { label: 'Roadmap Tasks', icon: MapIcon },
  task: { label: 'Tasks', icon: MapIcon },
  note: { label: 'Notes', icon: FileText },
  flashcard: { label: 'Flashcards', icon: Layers },
  mistake: { label: 'Mistakes', icon: AlertTriangle },
  exam: { label: 'Exams', icon: Calendar },
  mock_attempt: { label: 'Mock Attempts', icon: BarChart3 },
  reward_vault: { label: 'Reward Vault', icon: Trophy },
};

function HighlightText({ text, query }: { text: string; query: string }) {
  const clean = query.trim();
  if (!clean) return <>{text}</>;
  const lower = text.toLowerCase();
  const qLower = clean.toLowerCase();
  const idx = lower.indexOf(qLower);
  if (idx === -1) return <>{text}</>;
  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + clean.length);
  const after = text.slice(idx + clean.length);
  return (
    <>
      {before}
      <mark
        className="rounded px-0.5 font-semibold"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--vx-accent) 28%, transparent)',
          color: 'var(--vx-text-primary)',
        }}
      >
        {match}
      </mark>
      {after}
    </>
  );
}

export function GlobalSearchModal({
  open,
  onClose,
  onNavigate,
}: {
  open: boolean;
  onClose: () => void;
  onNavigate: (route: RouteKey) => void;
}) {
  const [query, setQuery] = useState('');
  const [recents, setRecents] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setRecents(getRecentSearches());
      setTimeout(() => inputRef.current?.focus(), 60);
    } else {
      setQuery('');
    }
  }, [open]);

  const results = useMemo(() => globalSearch(query), [query]);
  const nonEmptyGroups = useMemo(
    () =>
      (Object.keys(results) as SearchResultType[]).filter((k) => results[k].length > 0),
    [results]
  );

  const handleSelect = (item: SearchResultItem) => {
    if (query.trim()) {
      setRecents(addRecentSearch(query));
    }
    onNavigate(item.route);
    onClose();
  };

  const handleRecentClick = (term: string) => {
    setQuery(term);
    inputRef.current?.focus();
  };

  const handleClearRecents = () => {
    clearRecentSearches();
    setRecents([]);
  };

  return (
    <Modal open={open} title="Search Everything" onClose={onClose} maxWidthClass="max-w-2xl">
      <div className="space-y-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--vx-text-disabled)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search subjects, chapters, tasks, notes, flashcards, mistakes, exams..."
            className="vx-input w-full py-2.5 pl-10 pr-4 text-sm"
          />
        </div>

        {!query.trim() ? (
          <div className="space-y-3">
            {recents.length > 0 ? (
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vx-text-disabled)]">
                    Recent searches
                  </span>
                  <button
                    type="button"
                    onClick={handleClearRecents}
                    className="inline-flex items-center gap-1 text-[11px] text-[var(--vx-text-secondary)] hover:text-[var(--vx-danger)] cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                    Clear
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {recents.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => handleRecentClick(term)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-3 py-1.5 text-xs text-[var(--vx-text-primary)] hover:border-[var(--vx-primary)] cursor-pointer"
                    >
                      <Clock className="h-3 w-3 text-[var(--vx-text-disabled)]" />
                      {term}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="py-8 text-center text-xs text-[var(--vx-text-secondary)]">
                Search runs 100% locally across your SQLite database and full-text notes index.
              </p>
            )}
          </div>
        ) : nonEmptyGroups.length === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--vx-text-secondary)]">
            No matches found for &ldquo;{query.trim()}&rdquo;.
          </p>
        ) : (
          <div className="max-h-96 overflow-y-auto space-y-4 pr-1">
            {nonEmptyGroups.map((groupKey) => {
              const cfg = GROUP_LABELS[groupKey];
              const Icon = cfg.icon;
              return (
                <div key={groupKey} className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--vx-text-disabled)]">
                    <Icon className="h-3.5 w-3.5" />
                    {cfg.label}
                  </div>
                  <div className="space-y-1">
                    {results[groupKey].map((item) => (
                      <button
                        key={`${item.type}_${item.id}`}
                        type="button"
                        onClick={() => handleSelect(item)}
                        className="w-full text-left rounded-[12px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-3.5 py-2.5 hover:border-[var(--vx-primary)] transition-colors cursor-pointer"
                      >
                        <p className="truncate text-sm font-medium text-[var(--vx-text-primary)]">
                          <HighlightText text={item.title} query={query} />
                        </p>
                        <p className="mt-0.5 truncate text-xs text-[var(--vx-text-secondary)]">
                          <HighlightText text={item.subtitle} query={query} />
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}

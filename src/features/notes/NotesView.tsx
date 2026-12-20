import { useMemo, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import {
  Edit2,
  FileText,
  FileUp,
  Pin,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  createNote,
  deleteNote,
  listAllNoteTags,
  listNotes,
  toggleNotePinned,
  updateNote,
  type NoteSortOption,
} from '../../data/repositories/notesRepo';
import {
  createPdfDocument,
  deletePdfDocument,
  listPdfDocuments,
} from '../../data/repositories/pdfsRepo';
import { listChapters, listSubjects } from '../../data/repositories/subjectsRepo';
import { evaluateAndUnlockAchievements } from '../../data/repositories/achievementsRepo';
import { generateBlobKey, saveLocalBlob } from '../../core/storage';
import { formatBytes, formatShortDate, isoToLocalDateKey } from '../../core/dates';
import type { Achievement, Note, PdfDocument } from '../../domain/models';
import { Modal } from '../../shared/components/Modal';
import { ConfirmDialog } from '../../shared/components/ConfirmDialog';
import { EmptyState } from '../../shared/components/EmptyState';
import {
  AppCard,
  AppChip,
  IconButtonSoft,
  PrimaryButton,
  ProgressBar,
  SecondaryButton,
} from '../../shared/components/ui';
import { getStaggerDelayMs } from '../../core/theme/motion';
import { PdfViewer } from './PdfViewer';

pdfjsLib.GlobalWorkerOptions.workerSrc = '/wasm/pdf.worker.min.mjs';

export function NotesView({
  onToast,
  onAchievementUnlocked,
  refreshKey,
}: {
  onToast: (msg: string, tone?: 'default' | 'success' | 'error') => void;
  onAchievementUnlocked?: (items: Achievement[]) => void;
  refreshKey: number;
}) {
  const [tab, setTab] = useState<'notes' | 'pdfs'>('notes');
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [tagFilter, setTagFilter] = useState('');
  const [sort, setSort] = useState<NoteSortOption>('updated_desc');

  const data = useMemo(() => {
    void refreshKey;
    const subjects = listSubjects();
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));
    const chapters = listChapters();
    const chapterMap = new Map(chapters.map((c) => [c.id, c]));
    const notes = listNotes({
      search,
      subjectId: subjectFilter === 'all' ? null : Number(subjectFilter),
      tag: tagFilter || undefined,
      sort,
    });
    const sortedNotes = [...notes].sort((a, b) => b.is_pinned - a.is_pinned);
    const tags = listAllNoteTags();
    const pdfs = listPdfDocuments();
    return { subjects, subjectMap, chapters, chapterMap, notes: sortedNotes, tags, pdfs };
  }, [refreshKey, search, sort, subjectFilter, tagFilter]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Note | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tags, setTags] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [chapterId, setChapterId] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'note' | 'pdf';
    id: number;
    title: string;
  } | null>(null);

  const [activePdf, setActivePdf] = useState<PdfDocument | null>(null);
  const [importingPdf, setImportingPdf] = useState(false);

  const openNewNote = () => {
    setEditing(null);
    setTitle('');
    setBody('');
    setTags('');
    setSubjectId('');
    setChapterId('');
    setIsPinned(false);
    setModalOpen(true);
  };

  const openEditNote = (n: Note) => {
    setEditing(n);
    setTitle(n.title);
    setBody(n.body);
    setTags(n.tags);
    setSubjectId(n.subject_id != null ? String(n.subject_id) : '');
    setChapterId(n.chapter_id != null ? String(n.chapter_id) : '');
    setIsPinned(n.is_pinned === 1);
    setModalOpen(true);
  };

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        subject_id: subjectId ? Number(subjectId) : null,
        chapter_id: chapterId ? Number(chapterId) : null,
        title,
        body,
        tags,
        is_pinned: isPinned,
      };
      if (editing) {
        updateNote(editing.id, payload);
        onToast('Note updated.', 'success');
      } else {
        createNote(payload);
        const unlocked = evaluateAndUnlockAchievements();
        if (unlocked.length > 0 && onAchievementUnlocked) {
          onAchievementUnlocked(unlocked);
        } else if (unlocked.length > 0) {
          onToast(`Achievement unlocked: ${unlocked.map((u) => u.title).join(', ')}`, 'success');
        } else {
          onToast('Note created.', 'success');
        }
      }
      setModalOpen(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not save note.', 'error');
    }
  };

  const handleImportPdf = async (file: File | undefined) => {
    if (!file) return;
    setImportingPdf(true);
    try {
      const blobKey = generateBlobKey('pdf');
      await saveLocalBlob(blobKey, file);
      let pageCount = 1;
      try {
        const buffer = await file.arrayBuffer();
        const task = pdfjsLib.getDocument({ data: buffer });
        const pdf = await task.promise;
        pageCount = pdf.numPages;
        await task.destroy();
      } catch {
        pageCount = 1;
      }
      const created = createPdfDocument({
        subject_id: subjectFilter !== 'all' ? Number(subjectFilter) : null,
        title: file.name.replace(/\.pdf$/i, ''),
        file_name: file.name,
        blob_key: blobKey,
        file_size: file.size,
        page_count: pageCount,
      });
      onToast(`Imported "${created.title}" (${pageCount} pages).`, 'success');
    } catch {
      onToast('Could not import PDF file.', 'error');
    } finally {
      setImportingPdf(false);
    }
  };

  const filteredChapters = subjectId
    ? data.chapters.filter((c) => c.subject_id === Number(subjectId))
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--vx-text-primary)]">
            Notes & PDFs
          </h1>
          <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
            Full-text searchable masonry notes and offline PDF reader with night mode.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          {tab === 'notes' ? (
            <PrimaryButton type="button" onClick={openNewNote}>
              <Plus className="h-4 w-4" />
              New Note
            </PrimaryButton>
          ) : (
            <label
              className="vx-btn-press inline-flex items-center justify-center gap-2 rounded-[14px] px-4 py-2.5 text-sm font-semibold text-white cursor-pointer"
              style={{
                backgroundImage: 'var(--vx-brand-gradient)',
                boxShadow: '0 6px 20px var(--vx-glow)',
              }}
            >
              <FileUp className="h-4 w-4" />
              {importingPdf ? 'Importing...' : 'Import PDF'}
              <input
                type="file"
                accept="application/pdf,.pdf"
                className="sr-only"
                disabled={importingPdf}
                onChange={(e) => {
                  void handleImportPdf(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2">
        <AppChip active={tab === 'notes'} onClick={() => setTab('notes')}>
          Notes ({data.notes.length})
        </AppChip>
        <AppChip active={tab === 'pdfs'} onClick={() => setTab('pdfs')}>
          PDF Library ({data.pdfs.length})
        </AppChip>
      </div>

      {tab === 'notes' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="h-4 w-4 text-[var(--vx-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Full-text search notes..."
                aria-label="Search notes"
                className="vx-input w-full pl-10 pr-3.5 py-2.5 text-sm"
              />
            </div>
            <select
              aria-label="Filter notes by subject"
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="vx-input px-3 py-2.5 text-xs"
            >
              <option value="all">All Subjects</option>
              {data.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Sort notes"
              value={sort}
              onChange={(e) => setSort(e.target.value as NoteSortOption)}
              className="vx-input px-3 py-2.5 text-xs"
            >
              <option value="updated_desc">Recently Updated</option>
              <option value="created_desc">Newest Created</option>
              <option value="title_asc">Title A–Z</option>
            </select>
          </div>

          {data.tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <AppChip active={tagFilter === ''} onClick={() => setTagFilter('')}>
                All Tags
              </AppChip>
              {data.tags.map((tag) => (
                <AppChip
                  key={tag}
                  active={tagFilter === tag}
                  color="var(--vx-accent)"
                  onClick={() => setTagFilter(tagFilter === tag ? '' : tag)}
                >
                  #{tag}
                </AppChip>
              ))}
            </div>
          )}

          {data.notes.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-6 w-6" />}
              title={search ? 'No matching notes' : 'No notes yet'}
              description="Write summaries, formulas, and chapter outlines indexed locally with SQLite full-text search."
              actionLabel={search ? undefined : 'Create First Note'}
              onAction={search ? undefined : openNewNote}
            />
          ) : (
            <div className="columns-1 md:columns-2 gap-4 space-y-4">
              {data.notes.map((n, idx) => {
                const subj = n.subject_id != null ? data.subjectMap.get(n.subject_id) : null;
                const ch = n.chapter_id != null ? data.chapterMap.get(n.chapter_id) : null;
                const tagList = n.tags
                  .split(',')
                  .map((t) => t.trim())
                  .filter(Boolean);

                return (
                  <div
                    key={n.id}
                    className="break-inside-avoid vx-animate-stagger"
                    style={{ animationDelay: `${getStaggerDelayMs(idx)}ms` }}
                  >
                    <AppCard className="relative overflow-hidden">
                      {subj ? (
                        <div
                          className="absolute inset-x-0 top-0 h-1"
                          style={{ backgroundColor: subj.color }}
                        />
                      ) : null}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          {n.is_pinned === 1 ? (
                            <span
                              className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest mb-1"
                              style={{ color: 'var(--vx-accent)' }}
                            >
                              <Pin className="h-3 w-3" />
                              Pinned
                            </span>
                          ) : null}
                          <h3 className="text-base font-semibold text-[var(--vx-text-primary)]">
                            {n.title}
                          </h3>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <IconButtonSoft
                            tone={n.is_pinned === 1 ? 'primary' : 'default'}
                            onClick={() => toggleNotePinned(n.id, n.is_pinned !== 1)}
                            aria-label={n.is_pinned === 1 ? 'Unpin note' : 'Pin note'}
                          >
                            <Pin className="h-3.5 w-3.5" />
                          </IconButtonSoft>
                          <IconButtonSoft
                            onClick={() => openEditNote(n)}
                            aria-label={`Edit ${n.title}`}
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </IconButtonSoft>
                          <IconButtonSoft
                            tone="danger"
                            onClick={() =>
                              setDeleteTarget({ type: 'note', id: n.id, title: n.title })
                            }
                            aria-label={`Delete ${n.title}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </IconButtonSoft>
                        </div>
                      </div>
                      <p className="mt-2.5 text-sm leading-relaxed text-[var(--vx-text-secondary)] whitespace-pre-wrap line-clamp-6">
                        {n.body || 'Empty note'}
                      </p>
                      {tagList.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {tagList.map((tag) => (
                            <AppChip key={tag} color="var(--vx-primary-soft)">
                              #{tag}
                            </AppChip>
                          ))}
                        </div>
                      )}
                      <div className="mt-3 pt-3 border-t border-[var(--vx-border)] flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--vx-text-secondary)]">
                        {subj ? (
                          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--vx-text-primary)]">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: subj.color }}
                            />
                            {subj.name}
                          </span>
                        ) : null}
                        {ch ? <span>· {ch.name}</span> : null}
                        <span className="ml-auto tabular-nums">
                          {formatShortDate(isoToLocalDateKey(n.updated_at))}
                        </span>
                      </div>
                    </AppCard>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : data.pdfs.length === 0 ? (
        <EmptyState
          icon={<FileUp className="h-6 w-6" />}
          title="No PDF documents imported"
          description="Import textbooks, slides, or past papers into local offline storage with reading progress and night mode."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.pdfs.map((doc, idx) => {
            const subj = doc.subject_id != null ? data.subjectMap.get(doc.subject_id) : null;
            const totalPages = Math.max(1, doc.page_count || 1);
            const pct = Math.min(100, Math.round((doc.last_page / totalPages) * 100));

            return (
              <AppCard
                key={doc.id}
                className="vx-animate-stagger space-y-3"
                style={{ animationDelay: `${getStaggerDelayMs(idx)}ms` }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-[var(--vx-text-primary)] truncate">
                      {doc.title}
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-[var(--vx-text-secondary)] tabular-nums">
                      {subj ? (
                        <span className="inline-flex items-center gap-1.5 font-medium text-[var(--vx-text-primary)]">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: subj.color }}
                          />
                          {subj.name}
                        </span>
                      ) : null}
                      <span>{formatBytes(doc.file_size)}</span>
                    </div>
                  </div>
                  <IconButtonSoft
                    tone="danger"
                    onClick={() => setDeleteTarget({ type: 'pdf', id: doc.id, title: doc.title })}
                    aria-label={`Delete ${doc.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </IconButtonSoft>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-[var(--vx-text-secondary)] tabular-nums">
                    <span>
                      Page {doc.last_page} of {totalPages}
                    </span>
                    <span className="font-mono font-bold text-[var(--vx-text-primary)]">{pct}%</span>
                  </div>
                  <ProgressBar
                    percent={pct}
                    color={subj?.color}
                    useGradient={!subj}
                    height={6}
                  />
                </div>

                <SecondaryButton
                  type="button"
                  onClick={() => setActivePdf(doc)}
                  className="w-full"
                >
                  Open PDF Reader
                </SecondaryButton>
              </AppCard>
            );
          })}
        </div>
      )}

      {/* Note Modal */}
      <Modal
        open={modalOpen}
        title={editing ? 'Edit Note' : 'New Note'}
        onClose={() => setModalOpen(false)}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveNote} className="space-y-4">
          <div>
            <label
              htmlFor="n-title"
              className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
            >
              Title
            </label>
            <input
              id="n-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Note title"
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="n-subj"
                className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
              >
                Subject
              </label>
              <select
                id="n-subj"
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
                htmlFor="n-ch"
                className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
              >
                Chapter
              </label>
              <select
                id="n-ch"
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
            <div>
              <label
                htmlFor="n-tags"
                className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
              >
                Tags (comma-separated)
              </label>
              <input
                id="n-tags"
                type="text"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="formulas, summary"
                className="vx-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>
          <div>
            <label
              htmlFor="n-body"
              className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
            >
              Content
            </label>
            <textarea
              id="n-body"
              rows={8}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write your study note..."
              className="vx-input w-full px-3.5 py-2.5 text-sm leading-relaxed"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--vx-text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={isPinned}
              onChange={(e) => setIsPinned(e.target.checked)}
              className="accent-[var(--vx-primary)]"
            />
            Pin to top
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton type="button" onClick={() => setModalOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit">{editing ? 'Save Changes' : 'Save Note'}</PrimaryButton>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteTarget != null}
        title={`Delete "${deleteTarget?.title}"?`}
        message={
          deleteTarget?.type === 'pdf'
            ? 'This PDF document, its local copy, and all saved bookmarks will be deleted.'
            : 'This note will be permanently removed from SQLite and the full-text search index.'
        }
        onConfirm={() => {
          if (!deleteTarget) return;
          if (deleteTarget.type === 'note') {
            deleteNote(deleteTarget.id);
            onToast('Note deleted.', 'success');
          } else {
            void deletePdfDocument(deleteTarget.id).then(() => onToast('PDF deleted.', 'success'));
          }
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />

      {activePdf && (
        <PdfViewer doc={activePdf} onClose={() => setActivePdf(null)} onToast={onToast} />
      )}
    </div>
  );
}

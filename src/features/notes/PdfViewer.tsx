import { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Moon,
  Sun,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { loadLocalBlob } from '../../core/storage';
import {
  createPdfBookmark,
  deletePdfBookmark,
  listPdfBookmarks,
  updatePdfProgress,
} from '../../data/repositories/pdfsRepo';
import type { PdfBookmark, PdfDocument } from '../../domain/models';
import { IconButtonSoft, PrimaryButton, SecondaryButton } from '../../shared/components/ui';

pdfjsLib.GlobalWorkerOptions.workerSrc = '/wasm/pdf.worker.min.mjs';

export function PdfViewer({
  doc,
  onClose,
  onToast,
}: {
  doc: PdfDocument;
  onClose: () => void;
  onToast: (msg: string, tone?: 'default' | 'success' | 'error') => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);

  const [numPages, setNumPages] = useState(doc.page_count || 1);
  const [pageNumber, setPageNumber] = useState(Math.max(1, doc.last_page || 1));
  const [pageInput, setPageInput] = useState(String(Math.max(1, doc.last_page || 1)));
  const [scale, setScale] = useState(1.2);
  const [nightMode, setNightMode] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bookmarks, setBookmarks] = useState<PdfBookmark[]>(() => listPdfBookmarks(doc.id));
  const [bookmarkLabel, setBookmarkLabel] = useState('');

  useEffect(() => {
    setPageInput(String(pageNumber));
  }, [pageNumber]);

  useEffect(() => {
    let cancelled = false;
    let activeTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    setLoading(true);
    setError(null);

    loadLocalBlob(doc.blob_key)
      .then(async (blob) => {
        if (cancelled) return;
        if (!blob) {
          setError('PDF file could not be found in local storage. Please re-import it.');
          setLoading(false);
          return;
        }
        const buffer = await blob.arrayBuffer();
        const loadingTask = pdfjsLib.getDocument({ data: buffer });
        activeTask = loadingTask;
        const pdf = await loadingTask.promise;
        if (cancelled) {
          await loadingTask.destroy();
          return;
        }
        pdfDocRef.current = pdf;
        setNumPages(pdf.numPages);
        const safePage = Math.min(Math.max(1, doc.last_page || 1), pdf.numPages);
        setPageNumber(safePage);
        updatePdfProgress(doc.id, safePage, pdf.numPages);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setError('Could not render this PDF file. It may be corrupted or encrypted.');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      pdfDocRef.current = null;
      if (activeTask) {
        void activeTask.destroy();
      }
    };
  }, [doc.blob_key, doc.id, doc.last_page]);

  useEffect(() => {
    const pdf = pdfDocRef.current;
    const canvas = canvasRef.current;
    if (!pdf || !canvas || loading || error) return;
    let renderTask: pdfjsLib.RenderTask | null = null;
    let cancelled = false;

    pdf.getPage(pageNumber).then((page) => {
      if (cancelled) return;
      const viewport = page.getViewport({ scale });
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      renderTask = page.render({ canvasContext: ctx, viewport, canvas });
      renderTask.promise.catch(() => undefined);
    });

    updatePdfProgress(doc.id, pageNumber, numPages);

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [doc.id, error, loading, numPages, pageNumber, scale]);

  const commitPageJump = () => {
    const parsed = Number.parseInt(pageInput, 10);
    if (!Number.isFinite(parsed)) {
      setPageInput(String(pageNumber));
      return;
    }
    setPageNumber(Math.min(Math.max(1, parsed), numPages));
  };

  const handleAddBookmark = () => {
    const created = createPdfBookmark(doc.id, pageNumber, bookmarkLabel || `Page ${pageNumber}`);
    setBookmarks((prev) => [...prev, created].sort((a, b) => a.page_number - b.page_number));
    setBookmarkLabel('');
    onToast(`Bookmarked page ${pageNumber}.`, 'success');
  };

  const handleDeleteBookmark = (id: number) => {
    deletePdfBookmark(id);
    setBookmarks((prev) => prev.filter((b) => b.id !== id));
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[var(--vx-bg)] text-[var(--vx-text-primary)]">
      {/* Toolbar */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--vx-border)] bg-[var(--vx-surface)] px-4 py-2.5 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <SecondaryButton
            type="button"
            onClick={onClose}
            aria-label="Close PDF viewer"
            className="!px-3 !py-1.5 text-xs"
          >
            <X className="h-3.5 w-3.5" />
            Close
          </SecondaryButton>
          <span className="text-sm font-semibold truncate max-w-[180px] sm:max-w-sm">
            {doc.title}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <IconButtonSoft
            onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
            disabled={pageNumber <= 1}
            aria-label="Previous page"
          >
            <ChevronLeft className="h-4 w-4" />
          </IconButtonSoft>
          <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums">
            <input
              type="number"
              min={1}
              max={numPages}
              aria-label="Jump to page"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onBlur={commitPageJump}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitPageJump();
              }}
              className="vx-input w-14 px-2 py-1 text-center text-xs font-mono tabular-nums"
            />
            <span className="text-[var(--vx-text-secondary)]">/ {numPages}</span>
          </div>
          <IconButtonSoft
            onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
            disabled={pageNumber >= numPages}
            aria-label="Next page"
          >
            <ChevronRight className="h-4 w-4" />
          </IconButtonSoft>
          <IconButtonSoft
            onClick={() => setScale((s) => Math.max(0.6, Math.round((s - 0.2) * 10) / 10))}
            aria-label="Zoom out"
          >
            <ZoomOut className="h-4 w-4" />
          </IconButtonSoft>
          <IconButtonSoft
            onClick={() => setScale((s) => Math.min(2.6, Math.round((s + 0.2) * 10) / 10))}
            aria-label="Zoom in"
          >
            <ZoomIn className="h-4 w-4" />
          </IconButtonSoft>
          <IconButtonSoft
            tone={nightMode ? 'primary' : 'default'}
            onClick={() => setNightMode((n) => !n)}
            aria-label={nightMode ? 'Switch to light page mode' : 'Switch to night page mode'}
          >
            {nightMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </IconButtonSoft>
        </div>
      </header>

      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Canvas Area */}
        <div className="flex-1 overflow-auto flex items-start justify-center p-4 sm:p-6">
          {loading ? (
            <div className="py-20 text-sm text-[var(--vx-text-secondary)]">
              Loading PDF document...
            </div>
          ) : error ? (
            <div
              className="max-w-md rounded-[20px] border bg-[var(--vx-surface)] p-6 text-sm"
              style={{
                borderColor: 'color-mix(in srgb, var(--vx-danger) 40%, transparent)',
                color: 'var(--vx-danger)',
              }}
            >
              {error}
            </div>
          ) : (
            <canvas
              ref={canvasRef}
              className="rounded-[12px] border border-[var(--vx-border)] bg-white shadow-xl max-w-full transition-[filter] duration-300"
              style={{
                filter: nightMode ? 'invert(0.92) hue-rotate(180deg)' : 'none',
              }}
            />
          )}
        </div>

        {/* Bookmarks sidebar */}
        <aside className="lg:w-72 border-t lg:border-t-0 lg:border-l border-[var(--vx-border)] bg-[var(--vx-surface)] p-4 overflow-y-auto shrink-0 space-y-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--vx-text-secondary)] flex items-center gap-1.5">
            <Bookmark className="h-3.5 w-3.5 text-[var(--vx-accent)]" />
            Bookmarks ({bookmarks.length})
          </h3>
          <div className="flex gap-2">
            <input
              type="text"
              value={bookmarkLabel}
              onChange={(e) => setBookmarkLabel(e.target.value)}
              placeholder={`Page ${pageNumber} note`}
              className="vx-input flex-1 min-w-0 px-3 py-1.5 text-xs"
            />
            <PrimaryButton type="button" onClick={handleAddBookmark} className="!px-3 !py-1.5 text-xs">
              Add
            </PrimaryButton>
          </div>
          {bookmarks.length === 0 ? (
            <p className="text-xs text-[var(--vx-text-secondary)]">No bookmarks yet.</p>
          ) : (
            <ul className="space-y-1.5">
              {bookmarks.map((b) => (
                <li
                  key={b.id}
                  className="flex items-center justify-between gap-2 rounded-[12px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-3 py-2 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => setPageNumber(b.page_number)}
                    className="text-left truncate hover:text-[var(--vx-accent)] min-w-0 flex-1 cursor-pointer"
                  >
                    <span className="font-mono font-bold text-[var(--vx-primary-soft)] mr-1.5">
                      p.{b.page_number}
                    </span>
                    {b.label}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteBookmark(b.id)}
                    aria-label="Remove bookmark"
                    className="p-1 text-[var(--vx-text-secondary)] hover:text-[var(--vx-danger)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}

import { execute, queryAll, queryOne } from '../db';
import { nowIso } from '../../core/dates';
import { deleteLocalBlob } from '../../core/storage';
import type { PdfBookmark, PdfDocument } from '../../domain/models';

export function listPdfDocuments(): PdfDocument[] {
  return queryAll<PdfDocument>('SELECT * FROM pdf_documents ORDER BY updated_at DESC, id DESC;');
}

export function createPdfDocument(input: {
  subject_id?: number | null;
  chapter_id?: number | null;
  title: string;
  file_name: string;
  blob_key: string;
  file_size: number;
  page_count: number;
}): PdfDocument {
  const now = nowIso();
  const res = execute(
    `INSERT INTO pdf_documents (
      subject_id, chapter_id, title, file_name, blob_key,
      file_size, page_count, last_page, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?);`,
    [
      input.subject_id ?? null,
      input.chapter_id ?? null,
      input.title.trim() || input.file_name,
      input.file_name,
      input.blob_key,
      input.file_size,
      Math.max(1, input.page_count),
      now,
      now,
    ]
  );
  return queryOne<PdfDocument>('SELECT * FROM pdf_documents WHERE id = ?;', [res.lastId])!;
}

export function updatePdfProgress(id: number, lastPage: number, pageCount?: number): void {
  if (pageCount != null && pageCount > 0) {
    execute(
      'UPDATE pdf_documents SET last_page = ?, page_count = ?, updated_at = ? WHERE id = ?;',
      [Math.max(1, lastPage), pageCount, nowIso(), id]
    );
  } else {
    execute('UPDATE pdf_documents SET last_page = ?, updated_at = ? WHERE id = ?;', [
      Math.max(1, lastPage),
      nowIso(),
      id,
    ]);
  }
}

export async function deletePdfDocument(id: number): Promise<void> {
  const existing = queryOne<PdfDocument>('SELECT * FROM pdf_documents WHERE id = ?;', [id]);
  execute('DELETE FROM pdf_documents WHERE id = ?;', [id]);
  if (existing?.blob_key) {
    try {
      await deleteLocalBlob(existing.blob_key);
    } catch {
      // Ignore cleanup error
    }
  }
}

export function listPdfBookmarks(pdfId: number): PdfBookmark[] {
  return queryAll<PdfBookmark>(
    'SELECT * FROM pdf_bookmarks WHERE pdf_id = ? ORDER BY page_number ASC, id ASC;',
    [pdfId]
  );
}

export function createPdfBookmark(pdfId: number, pageNumber: number, label: string): PdfBookmark {
  const cleanLabel = label.trim() || `Page ${pageNumber}`;
  const res = execute(
    'INSERT INTO pdf_bookmarks (pdf_id, page_number, label, created_at) VALUES (?, ?, ?, ?);',
    [pdfId, Math.max(1, pageNumber), cleanLabel, nowIso()]
  );
  return queryOne<PdfBookmark>('SELECT * FROM pdf_bookmarks WHERE id = ?;', [res.lastId])!;
}

export function deletePdfBookmark(bookmarkId: number): void {
  execute('DELETE FROM pdf_bookmarks WHERE id = ?;', [bookmarkId]);
}

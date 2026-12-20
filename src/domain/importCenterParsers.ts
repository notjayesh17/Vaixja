export interface AnkiFlashcardRow {
  front: string;
  back: string;
  tags: string[];
  deckName: string;
}

export interface IcsEventItem {
  uid: string;
  title: string;
  startDate: string; // YYYY-MM-DD
  endDate: string | null;
  allDay: boolean;
  description: string;
  truncatedRecurrence: boolean;
}

export interface TestScoreCsvRow {
  date: string;
  title: string;
  subject: string;
  marks: number;
  total: number;
  remarks: string;
}

function stripBom(text: string): string {
  return text.replace(/^\uFEFF/, '');
}

function stripHtmlTags(text: string): string {
  return text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .trim();
}

/**
 * Parses CSV or TSV with RFC-4180 quoted fields, escaped quotes, and multiline cells.
 */
export function parseDelimitedRows(raw: string, delimiter?: ',' | '\t'): string[][] {
  const text = stripBom(raw).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const firstLine = text.split('\n')[0] ?? '';
  const sep = delimiter ?? (firstLine.includes('\t') ? '\t' : ',');

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === sep) {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      if (row.some((c) => c.trim().length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field);
  if (row.some((c) => c.trim().length > 0)) rows.push(row);
  return rows;
}

export function parseAnkiFlashcards(
  raw: string,
  defaultDeck = 'Imported Deck'
): { cards: AnkiFlashcardRow[]; warnings: string[] } {
  const rows = parseDelimitedRows(raw);
  const warnings: string[] = [];
  const cards: AnkiFlashcardRow[] = [];
  if (rows.length === 0) return { cards, warnings: ['No rows found.'] };

  const headerLower = rows[0].map((c) => c.trim().toLowerCase());
  const hasHeader =
    headerLower.includes('front') ||
    headerLower.includes('question') ||
    headerLower.includes('back') ||
    headerLower.includes('answer');

  const frontIdx = hasHeader
    ? Math.max(0, headerLower.findIndex((h) => h === 'front' || h === 'question'))
    : 0;
  const backIdx = hasHeader
    ? Math.max(1, headerLower.findIndex((h) => h === 'back' || h === 'answer'))
    : 1;
  const tagsIdx = hasHeader ? headerLower.findIndex((h) => h === 'tags' || h === 'tag') : 2;
  const deckIdx = hasHeader ? headerLower.findIndex((h) => h === 'deck') : 3;

  const dataRows = hasHeader ? rows.slice(1) : rows;
  dataRows.forEach((r, idx) => {
    const front = stripHtmlTags(r[frontIdx] ?? '');
    const back = stripHtmlTags(r[backIdx] ?? '');
    if (!front || !back) {
      warnings.push(`Row ${idx + (hasHeader ? 2 : 1)} skipped: missing front or back.`);
      return;
    }
    const rawTags = tagsIdx >= 0 ? stripHtmlTags(r[tagsIdx] ?? '') : '';
    const tags = rawTags
      .split(/[,\s]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    const deckName =
      deckIdx >= 0 && (r[deckIdx] ?? '').trim()
        ? stripHtmlTags(r[deckIdx])
        : defaultDeck;
    cards.push({ front, back, tags, deckName });
  });

  return { cards, warnings };
}

function parseIcsDate(val: string): { dateKey: string; allDay: boolean } | null {
  const clean = val.trim();
  const m8 = clean.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m8) return { dateKey: `${m8[1]}-${m8[2]}-${m8[3]}`, allDay: true };
  const mDt = clean.match(/^(\d{4})(\d{2})(\d{2})T\d{6}/);
  if (mDt) return { dateKey: `${mDt[1]}-${mDt[2]}-${mDt[3]}`, allDay: false };
  return null;
}

function addDaysIso(dateKey: string, days: number): string {
  const dt = new Date(`${dateKey}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/**
 * Parses iCalendar (.ics) VEVENT entries with bounded RRULE expansion and dedup keys.
 */
export function parseIcsCalendar(
  raw: string,
  maxOccurrencesPerEvent = 12
): { events: IcsEventItem[]; warnings: string[] } {
  const normalized = stripBom(raw)
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    // Unfold RFC 5545 folded lines
    .replace(/\n[ \t]/g, '');

  const blocks = normalized.split(/BEGIN:VEVENT/i).slice(1);
  const events: IcsEventItem[] = [];
  const warnings: string[] = [];
  const seenKeys = new Set<string>();

  for (const block of blocks) {
    const body = block.split(/END:VEVENT/i)[0] ?? '';
    const lines = body.split('\n');
    let uid = '';
    let summary = '';
    let dtStartRaw = '';
    let dtEndRaw = '';
    let description = '';
    let rrule = '';

    for (const line of lines) {
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) continue;
      const key = line.slice(0, colonIdx).toUpperCase().split(';')[0];
      const val = line.slice(colonIdx + 1).trim();
      if (key === 'UID') uid = val;
      else if (key === 'SUMMARY') summary = val.replace(/\\,/g, ',').replace(/\\n/g, ' ');
      else if (key === 'DTSTART') dtStartRaw = val;
      else if (key === 'DTEND') dtEndRaw = val;
      else if (key === 'DESCRIPTION') description = val.replace(/\\,/g, ',').replace(/\\n/g, ' ');
      else if (key === 'RRULE') rrule = val.toUpperCase();
    }

    const parsedStart = parseIcsDate(dtStartRaw);
    if (!summary || !parsedStart) continue;
    const parsedEnd = dtEndRaw ? parseIcsDate(dtEndRaw) : null;

    let stepDays = 0;
    let count = 1;
    let truncated = false;
    if (rrule) {
      if (rrule.includes('FREQ=DAILY')) stepDays = 1;
      else if (rrule.includes('FREQ=WEEKLY')) stepDays = 7;
      else if (rrule.includes('FREQ=MONTHLY')) stepDays = 30;
      const countMatch = rrule.match(/COUNT=(\d+)/);
      const requested = countMatch ? Number(countMatch[1]) : maxOccurrencesPerEvent + 1;
      if (stepDays > 0) {
        if (requested > maxOccurrencesPerEvent) {
          count = maxOccurrencesPerEvent;
          truncated = true;
          warnings.push(`Recurring event "${summary}" truncated to ${maxOccurrencesPerEvent} occurrences.`);
        } else {
          count = Math.max(1, requested);
        }
      }
    }

    for (let i = 0; i < count; i++) {
      const startDate = i === 0 ? parsedStart.dateKey : addDaysIso(parsedStart.dateKey, i * stepDays);
      const dedupKey = uid
        ? `${uid}::${startDate}`
        : `${summary.toLowerCase()}::${startDate}`;
      if (seenKeys.has(dedupKey)) continue;
      seenKeys.add(dedupKey);
      events.push({
        uid: dedupKey,
        title: summary,
        startDate,
        endDate: parsedEnd ? parsedEnd.dateKey : null,
        allDay: parsedStart.allDay,
        description,
        truncatedRecurrence: truncated,
      });
    }
  }

  return { events, warnings };
}

export function parseTestScoresCsv(
  raw: string
): { rows: TestScoreCsvRow[]; warnings: string[] } {
  const table = parseDelimitedRows(raw);
  const warnings: string[] = [];
  const rows: TestScoreCsvRow[] = [];
  if (table.length < 2) {
    return { rows, warnings: ['Include a header row (date, title, subject, marks, total).'] };
  }
  const headers = table[0].map((h) => h.trim().toLowerCase());
  const dateIdx = headers.findIndex((h) => h.includes('date'));
  const titleIdx = headers.findIndex((h) => h.includes('title') || h.includes('test') || h.includes('exam'));
  const subjIdx = headers.findIndex((h) => h.includes('subject'));
  const marksIdx = headers.findIndex((h) => h.includes('mark') || h.includes('score'));
  const totalIdx = headers.findIndex((h) => h.includes('total') || h.includes('max'));
  const remIdx = headers.findIndex((h) => h.includes('remark') || h.includes('note'));

  for (let i = 1; i < table.length; i++) {
    const r = table[i];
    const date = (dateIdx >= 0 ? r[dateIdx] : r[0] ?? '').trim();
    const title = (titleIdx >= 0 ? r[titleIdx] : r[1] ?? '').trim();
    const subject = (subjIdx >= 0 ? r[subjIdx] : r[2] ?? '').trim() || 'General';
    const marks = Number((marksIdx >= 0 ? r[marksIdx] : r[3] ?? '').trim());
    const total = Number((totalIdx >= 0 ? r[totalIdx] : r[4] ?? '').trim());
    const remarks = (remIdx >= 0 ? r[remIdx] : '').trim();

    if (!title || Number.isNaN(marks) || Number.isNaN(total) || total <= 0) {
      warnings.push(`Row ${i + 1} skipped: invalid title, marks, or total.`);
      continue;
    }
    rows.push({
      date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : new Date().toISOString().slice(0, 10),
      title,
      subject,
      marks,
      total,
      remarks,
    });
  }

  return { rows, warnings };
}

export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic FNV-1a hex for environments without WebCrypto
  const view = new Uint8Array(bytes);
  let hash = 0x811c9dc5;
  for (let i = 0; i < view.length; i++) {
    hash ^= view[i];
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

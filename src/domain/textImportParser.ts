import { addDays, parseLocalDate, toLocalDateKey } from '../core/dates';
import type {
  Chapter,
  ConflictMode,
  ImportFormat,
  ImportTarget,
  Milestone,
  MistakeCategory,
  Phase,
  Roadmap,
  RoadmapTask,
  Subject,
  TaskPriority,
  Topic,
} from './models';

export interface ParseWarning {
  lineNumber: number;
  message: string;
  raw: string;
}

export interface ParsedTokens {
  dueDate?: string;
  startDate?: string;
  endDate?: string;
  priority?: TaskPriority;
  estimatedMinutes?: number;
  subjectTag?: string;
  completed?: boolean;
  unknownTokens: string[];
}

export interface ImportNode {
  id: string;
  title: string;
  lineNumber: number;
  level: number;
  included: boolean;
  conflictMode?: ConflictMode;
  tokens: ParsedTokens;
  extra?: {
    back?: string;
    wrongAnswer?: string;
    correctAnswer?: string;
    reason?: string;
    category?: MistakeCategory;
  };
  children: ImportNode[];
}

export interface ParsedImportResult {
  detectedFormat: Exclude<ImportFormat, 'auto'>;
  nodes: ImportNode[];
  warnings: ParseWarning[];
  lineCount: number;
}

export interface CsvTableData {
  headers: string[];
  rows: string[][];
  delimiter: ',' | '\t';
}

export interface CsvColumnMapping {
  title: number;
  parent?: number;
  grandparent?: number;
  dueDate?: number;
  priority?: number;
  duration?: number;
  subject?: number;
  completed?: number;
  back?: number;
  wrongAnswer?: number;
  correctAnswer?: number;
  reason?: number;
  category?: number;
}

const MONTH_MAP: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

const WEEKDAY_MAP: Record<string, number> = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tues: 2,
  tuesday: 2,
  wed: 3,
  wednesday: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
};

let nodeCounter = 0;
function nextNodeId(): string {
  nodeCounter += 1;
  return `imp_${nodeCounter}`;
}

export function normalizeInputText(raw: string): string {
  return raw
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/, ''))
    .join('\n');
}

export function detectFormat(raw: string): Exclude<ImportFormat, 'auto'> {
  const clean = normalizeInputText(raw);
  const lines = clean
    .split('\n')
    .map((l) => l.replace(/\s+$/, ''))
    .filter((l) => l.trim().length > 0);

  if (lines.length === 0) return 'outline';

  // CSV / TSV check: >= 2 non-empty lines with consistent delimiter counts
  if (lines.length >= 2) {
    const first = lines[0];
    const tabCount = (first.match(/\t/g) || []).length;
    if (tabCount >= 1) {
      const consistent = lines.slice(1, 6).every((l) => (l.match(/\t/g) || []).length >= 1);
      if (consistent) return 'csv';
    }
    const commaCount = countCsvDelimiters(first, ',');
    if (commaCount >= 1) {
      const matches = lines
        .slice(1, 6)
        .filter((l) => countCsvDelimiters(l, ',') === commaCount).length;
      if (matches >= Math.min(2, lines.length - 1)) return 'csv';
    }
  }

  let markdownCount = 0;
  let bulletCount = 0;
  let numberedCount = 0;
  let indentedCount = 0;

  for (const line of lines.slice(0, 60)) {
    if (/^\s+\S/.test(line)) indentedCount += 1;
    const trimmed = line.trimStart();
    if (/^#{1,6}\s+\S/.test(trimmed)) markdownCount += 1;
    else if (/^[-*+\u2022]\s+\S/.test(trimmed)) bulletCount += 1;
    else if (
      /^(?:\d+(?:\.\d+)*[.)]\s+|\d+(?:\.\d+)+\s+|(?:chapter|unit|phase|module|part|week|day)\s+\d+[:.-])/i.test(
        trimmed
      )
    ) {
      numberedCount += 1;
    }
  }

  if (markdownCount > 0 && markdownCount >= bulletCount && markdownCount >= numberedCount) {
    return 'markdown';
  }
  if (
    numberedCount > 0 &&
    numberedCount >= bulletCount &&
    (numberedCount >= 2 || indentedCount === 0)
  ) {
    return 'numbered';
  }
  if (bulletCount > 0) {
    return 'bullets';
  }
  return 'outline';
}

function countCsvDelimiters(line: string, delim: string): number {
  let count = 0;
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') i += 1;
      else inQuotes = !inQuotes;
    } else if (ch === delim && !inQuotes) {
      count += 1;
    }
  }
  return count;
}

function splitCsvLine(line: string, delim: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delim && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseCsvTable(raw: string): CsvTableData {
  const clean = normalizeInputText(raw);
  const lines = clean
    .split('\n')
    .map((l) => l.replace(/\s+$/, ''))
    .filter((l) => l.trim().length > 0);
  if (lines.length === 0) return { headers: [], rows: [], delimiter: ',' };
  const tabCount = (lines[0].match(/\t/g) || []).length;
  const delimiter: ',' | '\t' = tabCount >= 1 ? '\t' : ',';
  const headers = splitCsvLine(lines[0], delimiter);
  const rows = lines.slice(1).map((line) => splitCsvLine(line, delimiter));
  return { headers, rows, delimiter };
}

export function guessCsvMapping(headers: string[], target: ImportTarget): CsvColumnMapping {
  const norm = headers.map((h) => h.toLowerCase().trim());
  const find = (...keys: string[]): number | undefined => {
    const idx = norm.findIndex((h) => keys.some((k) => h === k || h.includes(k)));
    return idx >= 0 ? idx : undefined;
  };

  if (target === 'flashcards') {
    const frontIdx = find('front', 'question', 'prompt', 'term', 'q') ?? 0;
    const backIdx = find('back', 'answer', 'definition', 'a') ?? (headers.length > 1 ? 1 : undefined);
    return { title: frontIdx, back: backIdx };
  }

  if (target === 'mistakes') {
    return {
      title: find('question', 'problem', 'prompt', 'title') ?? 0,
      wrongAnswer: find('wrong', 'my answer', 'incorrect'),
      correctAnswer: find('correct', 'right', 'solution', 'answer'),
      reason: find('reason', 'why', 'note', 'analysis'),
      category: find('category', 'type', 'tag'),
      subject: find('subject', 'course'),
    };
  }

  return {
    title: find('task', 'title', 'topic', 'name', 'chapter', 'item', 'milestone') ?? 0,
    parent: find('chapter', 'milestone', 'parent', 'group'),
    grandparent: find('subject', 'phase', 'roadmap', 'unit'),
    dueDate: find('due', 'date', 'target', 'deadline'),
    priority: find('priority', 'urgency'),
    duration: find('duration', 'estimate', 'minutes', 'time', 'est'),
    subject: find('subject', 'course'),
    completed: find('done', 'completed', 'status', 'check'),
  };
}

export function resolveDateToken(token: string, todayKey: string): string | null {
  const lower = token.trim().toLowerCase();
  if (/^\d{4}-\d{2}-\d{2}$/.test(lower)) {
    const dt = parseLocalDate(lower);
    if (!Number.isNaN(dt.getTime()) && toLocalDateKey(dt) === lower) return lower;
    return null;
  }
  if (lower === 'today') return todayKey;
  if (lower === 'tomorrow' || lower === 'tmr') return addDays(todayKey, 1);

  if (lower in WEEKDAY_MAP) {
    const base = parseLocalDate(todayKey);
    const targetDay = WEEKDAY_MAP[lower];
    const currentDay = base.getDay();
    let delta = (targetDay - currentDay + 7) % 7;
    if (delta === 0) delta = 7;
    return addDays(todayKey, delta);
  }

  const dmMatch = lower.match(/^(\d{1,2})\s+([a-z]{3,9})(?:\s+(\d{4}))?$/);
  if (dmMatch) {
    const day = Number(dmMatch[1]);
    const monthIdx = MONTH_MAP[dmMatch[2]];
    if (monthIdx === undefined || day < 1 || day > 31) return null;
    const base = parseLocalDate(todayKey);
    const year = dmMatch[3] ? Number(dmMatch[3]) : base.getFullYear();
    let candidate = new Date(year, monthIdx, day);
    if (candidate.getMonth() !== monthIdx) return null;
    if (!dmMatch[3] && toLocalDateKey(candidate) < todayKey) {
      candidate = new Date(year + 1, monthIdx, day);
    }
    return toLocalDateKey(candidate);
  }

  const mdMatch = lower.match(/^([a-z]{3,9})\s+(\d{1,2})(?:\s+(\d{4}))?$/);
  if (mdMatch) {
    const monthIdx = MONTH_MAP[mdMatch[1]];
    const day = Number(mdMatch[2]);
    if (monthIdx === undefined || day < 1 || day > 31) return null;
    const base = parseLocalDate(todayKey);
    const year = mdMatch[3] ? Number(mdMatch[3]) : base.getFullYear();
    let candidate = new Date(year, monthIdx, day);
    if (candidate.getMonth() !== monthIdx) return null;
    if (!mdMatch[3] && toLocalDateKey(candidate) < todayKey) {
      candidate = new Date(year + 1, monthIdx, day);
    }
    return toLocalDateKey(candidate);
  }

  return null;
}

export function parseDurationToken(raw: string): number | null {
  const lower = raw.toLowerCase().trim();
  const hm = lower.match(/^(\d+(?:\.\d+)?)h(\d+)m?$/);
  if (hm) return Math.round(Number(hm[1]) * 60 + Number(hm[2]));
  const h = lower.match(/^(\d+(?:\.\d+)?)h$/);
  if (h) return Math.round(Number(h[1]) * 60);
  const m = lower.match(/^(\d+)(?:m|min|mins|minute|minutes)$/);
  if (m) return Math.round(Number(m[1]));
  return null;
}

export function parseInlineTokens(
  rawText: string,
  options?: { todayKey?: string; parseRoadmapTokens?: boolean; lineNumber?: number }
): { title: string; tokens: ParsedTokens; warnings: ParseWarning[] } {
  const todayKey = options?.todayKey ?? toLocalDateKey();
  const parseRoadmap = options?.parseRoadmapTokens ?? true;
  const lineNumber = options?.lineNumber ?? 1;
  const tokens: ParsedTokens = { unknownTokens: [] };
  const warnings: ParseWarning[] = [];

  let working = rawText.trim();

  // Leading checkbox [x] or [ ]
  const checkboxMatch = working.match(/^\[(x|X|\s)\]\s*/);
  if (checkboxMatch) {
    tokens.completed = checkboxMatch[1].toLowerCase() === 'x';
    working = working.slice(checkboxMatch[0].length).trim();
  }

  if (!parseRoadmap) {
    return { title: working, tokens, warnings };
  }

  // Date range (2027-01-01 to 2027-02-15)
  const rangeMatch = working.match(/\(([^()]+?\s+to\s+[^()]+?)\)/i);
  if (rangeMatch) {
    const parts = rangeMatch[1].split(/\s+to\s+/i);
    if (parts.length === 2) {
      const s = resolveDateToken(parts[0], todayKey);
      const e = resolveDateToken(parts[1], todayKey);
      if (s && e) {
        tokens.startDate = s;
        tokens.endDate = e;
        working = working.replace(rangeMatch[0], ' ').replace(/\s{2,}/g, ' ').trim();
      } else {
        warnings.push({
          lineNumber,
          message: `Could not parse date range "(${rangeMatch[1]})"`,
          raw: rawText,
        });
      }
    }
  }

  // Multi-word @date like "@15 Jan" or "@Jan 15"
  working = working.replace(
    /@(\d{1,2}\s+[A-Za-z]{3,9}(?:\s+\d{4})?|[A-Za-z]{3,9}\s+\d{1,2}(?:\s+\d{4})?)/g,
    (full, expr: string) => {
      const resolved = resolveDateToken(expr, todayKey);
      if (resolved) {
        tokens.dueDate = resolved;
        return ' ';
      }
      tokens.unknownTokens.push(full);
      warnings.push({
        lineNumber,
        message: `Unknown date token "${full}" kept in title`,
        raw: rawText,
      });
      return full;
    }
  );

  // Single-word tokens: @date, !priority, ~duration, #subject
  const pieces = working.split(/\s+/);
  const kept: string[] = [];

  for (const part of pieces) {
    if (!part) continue;

    if (part.startsWith('@') && part.length > 1) {
      const resolved = resolveDateToken(part.slice(1), todayKey);
      if (resolved) {
        tokens.dueDate = resolved;
      } else {
        tokens.unknownTokens.push(part);
        warnings.push({
          lineNumber,
          message: `Unknown date token "${part}" kept in title`,
          raw: rawText,
        });
        kept.push(part);
      }
      continue;
    }

    if (part.startsWith('!') && part.length > 1) {
      const p = part.slice(1).toLowerCase();
      if (p === 'high' || p === 'h') tokens.priority = 'high';
      else if (p === 'med' || p === 'medium' || p === 'm') tokens.priority = 'medium';
      else if (p === 'low' || p === 'l') tokens.priority = 'low';
      else if (p === 'urgent' || p === 'u') tokens.priority = 'urgent';
      else {
        tokens.unknownTokens.push(part);
        warnings.push({
          lineNumber,
          message: `Unknown priority token "${part}" kept in title`,
          raw: rawText,
        });
        kept.push(part);
      }
      continue;
    }

    if (part.startsWith('~') && part.length > 1) {
      const mins = parseDurationToken(part.slice(1));
      if (mins != null && mins > 0) {
        tokens.estimatedMinutes = mins;
      } else {
        tokens.unknownTokens.push(part);
        warnings.push({
          lineNumber,
          message: `Unknown duration token "${part}" kept in title`,
          raw: rawText,
        });
        kept.push(part);
      }
      continue;
    }

    if (part.startsWith('#') && part.length > 1) {
      tokens.subjectTag = part.slice(1);
      continue;
    }

    kept.push(part);
  }

  return {
    title: kept.join(' ').trim(),
    tokens,
    warnings,
  };
}

function getIndentWidth(rawLine: string): number {
  let width = 0;
  for (const ch of rawLine) {
    if (ch === ' ') width += 1;
    else if (ch === '\t') width += 4;
    else break;
  }
  return width;
}

function stripLineMarker(
  trimmed: string,
  format: Exclude<ImportFormat, 'auto' | 'csv'>
): { text: string; explicitLevel?: number } {
  if (format === 'markdown') {
    const md = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (md) return { text: md[2].trim(), explicitLevel: md[1].length - 1 };
    const bul = trimmed.match(/^[-*+\u2022]\s+(.+)$/);
    if (bul) return { text: bul[1].trim() };
    return { text: trimmed };
  }

  if (format === 'bullets') {
    const bul = trimmed.match(/^[-*+\u2022]\s+(.+)$/);
    return { text: bul ? bul[1].trim() : trimmed };
  }

  if (format === 'numbered') {
    const chap = trimmed.match(/^(?:chapter|unit|phase|module|part)\s+(\d+)[\s:.-]+(.+)$/i);
    if (chap) return { text: chap[2].trim(), explicitLevel: 0 };
    const multi = trimmed.match(/^(\d+(?:\.\d+)+)[.)]?\s+(.+)$/);
    if (multi) {
      const depth = multi[1].split('.').length - 1;
      return { text: multi[2].trim(), explicitLevel: depth };
    }
    const single = trimmed.match(/^\d+[.)]\s+(.+)$/);
    if (single) return { text: single[1].trim() };
    const bul = trimmed.match(/^[-*+\u2022]\s+(.+)$/);
    if (bul) return { text: bul[1].trim() };
    return { text: trimmed };
  }

  // outline: also tolerate bullet prefixes gracefully
  const bul = trimmed.match(/^[-*+\u2022]\s+(.+)$/);
  return { text: bul ? bul[1].trim() : trimmed };
}

export function isRoadmapTarget(target: ImportTarget): boolean {
  return (
    target === 'roadmap' || target === 'roadmap_phase' || target === 'roadmap_milestone'
  );
}

export function parseFlashcardsText(raw: string): ParsedImportResult {
  const clean = normalizeInputText(raw);
  const lines = clean.split('\n');
  const nodes: ImportNode[] = [];
  const warnings: ParseWarning[] = [];

  for (let i = 0; i < lines.length; i++) {
    const lineNumber = i + 1;
    const trimmed = lines[i].trim();
    if (!trimmed) continue;
    const sepIdx = trimmed.indexOf('::');
    if (sepIdx === -1) {
      warnings.push({
        lineNumber,
        message: 'Missing "::" separator between question and answer',
        raw: lines[i],
      });
      continue;
    }
    const front = trimmed.slice(0, sepIdx).trim();
    const back = trimmed.slice(sepIdx + 2).trim();
    if (!front || !back) {
      warnings.push({
        lineNumber,
        message: 'Both question and answer must be non-empty',
        raw: lines[i],
      });
      continue;
    }
    nodes.push({
      id: nextNodeId(),
      title: front,
      lineNumber,
      level: 0,
      included: true,
      tokens: { unknownTokens: [] },
      extra: { back },
      children: [],
    });
  }

  return {
    detectedFormat: 'outline',
    nodes,
    warnings,
    lineCount: lines.length,
  };
}

const VALID_MISTAKE_CATEGORIES: MistakeCategory[] = [
  'concept_gap',
  'silly_error',
  'time_pressure',
  'misread',
  'calculation',
  'memory',
];

export function parseMistakesText(raw: string): ParsedImportResult {
  const clean = normalizeInputText(raw);
  const lines = clean.split('\n');
  const nodes: ImportNode[] = [];
  const warnings: ParseWarning[] = [];

  let blockStartLine = 1;
  let blockLines: { lineNumber: number; text: string }[] = [];

  const flushBlock = () => {
    if (blockLines.length === 0) return;
    let question = '';
    let wrongAnswer = '';
    let correctAnswer = '';
    let reason = '';
    let category: MistakeCategory = 'concept_gap';
    let subjectTag: string | undefined;

    for (const item of blockLines) {
      const m = item.text.match(/^([a-zA-Z ]+):\s*(.+)$/);
      if (m) {
        const key = m[1].toLowerCase().trim();
        const val = m[2].trim();
        if (key === 'q' || key === 'question') question = val;
        else if (key === 'wrong' || key === 'incorrect' || key === 'my answer') wrongAnswer = val;
        else if (key === 'correct' || key === 'answer' || key === 'right') correctAnswer = val;
        else if (key === 'reason' || key === 'why' || key === 'note') reason = val;
        else if (key === 'category' || key === 'type') {
          const normalized = val.toLowerCase().replace(/\s+/g, '_') as MistakeCategory;
          if (VALID_MISTAKE_CATEGORIES.includes(normalized)) {
            category = normalized;
          } else {
            warnings.push({
              lineNumber: item.lineNumber,
              message: `Unknown category "${val}", defaulting to concept_gap`,
              raw: item.text,
            });
          }
        } else if (key === 'subject') subjectTag = val;
        else if (!question) question = item.text;
      } else if (!question) {
        question = item.text;
      } else if (!correctAnswer) {
        correctAnswer = item.text;
      } else if (!reason) {
        reason = item.text;
      }
    }

    if (question) {
      nodes.push({
        id: nextNodeId(),
        title: question,
        lineNumber: blockStartLine,
        level: 0,
        included: true,
        tokens: { subjectTag, unknownTokens: [] },
        extra: { wrongAnswer, correctAnswer, reason, category },
        children: [],
      });
    }
    blockLines = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed === '---') {
      flushBlock();
      continue;
    }
    if (blockLines.length === 0) blockStartLine = i + 1;
    blockLines.push({ lineNumber: i + 1, text: trimmed });
  }
  flushBlock();

  return {
    detectedFormat: 'outline',
    nodes,
    warnings,
    lineCount: lines.length,
  };
}

export function parseCsvToNodes(
  table: CsvTableData,
  mapping: CsvColumnMapping,
  target: ImportTarget,
  todayKey: string = toLocalDateKey()
): ParsedImportResult {
  const warnings: ParseWarning[] = [];
  const rootNodes: ImportNode[] = [];
  const groupMap = new Map<string, ImportNode>();
  const subGroupMap = new Map<string, ImportNode>();

  table.rows.forEach((row, idx) => {
    const lineNumber = idx + 2;
    const rawTitle = (row[mapping.title] ?? '').trim();
    if (!rawTitle) {
      warnings.push({ lineNumber, message: 'Skipped row with empty title', raw: row.join(', ') });
      return;
    }

    const tokens: ParsedTokens = { unknownTokens: [] };
    if (mapping.dueDate !== undefined && row[mapping.dueDate]) {
      const resolved = resolveDateToken(row[mapping.dueDate], todayKey);
      if (resolved) tokens.dueDate = resolved;
      else
        warnings.push({
          lineNumber,
          message: `Unrecognized date "${row[mapping.dueDate]}"`,
          raw: row.join(', '),
        });
    }
    if (mapping.priority !== undefined && row[mapping.priority]) {
      const p = row[mapping.priority].toLowerCase().trim();
      if (p === 'high' || p === 'medium' || p === 'low' || p === 'urgent') tokens.priority = p;
      else if (p === 'med') tokens.priority = 'medium';
    }
    if (mapping.duration !== undefined && row[mapping.duration]) {
      const rawDur = row[mapping.duration].trim();
      const numeric = Number(rawDur);
      if (!Number.isNaN(numeric) && numeric > 0) tokens.estimatedMinutes = Math.round(numeric);
      else {
        const parsed = parseDurationToken(rawDur);
        if (parsed != null) tokens.estimatedMinutes = parsed;
      }
    }
    if (mapping.subject !== undefined && row[mapping.subject]) {
      tokens.subjectTag = row[mapping.subject].trim();
    }
    if (mapping.completed !== undefined && row[mapping.completed]) {
      const c = row[mapping.completed].toLowerCase().trim();
      tokens.completed = ['true', 'yes', '1', 'done', 'completed', 'x'].includes(c);
    }

    const leaf: ImportNode = {
      id: nextNodeId(),
      title: rawTitle,
      lineNumber,
      level: 0,
      included: true,
      tokens,
      extra:
        target === 'flashcards'
          ? { back: (row[mapping.back ?? -1] ?? '').trim() }
          : target === 'mistakes'
          ? {
              wrongAnswer: (row[mapping.wrongAnswer ?? -1] ?? '').trim(),
              correctAnswer: (row[mapping.correctAnswer ?? -1] ?? '').trim(),
              reason: (row[mapping.reason ?? -1] ?? '').trim(),
              category: VALID_MISTAKE_CATEGORIES.includes(
                (row[mapping.category ?? -1] ?? '').toLowerCase().trim() as MistakeCategory
              )
                ? ((row[mapping.category ?? -1] ?? '').toLowerCase().trim() as MistakeCategory)
                : 'concept_gap',
            }
          : undefined,
      children: [],
    };

    if (target === 'flashcards' && !leaf.extra?.back) {
      warnings.push({
        lineNumber,
        message: 'Flashcard row missing answer/back column value',
        raw: row.join(', '),
      });
      return;
    }

    if (target === 'flashcards' || target === 'mistakes' || target === 'exam_syllabus') {
      rootNodes.push(leaf);
      return;
    }

    const gpName = mapping.grandparent !== undefined ? (row[mapping.grandparent] ?? '').trim() : '';
    const pName = mapping.parent !== undefined ? (row[mapping.parent] ?? '').trim() : '';

    if (gpName) {
      let gp = groupMap.get(gpName.toLowerCase());
      if (!gp) {
        gp = {
          id: nextNodeId(),
          title: gpName,
          lineNumber,
          level: 0,
          included: true,
          tokens: { unknownTokens: [] },
          children: [],
        };
        groupMap.set(gpName.toLowerCase(), gp);
        rootNodes.push(gp);
      }
      if (pName) {
        const subKey = `${gpName.toLowerCase()}::${pName.toLowerCase()}`;
        let p = subGroupMap.get(subKey);
        if (!p) {
          p = {
            id: nextNodeId(),
            title: pName,
            lineNumber,
            level: 1,
            included: true,
            tokens: { unknownTokens: [] },
            children: [],
          };
          subGroupMap.set(subKey, p);
          gp.children.push(p);
        }
        leaf.level = 2;
        p.children.push(leaf);
      } else {
        leaf.level = 1;
        gp.children.push(leaf);
      }
    } else if (pName) {
      let p = groupMap.get(pName.toLowerCase());
      if (!p) {
        p = {
          id: nextNodeId(),
          title: pName,
          lineNumber,
          level: 0,
          included: true,
          tokens: { unknownTokens: [] },
          children: [],
        };
        groupMap.set(pName.toLowerCase(), p);
        rootNodes.push(p);
      }
      leaf.level = 1;
      p.children.push(leaf);
    } else {
      rootNodes.push(leaf);
    }
  });

  return {
    detectedFormat: 'csv',
    nodes: rootNodes,
    warnings,
    lineCount: table.rows.length + 1,
  };
}

export function parseTextToTree(
  raw: string,
  target: ImportTarget,
  format: ImportFormat = 'auto',
  options?: { todayKey?: string; csvMapping?: CsvColumnMapping }
): ParsedImportResult {
  const clean = normalizeInputText(raw);
  const todayKey = options?.todayKey ?? toLocalDateKey();

  if (target === 'flashcards' && format !== 'csv') {
    return parseFlashcardsText(clean);
  }
  if (target === 'mistakes' && format !== 'csv') {
    return parseMistakesText(clean);
  }

  const detectedFormat = format === 'auto' ? detectFormat(clean) : format;
  if (detectedFormat === 'csv') {
    const table = parseCsvTable(clean);
    const mapping = options?.csvMapping ?? guessCsvMapping(table.headers, target);
    return parseCsvToNodes(table, mapping, target, todayKey);
  }

  const lines = clean.split('\n');
  const warnings: ParseWarning[] = [];
  const roots: ImportNode[] = [];
  const indentLevels: number[] = [];
  const stack: { level: number; node: ImportNode }[] = [];
  const parseRoadmap = isRoadmapTarget(target);
  const seenAtLevel = new Map<string, number>();

  for (let i = 0; i < lines.length; i++) {
    const lineNumber = i + 1;
    const rawLine = lines[i].replace(/\s+$/, '');
    if (!rawLine.trim()) continue;

    const indent = getIndentWidth(rawLine);
    const trimmed = rawLine.trimStart();
    const { text: stripped, explicitLevel } = stripLineMarker(trimmed, detectedFormat);

    // Check mixed indentation consistency warnings
    if (indent > 0 && rawLine.includes('\t') && rawLine.match(/^\s*/)?.[0].includes(' ')) {
      warnings.push({
        lineNumber,
        message: 'Mixed tabs and spaces in indentation',
        raw: rawLine,
      });
    }

    let level = 0;
    const useExplicitLevel =
      explicitLevel !== undefined &&
      !(detectedFormat === 'numbered' && explicitLevel === 0 && indent > 0);
    if (useExplicitLevel) {
      level = explicitLevel;
      // Reset indent tracking when explicit heading/section appears (keep stack so headings nest)
      if (detectedFormat === 'markdown' && /^#{1,6}\s+/.test(trimmed)) {
        indentLevels.length = 0;
      }
    } else if (indent === 0) {
      level = 0;
      indentLevels.length = 0;
    } else {
      let existingIdx = indentLevels.indexOf(indent);
      if (existingIdx === -1) {
        if (indentLevels.length === 0 || indent > indentLevels[indentLevels.length - 1]) {
          indentLevels.push(indent);
          existingIdx = indentLevels.length - 1;
        } else {
          // Closest lower or equal indent level
          existingIdx = indentLevels.findIndex((w) => w >= indent);
          if (existingIdx === -1) existingIdx = indentLevels.length - 1;
          warnings.push({
            lineNumber,
            message: 'Inconsistent indentation normalized to nearest level',
            raw: rawLine,
          });
        }
      }
      level = existingIdx + 1;
      // If markdown bullets live under a heading, nest beneath the heading
      if (detectedFormat === 'markdown' && stack.length > 0 && !/^#{1,6}\s+/.test(trimmed)) {
        const lastHeading = [...stack].reverse().find((s) => s.node.level >= 0);
        if (lastHeading) level = Math.max(level, lastHeading.level + (indent === 0 ? 1 : 1));
      }
    }

    const { title, tokens, warnings: tokenWarnings } = parseInlineTokens(stripped, {
      todayKey,
      parseRoadmapTokens: parseRoadmap,
      lineNumber,
    });
    warnings.push(...tokenWarnings);

    if (!title) {
      warnings.push({
        lineNumber,
        message: 'Line has no title after parsing tokens',
        raw: rawLine,
      });
      continue;
    }

    // Warn on duplicate siblings
    while (stack.length > 0 && stack[stack.length - 1].level >= level) {
      stack.pop();
    }
    const parentKey = stack.length > 0 ? stack[stack.length - 1].node.id : 'ROOT';
    const dupKey = `${parentKey}::${title.toLowerCase()}`;
    if (seenAtLevel.has(dupKey)) {
      warnings.push({
        lineNumber,
        message: `Duplicate item "${title}" (also on line ${seenAtLevel.get(dupKey)})`,
        raw: rawLine,
      });
    } else {
      seenAtLevel.set(dupKey, lineNumber);
    }

    const node: ImportNode = {
      id: nextNodeId(),
      title,
      lineNumber,
      level,
      included: true,
      tokens,
      children: [],
    };

    if (stack.length === 0) {
      roots.push(node);
    } else {
      stack[stack.length - 1].node.children.push(node);
    }
    stack.push({ level, node });
  }

  return {
    detectedFormat,
    nodes: roots,
    warnings,
    lineCount: lines.length,
  };
}

export async function parseTextAsync(
  raw: string,
  target: ImportTarget,
  format: ImportFormat = 'auto',
  options?: {
    todayKey?: string;
    csvMapping?: CsvColumnMapping;
    onProgress?: (percent: number) => void;
  }
): Promise<ParsedImportResult> {
  const clean = normalizeInputText(raw);
  const lines = clean.split('\n');
  if (lines.length <= 500) {
    options?.onProgress?.(100);
    return parseTextToTree(clean, target, format, options);
  }

  // Yield to UI loop in chunks so large pastes (>500 lines) show real progress
  const chunkSize = 250;
  for (let i = 0; i < lines.length; i += chunkSize) {
    const pct = Math.min(90, Math.round(((i + chunkSize) / lines.length) * 90));
    options?.onProgress?.(pct);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  const result = parseTextToTree(clean, target, format, options);
  options?.onProgress?.(100);
  return result;
}

export function countImportNodes(nodes: ImportNode[]): {
  level1: number;
  level2: number;
  level3: number;
  level4: number;
  total: number;
  includedTotal: number;
} {
  let level1 = 0;
  let level2 = 0;
  let level3 = 0;
  let level4 = 0;
  let total = 0;
  let includedTotal = 0;

  const walk = (list: ImportNode[], depth: number) => {
    for (const n of list) {
      total += 1;
      if (n.included) {
        includedTotal += 1;
        if (depth === 0) level1 += 1;
        else if (depth === 1) level2 += 1;
        else if (depth === 2) level3 += 1;
        else level4 += 1;
      }
      if (n.children.length > 0 && n.included) {
        walk(n.children, depth + 1);
      }
    }
  };

  walk(nodes, 0);
  return { level1, level2, level3, level4, total, includedTotal };
}

export function distributeUndatedTasks(
  nodes: ImportNode[],
  startDate: string,
  endDate?: string
): { nodes: ImportNode[]; lastDate: string | null } {
  const undated: ImportNode[] = [];
  const collect = (list: ImportNode[], depth: number) => {
    for (const n of list) {
      if (!n.included) continue;
      if (depth >= 2 && !n.tokens.dueDate) {
        undated.push(n);
      }
      collect(n.children, depth + 1);
    }
  };
  collect(nodes, 0);

  if (undated.length === 0) {
    let maxDate: string | null = null;
    const findMax = (list: ImportNode[]) => {
      for (const n of list) {
        if (n.included && n.tokens.dueDate && (!maxDate || n.tokens.dueDate > maxDate)) {
          maxDate = n.tokens.dueDate;
        }
        findMax(n.children);
      }
    };
    findMax(nodes);
    return { nodes, lastDate: maxDate };
  }

  let spanDays = undated.length - 1;
  if (endDate && endDate > startDate) {
    const startMs = parseLocalDate(startDate).getTime();
    const endMs = parseLocalDate(endDate).getTime();
    spanDays = Math.max(0, Math.round((endMs - startMs) / 86400000));
  }

  const assigned = new Map<string, string>();
  undated.forEach((n, idx) => {
    const offset =
      undated.length === 1
        ? 0
        : Math.round((idx / (undated.length - 1)) * Math.max(spanDays, undated.length - 1));
    assigned.set(n.id, addDays(startDate, offset));
  });

  let maxDate: string | null = null;
  const apply = (list: ImportNode[]): ImportNode[] =>
    list.map((n) => {
      const dueDate = assigned.get(n.id) ?? n.tokens.dueDate;
      if (n.included && dueDate && (!maxDate || dueDate > maxDate)) {
        maxDate = dueDate;
      }
      return {
        ...n,
        tokens: dueDate ? { ...n.tokens, dueDate } : n.tokens,
        children: apply(n.children),
      };
    });

  return { nodes: apply(nodes), lastDate: maxDate };
}

export function exportSubjectsAsOutline(
  subjects: Subject[],
  chapters: Chapter[],
  topics: Topic[]
): string {
  const lines: string[] = [];
  for (const subject of subjects) {
    lines.push(subject.name);
    const subjChapters = chapters
      .filter((c) => c.subject_id === subject.id)
      .sort((a, b) => a.sort_order - b.sort_order);
    for (const ch of subjChapters) {
      const chDone = ch.status === 'completed' || ch.status === 'revised';
      lines.push(`  ${chDone ? '[x] ' : ''}${ch.name}`);
      const chTopics = topics
        .filter((t) => t.chapter_id === ch.id)
        .sort((a, b) => a.sort_order - b.sort_order);
      for (const t of chTopics) {
        lines.push(`    ${t.is_completed ? '[x] ' : ''}${t.name}`);
      }
    }
  }
  return lines.join('\n');
}

export function exportSingleSubjectAsOutline(
  subject: Subject,
  chapters: Chapter[],
  topics: Topic[]
): string {
  const lines: string[] = [];
  const subjChapters = chapters
    .filter((c) => c.subject_id === subject.id)
    .sort((a, b) => a.sort_order - b.sort_order);
  for (const ch of subjChapters) {
    const chDone = ch.status === 'completed' || ch.status === 'revised';
    lines.push(`${chDone ? '[x] ' : ''}${ch.name}`);
    const chTopics = topics
      .filter((t) => t.chapter_id === ch.id)
      .sort((a, b) => a.sort_order - b.sort_order);
    for (const t of chTopics) {
      lines.push(`  ${t.is_completed ? '[x] ' : ''}${t.name}`);
    }
  }
  return lines.join('\n');
}

export function exportRoadmapAsOutline(
  roadmap: Roadmap,
  phases: Phase[],
  milestones: Milestone[],
  tasks: RoadmapTask[],
  subjects: Subject[]
): string {
  const subjectById = new Map(subjects.map((s) => [s.id, s.name]));
  const lines: string[] = [];
  lines.push(`${roadmap.title} (${roadmap.start_date} to ${roadmap.end_date})`);

  const rmPhases = phases
    .filter((p) => p.roadmap_id === roadmap.id)
    .sort((a, b) => a.sort_order - b.sort_order);

  for (const phase of rmPhases) {
    lines.push(`  ${phase.name} (${phase.start_date} to ${phase.end_date})`);
    const phMilestones = milestones
      .filter((m) => m.phase_id === phase.id)
      .sort((a, b) => a.sort_order - b.sort_order);

    for (const ms of phMilestones) {
      const msDone = ms.status === 'completed' ? '[x] ' : '';
      const msDate = ms.target_date ? ` @${ms.target_date}` : '';
      lines.push(`    ${msDone}${ms.title}${msDate}`);
      const msTasks = tasks
        .filter((t) => t.milestone_id === ms.id)
        .sort((a, b) => a.sort_order - b.sort_order);

      for (const task of msTasks) {
        const parts: string[] = [];
        if (task.is_completed) parts.push('[x]');
        parts.push(task.title);
        if (task.due_date) parts.push(`@${task.due_date}`);
        if (task.priority && task.priority !== 'medium') parts.push(`!${task.priority}`);
        if (task.estimated_minutes) parts.push(`~${task.estimated_minutes}m`);
        if (task.subject_id && subjectById.has(task.subject_id)) {
          parts.push(`#${subjectById.get(task.subject_id)!.replace(/\s+/g, '')}`);
        }
        lines.push(`      ${parts.join(' ')}`);
      }
    }
  }
  return lines.join('\n');
}

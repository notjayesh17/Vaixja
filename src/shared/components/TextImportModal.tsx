import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  FileUp,
  Trash2,
  Undo2,
} from 'lucide-react';
import { Modal } from './Modal';
import { AppChip, PrimaryButton, ProgressBar, SecondaryButton, TonalButton } from './ui';
import type { ConflictMode, ImportFormat, ImportTarget } from '../../domain/models';
import {
  countImportNodes,
  distributeUndatedTasks,
  guessCsvMapping,
  isRoadmapTarget,
  parseCsvTable,
  parseTextAsync,
  type CsvColumnMapping,
  type ImportNode,
  type ParseWarning,
} from '../../domain/textImportParser';
import { executeTextImport, undoImport } from '../../data/repositories/importRepo';
import { toLocalDateKey } from '../../core/dates';
import { triggerHaptic } from '../../core/theme/motion';

const TARGET_META: Record<
  ImportTarget,
  { title: string; subtitle: string; placeholder: string; levels: string[] }
> = {
  subjects: {
    title: 'Import Subjects',
    subtitle: 'Create Subjects, Chapters, and Topics from text',
    placeholder: 'Physics\n  Kinematics\n    Vectors\n    Projectile motion\n  Optics\n    Reflection',
    levels: ['Subject', 'Chapter', 'Topic'],
  },
  subject_chapters: {
    title: 'Import Chapters',
    subtitle: 'Create Chapters and Topics inside this subject',
    placeholder: 'Kinematics\n  Vectors\n  Projectile motion\nThermodynamics\n  First law',
    levels: ['Chapter', 'Topic'],
  },
  chapter_topics: {
    title: 'Import Topics',
    subtitle: 'Add Topics to this chapter',
    placeholder: 'Vectors\nDot product\nCross product\nProjectile motion',
    levels: ['Topic'],
  },
  roadmap: {
    title: 'Import Roadmap',
    subtitle: 'Create Roadmap, Phases, Milestones, and Tasks',
    placeholder:
      'Finals Plan (2027-01-01 to 2027-03-01)\n  Phase 1 Foundation (2027-01-01 to 2027-01-31)\n    Mechanics @2027-01-20\n      Read chapter 1 @tomorrow !high ~45m #Physics\n      [ ] Solve problem set ~1h',
    levels: ['Roadmap', 'Phase', 'Milestone', 'Task'],
  },
  roadmap_phase: {
    title: 'Import Phases',
    subtitle: 'Add Phases, Milestones, and Tasks to this roadmap',
    placeholder:
      'Phase 2 Practice (2027-02-01 to 2027-02-20)\n  Mock Sprint @2027-02-15\n    Full mock test !high ~3h',
    levels: ['Phase', 'Milestone', 'Task'],
  },
  roadmap_milestone: {
    title: 'Import Tasks',
    subtitle: 'Add Tasks inside this milestone',
    placeholder:
      'Review notes @tomorrow !med ~30m #Physics\nSolve 20 questions @mon !high ~1h',
    levels: ['Task'],
  },
  exam_syllabus: {
    title: 'Import Exam Syllabus',
    subtitle: 'Fill the syllabus checklist from plain text',
    placeholder: 'Unit 1: Calculus\n  Limits and continuity\n  Derivatives\nUnit 2: Linear Algebra',
    levels: ['Unit', 'Topic'],
  },
  flashcards: {
    title: 'Import Flashcards',
    subtitle: 'One card per line using "question :: answer" or CSV',
    placeholder:
      'What is Newton second law? :: F = ma\nSI unit of power :: Watt (J/s)\nDerivative of sin(x) :: cos(x)',
    levels: ['Card'],
  },
  mistakes: {
    title: 'Import Mistakes',
    subtitle: 'Separate entries with a blank line or "---"',
    placeholder:
      'Q: Find derivative of x^3\nWrong: 2x^2\nCorrect: 3x^2\nReason: Power rule slip\nCategory: silly_error\n---\nQ: Unit of magnetic flux\nCorrect: Weber',
    levels: ['Mistake'],
  },
};

function updateNodeTree(
  nodes: ImportNode[],
  targetId: string,
  updater: (n: ImportNode) => ImportNode
): ImportNode[] {
  return nodes.map((n) => {
    if (n.id === targetId) return updater(n);
    if (n.children.length > 0) {
      return { ...n, children: updateNodeTree(n.children, targetId, updater) };
    }
    return n;
  });
}

function removeNodeFromTree(nodes: ImportNode[], targetId: string): ImportNode[] {
  return nodes
    .filter((n) => n.id !== targetId)
    .map((n) => ({ ...n, children: removeNodeFromTree(n.children, targetId) }));
}

function moveSibling(nodes: ImportNode[], targetId: string, dir: -1 | 1): ImportNode[] {
  const idx = nodes.findIndex((n) => n.id === targetId);
  if (idx !== -1) {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= nodes.length) return nodes;
    const copy = [...nodes];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    return copy;
  }
  return nodes.map((n) => ({
    ...n,
    children: moveSibling(n.children, targetId, dir),
  }));
}

function indentNode(nodes: ImportNode[], targetId: string): ImportNode[] {
  const idx = nodes.findIndex((n) => n.id === targetId);
  if (idx > 0) {
    const copy = [...nodes];
    const [item] = copy.splice(idx, 1);
    const prev = copy[idx - 1];
    copy[idx - 1] = {
      ...prev,
      children: [...prev.children, { ...item, level: item.level + 1 }],
    };
    return copy;
  }
  return nodes.map((n) => ({ ...n, children: indentNode(n.children, targetId) }));
}

function outdentNode(nodes: ImportNode[], targetId: string): ImportNode[] {
  for (let i = 0; i < nodes.length; i++) {
    const parent = nodes[i];
    const childIdx = parent.children.findIndex((c) => c.id === targetId);
    if (childIdx !== -1) {
      const copy = [...nodes];
      const child = parent.children[childIdx];
      const nextChildren = parent.children.filter((_, idx) => idx !== childIdx);
      copy[i] = { ...parent, children: nextChildren };
      copy.splice(i + 1, 0, { ...child, level: Math.max(0, child.level - 1) });
      return copy;
    }
  }
  return nodes.map((n) => ({ ...n, children: outdentNode(n.children, targetId) }));
}

export function TextImportModal({
  open,
  target,
  contextId,
  onClose,
  onImported,
}: {
  open: boolean;
  target: ImportTarget;
  contextId?: number;
  onClose: () => void;
  onImported: (result: { historyId: number; summaryText: string; undo: () => void }) => void;
}) {
  const meta = TARGET_META[target];
  const fileRef = useRef<HTMLInputElement | null>(null);
  const editorRef = useRef<HTMLTextAreaElement | null>(null);

  const [step, setStep] = useState<'input' | 'preview' | 'success'>('input');
  const [rawText, setRawText] = useState('');
  const [sourceName, setSourceName] = useState('Pasted text');
  const [format, setFormat] = useState<ImportFormat>('auto');
  const [detectedFormat, setDetectedFormat] = useState<string>('outline');
  const [guideOpen, setGuideOpen] = useState(false);
  const [parseProgress, setParseProgress] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const [nodes, setNodes] = useState<ImportNode[]>([]);
  const [warnings, setWarnings] = useState<ParseWarning[]>([]);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const [conflictMode, setConflictMode] = useState<ConflictMode>('skip');

  // CSV column mapping
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvMapping, setCsvMapping] = useState<CsvColumnMapping>({ title: 0 });

  // Roadmap extras
  const [roadmapStartDate, setRoadmapStartDate] = useState(toLocalDateKey());
  const [autoDistribute, setAutoDistribute] = useState(false);
  const [setEndFromLast, setSetEndFromLast] = useState(true);

  const [lastResult, setLastResult] = useState<{
    historyId: number;
    summaryText: string;
  } | null>(null);

  useEffect(() => {
    if (!open) {
      setStep('input');
      setRawText('');
      setSourceName('Pasted text');
      setFormat('auto');
      setNodes([]);
      setWarnings([]);
      setErrorMsg('');
      setParseProgress(null);
      setLastResult(null);
      setCollapsedIds(new Set());
      setCsvHeaders([]);
    }
  }, [open]);

  const lineCount = useMemo(() => Math.max(1, rawText.split('\n').length), [rawText]);
  const counts = useMemo(() => countImportNodes(nodes), [nodes]);
  const roadmapMode = isRoadmapTarget(target);

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setRawText(text);
        setSourceName('Clipboard');
        setErrorMsg('');
      }
    } catch {
      setErrorMsg('Clipboard access blocked. Paste manually into the editor.');
    }
  };

  const handlePickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setRawText(text);
      setSourceName(file.name);
      if (file.name.toLowerCase().endsWith('.csv')) setFormat('csv');
      setErrorMsg('');
    } catch {
      setErrorMsg('Failed to read selected file.');
    }
    e.target.value = '';
  };

  const handleParse = async (overrideMapping?: CsvColumnMapping) => {
    if (!rawText.trim()) {
      setErrorMsg('Enter or paste some text to parse.');
      return;
    }
    setErrorMsg('');
    setParseProgress(10);
    try {
      const csvTable = parseCsvTable(rawText);
      const effectiveFormat = format === 'csv' || (format === 'auto' && csvTable.headers.length >= 2 && csvTable.rows.length >= 1)
        ? format
        : format;
      let mappingToUse = overrideMapping;
      if (csvTable.headers.length >= 2 && (format === 'csv' || overrideMapping)) {
        setCsvHeaders(csvTable.headers);
        mappingToUse = overrideMapping ?? guessCsvMapping(csvTable.headers, target);
        setCsvMapping(mappingToUse);
      }

      const result = await parseTextAsync(rawText, target, effectiveFormat, {
        csvMapping: mappingToUse,
        onProgress: (p) => setParseProgress(p),
      });
      setDetectedFormat(result.detectedFormat);
      if (result.detectedFormat === 'csv' && csvTable.headers.length >= 2) {
        setCsvHeaders(csvTable.headers);
        if (!overrideMapping) setCsvMapping(guessCsvMapping(csvTable.headers, target));
      }
      setNodes(result.nodes);
      setWarnings(result.warnings);
      setStep('preview');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to parse input.');
    } finally {
      setParseProgress(null);
    }
  };

  const jumpToLine = (lineNumber: number) => {
    setStep('input');
    setTimeout(() => {
      const el = editorRef.current;
      if (!el) return;
      const lines = rawText.split('\n');
      const offset = lines.slice(0, Math.max(0, lineNumber - 1)).join('\n').length + (lineNumber > 1 ? 1 : 0);
      el.focus();
      el.setSelectionRange(offset, offset + (lines[lineNumber - 1]?.length ?? 0));
    }, 50);
  };

  const handleConfirmImport = () => {
    if (counts.includedTotal === 0) {
      setErrorMsg('Select at least one item to import.');
      return;
    }
    setErrorMsg('');
    try {
      let finalNodes = nodes;
      if (roadmapMode && autoDistribute) {
        finalNodes = distributeUndatedTasks(nodes, roadmapStartDate).nodes;
      }
      const res = executeTextImport({
        target,
        sourceFormat: detectedFormat,
        sourceName,
        nodes: finalNodes,
        globalConflictMode: conflictMode,
        contextId,
        roadmapStartDate,
        setEndDateFromLastTask: roadmapMode && setEndFromLast,
      });

      const summaryParts: string[] = [];
      if (res.summary.created > 0) summaryParts.push(`${res.summary.created} created`);
      if (res.summary.merged > 0) summaryParts.push(`${res.summary.merged} merged`);
      if (res.summary.skipped > 0) summaryParts.push(`${res.summary.skipped} skipped`);
      const summaryText = summaryParts.join(', ') || 'Import complete';

      triggerHaptic('success');
      setLastResult({ historyId: res.historyId, summaryText });
      setStep('success');
      onImported({
        historyId: res.historyId,
        summaryText,
        undo: () => {
          undoImport(res.historyId);
        },
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Import failed and was rolled back.');
    }
  };

  const renderNode = (node: ImportNode, depth: number) => {
    const hasChildren = node.children.length > 0;
    const isCollapsed = collapsedIds.has(node.id);
    const levelLabel = meta.levels[Math.min(depth, meta.levels.length - 1)];

    return (
      <div key={node.id} className="vx-tree-expand">
        <div
          className="flex flex-wrap items-center gap-2 rounded-[12px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-2.5 py-2"
          style={{ marginLeft: `${Math.min(depth, 4) * 18}px` }}
        >
          <input
            type="checkbox"
            checked={node.included}
            onChange={(e) =>
              setNodes((prev) =>
                updateNodeTree(prev, node.id, (n) => ({ ...n, included: e.target.checked }))
              )
            }
            className="h-4 w-4 accent-[var(--vx-primary)] shrink-0"
          />

          {hasChildren ? (
            <button
              type="button"
              onClick={() =>
                setCollapsedIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(node.id)) next.delete(node.id);
                  else next.add(node.id);
                  return next;
                })
              }
              className="text-[var(--vx-text-secondary)] cursor-pointer"
              aria-label="Toggle children"
            >
              {isCollapsed ? (
                <ChevronRight className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          ) : (
            <span className="w-3.5 shrink-0" />
          )}

          <span
            className="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider shrink-0"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--vx-primary) 16%, transparent)',
              color: 'var(--vx-primary-soft)',
            }}
          >
            {levelLabel}
          </span>

          <input
            type="text"
            value={node.title}
            onChange={(e) =>
              setNodes((prev) =>
                updateNodeTree(prev, node.id, (n) => ({ ...n, title: e.target.value }))
              )
            }
            className="min-w-[120px] flex-1 bg-transparent text-xs font-medium text-[var(--vx-text-primary)] outline-none border-b border-transparent focus:border-[var(--vx-primary)]"
          />

          {node.extra?.back ? (
            <span className="text-[11px] text-[var(--vx-text-secondary)] truncate max-w-[150px]">
              :: {node.extra.back}
            </span>
          ) : null}

          {node.tokens.dueDate ? (
            <span className="font-mono text-[10px] font-semibold text-[var(--vx-accent)]">
              @{node.tokens.dueDate}
            </span>
          ) : null}
          {node.tokens.priority ? (
            <span className="text-[10px] font-semibold uppercase text-[var(--vx-warning)]">
              !{node.tokens.priority}
            </span>
          ) : null}
          {node.tokens.estimatedMinutes ? (
            <span className="font-mono text-[10px] text-[var(--vx-text-secondary)]">
              ~{node.tokens.estimatedMinutes}m
            </span>
          ) : null}
          {node.tokens.subjectTag ? (
            <span className="text-[10px] font-semibold text-[var(--vx-primary-soft)]">
              #{node.tokens.subjectTag}
            </span>
          ) : null}

          <select
            aria-label="Conflict handling"
            value={node.conflictMode ?? ''}
            onChange={(e) =>
              setNodes((prev) =>
                updateNodeTree(prev, node.id, (n) => ({
                  ...n,
                  conflictMode: (e.target.value || undefined) as ConflictMode | undefined,
                }))
              )
            }
            className="rounded-[8px] border border-[var(--vx-border)] bg-[var(--vx-surface)] px-1.5 py-0.5 text-[10px] text-[var(--vx-text-secondary)]"
          >
            <option value="">Default</option>
            <option value="skip">Skip</option>
            <option value="merge">Merge</option>
            <option value="new">New</option>
          </select>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setNodes((prev) => moveSibling(prev, node.id, -1))}
              aria-label="Move up"
              className="p-1 text-[var(--vx-text-secondary)] hover:text-[var(--vx-text-primary)] cursor-pointer"
            >
              <ArrowUp className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => setNodes((prev) => moveSibling(prev, node.id, 1))}
              aria-label="Move down"
              className="p-1 text-[var(--vx-text-secondary)] hover:text-[var(--vx-text-primary)] cursor-pointer"
            >
              <ArrowDown className="h-3 w-3" />
            </button>
            {target !== 'flashcards' && target !== 'mistakes' ? (
              <>
                <button
                  type="button"
                  onClick={() => setNodes((prev) => outdentNode(prev, node.id))}
                  aria-label="Outdent"
                  className="p-1 text-[var(--vx-text-secondary)] hover:text-[var(--vx-text-primary)] cursor-pointer"
                >
                  <ArrowLeft className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setNodes((prev) => indentNode(prev, node.id))}
                  aria-label="Indent"
                  className="p-1 text-[var(--vx-text-secondary)] hover:text-[var(--vx-text-primary)] cursor-pointer"
                >
                  <ArrowRight className="h-3 w-3" />
                </button>
              </>
            ) : null}
            <button
              type="button"
              onClick={() => setNodes((prev) => removeNodeFromTree(prev, node.id))}
              aria-label="Remove item"
              className="p-1 text-[var(--vx-danger)] cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        </div>

        {hasChildren && !isCollapsed ? (
          <div className="mt-1.5 space-y-1.5">
            {node.children.map((child) => renderNode(child, depth + 1))}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <Modal open={open} title={meta.title} onClose={onClose} maxWidthClass="max-w-3xl">
      <div className="space-y-4">
        <p className="text-xs text-[var(--vx-text-secondary)]">{meta.subtitle}</p>

        {errorMsg ? (
          <div
            className="rounded-[12px] border px-3 py-2 text-xs font-medium"
            style={{
              borderColor: 'color-mix(in srgb, var(--vx-danger) 45%, transparent)',
              backgroundColor: 'color-mix(in srgb, var(--vx-danger) 12%, transparent)',
              color: 'var(--vx-danger)',
            }}
          >
            {errorMsg}
          </div>
        ) : null}

        {step === 'input' ? (
          <>
            {/* Input Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <SecondaryButton onClick={() => void handlePaste()} className="py-1.5 px-3 text-xs">
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  Paste clipboard
                </SecondaryButton>
                <SecondaryButton
                  onClick={() => fileRef.current?.click()}
                  className="py-1.5 px-3 text-xs"
                >
                  <FileUp className="h-3.5 w-3.5" />
                  Load .txt / .md / .csv
                </SecondaryButton>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".txt,.md,.csv,.tsv,text/plain,text/csv"
                  className="hidden"
                  onChange={(e) => void handlePickFile(e)}
                />
              </div>

              <div className="flex items-center gap-2">
                <label className="text-[11px] text-[var(--vx-text-secondary)]">Format</label>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value as ImportFormat)}
                  className="vx-input px-2.5 py-1.5 text-xs"
                >
                  <option value="auto">Auto-detect</option>
                  <option value="outline">Indented outline</option>
                  <option value="bullets">Bullet list</option>
                  <option value="numbered">Numbered list</option>
                  <option value="markdown">Markdown headings</option>
                  <option value="csv">CSV / TSV</option>
                </select>
              </div>
            </div>

            {/* Line-numbered monospace editor */}
            <div className="flex overflow-hidden rounded-[16px] border border-[var(--vx-border)] bg-[var(--vx-bg)]">
              <div
                aria-hidden="true"
                className="select-none border-r border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-2.5 py-3 text-right font-mono text-[11px] leading-6 text-[var(--vx-text-disabled)]"
              >
                {Array.from({ length: Math.min(Math.max(lineCount, 8), 250) }).map((_, i) => (
                  <div key={i}>{i + 1}</div>
                ))}
                {lineCount > 250 ? <div>...</div> : null}
              </div>
              <textarea
                ref={editorRef}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                rows={10}
                placeholder={meta.placeholder}
                spellCheck={false}
                className="w-full resize-y bg-transparent p-3 font-mono text-xs leading-6 text-[var(--vx-text-primary)] placeholder:text-[var(--vx-text-disabled)] outline-none"
              />
            </div>

            {parseProgress !== null ? (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-[var(--vx-text-secondary)]">
                  <span>Parsing offline...</span>
                  <span className="font-mono">{parseProgress}%</span>
                </div>
                <ProgressBar percent={parseProgress} height={6} />
              </div>
            ) : null}

            {/* Collapsible Format Guide */}
            <div className="rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)]">
              <button
                type="button"
                onClick={() => setGuideOpen((v) => !v)}
                className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-semibold text-[var(--vx-text-secondary)] cursor-pointer"
              >
                <span>Format guide and supported tokens</span>
                {guideOpen ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
              </button>
              {guideOpen ? (
                <div className="border-t border-[var(--vx-border)] px-3.5 py-3 text-[11px] leading-relaxed text-[var(--vx-text-secondary)] space-y-1.5">
                  <p>Indent with 2 spaces, 4 spaces, or tabs. Bullets (-, *, +), numbered lists (1., 1.1, Chapter 1:), Markdown (#, ##, ###), and CSV/TSV with headers are auto-detected.</p>
                  <p>
                    Roadmap tokens: <span className="font-mono text-[var(--vx-accent)]">@2027-01-15</span>,{' '}
                    <span className="font-mono text-[var(--vx-accent)]">@tomorrow</span>,{' '}
                    <span className="font-mono text-[var(--vx-warning)]">!high / !med / !low</span>,{' '}
                    <span className="font-mono text-[var(--vx-text-primary)]">~45m / ~2h</span>,{' '}
                    <span className="font-mono text-[var(--vx-primary-soft)]">#Physics</span>,{' '}
                    <span className="font-mono text-[var(--vx-success)]">[x]</span>, and date ranges{' '}
                    <span className="font-mono">(2027-01-01 to 2027-02-15)</span>.
                  </p>
                  <p>Flashcards use one card per line: <span className="font-mono">Question :: Answer</span>. Mistakes use blank-line separated blocks.</p>
                </div>
              ) : null}
            </div>

            <div className="flex items-center justify-end gap-2">
              <SecondaryButton onClick={onClose}>Cancel</SecondaryButton>
              <PrimaryButton onClick={() => void handleParse()} disabled={!rawText.trim()}>
                Preview Import
              </PrimaryButton>
            </div>
          </>
        ) : null}

        {step === 'preview' ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <AppChip color="var(--vx-accent)">Detected: {detectedFormat}</AppChip>
                <AppChip color="var(--vx-primary)">{counts.includedTotal} selected</AppChip>
                {warnings.length > 0 ? (
                  <AppChip color="var(--vx-warning)">{warnings.length} warnings</AppChip>
                ) : null}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[var(--vx-text-secondary)]">Duplicates:</span>
                <select
                  value={conflictMode}
                  onChange={(e) => setConflictMode(e.target.value as ConflictMode)}
                  className="vx-input px-2.5 py-1 text-xs"
                >
                  <option value="skip">Skip existing</option>
                  <option value="merge">Merge into existing</option>
                  <option value="new">Add as new</option>
                </select>
              </div>
            </div>

            {/* CSV Mapping step */}
            {detectedFormat === 'csv' && csvHeaders.length > 1 ? (
              <div className="rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3 space-y-2">
                <p className="text-xs font-semibold text-[var(--vx-text-primary)]">
                  CSV Column Mapping
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  <label className="space-y-1">
                    <span className="text-[10px] text-[var(--vx-text-secondary)]">
                      {target === 'flashcards' ? 'Front / Question' : 'Title'}
                    </span>
                    <select
                      value={csvMapping.title}
                      onChange={(e) => {
                        const next = { ...csvMapping, title: Number(e.target.value) };
                        setCsvMapping(next);
                        void handleParse(next);
                      }}
                      className="vx-input w-full px-2 py-1 text-xs"
                    >
                      {csvHeaders.map((h, i) => (
                        <option key={`${h}_${i}`} value={i}>
                          {h || `Col ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  </label>

                  {target === 'flashcards' ? (
                    <label className="space-y-1">
                      <span className="text-[10px] text-[var(--vx-text-secondary)]">Back / Answer</span>
                      <select
                        value={csvMapping.back ?? -1}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          const next = { ...csvMapping, back: val >= 0 ? val : undefined };
                          setCsvMapping(next);
                          void handleParse(next);
                        }}
                        className="vx-input w-full px-2 py-1 text-xs"
                      >
                        <option value={-1}>None</option>
                        {csvHeaders.map((h, i) => (
                          <option key={`${h}_${i}`} value={i}>
                            {h || `Col ${i + 1}`}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <>
                      <label className="space-y-1">
                        <span className="text-[10px] text-[var(--vx-text-secondary)]">Parent Group</span>
                        <select
                          value={csvMapping.parent ?? -1}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            const next = { ...csvMapping, parent: val >= 0 ? val : undefined };
                            setCsvMapping(next);
                            void handleParse(next);
                          }}
                          className="vx-input w-full px-2 py-1 text-xs"
                        >
                          <option value={-1}>None</option>
                          {csvHeaders.map((h, i) => (
                            <option key={`${h}_${i}`} value={i}>
                              {h || `Col ${i + 1}`}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] text-[var(--vx-text-secondary)]">Due Date</span>
                        <select
                          value={csvMapping.dueDate ?? -1}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            const next = { ...csvMapping, dueDate: val >= 0 ? val : undefined };
                            setCsvMapping(next);
                            void handleParse(next);
                          }}
                          className="vx-input w-full px-2 py-1 text-xs"
                        >
                          <option value={-1}>None</option>
                          {csvHeaders.map((h, i) => (
                            <option key={`${h}_${i}`} value={i}>
                              {h || `Col ${i + 1}`}
                            </option>
                          ))}
                        </select>
                      </label>
                    </>
                  )}
                </div>
              </div>
            ) : null}

            {/* Roadmap extras */}
            {roadmapMode ? (
              <div className="flex flex-wrap items-center gap-4 rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3 text-xs">
                <label className="flex items-center gap-2">
                  <span className="text-[var(--vx-text-secondary)]">Start date</span>
                  <input
                    type="date"
                    value={roadmapStartDate}
                    onChange={(e) => setRoadmapStartDate(e.target.value)}
                    className="vx-input px-2 py-1 text-xs"
                  />
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoDistribute}
                    onChange={(e) => setAutoDistribute(e.target.checked)}
                    className="accent-[var(--vx-primary)]"
                  />
                  <span>Auto-distribute undated tasks</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={setEndFromLast}
                    onChange={(e) => setSetEndFromLast(e.target.checked)}
                    className="accent-[var(--vx-primary)]"
                  />
                  <span>Set end date from last task</span>
                </label>
              </div>
            ) : null}

            {/* Warnings list */}
            {warnings.length > 0 ? (
              <div className="vx-warning-pulse max-h-28 overflow-y-auto rounded-[12px] border border-[var(--vx-warning)] bg-[var(--vx-surface-elevated)] p-2.5 space-y-1">
                {warnings.map((w, idx) => (
                  <button
                    key={`${w.lineNumber}_${idx}`}
                    type="button"
                    onClick={() => jumpToLine(w.lineNumber)}
                    className="w-full flex items-center gap-2 text-left text-[11px] text-[var(--vx-warning)] hover:underline cursor-pointer"
                  >
                    <AlertTriangle className="h-3 w-3 shrink-0" />
                    <span className="font-mono shrink-0">L{w.lineNumber}:</span>
                    <span className="truncate">{w.message}</span>
                  </button>
                ))}
              </div>
            ) : null}

            {/* Editable Tree */}
            <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
              {nodes.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--vx-text-secondary)]">
                  No structured items detected. Adjust your text or format.
                </p>
              ) : (
                nodes.map((node) => renderNode(node, 0))
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-2">
              <SecondaryButton onClick={() => setStep('input')}>Back to Editor</SecondaryButton>
              <PrimaryButton onClick={handleConfirmImport} disabled={counts.includedTotal === 0}>
                Import {counts.includedTotal} item{counts.includedTotal === 1 ? '' : 's'}
              </PrimaryButton>
            </div>
          </>
        ) : null}

        {step === 'success' && lastResult ? (
          <div className="py-6 flex flex-col items-center text-center gap-4">
            <div
              className="flex h-16 w-16 items-center justify-center rounded-full"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--vx-success) 18%, transparent)',
                color: 'var(--vx-success)',
              }}
            >
              <svg width="34" height="34" viewBox="0 0 24 24" fill="none">
                <path
                  d="M5 13l4 4L19 7"
                  stroke="currentColor"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="vx-check-draw"
                />
              </svg>
            </div>
            <div>
              <h4 className="text-lg font-bold text-[var(--vx-text-primary)]">Import Complete</h4>
              <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
                {lastResult.summaryText}
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <TonalButton
                tone="warning"
                onClick={() => {
                  undoImport(lastResult.historyId);
                  onClose();
                }}
              >
                <Undo2 className="h-4 w-4" />
                Undo Import
              </TonalButton>
              <PrimaryButton onClick={onClose}>
                <Check className="h-4 w-4" />
                Done
              </PrimaryButton>
            </div>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

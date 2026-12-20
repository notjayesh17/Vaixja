import { useState } from 'react';
import {
  Calendar,
  Database,
  FilePlus2,
  FileText,
  History,
  Layers,
  TrendingUp,
} from 'lucide-react';
import {
  parseAnkiFlashcards,
  parseIcsCalendar,
  parseTestScoresCsv,
} from '../../domain/importCenterParsers';
import {
  importAnkiCardsTransaction,
  importIcsEventsTransaction,
  importTestScoresTransaction,
} from '../../data/repositories/importCenterRepo';
import type { RouteKey } from '../../domain/models';
import { TextImportModal } from '../../shared/components/TextImportModal';
import { AppCard, PrimaryButton, SecondaryButton } from '../../shared/components/ui';

type CenterTab = 'overview' | 'anki' | 'ics' | 'scores';

export function ImportCenterView({
  onNavigate,
  onToast,
}: {
  onNavigate: (route: RouteKey) => void;
  onToast: (msg: string, tone?: 'default' | 'success' | 'error') => void;
}) {
  const [tab, setTab] = useState<CenterTab>('overview');
  const [syllabusOpen, setSyllabusOpen] = useState(false);
  const [rawText, setRawText] = useState('');
  const [deckName, setDeckName] = useState('Imported Deck');
  const [icsMode, setIcsMode] = useState<'exam' | 'note'>('exam');

  const handleLoadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawText(text);
    onToast(`Loaded ${file.name}.`, 'default');
    e.target.value = '';
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawText(text);
    onToast(`Loaded ${file.name}.`, 'default');
  };

  const handleImportAnki = () => {
    const { cards, warnings } = parseAnkiFlashcards(rawText, deckName);
    if (cards.length === 0) {
      onToast(warnings[0] ?? 'No valid flashcards found.', 'error');
      return;
    }
    const res = importAnkiCardsTransaction({
      cards,
      defaultDeckName: deckName,
      conflictMode: 'skip',
      sourceName: 'Anki CSV/TSV Import',
    });
    setRawText('');
    onToast(`Imported ${res.created} card(s) (${res.skipped} skipped).`, 'success');
    setTab('overview');
  };

  const handleImportIcs = () => {
    const { events, warnings } = parseIcsCalendar(rawText);
    if (events.length === 0) {
      onToast(warnings[0] ?? 'No VEVENT calendar entries found.', 'error');
      return;
    }
    const res = importIcsEventsTransaction({
      events,
      mapAs: icsMode,
      conflictMode: 'skip',
      sourceName: 'ICS Calendar Import',
    });
    setRawText('');
    onToast(`Imported ${res.created} ${icsMode}(s) (${res.skipped} skipped).`, 'success');
    setTab('overview');
  };

  const handleImportScores = () => {
    const { rows, warnings } = parseTestScoresCsv(rawText);
    if (rows.length === 0) {
      onToast(warnings[0] ?? 'No valid test score rows found.', 'error');
      return;
    }
    const res = importTestScoresTransaction({
      rows,
      sourceName: 'Test Scores CSV',
    });
    setRawText('');
    onToast(`Imported ${res.created} test score(s).`, 'success');
    setTab('overview');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--vx-text-primary)]">
            Import Center
          </h1>
          <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
            Every offline import uses local atomic transactions and logs into Import History.
          </p>
        </div>
        <SecondaryButton onClick={() => onNavigate('import_history')}>
          <History className="h-4 w-4" />
          Import History
        </SecondaryButton>
      </div>

      {tab === 'overview' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <AppCard interactive onClick={() => setSyllabusOpen(true)} className="space-y-2">
            <FilePlus2 className="h-6 w-6 text-[var(--vx-primary-soft)]" />
            <h2 className="text-base font-bold text-[var(--vx-text-primary)]">
              Syllabus & Roadmap Text
            </h2>
            <p className="text-xs text-[var(--vx-text-secondary)]">
              Paste outline, bullets, numbered lists, Markdown headings, or CSV.
            </p>
          </AppCard>
          <AppCard interactive onClick={() => setTab('anki')} className="space-y-2">
            <Layers className="h-6 w-6 text-[var(--vx-accent)]" />
            <h2 className="text-base font-bold text-[var(--vx-text-primary)]">
              Anki CSV / TSV Flashcards
            </h2>
            <p className="text-xs text-[var(--vx-text-secondary)]">
              Supports quoted multiline cells, BOM UTF-8, HTML stripping, and deck mapping.
            </p>
          </AppCard>
          <AppCard interactive onClick={() => setTab('ics')} className="space-y-2">
            <Calendar className="h-6 w-6" style={{ color: 'var(--vx-warning)' }} />
            <h2 className="text-base font-bold text-[var(--vx-text-primary)]">
              Calendar (.ics)
            </h2>
            <p className="text-xs text-[var(--vx-text-secondary)]">
              Import exams or study notes with bounded recurrence expansion and dedup.
            </p>
          </AppCard>
          <AppCard interactive onClick={() => onNavigate('notes')} className="space-y-2">
            <FileText className="h-6 w-6" style={{ color: 'var(--vx-success)' }} />
            <h2 className="text-base font-bold text-[var(--vx-text-primary)]">
              PDF Library Import
            </h2>
            <p className="text-xs text-[var(--vx-text-secondary)]">
              Store local PDFs privately in IndexedDB with reader bookmarks and night mode.
            </p>
          </AppCard>
          <AppCard interactive onClick={() => setTab('scores')} className="space-y-2">
            <TrendingUp className="h-6 w-6 text-[var(--vx-primary-soft)]" />
            <h2 className="text-base font-bold text-[var(--vx-text-primary)]">
              Test Scores CSV
            </h2>
            <p className="text-xs text-[var(--vx-text-secondary)]">
              Bulk import historical scores (date, title, subject, marks, total).
            </p>
          </AppCard>
          <AppCard interactive onClick={() => onNavigate('settings')} className="space-y-2">
            <Database className="h-6 w-6 text-[var(--vx-text-secondary)]" />
            <h2 className="text-base font-bold text-[var(--vx-text-primary)]">
              VAIXJA Backup Restore
            </h2>
            <p className="text-xs text-[var(--vx-text-secondary)]">
              Restore a single-file SQLite database backup between desktop and Android.
            </p>
          </AppCard>
        </div>
      ) : (
        <AppCard
          className="space-y-4 max-w-2xl"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => void handleDrop(e)}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[var(--vx-text-primary)]">
              {tab === 'anki'
                ? 'Import Anki CSV / TSV'
                : tab === 'ics'
                  ? 'Import .ics Calendar'
                  : 'Import Test Scores CSV'}
            </h2>
            <SecondaryButton onClick={() => setTab('overview')} className="text-xs py-1.5 px-3">
              Back
            </SecondaryButton>
          </div>

          {tab === 'anki' ? (
            <input
              type="text"
              value={deckName}
              onChange={(e) => setDeckName(e.target.value)}
              placeholder="Default deck name"
              className="vx-input w-full px-3 py-2 text-xs"
            />
          ) : null}

          {tab === 'ics' ? (
            <div className="flex gap-2 text-xs">
              <button
                type="button"
                onClick={() => setIcsMode('exam')}
                className={`rounded-[10px] border px-3 py-1.5 font-semibold cursor-pointer ${
                  icsMode === 'exam'
                    ? 'border-[var(--vx-primary)] bg-[var(--vx-primary)]/18 text-[var(--vx-primary-soft)]'
                    : 'border-[var(--vx-border)] text-[var(--vx-text-secondary)]'
                }`}
              >
                Map as Exams
              </button>
              <button
                type="button"
                onClick={() => setIcsMode('note')}
                className={`rounded-[10px] border px-3 py-1.5 font-semibold cursor-pointer ${
                  icsMode === 'note'
                    ? 'border-[var(--vx-primary)] bg-[var(--vx-primary)]/18 text-[var(--vx-primary-soft)]'
                    : 'border-[var(--vx-border)] text-[var(--vx-text-secondary)]'
                }`}
              >
                Map as Notes
              </button>
            </div>
          ) : null}

          <textarea
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={8}
            placeholder={
              tab === 'anki'
                ? 'front,back,tags,deck\nWhat is F=ma?,Newton second law,physics,Mechanics'
                : tab === 'ics'
                  ? 'Paste .ics file contents or drag-and-drop a .ics file here...'
                  : 'date,title,subject,marks,total\n2026-12-01,Unit Test 1,Physics,82,100'
            }
            className="vx-input w-full px-3.5 py-2.5 text-xs font-mono"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="cursor-pointer rounded-[12px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--vx-text-primary)]">
              Load local file
              <input
                type="file"
                accept={tab === 'ics' ? '.ics,.txt' : '.csv,.tsv,.txt'}
                className="hidden"
                onChange={(e) => void handleLoadFile(e)}
              />
            </label>
            <PrimaryButton
              onClick={
                tab === 'anki'
                  ? handleImportAnki
                  : tab === 'ics'
                    ? handleImportIcs
                    : handleImportScores
              }
            >
              Run Import
            </PrimaryButton>
          </div>
        </AppCard>
      )}

      <TextImportModal
        open={syllabusOpen}
        target="subjects"
        onClose={() => setSyllabusOpen(false)}
        onImported={({ summaryText }) => onToast(summaryText, 'success')}
      />
    </div>
  );
}

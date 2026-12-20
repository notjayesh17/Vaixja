import { useMemo } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  ChevronRight,
  FilePlus2,
  FileText,
  Layers,
  TimerReset,
  TrendingUp,
} from 'lucide-react';
import type { RouteKey } from '../../domain/models';
import { listSubjects } from '../../data/repositories/subjectsRepo';
import { listNotes } from '../../data/repositories/notesRepo';
import { listPdfDocuments } from '../../data/repositories/pdfsRepo';
import { listMistakes } from '../../data/repositories/mistakesRepo';
import { listTests } from '../../data/repositories/testsRepo';
import { listMockAttempts } from '../../data/repositories/mockAnalysisRepo';
import { countDueFlashcardsToday, listFlashcardDecks } from '../../data/repositories/flashcardsRepo';
import { AppCard } from '../../shared/components/ui';
import { getStaggerDelayMs } from '../../core/theme/motion';

export function LibraryView({ onNavigate }: { onNavigate: (route: RouteKey) => void }) {
  const counts = useMemo(() => {
    const subjects = listSubjects().length;
    const notes = listNotes().length;
    const pdfs = listPdfDocuments().length;
    const mistakes = listMistakes().length;
    const tests = listTests().length;
    const mockAttempts = listMockAttempts().length;
    const decks = listFlashcardDecks().length;
    const dueCards = countDueFlashcardsToday();
    return { subjects, notes, pdfs, mistakes, tests, mockAttempts, decks, dueCards };
  }, []);

  const items = [
    {
      key: 'subjects' as RouteKey,
      title: 'Subjects & Syllabus',
      subtitle: 'Organize subjects, chapters, difficulty, and topic checklists.',
      count: `${counts.subjects} subjects`,
      color: '#7C5CFF',
      icon: <BookOpen className="h-6 w-6" />,
    },
    {
      key: 'notes' as RouteKey,
      title: 'Notes & PDF Library',
      subtitle: 'Masonry study notes with instant search and offline PDF reader.',
      count: `${counts.notes} notes · ${counts.pdfs} PDFs`,
      color: '#22D3EE',
      icon: <FileText className="h-6 w-6" />,
    },
    {
      key: 'mistakes' as RouteKey,
      title: 'Mistake Book',
      subtitle: 'Review errors with 3D flashcards and track mastered concepts.',
      count: `${counts.mistakes} logged`,
      color: '#F87171',
      icon: <AlertTriangle className="h-6 w-6" />,
    },
    {
      key: 'flashcards' as RouteKey,
      title: 'Flashcards (SM-2)',
      subtitle: '3D flip decks with spaced repetition ratings, swipe review, and text import.',
      count: `${counts.decks} decks · ${counts.dueCards} due`,
      color: '#A78BFA',
      icon: <Layers className="h-6 w-6" />,
    },
    {
      key: 'tests' as RouteKey,
      title: 'Tests & Marks',
      subtitle: 'Log assessments with score rings and per-subject trends.',
      count: `${counts.tests} tests`,
      color: '#34D399',
      icon: <TrendingUp className="h-6 w-6" />,
    },
    {
      key: 'mock_test' as RouteKey,
      title: 'Mock Test Mode',
      subtitle: 'Timed exam simulation that saves marks and per-question mistakes.',
      count: 'Timed simulator',
      color: '#FBBF24',
      icon: <TimerReset className="h-6 w-6" />,
    },
    {
      key: 'mock_analysis' as RouteKey,
      title: 'Mock Test Analysis',
      subtitle: 'Deep post-mock breakdown: marks lost, error types, section speed, and trends.',
      count: `${counts.mockAttempts} attempt${counts.mockAttempts === 1 ? '' : 's'}`,
      color: '#60A5FA',
      icon: <BarChart3 className="h-6 w-6" />,
    },
    {
      key: 'import_center' as RouteKey,
      title: 'Import Center',
      subtitle: 'Bring in syllabus outlines, Anki CSV/TSV decks, .ics calendars, and score sheets.',
      count: 'Offline importers',
      color: '#2DD4BF',
      icon: <FilePlus2 className="h-6 w-6" />,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--vx-text-primary)]">
          Library
        </h1>
        <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
          All your study materials, notes, PDFs, mistakes, and test records in one place.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {items.map((item, idx) => (
          <AppCard
            key={item.key}
            interactive
            onClick={() => onNavigate(item.key)}
            style={{ animationDelay: `${getStaggerDelayMs(idx)}ms` }}
            className="vx-animate-stagger flex items-start gap-4"
          >
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px]"
              style={{
                backgroundColor: `color-mix(in srgb, ${item.color} 18%, transparent)`,
                color: item.color,
              }}
            >
              {item.icon}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[var(--vx-text-primary)]">
                  {item.title}
                </h2>
                <ChevronRight className="h-4 w-4 shrink-0 text-[var(--vx-text-disabled)]" />
              </div>
              <p className="mt-1 text-xs text-[var(--vx-text-secondary)] leading-relaxed">
                {item.subtitle}
              </p>
              <p
                className="mt-2.5 text-xs font-mono font-semibold"
                style={{ color: item.color }}
              >
                {item.count}
              </p>
            </div>
          </AppCard>
        ))}
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronRight, Search } from 'lucide-react';
import type { RouteKey } from '../../domain/models';
import { AppCard } from '../../shared/components/ui';
import { getStaggerDelayMs } from '../../core/theme/motion';

const GUIDE_SECTIONS: Array<{ title: string; body: string }> = [
  {
    title: 'Offline Storage & Privacy',
    body: 'VAIXJA stores every record inside a relational SQLite database persisted directly on your device using IndexedDB. No accounts, cloud sync, analytics, AI, or network calls are ever used. Imported PDFs, images, backups, and audio files stay in local browser storage.',
  },
  {
    title: 'Navigation, Side Drawer & Quick Capture',
    body: 'Use the 5-tab bottom bar (Home, Roadmap, Timer, Library, Tutor) on mobile and tap the top-left menu button to open the Side Drawer containing Profile, Exams & Calendar, Weak Areas, Pace Calculator, Revisions, Analytics, Weekly Review, Level & Rewards, Achievements, Mock Analysis, Import Center, Focus Audio, Tags, Import History, Settings, and User Guide. On desktop, use the sidebar or press keys 1 to 5 to switch tabs and Ctrl/Cmd + K for Global Search. Press and hold the Library tab on mobile or click Quick Capture on Home to log notes, tasks, mistakes, or flashcards rapidly.',
  },
  {
    title: 'Exam Profiles & Onboarding',
    body: 'Set up one or more independent competitive exams inside Profile & Exams. Each exam stores its own exam date, target score, sections, marking scheme (+correct / -negative), daily study hours, wake/sleep schedule, and best focus time. Adding an exam profile automatically adds it to your Exams calendar for countdowns.',
  },
  {
    title: 'Readiness Score, Capacity & Pace Calculator',
    body: 'VAIXJA computes a transparent 0-100 Readiness Score from Syllabus Coverage, Revision Health, Recent Test Performance, and 28-Day Consistency. Any component without data yet is excluded and the remaining weights are renormalized automatically. Capacity blends your rolling 14 days of study sessions with your target daily hours. Use Pace Calculator to see required chapters and minutes per day and trigger a guilt-free Recovery Plan that spreads overdue tasks across upcoming days within capacity.',
  },
  {
    title: 'One Next Action & Weak Areas',
    body: 'Home highlights a single recommended next step prioritized deterministically: overdue revisions first, then today or overdue roadmap tasks, then nearest upcoming tasks, then weak areas or unstarted chapters. Weak Areas ranks chapters transparently by unmastered mistakes, overdue revisions, and difficulty.',
  },
  {
    title: 'Offline Tutor',
    body: 'Open the Tutor tab for 7 deterministic, rule-based intents computed strictly from your local SQLite records: what to study next, why you are behind, last N days plan, weekly review, how to improve weak areas, what to revise today, and analysis of your latest mock test. Zero AI and zero network calls.',
  },
  {
    title: 'Motivation Lines & Language Settings',
    body: 'VAIXJA includes 36 bundled English and Hinglish motivational lines with zero repeats until the full set cycles through. Configure English, Hinglish, or Both inside Settings, and toggle the pre-home motivation moment or the Line of the Day card on Home independently.',
  },
  {
    title: 'Levels, XP, Discipline, Quests & Reward Vault',
    body: 'Earn XP from real completed actions (focus sessions of at least 10 minutes up to a 200 XP/day cap, roadmap tasks, revisions, mock analyses, and Morning/Evening Rituals). Progress through Aspirant, Challenger, Warrior, Topper, and Legend ranks. Maintain a 10-minute minimum-day streak, inspect your rolling Discipline Score, complete daily and weekly quests, set a Weekly Pledge, and define personal rewards inside your Reward Vault.',
  },
  {
    title: 'Mock Test Analysis & Error Types',
    body: 'Log completed mock tests in Quick section mode or Detailed question-by-question mode using your exam marking scheme. Inspect marks lost to wrong answers, negative marking, and skipped items, error-type breakdowns (concept gap, silly mistake, time pressure, guess, misread), section speed tables, guessing impact, slow-and-wrong alerts, and trend insights (unlocked after 3 attempts). Send wrong questions directly to the Mistake Book in one tap.',
  },
  {
    title: 'Import Center & Supported Formats',
    body: 'Open Import Center from the Library, Side Drawer, or Settings to import offline data without network access: (1) Syllabus and roadmap outlines via text parser (e.g., "Subject -> Chapter -> Topic", "@2027-01-15 !high ~45m"), (2) Anki CSV/TSV flashcard decks with quoted multiline fields, BOM handling, and HTML stripping, (3) .ics calendar files with bounded RRULE expansion and duplicate protection, and (4) Test Scores CSV files (columns: title, date, score, total, subject).',
  },
  {
    title: 'Home Screen Widgets (Android Preview)',
    body: 'View a live snapshot preview of Next Action, Today tasks, Streak, and Readiness inside Settings. On web and desktop builds this displays the exact offline snapshot data generated from SQLite as a graceful platform fallback.',
  },
  {
    title: 'Text Import & Round-Trip Outline Export',
    body: 'Paste plain text, load a local .txt/.md/.csv file, or type directly in the line-numbered editor to build Subjects, Chapters, Topics, Roadmaps, Phases, Milestones, Tasks, Exam syllabi, Flashcards (question :: answer), and Mistake blocks. Auto-detect supports indented outlines, bullet lists, numbered lists, Markdown headings, and CSV/TSV with column mapping. Inline tokens include @date (such as @2027-01-15, @tomorrow, @mon), !high/!med/!low priority, ~45m/~2h duration, #subject, [x]/[ ] completion, and (start to end) ranges. Preview and reorder items before importing, choose skip/merge/new conflict handling, and use Undo or Import History anytime. Subjects and Roadmaps can also copy or download as plain-text outlines for round-trip editing.',
  },
  {
    title: 'Roadmap System (Phases, Milestones, Tasks)',
    body: 'Organize long-term goals hierarchically: Roadmap -> Phases -> Milestones -> Tasks. Switch between Today, Week, List, and Timeline (Gantt) views. Link tasks with dependencies to enforce order (with automatic cycle protection), link roadmaps to exams for live countdowns, duplicate roadmaps as templates, or archive finished ones.',
  },
  {
    title: 'Auto-Schedule & On-Track Delta',
    body: 'Inside any Roadmap, open Auto-Schedule to distribute pending chapters weighted by difficulty across your available study days up to a target exam date. Preview and tweak the generated draft before saving. Missed tasks can be rescheduled across remaining days in one tap.',
  },
  {
    title: 'Focus Timer, Focus Mode & Sessions',
    body: 'Switch between Pomodoro and Stopwatch modes with configurable durations and a circular gradient ring. Open Focus Mode for a full-screen minimal countdown with Wake Lock support, playlist selector, confirm-before-leaving prompt, and post-session reflection rating. Interrupted exits are recorded accurately in session history.',
  },
  {
    title: 'Subjects, Chapters & Topics',
    body: 'Create subjects with custom colors, icons, and target hours. Track chapters across Not started, In progress, Done, and Revised statuses with difficulty dots and topic checklists. Deleting a parent always displays a cascade count warning first.',
  },
  {
    title: 'Flashcards (SM-2) & Revision Planner',
    body: 'Create flashcard decks with optional local images or click Import Text right from the Decks screen to pick an existing deck or create a new one from "question :: answer" lines. Inside any deck you can also copy cards as plain text or download a .txt file for round-trip editing. Study cards with 3D flips, swipe gestures, and SM-2 ratings (Again, Hard, Good, Easy). Pair flashcards with the Revision Planner for spaced chapter and topic intervals.',
  },
  {
    title: 'Mock Test Mode & Tests Tracker',
    body: 'Launch timed exam simulations in Mock Test Mode with pause/resume controls. When time ends or you submit, record marks directly into your Tests log and optionally save per-question mistakes into the Mistake Book.',
  },
  {
    title: 'Mistake Book & 3D Flashcard Review',
    body: 'Capture tricky questions, your wrong attempt, the correct solution, error category, and optional local images. Bulk import entries from text blocks or open Flashcard Review to tap-flip cards in 3D until mastered.',
  },
  {
    title: 'Notes & Offline PDF Night Mode',
    body: 'Write pinned, tagged study notes displayed in a masonry layout and indexed with SQLite FTS4 full-text search. Import PDFs into local storage to track reading progress bars, jump directly to page numbers, save bookmarks, and toggle eye-friendly Night Mode.',
  },
  {
    title: 'Study Goals, Streak Protection & Weekly Review',
    body: 'Track daily and weekly study-time and task rings on the Dashboard and adjust targets in Settings. Unlocking achievements awards streak freezes you can apply to protect a missed day. Open Weekly Review to inspect auto-calculated summaries, write reflection notes, and archive weekly snapshots.',
  },
  {
    title: 'Shared Tags & Import History',
    body: 'Manage color-coded tags across flashcards, notes, tasks, and mistakes in Tag Manager. Inspect past text imports in Import History and undo created items atomically inside a SQLite transaction.',
  },
  {
    title: 'App Lock & Privacy Blur',
    body: 'Protect your study workspace with a 4 to 6 digit PIN hashed locally using salted PBKDF2-SHA256. Configure lock delay after switching tabs or minimizing, and enjoy automatic privacy blurring whenever the window loses focus. Biometric availability is checked locally on supported browsers.',
  },
  {
    title: 'Analytics & Achievements',
    body: 'Inspect date-range filtered KPIs, daily study bars, a subject breakdown donut chart, peak focus hours, test score trends, and a 12-week violet-intensity consistency heatmap. Achievements unlock automatically from real milestones.',
  },
  {
    title: 'Focus Audio & Mini Player',
    body: 'Import MP3, WAV, M4A, or OGG files into local storage and group them into playlists. Control shuffle, repeat, seek, and volume from the now-playing card or the docked mini player above the bottom navigation bar.',
  },
  {
    title: 'Automatic Backups, Restore & Export',
    body: 'Schedule daily or weekly local SQLite snapshots inside Settings with automatic retention limits, restore or delete snapshots anytime, and optionally save backups to a chosen folder on supported browsers. Manual binary SQLite, JSON, and CSV exports are always available.',
  },
  {
    title: 'Install as Offline App (PWA)',
    body: 'Install VAIXJA on your home screen or desktop using the Install button in the sidebar, header, or Settings. On iPhone or iPad, open Safari Share and choose Add to Home Screen. All app files, bundled fonts, and the local SQLite database engine are cached by a service worker so VAIXJA opens and works without an internet connection.',
  },
  {
    title: 'Themes, Accents & Accessibility',
    body: 'Switch between Dark, Light, and System themes plus 8 live accent presets in Settings. Toggle Reduce Motion to disable animations or Haptic Feedback for mobile tap vibration.',
  },
];

export function UserGuideView({ onNavigate }: { onNavigate: (route: RouteKey) => void }) {
  const [query, setQuery] = useState('');
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return GUIDE_SECTIONS;
    return GUIDE_SECTIONS.filter(
      (s) => s.title.toLowerCase().includes(q) || s.body.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <button
          type="button"
          onClick={() => onNavigate('settings')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--vx-accent)] hover:underline mb-3 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Settings
        </button>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--vx-text-primary)]">
          User Guide
        </h1>
        <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
          Searchable offline reference covering every module and workflow.
        </p>
      </div>

      <div className="relative">
        <Search className="h-4 w-4 text-[var(--vx-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search guide topics..."
          aria-label="Search guide topics"
          className="vx-input w-full pl-10 pr-3.5 py-2.5 text-sm"
        />
      </div>

      <div className="space-y-2.5">
        {filtered.length === 0 ? (
          <AppCard className="text-center text-sm text-[var(--vx-text-secondary)] py-8">
            No guide entries match "{query}".
          </AppCard>
        ) : (
          filtered.map((sec, idx) => {
            const isOpen = openIndex === idx || query.trim().length > 0;
            return (
              <AppCard
                key={sec.title}
                className="vx-animate-stagger !p-0 overflow-hidden"
                style={{ animationDelay: `${getStaggerDelayMs(idx)}ms` }}
              >
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen && query.trim().length === 0 ? null : idx)}
                  className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left cursor-pointer"
                >
                  <span className="text-sm font-semibold text-[var(--vx-text-primary)]">
                    {sec.title}
                  </span>
                  {isOpen ? (
                    <ChevronDown className="h-4 w-4 shrink-0 text-[var(--vx-accent)]" />
                  ) : (
                    <ChevronRight className="h-4 w-4 shrink-0 text-[var(--vx-text-secondary)]" />
                  )}
                </button>
                {isOpen ? (
                  <div className="px-5 pb-5 pt-0 text-sm leading-relaxed text-[var(--vx-text-secondary)] border-t border-[var(--vx-border)]/50 pt-3">
                    {sec.body}
                  </div>
                ) : null}
              </AppCard>
            );
          })
        )}
      </div>
    </div>
  );
}

export interface AchievementDef {
  key: string;
  title: string;
  description: string;
  category: string;
  threshold: number;
  icon: string;
}

export const ACHIEVEMENT_DEFINITIONS: AchievementDef[] = [
  {
    key: 'first_session',
    title: 'First Session',
    description: 'Log your first study session.',
    category: 'Study Time',
    threshold: 1,
    icon: 'clock',
  },
  {
    key: 'hours_5',
    title: 'Five Hours Logged',
    description: 'Accumulate 5 hours of focused study.',
    category: 'Study Time',
    threshold: 5,
    icon: 'clock',
  },
  {
    key: 'hours_25',
    title: 'Twenty-Five Hours',
    description: 'Accumulate 25 hours of focused study.',
    category: 'Study Time',
    threshold: 25,
    icon: 'award',
  },
  {
    key: 'hours_100',
    title: 'Century Scholar',
    description: 'Accumulate 100 hours of focused study.',
    category: 'Study Time',
    threshold: 100,
    icon: 'trophy',
  },
  {
    key: 'streak_3',
    title: 'Three-Day Streak',
    description: 'Study on 3 consecutive days.',
    category: 'Consistency',
    threshold: 3,
    icon: 'flame',
  },
  {
    key: 'streak_7',
    title: 'Seven-Day Streak',
    description: 'Study on 7 consecutive days.',
    category: 'Consistency',
    threshold: 7,
    icon: 'flame',
  },
  {
    key: 'streak_30',
    title: 'Monthly Habit',
    description: 'Study on 30 consecutive days.',
    category: 'Consistency',
    threshold: 30,
    icon: 'flame',
  },
  {
    key: 'tasks_1',
    title: 'Task Initiated',
    description: 'Complete your first planned task.',
    category: 'Tasks',
    threshold: 1,
    icon: 'check-circle',
  },
  {
    key: 'tasks_25',
    title: 'Consistent Planner',
    description: 'Complete 25 tasks.',
    category: 'Tasks',
    threshold: 25,
    icon: 'check-square',
  },
  {
    key: 'tasks_100',
    title: 'Execution Master',
    description: 'Complete 100 tasks.',
    category: 'Tasks',
    threshold: 100,
    icon: 'check-square',
  },
  {
    key: 'chapters_1',
    title: 'Chapter Completed',
    description: 'Mark your first chapter complete.',
    category: 'Syllabus',
    threshold: 1,
    icon: 'book-open',
  },
  {
    key: 'chapters_10',
    title: 'Syllabus Builder',
    description: 'Complete 10 chapters across subjects.',
    category: 'Syllabus',
    threshold: 10,
    icon: 'layers',
  },
  {
    key: 'revisions_10',
    title: 'Active Recall',
    description: 'Complete 10 spaced repetition revisions.',
    category: 'Retention',
    threshold: 10,
    icon: 'repeat',
  },
  {
    key: 'tests_1',
    title: 'First Benchmark',
    description: 'Record your first test score.',
    category: 'Assessment',
    threshold: 1,
    icon: 'target',
  },
  {
    key: 'tests_10',
    title: 'Tested and Measured',
    description: 'Record 10 tests.',
    category: 'Assessment',
    threshold: 10,
    icon: 'trending-up',
  },
  {
    key: 'test_score_90',
    title: 'Distinction Mark',
    description: 'Score 90% or above on a test.',
    category: 'Assessment',
    threshold: 90,
    icon: 'star',
  },
  {
    key: 'mistakes_10',
    title: 'Error Analyst',
    description: 'Master 10 logged mistakes.',
    category: 'Retention',
    threshold: 10,
    icon: 'shield-check',
  },
  {
    key: 'notes_10',
    title: 'Research Library',
    description: 'Write 10 study notes.',
    category: 'Library',
    threshold: 10,
    icon: 'file-text',
  },
];

export interface ActivitySnapshot {
  sessionCount: number;
  totalHours: number;
  currentStreak: number;
  longestStreak: number;
  completedTasks: number;
  completedChapters: number;
  completedRevisions: number;
  testCount: number;
  bestTestPercentage: number;
  masteredMistakes: number;
  noteCount: number;
}

export function getAchievementMetric(key: string, snap: ActivitySnapshot): number {
  switch (key) {
    case 'first_session':
      return snap.sessionCount;
    case 'hours_5':
    case 'hours_25':
    case 'hours_100':
      return snap.totalHours;
    case 'streak_3':
    case 'streak_7':
    case 'streak_30':
      return Math.max(snap.currentStreak, snap.longestStreak);
    case 'tasks_1':
    case 'tasks_25':
    case 'tasks_100':
      return snap.completedTasks;
    case 'chapters_1':
    case 'chapters_10':
      return snap.completedChapters;
    case 'revisions_10':
      return snap.completedRevisions;
    case 'tests_1':
    case 'tests_10':
      return snap.testCount;
    case 'test_score_90':
      return snap.bestTestPercentage;
    case 'mistakes_10':
      return snap.masteredMistakes;
    case 'notes_10':
      return snap.noteCount;
    default:
      return 0;
  }
}

export function evaluateUnlocks(
  alreadyUnlockedKeys: Set<string>,
  snap: ActivitySnapshot
): string[] {
  const newlyUnlocked: string[] = [];
  for (const def of ACHIEVEMENT_DEFINITIONS) {
    if (alreadyUnlockedKeys.has(def.key)) continue;
    const value = getAchievementMetric(def.key, snap);
    if (value >= def.threshold) {
      newlyUnlocked.push(def.key);
    }
  }
  return newlyUnlocked;
}

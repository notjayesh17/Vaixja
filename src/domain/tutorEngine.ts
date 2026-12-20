import { daysBetween } from '../core/dates';
import type { RouteKey } from './models';
import type {
  NextActionRecommendation,
  PaceResult,
  ReadinessResult,
  WeakAreaItem,
} from './examEngines';
import type { MockAnalysisSummary } from './mockAnalysisEngine';

export type TutorIntentKey =
  | 'next_study'
  | 'why_behind'
  | 'plan_last_n'
  | 'week_review'
  | 'improve_weak'
  | 'revise_today'
  | 'analyze_last_mock';

export interface TutorIntentMeta {
  key: TutorIntentKey;
  label: string;
  description: string;
}

export const TUTOR_INTENTS: readonly TutorIntentMeta[] = [
  {
    key: 'next_study',
    label: 'What should I study now?',
    description: 'Uses overdue revisions, due tasks, and weak areas.',
  },
  {
    key: 'why_behind',
    label: 'Why am I behind?',
    description: 'Compares your required pace with your real 14-day capacity.',
  },
  {
    key: 'plan_last_n',
    label: 'Plan my last N days',
    description: 'Splits remaining days into Foundation, Practice, and Revision.',
  },
  {
    key: 'week_review',
    label: 'How is my week going?',
    description: 'Summarizes logged hours, tasks completed, and streak.',
  },
  {
    key: 'improve_weak',
    label: 'How do I improve my weak topic?',
    description: 'Shows exact mistakes and overdue revisions behind your weakest unit.',
  },
  {
    key: 'revise_today',
    label: 'What should I revise today?',
    description: 'Lists overdue and due spaced-repetition reviews.',
  },
  {
    key: 'analyze_last_mock',
    label: 'Analyze my last mock',
    description: 'Explains marks lost, error types, and next actions.',
  },
];

export interface TutorAnswerAction {
  label: string;
  route: RouteKey;
}

export interface TutorAnswer {
  intent: TutorIntentKey;
  title: string;
  body: string;
  numbers: Array<{ label: string; value: string }>;
  actions: TutorAnswerAction[];
}

export interface TutorContext {
  todayKey: string;
  nextAction: NextActionRecommendation;
  pace: PaceResult | null;
  readiness: ReadinessResult;
  weakAreas: WeakAreaItem[];
  overdueTasksCount: number;
  dueRevisionsCount: number;
  dueRevisionNames: string[];
  weekMinutes: number;
  weeklyGoalMinutes: number;
  completedTasksThisWeek: number;
  streakDays: number;
  examDate: string | null;
  examName: string | null;
  lastMockTitle: string | null;
  lastMockSummary: MockAnalysisSummary | null;
}

export function buildTutorAnswer(intent: TutorIntentKey, ctx: TutorContext): TutorAnswer {
  switch (intent) {
    case 'next_study': {
      return {
        intent,
        title: ctx.nextAction.title,
        body:
          ctx.nextAction.kind === 'empty'
            ? 'There is not enough data yet to pick a specific task. Add at least one syllabus chapter or roadmap task, and I will prioritize your next step automatically.'
            : `${ctx.nextAction.reason} Starting with a focused ${ctx.nextAction.estimatedMinutes}-minute block builds momentum without overwhelm.`,
        numbers: [
          { label: 'Estimated block', value: `${ctx.nextAction.estimatedMinutes} min` },
          { label: 'Due revisions', value: `${ctx.dueRevisionsCount}` },
          { label: 'Overdue tasks', value: `${ctx.overdueTasksCount}` },
        ],
        actions: [
          { label: 'Start Focus Timer', route: 'timer' },
          { label: 'Open Roadmap', route: 'roadmap' },
        ],
      };
    }

    case 'why_behind': {
      if (!ctx.pace) {
        return {
          intent,
          title: 'Set an exam profile to measure pace',
          body: 'I need an active exam profile with an exam date and syllabus chapters to compare your required pace against your real study capacity.',
          numbers: [{ label: 'Overdue tasks', value: `${ctx.overdueTasksCount}` }],
          actions: [
            { label: 'Open Profile', route: 'profile' },
            { label: 'Open Pace Calculator', route: 'pace_calculator' },
          ],
        };
      }
      return {
        intent,
        title:
          ctx.pace.status === 'on_track'
            ? 'You are currently on track'
            : ctx.pace.status === 'slightly_behind'
              ? 'Slightly behind your target pace'
              : 'Your plan exceeds current capacity',
        body: `${ctx.pace.explanation} No guilt—use the Recovery engine to rebalance missed tasks into realistic upcoming days.`,
        numbers: [
          { label: 'Days left', value: `${ctx.pace.daysLeft}` },
          { label: 'Remaining chapters', value: `${ctx.pace.remainingChapters}` },
          { label: 'Required/day', value: `${ctx.pace.requiredMinutesPerDay} min` },
          { label: 'Capacity/day', value: `${ctx.pace.dailyCapacityMinutes} min` },
        ],
        actions: [
          { label: 'Open Pace Calculator', route: 'pace_calculator' },
          { label: 'Recover in Roadmap', route: 'roadmap' },
        ],
      };
    }

    case 'plan_last_n': {
      const daysLeft = ctx.examDate
        ? Math.max(1, daysBetween(ctx.todayKey, ctx.examDate))
        : 30;
      const foundation = Math.max(1, Math.floor(daysLeft * 0.45));
      const practice = Math.max(1, Math.floor(daysLeft * 0.35));
      const revision = Math.max(1, daysLeft - foundation - practice);
      return {
        intent,
        title: ctx.examName
          ? `${daysLeft}-day sprint split for ${ctx.examName}`
          : `Suggested ${daysLeft}-day study split`,
        body: ctx.examDate
          ? `Use the first ${foundation} days to finish remaining core chapters, the next ${practice} days for timed mocks and weak-area drills, and the final ${revision} days strictly for spaced revision and mistake review.`
          : 'No exam date is set yet, so this template uses 30 days. Set an exam date in your Profile for a tailored countdown split.',
        numbers: [
          { label: 'Foundation', value: `${foundation} days` },
          { label: 'Practice & mocks', value: `${practice} days` },
          { label: 'Final revision', value: `${revision} days` },
        ],
        actions: [
          { label: 'Open Roadmap', route: 'roadmap' },
          { label: 'Open Mock Analysis', route: 'mock_analysis' },
        ],
      };
    }

    case 'week_review': {
      const pct =
        ctx.weeklyGoalMinutes > 0
          ? Math.min(100, Math.round((ctx.weekMinutes / ctx.weeklyGoalMinutes) * 100))
          : 0;
      return {
        intent,
        title:
          pct >= 80
            ? 'Strong week so far'
            : pct >= 40
              ? 'Steady progress this week'
              : 'Gentle restart opportunity',
        body: `You have logged ${ctx.weekMinutes} of ${ctx.weeklyGoalMinutes} target minutes (${pct}%) and completed ${ctx.completedTasksThisWeek} task(s) this week. Ten honest focused minutes today keeps your habit chain moving.`,
        numbers: [
          { label: 'Minutes logged', value: `${ctx.weekMinutes} min` },
          { label: 'Tasks done', value: `${ctx.completedTasksThisWeek}` },
          { label: 'Current streak', value: `${ctx.streakDays}d` },
          {
            label: 'Readiness',
            value: ctx.readiness.score !== null ? `${ctx.readiness.score}/100` : 'No data',
          },
        ],
        actions: [
          { label: 'Open Weekly Review', route: 'weekly_review' },
          { label: 'Start Focus Timer', route: 'timer' },
        ],
      };
    }

    case 'improve_weak': {
      if (ctx.weakAreas.length === 0) {
        return {
          intent,
          title: 'No weak areas flagged yet',
          body: 'Log mistakes in the Mistake Book, mark difficult chapters, or schedule revisions so I can rank where your next mark gains live.',
          numbers: [{ label: 'Flagged topics', value: '0' }],
          actions: [
            { label: 'Open Mistake Book', route: 'mistakes' },
            { label: 'Open Weak Areas', route: 'weak_areas' },
          ],
        };
      }
      const top = ctx.weakAreas[0];
      return {
        intent,
        title: `Focus on ${top.chapterName} (${top.subjectName})`,
        body: `This chapter ranks highest for attention because of: ${top.reasons.join(', ')}. Review the concept briefly, fix one mistake card, then schedule a follow-up revision in 3 days.`,
        numbers: [
          { label: 'Weakness score', value: `${top.score}/100` },
          { label: 'Unmastered mistakes', value: `${top.mistakeCount}` },
          { label: 'Overdue revisions', value: `${top.overdueRevisions}` },
        ],
        actions: [
          { label: 'Open Weak Areas', route: 'weak_areas' },
          { label: 'Schedule Revision', route: 'revisions' },
        ],
      };
    }

    case 'revise_today': {
      if (ctx.dueRevisionsCount === 0) {
        return {
          intent,
          title: 'No revisions due today',
          body: 'You are caught up on spaced repetition for now. Complete a chapter or schedule a revision from Subjects to build your review queue.',
          numbers: [{ label: 'Due today', value: '0' }],
          actions: [
            { label: 'Open Subjects', route: 'subjects' },
            { label: 'Open Flashcards', route: 'flashcards' },
          ],
        };
      }
      return {
        intent,
        title: `${ctx.dueRevisionsCount} revision(s) ready today`,
        body: `Start with: ${ctx.dueRevisionNames.slice(0, 3).join(', ')}. Clearing active recall before starting new chapters prevents forgetting.`,
        numbers: [
          { label: 'Due revisions', value: `${ctx.dueRevisionsCount}` },
          { label: 'Suggested block', value: `${Math.min(60, ctx.dueRevisionsCount * 15)} min` },
        ],
        actions: [
          { label: 'Open Revisions', route: 'revisions' },
          { label: 'Start Focus Timer', route: 'timer' },
        ],
      };
    }

    case 'analyze_last_mock': {
      if (!ctx.lastMockSummary) {
        return {
          intent,
          title: 'Log a mock attempt first',
          body: 'Use Mock Test Analysis (Quick or Detailed entry) to record your section scores or question grid. I will then break down negative marking, error types, and recoverable marks.',
          numbers: [{ label: 'Mock attempts', value: '0' }],
          actions: [
            { label: 'Open Mock Analysis', route: 'mock_analysis' },
            { label: 'Start Mock Test', route: 'mock_test' },
          ],
        };
      }
      const s = ctx.lastMockSummary;
      const topError = s.errorTypeLoss[0];
      return {
        intent,
        title: ctx.lastMockTitle ?? 'Latest Mock Attempt',
        body: topError
          ? `Net score ${s.netScore}/${s.maxMarks} (${s.percentage}%). Your largest marks loss came from ${topError.label.toLowerCase()} (${topError.marksLost} marks across ${topError.count} question(s)). Fix silly mistakes and time pressure first for the fastest gain.`
          : `Net score ${s.netScore}/${s.maxMarks} (${s.percentage}%) with ${s.accuracyPercent}% accuracy. Tag wrong questions with error types in Detailed mode to see recoverable marks.`,
        numbers: [
          { label: 'Net score', value: `${s.netScore}/${s.maxMarks}` },
          { label: 'Accuracy', value: `${s.accuracyPercent}%` },
          { label: 'Negative lost', value: `${s.negativeMarksLost}` },
          { label: 'Recoverable', value: `${s.recoverableMarks}` },
        ],
        actions: [
          { label: 'Open Mock Analysis', route: 'mock_analysis' },
          { label: 'Open Mistake Book', route: 'mistakes' },
        ],
      };
    }
  }
}

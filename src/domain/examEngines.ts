import { addDays, daysBetween, isoToLocalDateKey } from '../core/dates';
import type {
  Chapter,
  Mistake,
  Revision,
  RoadmapTask,
  StudySession,
  Subject,
  TestRecord,
  Topic,
} from './models';

export interface ReadinessWeights {
  syllabus: number;
  revision: number;
  tests: number;
  consistency: number;
}

export const DEFAULT_READINESS_WEIGHTS: ReadinessWeights = {
  syllabus: 0.35,
  revision: 0.25,
  tests: 0.25,
  consistency: 0.15,
};

export interface CapacityResult {
  weekdayMinutes: number[]; // 0=Sun..6=Sat
  averageDailyMinutes: number;
  recent14DayMinutes: number;
  onboardingDailyMinutes: number;
  sessionsCounted: number;
  maxRecommendedMinutes: number; // averageDailyMinutes * 1.1
  explanation: string;
}

/**
 * Computes real study capacity per weekday from rolling 14 days of sessions blended
 * with the student's configured onboarding daily hours.
 */
export function computeStudyCapacity(input: {
  sessions: StudySession[];
  onboardingDailyHours: number;
  todayKey: string;
}): CapacityResult {
  const onboardingDailyMinutes = Math.max(15, Math.round(input.onboardingDailyHours * 60));
  const cutoff = addDays(input.todayKey, -13);
  const relevant = input.sessions.filter((s) => {
    const dk = isoToLocalDateKey(s.started_at);
    return dk >= cutoff && dk <= input.todayKey && s.duration_seconds > 0;
  });

  const totals = [0, 0, 0, 0, 0, 0, 0];
  const dayCounts = [0, 0, 0, 0, 0, 0, 0];
  let totalMinutes = 0;

  for (let i = 0; i < 14; i++) {
    const dk = addDays(cutoff, i);
    const wd = new Date(`${dk}T12:00:00`).getDay();
    dayCounts[wd] += 1;
  }

  for (const s of relevant) {
    const dk = isoToLocalDateKey(s.started_at);
    const wd = new Date(`${dk}T12:00:00`).getDay();
    const mins = Math.round(s.duration_seconds / 60);
    totals[wd] += mins;
    totalMinutes += mins;
  }

  const weekdayMinutes = totals.map((sum, wd) => {
    const observedAvg = dayCounts[wd] > 0 ? sum / dayCounts[wd] : 0;
    if (relevant.length < 3) {
      return onboardingDailyMinutes;
    }
    // Blend 60% observed, 40% onboarding target so early weeks stay realistic
    return Math.max(15, Math.round(observedAvg * 0.6 + onboardingDailyMinutes * 0.4));
  });

  const averageDailyMinutes = Math.round(
    weekdayMinutes.reduce((a, b) => a + b, 0) / 7
  );
  const maxRecommendedMinutes = Math.round(averageDailyMinutes * 1.1);

  const explanation =
    relevant.length < 3
      ? `Based on your target of ${onboardingDailyMinutes} min/day (${relevant.length} session(s) logged in the last 14 days).`
      : `Blended from ${relevant.length} session(s) (${totalMinutes} min in last 14 days) and your ${onboardingDailyMinutes} min/day target.`;

  return {
    weekdayMinutes,
    averageDailyMinutes,
    recent14DayMinutes: totalMinutes,
    onboardingDailyMinutes,
    sessionsCounted: relevant.length,
    maxRecommendedMinutes,
    explanation,
  };
}

export interface ReadinessComponent {
  key: 'syllabus' | 'revision' | 'tests' | 'consistency';
  label: string;
  weight: number;
  effectiveWeight: number;
  value: number | null;
  detail: string;
  howToImprove: string;
  excluded: boolean;
}

export interface ReadinessResult {
  score: number | null;
  components: ReadinessComponent[];
  activeCount: number;
  summaryNote: string;
}

/**
 * Deterministic 0-100 readiness score per exam. Components without data are excluded
 * and remaining weights are renormalized transparently. Never predicts marks or rank.
 */
export function computeReadinessScore(input: {
  chapters: Chapter[];
  topics: Topic[];
  revisions: Revision[];
  tests: TestRecord[];
  sessions: StudySession[];
  todayKey: string;
  weights?: Partial<ReadinessWeights>;
}): ReadinessResult {
  const w: ReadinessWeights = {
    ...DEFAULT_READINESS_WEIGHTS,
    ...(input.weights ?? {}),
  };

  // 1. Syllabus coverage (weighted by difficulty: hard=1.5, medium=1, easy=0.75)
  let syllabusValue: number | null = null;
  let syllabusDetail = 'No chapters added yet.';
  if (input.chapters.length > 0) {
    let weightedSum = 0;
    let totalWeight = 0;
    const topicMap = new Map<number, Topic[]>();
    for (const t of input.topics) {
      const list = topicMap.get(t.chapter_id) ?? [];
      list.push(t);
      topicMap.set(t.chapter_id, list);
    }
    for (const c of input.chapters) {
      const cw = c.difficulty === 'hard' ? 1.5 : c.difficulty === 'easy' ? 0.75 : 1;
      const cTopics = topicMap.get(c.id) ?? [];
      let pct = 0;
      if (cTopics.length > 0) {
        pct = cTopics.filter((t) => t.is_completed === 1).length / cTopics.length;
      } else if (c.status === 'completed' || c.status === 'revised') {
        pct = 1;
      } else if (c.status === 'in_progress') {
        pct = 0.5;
      }
      weightedSum += pct * cw;
      totalWeight += cw;
    }
    syllabusValue = totalWeight > 0 ? Math.round((weightedSum / totalWeight) * 100) : 0;
    syllabusDetail = `${input.chapters.length} chapter(s) weighted by difficulty.`;
  }

  // 2. Revision health (on-time & completed vs overdue)
  let revisionValue: number | null = null;
  let revisionDetail = 'No revisions scheduled yet.';
  const relevantRevs = input.revisions.filter(
    (r) => r.scheduled_date <= input.todayKey || r.is_completed === 1
  );
  if (relevantRevs.length > 0) {
    const completed = relevantRevs.filter((r) => r.is_completed === 1).length;
    const overdue = relevantRevs.filter(
      (r) => r.is_completed === 0 && r.scheduled_date < input.todayKey
    ).length;
    revisionValue = Math.max(
      0,
      Math.min(100, Math.round((completed / relevantRevs.length) * 100 - overdue * 4))
    );
    revisionDetail = `${completed}/${relevantRevs.length} completed, ${overdue} overdue.`;
  }

  // 3. Recent test performance (recency-weighted)
  let testsValue: number | null = null;
  let testsDetail = 'No tests logged yet.';
  const validTests = [...input.tests]
    .filter((t) => t.total_marks > 0)
    .sort((a, b) => a.test_date.localeCompare(b.test_date));
  if (validTests.length > 0) {
    const recent = validTests.slice(-6);
    let weighted = 0;
    let totalW = 0;
    recent.forEach((t, idx) => {
      const rw = idx + 1; // More recent attempts weighted higher
      const pct = Math.max(0, Math.min(100, (t.marks_obtained / t.total_marks) * 100));
      weighted += pct * rw;
      totalW += rw;
    });
    testsValue = Math.round(weighted / totalW);
    testsDetail = `${recent.length} recent test(s), recency-weighted.`;
  }

  // 4. Consistency over last 28 days (active days >= 10 min)
  let consistencyValue: number | null = null;
  let consistencyDetail = 'No study sessions in the last 28 days.';
  const cutoff28 = addDays(input.todayKey, -27);
  const minsByDay = new Map<string, number>();
  for (const s of input.sessions) {
    const dk = isoToLocalDateKey(s.started_at);
    if (dk >= cutoff28 && dk <= input.todayKey) {
      minsByDay.set(dk, (minsByDay.get(dk) ?? 0) + s.duration_seconds / 60);
    }
  }
  if (minsByDay.size > 0) {
    const activeDays = Array.from(minsByDay.values()).filter((m) => m >= 10).length;
    consistencyValue = Math.min(100, Math.round((activeDays / 28) * 100));
    consistencyDetail = `${activeDays} of last 28 days with at least 10 focused minutes.`;
  }

  const raw: Array<Omit<ReadinessComponent, 'effectiveWeight'>> = [
    {
      key: 'syllabus',
      label: 'Syllabus Coverage',
      weight: w.syllabus,
      value: syllabusValue,
      detail: syllabusDetail,
      howToImprove: 'Complete pending chapters and topics, prioritizing harder units.',
      excluded: syllabusValue === null,
    },
    {
      key: 'revision',
      label: 'Revision Health',
      weight: w.revision,
      value: revisionValue,
      detail: revisionDetail,
      howToImprove: 'Clear overdue spaced revisions and schedule reviews for finished chapters.',
      excluded: revisionValue === null,
    },
    {
      key: 'tests',
      label: 'Test Performance',
      weight: w.tests,
      value: testsValue,
      detail: testsDetail,
      howToImprove: 'Log regular mocks and review silly mistakes to raise your recent average.',
      excluded: testsValue === null,
    },
    {
      key: 'consistency',
      label: '28-Day Consistency',
      weight: w.consistency,
      value: consistencyValue,
      detail: consistencyDetail,
      howToImprove: 'Study at least 10 focused minutes daily to build steady momentum.',
      excluded: consistencyValue === null,
    },
  ];

  const activeWeightSum = raw
    .filter((c) => !c.excluded)
    .reduce((acc, c) => acc + c.weight, 0);

  const components: ReadinessComponent[] = raw.map((c) => ({
    ...c,
    effectiveWeight: !c.excluded && activeWeightSum > 0 ? c.weight / activeWeightSum : 0,
  }));

  const activeCount = components.filter((c) => !c.excluded).length;
  const score =
    activeCount > 0 && activeWeightSum > 0
      ? Math.round(
          components.reduce(
            (acc, c) => acc + (c.value !== null ? c.value * c.effectiveWeight : 0),
            0
          )
        )
      : null;

  const excludedNames = components.filter((c) => c.excluded).map((c) => c.label);
  const summaryNote =
    activeCount === 0
      ? 'Add syllabus chapters, revisions, tests, or study sessions to compute readiness.'
      : excludedNames.length > 0
        ? `Excluded due to no data yet: ${excludedNames.join(', ')}. This reflects preparation signals only, not predicted marks or rank.`
        : 'All 4 readiness components included. Reflects preparation signals only, not predicted marks or rank.';

  return { score, components, activeCount, summaryNote };
}

export interface NextActionRecommendation {
  kind: 'revision' | 'task' | 'weak_topic' | 'empty';
  id: number | null;
  title: string;
  reason: string;
  estimatedMinutes: number;
  subjectId: number | null;
  chapterId: number | null;
  subjectColor: string;
  route: 'revisions' | 'roadmap' | 'timer' | 'subjects' | 'weak_areas';
}

/**
 * Picks one best next action by explicit priority:
 * 1. Overdue revisions
 * 2. Tasks due today (or overdue)
 * 3. Lowest-slack upcoming tasks
 * 4. Weakest/unstarted chapters
 */
export function computeNextAction(input: {
  todayKey: string;
  revisions: Revision[];
  roadmapTasks: RoadmapTask[];
  chapters: Chapter[];
  subjects: Subject[];
  weakTopics?: WeakAreaItem[];
}): NextActionRecommendation {
  const subjectMap = new Map(input.subjects.map((s) => [s.id, s]));
  const chapterMap = new Map(input.chapters.map((c) => [c.id, c]));

  // 1. Overdue revisions first
  const overdueRevs = input.revisions
    .filter((r) => r.is_completed === 0 && r.scheduled_date < input.todayKey)
    .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
  if (overdueRevs.length > 0) {
    const rev = overdueRevs[0];
    const chap = chapterMap.get(rev.chapter_id);
    const subj = subjectMap.get(rev.subject_id);
    const daysLate = daysBetween(rev.scheduled_date, input.todayKey);
    return {
      kind: 'revision',
      id: rev.id,
      title: `Revise: ${chap?.name ?? 'Scheduled Chapter'}`,
      reason: `Overdue revision (${daysLate} day${daysLate === 1 ? '' : 's'} past due). Clearing overdue reviews protects long-term retention.`,
      estimatedMinutes: 25,
      subjectId: rev.subject_id,
      chapterId: rev.chapter_id,
      subjectColor: subj?.color ?? '#7C5CFF',
      route: 'revisions',
    };
  }

  // 2. Tasks due today or overdue (highest priority first)
  const priorityScore = (p: RoadmapTask['priority']) =>
    p === 'urgent' ? 4 : p === 'high' ? 3 : p === 'medium' ? 2 : 1;

  const dueTodayOrLate = input.roadmapTasks
    .filter((t) => t.is_completed === 0 && t.due_date != null && t.due_date <= input.todayKey)
    .sort((a, b) => {
      const pd = priorityScore(b.priority) - priorityScore(a.priority);
      if (pd !== 0) return pd;
      return (a.due_date ?? '').localeCompare(b.due_date ?? '');
    });
  if (dueTodayOrLate.length > 0) {
    const task = dueTodayOrLate[0];
    const subj = task.subject_id ? subjectMap.get(task.subject_id) : undefined;
    const isLate = (task.due_date ?? input.todayKey) < input.todayKey;
    return {
      kind: 'task',
      id: task.id,
      title: task.title,
      reason: isLate
        ? `Overdue roadmap task from ${task.due_date} (${task.priority} priority).`
        : `Due today (${task.priority} priority). Completing it keeps your plan on pace.`,
      estimatedMinutes: Math.max(10, task.estimated_minutes || 30),
      subjectId: task.subject_id,
      chapterId: task.chapter_id,
      subjectColor: subj?.color ?? '#7C5CFF',
      route: 'timer',
    };
  }

  // 3. Nearest upcoming roadmap task (least slack)
  const upcomingTasks = input.roadmapTasks
    .filter((t) => t.is_completed === 0 && t.due_date != null && t.due_date > input.todayKey)
    .sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? ''));
  if (upcomingTasks.length > 0) {
    const task = upcomingTasks[0];
    const subj = task.subject_id ? subjectMap.get(task.subject_id) : undefined;
    const daysAway = daysBetween(input.todayKey, task.due_date!);
    return {
      kind: 'task',
      id: task.id,
      title: task.title,
      reason: `Next upcoming task with least slack (due in ${daysAway} day${daysAway === 1 ? '' : 's'}).`,
      estimatedMinutes: Math.max(10, task.estimated_minutes || 30),
      subjectId: task.subject_id,
      chapterId: task.chapter_id,
      subjectColor: subj?.color ?? '#22D3EE',
      route: 'timer',
    };
  }

  // 4. Weak areas or pending chapters
  if (input.weakTopics && input.weakTopics.length > 0) {
    const top = input.weakTopics[0];
    return {
      kind: 'weak_topic',
      id: top.chapterId,
      title: `Strengthen: ${top.chapterName}`,
      reason: top.reasons.join(' · '),
      estimatedMinutes: 30,
      subjectId: top.subjectId,
      chapterId: top.chapterId,
      subjectColor: top.subjectColor,
      route: 'weak_areas',
    };
  }

  const nextChapter = input.chapters.find((c) => c.status !== 'completed' && c.status !== 'revised');
  if (nextChapter) {
    const subj = subjectMap.get(nextChapter.subject_id);
    return {
      kind: 'weak_topic',
      id: nextChapter.id,
      title: `Study: ${nextChapter.name}`,
      reason: 'Next incomplete chapter in your syllabus.',
      estimatedMinutes: 30,
      subjectId: nextChapter.subject_id,
      chapterId: nextChapter.id,
      subjectColor: subj?.color ?? '#7C5CFF',
      route: 'subjects',
    };
  }

  return {
    kind: 'empty',
    id: null,
    title: 'Set up your first study step',
    reason: 'Add a roadmap task or syllabus chapter so VAIXJA can pick your best next action.',
    estimatedMinutes: 25,
    subjectId: null,
    chapterId: null,
    subjectColor: '#7C5CFF',
    route: 'roadmap',
  };
}

export interface RecoveryPlanMove {
  taskId: number;
  title: string;
  oldDate: string;
  newDate: string;
  estimatedMinutes: number;
}

/**
 * Guilt-free recovery engine: redistributes overdue tasks over upcoming days within
 * daily capacity without losing dependencies.
 */
export function buildRecoveryPlan(input: {
  tasks: RoadmapTask[];
  todayKey: string;
  dailyCapacityMinutes: number;
  horizonDays?: number;
}): {
  moves: RecoveryPlanMove[];
  overflowCount: number;
  message: string;
} {
  const overdue = input.tasks
    .filter((t) => t.is_completed === 0 && t.due_date != null && t.due_date < input.todayKey)
    .sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? ''));

  if (overdue.length === 0) {
    return {
      moves: [],
      overflowCount: 0,
      message: 'No overdue tasks to recover. Your plan is already clean.',
    };
  }

  const cap = Math.max(30, Math.round(input.dailyCapacityMinutes));
  const horizon = Math.max(7, input.horizonDays ?? 14);
  const usedByDate = new Map<string, number>();

  for (const t of input.tasks) {
    if (t.is_completed === 0 && t.due_date && t.due_date >= input.todayKey) {
      usedByDate.set(
        t.due_date,
        (usedByDate.get(t.due_date) ?? 0) + Math.max(15, t.estimated_minutes || 30)
      );
    }
  }

  const moves: RecoveryPlanMove[] = [];
  let overflowCount = 0;

  for (const task of overdue) {
    const mins = Math.max(15, task.estimated_minutes || 30);
    let placedDate: string | null = null;
    for (let offset = 0; offset < horizon; offset++) {
      const candidate = addDays(input.todayKey, offset);
      const currentLoad = usedByDate.get(candidate) ?? 0;
      if (currentLoad + mins <= cap * 1.1 || (offset === horizon - 1 && currentLoad < cap * 1.5)) {
        placedDate = candidate;
        usedByDate.set(candidate, currentLoad + mins);
        break;
      }
    }
    if (placedDate) {
      moves.push({
        taskId: task.id,
        title: task.title,
        oldDate: task.due_date!,
        newDate: placedDate,
        estimatedMinutes: mins,
      });
    } else {
      const fallbackDate = addDays(input.todayKey, horizon - 1);
      moves.push({
        taskId: task.id,
        title: task.title,
        oldDate: task.due_date!,
        newDate: fallbackDate,
        estimatedMinutes: mins,
      });
      overflowCount += 1;
    }
  }

  const message =
    overflowCount > 0
      ? `Rescheduled ${moves.length} task(s). ${overflowCount} task(s) exceed the ${horizon}-day capacity window—consider trimming scope or extending your exam date.`
      : `Cleanly spread ${moves.length} missed task(s) across the next days within your study capacity.`;

  return { moves, overflowCount, message };
}

export interface WeakAreaItem {
  chapterId: number;
  chapterName: string;
  subjectId: number;
  subjectName: string;
  subjectColor: string;
  score: number; // Higher = weaker (0-100)
  mistakeCount: number;
  overdueRevisions: number;
  reasons: string[];
}

export function computeWeakAreas(input: {
  subjects: Subject[];
  chapters: Chapter[];
  mistakes: Mistake[];
  revisions: Revision[];
  todayKey: string;
}): WeakAreaItem[] {
  const subjectMap = new Map(input.subjects.map((s) => [s.id, s]));
  const items: WeakAreaItem[] = [];

  for (const ch of input.chapters) {
    const subj = subjectMap.get(ch.subject_id);
    if (!subj) continue;
    const chapMistakes = input.mistakes.filter(
      (m) => m.chapter_id === ch.id && m.is_mastered === 0
    );
    const chapOverdueRevs = input.revisions.filter(
      (r) => r.chapter_id === ch.id && r.is_completed === 0 && r.scheduled_date < input.todayKey
    );

    let score = 0;
    const reasons: string[] = [];

    if (chapMistakes.length > 0) {
      score += Math.min(45, chapMistakes.length * 15);
      reasons.push(`${chapMistakes.length} unmastered mistake${chapMistakes.length === 1 ? '' : 's'}`);
    }
    if (chapOverdueRevs.length > 0) {
      score += Math.min(30, chapOverdueRevs.length * 12);
      reasons.push(`${chapOverdueRevs.length} overdue revision${chapOverdueRevs.length === 1 ? '' : 's'}`);
    }
    if (ch.difficulty === 'hard' && ch.status !== 'revised') {
      score += 18;
      reasons.push('Marked hard and not yet revised');
    } else if (ch.status === 'not_started') {
      score += 10;
      reasons.push('Not started yet');
    }

    if (score > 0) {
      items.push({
        chapterId: ch.id,
        chapterName: ch.name,
        subjectId: subj.id,
        subjectName: subj.name,
        subjectColor: subj.color,
        score: Math.min(100, score),
        mistakeCount: chapMistakes.length,
        overdueRevisions: chapOverdueRevs.length,
        reasons,
      });
    }
  }

  return items.sort((a, b) => b.score - a.score);
}

export interface PaceResult {
  examName: string;
  daysLeft: number;
  remainingChapters: number;
  totalChapters: number;
  remainingTopics: number;
  requiredChaptersPerDay: number;
  requiredTopicsPerDay: number;
  requiredMinutesPerDay: number;
  dailyCapacityMinutes: number;
  gapMinutesPerDay: number;
  status: 'on_track' | 'slightly_behind' | 'behind' | 'complete' | 'past_due';
  explanation: string;
}

export function computeExamPace(input: {
  examName: string;
  examDate: string;
  todayKey: string;
  chapters: Chapter[];
  topics: Topic[];
  dailyCapacityMinutes: number;
  minutesPerChapter?: number;
}): PaceResult {
  const daysLeft = Math.max(0, daysBetween(input.todayKey, input.examDate));
  const totalChapters = input.chapters.length;
  const remainingChapters = input.chapters.filter(
    (c) => c.status !== 'completed' && c.status !== 'revised'
  ).length;
  const chapterIds = new Set(input.chapters.map((c) => c.id));
  const remainingTopics = input.topics.filter(
    (t) => chapterIds.has(t.chapter_id) && t.is_completed === 0
  ).length;
  const minPerChapter = input.minutesPerChapter ?? 90;

  if (totalChapters > 0 && remainingChapters === 0 && remainingTopics === 0) {
    return {
      examName: input.examName,
      daysLeft,
      remainingChapters: 0,
      totalChapters,
      remainingTopics: 0,
      requiredChaptersPerDay: 0,
      requiredTopicsPerDay: 0,
      requiredMinutesPerDay: 0,
      dailyCapacityMinutes: input.dailyCapacityMinutes,
      gapMinutesPerDay: 0,
      status: 'complete',
      explanation: 'All chapters and topics for this exam are marked complete. Focus on mock tests and revisions.',
    };
  }

  if (input.examDate < input.todayKey) {
    return {
      examName: input.examName,
      daysLeft: 0,
      remainingChapters,
      totalChapters,
      remainingTopics,
      requiredChaptersPerDay: remainingChapters,
      requiredTopicsPerDay: remainingTopics,
      requiredMinutesPerDay: remainingChapters * minPerChapter,
      dailyCapacityMinutes: input.dailyCapacityMinutes,
      gapMinutesPerDay: remainingChapters * minPerChapter - input.dailyCapacityMinutes,
      status: 'past_due',
      explanation: 'This exam date has already passed.',
    };
  }

  const effectiveDays = Math.max(1, daysLeft);
  const requiredChaptersPerDay = Number((remainingChapters / effectiveDays).toFixed(2));
  const requiredTopicsPerDay = Number((remainingTopics / effectiveDays).toFixed(2));
  const requiredMinutesPerDay = Math.round((remainingChapters * minPerChapter) / effectiveDays);
  const gapMinutesPerDay = requiredMinutesPerDay - input.dailyCapacityMinutes;

  let status: PaceResult['status'] = 'on_track';
  if (gapMinutesPerDay > 30 || requiredMinutesPerDay > input.dailyCapacityMinutes * 1.25) {
    status = 'behind';
  } else if (gapMinutesPerDay > 0) {
    status = 'slightly_behind';
  }

  const explanation =
    status === 'on_track'
      ? `Your daily capacity (${input.dailyCapacityMinutes} min) covers the required ${requiredMinutesPerDay} min/day for ${remainingChapters} remaining chapter(s).`
      : `Needs ${requiredMinutesPerDay} min/day vs your ${input.dailyCapacityMinutes} min/day capacity (+${gapMinutesPerDay} min/day gap). Consider rebalancing or trimming low-yield chapters.`;

  return {
    examName: input.examName,
    daysLeft,
    remainingChapters,
    totalChapters,
    remainingTopics,
    requiredChaptersPerDay,
    requiredTopicsPerDay,
    requiredMinutesPerDay,
    dailyCapacityMinutes: input.dailyCapacityMinutes,
    gapMinutesPerDay,
    status,
    explanation,
  };
}

export interface WidgetSnapshot {
  generatedAt: string;
  nextActionTitle: string;
  nextActionMinutes: number;
  nextActionColor: string;
  todayTopTasks: Array<{ title: string; completed: boolean }>;
  todayMinutes: number;
  dailyGoalMinutes: number;
  streakDays: number;
  readinessScore: number | null;
  nearestExamTitle: string | null;
  nearestExamDaysLeft: number | null;
  emptyMessage: string | null;
}

export function buildWidgetSnapshot(input: {
  nextAction: NextActionRecommendation;
  todayTasks: RoadmapTask[];
  todayMinutes: number;
  dailyGoalMinutes: number;
  streakDays: number;
  readinessScore: number | null;
  nearestExam: { title: string; daysLeft: number } | null;
  nowIso: string;
}): WidgetSnapshot {
  const hasAnyPlan = input.nextAction.kind !== 'empty' || input.todayTasks.length > 0;
  return {
    generatedAt: input.nowIso,
    nextActionTitle: input.nextAction.title,
    nextActionMinutes: input.nextAction.estimatedMinutes,
    nextActionColor: input.nextAction.subjectColor,
    todayTopTasks: input.todayTasks.slice(0, 3).map((t) => ({
      title: t.title,
      completed: t.is_completed === 1,
    })),
    todayMinutes: input.todayMinutes,
    dailyGoalMinutes: input.dailyGoalMinutes,
    streakDays: input.streakDays,
    readinessScore: input.readinessScore,
    nearestExamTitle: input.nearestExam?.title ?? null,
    nearestExamDaysLeft: input.nearestExam?.daysLeft ?? null,
    emptyMessage: hasAnyPlan ? null : 'No plan yet. Open VAIXJA to set up your roadmap.',
  };
}

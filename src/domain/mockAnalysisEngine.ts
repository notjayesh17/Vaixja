export type MockErrorType =
  | 'concept_gap'
  | 'silly_mistake'
  | 'time_pressure'
  | 'guess'
  | 'not_studied';

export type QuestionResultStatus = 'correct' | 'wrong' | 'unattempted';

export interface MockSectionInput {
  section_name: string;
  attempted: number;
  correct: number;
  wrong: number;
  unattempted: number;
  time_minutes: number;
}

export interface MockQuestionInput {
  question_number: number;
  section_name: string;
  subject_id: number | null;
  chapter_id: number | null;
  topic_id: number | null;
  result: QuestionResultStatus;
  time_seconds: number | null;
  error_type: MockErrorType | null;
}

export interface MarkingScheme {
  marksCorrect: number;
  marksNegative: number; // Positive magnitude deducted per wrong answer (e.g., 1 for -1)
}

export interface MockAnalysisSummary {
  totalQuestions: number;
  attempted: number;
  correct: number;
  wrong: number;
  unattempted: number;
  maxMarks: number;
  marksGained: number;
  negativeMarksLost: number;
  netScore: number;
  percentage: number;
  accuracyPercent: number;
  attemptRatePercent: number;
  marksLostWrongBase: number;
  marksLostUnattempted: number;
  recoverableMarks: number;
  errorTypeLoss: Array<{ errorType: MockErrorType; label: string; count: number; marksLost: number }>;
  sectionStats: Array<{
    section: string;
    attempted: number;
    correct: number;
    wrong: number;
    unattempted: number;
    netScore: number;
    accuracyPercent: number;
    timeMinutes: number;
    avgSecondsPerQuestion: number;
    guessingImpact: number;
    flag: 'best' | 'weakest' | 'normal';
  }>;
  slowWrongQuestions: number[];
  insights: Array<{ title: string; detail: string; actionLabel: string; actionRoute: 'mistakes' | 'revisions' | 'roadmap' | 'weak_areas' }>;
}

const ERROR_LABELS: Record<MockErrorType, string> = {
  concept_gap: 'Concept gap',
  silly_mistake: 'Silly mistake',
  time_pressure: 'Time pressure',
  guess: 'Guess',
  not_studied: 'Not studied',
};

export function analyzeMockAttempt(input: {
  scheme: MarkingScheme;
  sections: MockSectionInput[];
  questions?: MockQuestionInput[];
}): MockAnalysisSummary {
  const pos = Math.max(0.25, input.scheme.marksCorrect || 1);
  const neg = Math.max(0, input.scheme.marksNegative || 0);
  const questions = input.questions ?? [];

  let sectionsToUse: MockSectionInput[] = input.sections;
  if (sectionsToUse.length === 0 && questions.length > 0) {
    const grouped = new Map<string, MockSectionInput>();
    for (const q of questions) {
      const name = q.section_name || 'General';
      const entry = grouped.get(name) ?? {
        section_name: name,
        attempted: 0,
        correct: 0,
        wrong: 0,
        unattempted: 0,
        time_minutes: 0,
      };
      if (q.result === 'correct') {
        entry.correct += 1;
        entry.attempted += 1;
      } else if (q.result === 'wrong') {
        entry.wrong += 1;
        entry.attempted += 1;
      } else {
        entry.unattempted += 1;
      }
      if (q.time_seconds) entry.time_minutes += q.time_seconds / 60;
      grouped.set(name, entry);
    }
    sectionsToUse = Array.from(grouped.values()).map((s) => ({
      ...s,
      time_minutes: Number(s.time_minutes.toFixed(1)),
    }));
  }

  const correct = sectionsToUse.reduce((a, s) => a + s.correct, 0);
  const wrong = sectionsToUse.reduce((a, s) => a + s.wrong, 0);
  const unattempted = sectionsToUse.reduce((a, s) => a + s.unattempted, 0);
  const attempted = correct + wrong;
  const totalQuestions = Math.max(attempted + unattempted, 1);
  const maxMarks = totalQuestions * pos;
  const marksGained = Number((correct * pos).toFixed(2));
  const negativeMarksLost = Number((wrong * neg).toFixed(2));
  const netScore = Number((marksGained - negativeMarksLost).toFixed(2));
  const percentage = maxMarks > 0 ? Number(((Math.max(0, netScore) / maxMarks) * 100).toFixed(1)) : 0;
  const accuracyPercent = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;
  const attemptRatePercent = Math.round((attempted / totalQuestions) * 100);
  const marksLostWrongBase = Number((wrong * (pos + neg)).toFixed(2));
  const marksLostUnattempted = Number((unattempted * pos).toFixed(2));

  // Error type breakdown from detailed questions
  const errorMap = new Map<MockErrorType, { count: number; marksLost: number }>();
  let recoverableMarks = 0;
  for (const q of questions) {
    if (q.result === 'correct' || !q.error_type) continue;
    const loss = q.result === 'wrong' ? pos + neg : pos;
    const prev = errorMap.get(q.error_type) ?? { count: 0, marksLost: 0 };
    prev.count += 1;
    prev.marksLost = Number((prev.marksLost + loss).toFixed(2));
    errorMap.set(q.error_type, prev);
    if (q.error_type === 'silly_mistake' || q.error_type === 'time_pressure') {
      recoverableMarks = Number((recoverableMarks + loss).toFixed(2));
    }
  }

  const errorTypeLoss = (Object.keys(ERROR_LABELS) as MockErrorType[])
    .map((k) => ({
      errorType: k,
      label: ERROR_LABELS[k],
      count: errorMap.get(k)?.count ?? 0,
      marksLost: errorMap.get(k)?.marksLost ?? 0,
    }))
    .filter((e) => e.count > 0)
    .sort((a, b) => b.marksLost - a.marksLost);

  // Section table with best / weakest flags
  const rawSections = sectionsToUse.map((s) => {
    const att = s.correct + s.wrong;
    const secNet = Number((s.correct * pos - s.wrong * neg).toFixed(2));
    const acc = att > 0 ? Math.round((s.correct / att) * 100) : 0;
    const avgSec = att > 0 && s.time_minutes > 0 ? Math.round((s.time_minutes * 60) / att) : 0;
    // Guessing heuristic: under negative marking, breakeven accuracy = neg / (pos + neg)
    const breakEven = neg > 0 ? neg / (pos + neg) : 0;
    const guessingImpact = Number(((acc / 100 - breakEven) * att * (pos + neg)).toFixed(2));
    return {
      section: s.section_name,
      attempted: att,
      correct: s.correct,
      wrong: s.wrong,
      unattempted: s.unattempted,
      netScore: secNet,
      accuracyPercent: acc,
      timeMinutes: s.time_minutes,
      avgSecondsPerQuestion: avgSec,
      guessingImpact,
      flag: 'normal' as 'best' | 'weakest' | 'normal',
    };
  });

  if (rawSections.length >= 2) {
    const sortedByAcc = [...rawSections].sort((a, b) => b.accuracyPercent - a.accuracyPercent);
    sortedByAcc[0].flag = 'best';
    sortedByAcc[sortedByAcc.length - 1].flag = 'weakest';
  }

  // Slow wrong questions
  const timedQuestions = questions.filter((q) => q.time_seconds != null && q.time_seconds > 0);
  const avgTime =
    timedQuestions.length > 0
      ? timedQuestions.reduce((a, q) => a + (q.time_seconds ?? 0), 0) / timedQuestions.length
      : 0;
  const slowWrongQuestions =
    avgTime > 0
      ? timedQuestions
          .filter((q) => q.result === 'wrong' && (q.time_seconds ?? 0) > avgTime * 1.35)
          .map((q) => q.question_number)
      : [];

  // Rule-based deterministic insights
  const insights: MockAnalysisSummary['insights'] = [];
  if (errorTypeLoss.length > 0) {
    const top = errorTypeLoss[0];
    insights.push({
      title: `${top.marksLost} marks lost to ${top.label.toLowerCase()}`,
      detail: `${top.count} question(s) were tagged as ${top.label.toLowerCase()} (each costing ${pos + (top.errorType === 'not_studied' ? 0 : neg)} potential marks).`,
      actionLabel: top.errorType === 'concept_gap' ? 'Open Weak Areas' : 'Review Mistakes',
      actionRoute: top.errorType === 'concept_gap' ? 'weak_areas' : 'mistakes',
    });
  }
  if (negativeMarksLost >= pos * 2) {
    insights.push({
      title: `Negative marking cost ${negativeMarksLost} marks`,
      detail: `${wrong} wrong answer(s) deducted ${negativeMarksLost} marks under -${neg} marking. Skipping low-confidence guesses would raise net score.`,
      actionLabel: 'Log Wrong Items',
      actionRoute: 'mistakes',
    });
  }
  const weakSec = rawSections.find((s) => s.flag === 'weakest' && s.accuracyPercent < 65);
  if (weakSec) {
    insights.push({
      title: `${weakSec.section} accuracy is ${weakSec.accuracyPercent}%`,
      detail: `${weakSec.correct}/${weakSec.attempted} attempted questions were correct in ${weakSec.section}. Focused drills can recover marks quickly.`,
      actionLabel: 'Schedule Revision',
      actionRoute: 'revisions',
    });
  }
  if (slowWrongQuestions.length > 0) {
    insights.push({
      title: `${slowWrongQuestions.length} slow & wrong question(s)`,
      detail: `Q${slowWrongQuestions.slice(0, 6).join(', Q')} took over 35% longer than your average (${Math.round(avgTime)}s) and still missed.`,
      actionLabel: 'Open Roadmap',
      actionRoute: 'roadmap',
    });
  }

  return {
    totalQuestions,
    attempted,
    correct,
    wrong,
    unattempted,
    maxMarks,
    marksGained,
    negativeMarksLost,
    netScore,
    percentage,
    accuracyPercent,
    attemptRatePercent,
    marksLostWrongBase,
    marksLostUnattempted,
    recoverableMarks,
    errorTypeLoss,
    sectionStats: rawSections,
    slowWrongQuestions,
    insights,
  };
}

export interface MockTrendInsight {
  ready: boolean;
  minimumRequired: number;
  attemptCount: number;
  averagePercent: number;
  personalBestPercent: number;
  latestVsAverage: number;
  message: string;
}

export function computeMockTrendInsights(
  attemptPercentages: readonly number[],
  minimumRequired = 3
): MockTrendInsight {
  const count = attemptPercentages.length;
  if (count === 0) {
    return {
      ready: false,
      minimumRequired,
      attemptCount: 0,
      averagePercent: 0,
      personalBestPercent: 0,
      latestVsAverage: 0,
      message: `Log at least ${minimumRequired} mock attempts to unlock trend insights.`,
    };
  }
  const sum = attemptPercentages.reduce((a, b) => a + b, 0);
  const avg = Number((sum / count).toFixed(1));
  const best = Math.max(...attemptPercentages);
  const latest = attemptPercentages[count - 1];
  const delta = Number((latest - avg).toFixed(1));
  const ready = count >= minimumRequired;

  return {
    ready,
    minimumRequired,
    attemptCount: count,
    averagePercent: avg,
    personalBestPercent: best,
    latestVsAverage: delta,
    message: ready
      ? `Across ${count} attempts, your latest mock is ${delta >= 0 ? `+${delta}` : delta}% vs your average (${avg}%). Personal best: ${best}%.`
      : `Logged ${count}/${minimumRequired} attempts needed for full trend insights. Current average: ${avg}%.`,
  };
}

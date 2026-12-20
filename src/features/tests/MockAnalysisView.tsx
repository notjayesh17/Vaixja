import { useMemo, useState } from 'react';
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  analyzeMockAttempt,
  type MockErrorType,
  type MockQuestionInput,
  type MockSectionInput,
  type QuestionResultStatus,
} from '../../domain/mockAnalysisEngine';
import {
  deleteMockAttempt,
  getMockAttemptDetail,
  getMockTrends,
  listMockAttempts,
  saveMockAttempt,
} from '../../data/repositories/mockAnalysisRepo';
import {
  getActiveExamProfile,
  listExamProfiles,
  parseExamSections,
} from '../../data/repositories/examProfilesRepo';
import { createMistake } from '../../data/repositories/mistakesRepo';
import { toLocalDateKey } from '../../core/dates';
import type { MistakeCategory, RouteKey } from '../../domain/models';
import {
  AppCard,
  IconButtonSoft,
  PrimaryButton,
  SecondaryButton,
  TonalButton,
} from '../../shared/components/ui';
import { EmptyState } from '../../shared/components/EmptyState';

const DONUT_COLORS = ['#F87171', '#FBBF24', '#60A5FA', '#A78BFA', '#22D3EE'];

function cycleStatus(s: QuestionResultStatus): QuestionResultStatus {
  if (s === 'unattempted') return 'correct';
  if (s === 'correct') return 'wrong';
  return 'unattempted';
}

function mapMockErrorToMistakeCat(err: MockErrorType | null): MistakeCategory {
  if (err === 'silly_mistake') return 'silly_error';
  if (err === 'time_pressure') return 'time_pressure';
  return 'concept_gap';
}

export function MockAnalysisView({
  onNavigate,
  onToast,
  refreshKey,
}: {
  onNavigate: (route: RouteKey) => void;
  onToast: (msg: string, tone?: 'default' | 'success' | 'error') => void;
  refreshKey: number;
}) {
  const [mode, setMode] = useState<'list' | 'new' | 'detail'>('list');
  const [selectedAttemptId, setSelectedAttemptId] = useState<number | null>(null);
  const [entryMode, setEntryMode] = useState<'quick' | 'detailed'>('quick');
  const [title, setTitle] = useState('');
  const [attemptDate, setAttemptDate] = useState(toLocalDateKey());
  const [durationMinutes, setDurationMinutes] = useState(180);
  const [remarks, setRemarks] = useState('');

  const exams = useMemo(() => listExamProfiles(), [refreshKey]);
  const activeExam = useMemo(() => getActiveExamProfile(), [refreshKey]);
  const [examId, setExamId] = useState<number | ''>(activeExam?.id ?? '');
  const [marksCorrect, setMarksCorrect] = useState(activeExam?.marking_correct ?? 4);
  const [marksNegative, setMarksNegative] = useState(activeExam?.marking_negative ?? 1);

  const defaultSections = parseExamSections(activeExam);
  const [sections, setSections] = useState<MockSectionInput[]>(
    defaultSections.length > 0
      ? defaultSections.map((s) => ({
          section_name: s,
          attempted: 0,
          correct: 0,
          wrong: 0,
          unattempted: 0,
          time_minutes: 30,
        }))
      : [
          {
            section_name: 'General',
            attempted: 0,
            correct: 0,
            wrong: 0,
            unattempted: 0,
            time_minutes: 60,
          },
        ]
  );

  const [questionCount, setQuestionCount] = useState(20);
  const [questions, setQuestions] = useState<MockQuestionInput[]>(() =>
    Array.from({ length: 20 }, (_, i) => ({
      question_number: i + 1,
      section_name: defaultSections[0] ?? 'General',
      subject_id: null,
      chapter_id: null,
      topic_id: null,
      result: 'unattempted',
      time_seconds: null,
      error_type: null,
    }))
  );
  const [activeQIndex, setActiveQIndex] = useState<number | null>(null);

  const attempts = useMemo(() => {
    void refreshKey;
    return listMockAttempts();
  }, [refreshKey]);

  const trends = useMemo(() => {
    void refreshKey;
    return getMockTrends();
  }, [refreshKey]);

  const detail = useMemo(() => {
    if (selectedAttemptId == null) return null;
    const raw = getMockAttemptDetail(selectedAttemptId);
    if (!raw) return null;
    const analysis = analyzeMockAttempt({
      scheme: {
        marksCorrect: raw.attempt.marks_correct,
        marksNegative: raw.attempt.marks_negative,
      },
      sections: raw.sections,
      questions: raw.questions,
    });
    return { ...raw, analysis };
  }, [selectedAttemptId, refreshKey]);

  const rebuildQuestionGrid = (count: number) => {
    const safeCount = Math.max(1, Math.min(200, count));
    setQuestionCount(safeCount);
    setQuestions((prev) =>
      Array.from({ length: safeCount }, (_, i) =>
        prev[i] ?? {
          question_number: i + 1,
          section_name: sections[0]?.section_name ?? 'General',
          subject_id: null,
          chapter_id: null,
          topic_id: null,
          result: 'unattempted',
          time_seconds: null,
          error_type: null,
        }
      )
    );
  };

  const handleSaveAttempt = () => {
    try {
      const created = saveMockAttempt({
        exam_id: examId === '' ? null : Number(examId),
        title,
        attempt_date: attemptDate,
        entry_mode: entryMode,
        marks_correct: marksCorrect,
        marks_negative: marksNegative,
        duration_minutes: durationMinutes,
        remarks,
        sections: entryMode === 'quick' ? sections : [],
        questions: entryMode === 'detailed' ? questions : [],
      });
      setSelectedAttemptId(created.id);
      setMode('detail');
      setTitle('');
      setRemarks('');
      onToast('Mock attempt analyzed and saved (+50 XP).', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save mock attempt.', 'error');
    }
  };

  if (mode === 'detail' && detail) {
    const { attempt, analysis } = detail;
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <IconButtonSoft aria-label="Back" onClick={() => setMode('list')}>
              <ArrowLeft className="h-4 w-4" />
            </IconButtonSoft>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-[var(--vx-text-primary)]">
                {attempt.title}
              </h1>
              <p className="text-xs font-mono text-[var(--vx-text-secondary)]">
                {attempt.attempt_date} · +{attempt.marks_correct} / -{attempt.marks_negative} marking · {attempt.entry_mode} mode
              </p>
            </div>
          </div>
          <TonalButton
            tone="danger"
            className="text-xs py-1.5 px-3"
            onClick={() => {
              deleteMockAttempt(attempt.id);
              setMode('list');
              onToast('Mock attempt deleted.', 'default');
            }}
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </TonalButton>
        </div>

        {/* Score KPI Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <AppCard className="p-4">
            <p className="text-[10px] font-semibold uppercase text-[var(--vx-text-disabled)]">
              Net Score
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-[var(--vx-text-primary)]">
              {analysis.netScore}
              <span className="text-xs text-[var(--vx-text-secondary)]">/{analysis.maxMarks}</span>
            </p>
          </AppCard>
          <AppCard className="p-4">
            <p className="text-[10px] font-semibold uppercase text-[var(--vx-text-disabled)]">
              Accuracy
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-[var(--vx-accent)]">
              {analysis.accuracyPercent}%
            </p>
          </AppCard>
          <AppCard className="p-4">
            <p className="text-[10px] font-semibold uppercase text-[var(--vx-text-disabled)]">
              Negative Lost
            </p>
            <p className="mt-1 font-mono text-2xl font-bold" style={{ color: 'var(--vx-danger)' }}>
              -{analysis.negativeMarksLost}
            </p>
          </AppCard>
          <AppCard className="p-4">
            <p className="text-[10px] font-semibold uppercase text-[var(--vx-text-disabled)]">
              Recoverable
            </p>
            <p className="mt-1 font-mono text-2xl font-bold" style={{ color: 'var(--vx-warning)' }}>
              +{analysis.recoverableMarks}
            </p>
          </AppCard>
        </div>

        {/* Error Type Donut + Section Table */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <AppCard className="space-y-3">
            <h2 className="text-sm font-bold text-[var(--vx-text-primary)]">
              Marks Lost by Error Type
            </h2>
            {analysis.errorTypeLoss.length === 0 ? (
              <p className="py-8 text-center text-xs text-[var(--vx-text-secondary)]">
                Tag wrong questions with error types in Detailed mode to see your breakdown.
              </p>
            ) : (
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={analysis.errorTypeLoss}
                      dataKey="marksLost"
                      nameKey="label"
                      innerRadius={48}
                      outerRadius={78}
                      paddingAngle={3}
                    >
                      {analysis.errorTypeLoss.map((_, idx) => (
                        <Cell key={idx} fill={DONUT_COLORS[idx % DONUT_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
            <div className="space-y-1.5">
              {analysis.errorTypeLoss.map((item, idx) => (
                <div key={item.errorType} className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-[var(--vx-text-secondary)]">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                    />
                    {item.label} ({item.count})
                  </span>
                  <span className="font-mono font-bold text-[var(--vx-text-primary)]">
                    -{item.marksLost} marks
                  </span>
                </div>
              ))}
            </div>
          </AppCard>

          <AppCard className="space-y-3">
            <h2 className="text-sm font-bold text-[var(--vx-text-primary)]">
              Section Breakdown & Strategy
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--vx-border)] text-[var(--vx-text-disabled)]">
                    <th className="py-2 pr-2">Section</th>
                    <th className="py-2 pr-2">Acc</th>
                    <th className="py-2 pr-2">Net</th>
                    <th className="py-2">Flag</th>
                  </tr>
                </thead>
                <tbody>
                  {analysis.sectionStats.map((s) => (
                    <tr key={s.section} className="border-b border-[var(--vx-border)]/40">
                      <td className="py-2 pr-2 font-medium text-[var(--vx-text-primary)]">
                        {s.section}
                      </td>
                      <td className="py-2 pr-2 font-mono">{s.accuracyPercent}%</td>
                      <td className="py-2 pr-2 font-mono">{s.netScore}</td>
                      <td className="py-2 capitalize text-[11px]">
                        <span
                          style={{
                            color:
                              s.flag === 'best'
                                ? 'var(--vx-success)'
                                : s.flag === 'weakest'
                                  ? 'var(--vx-danger)'
                                  : 'var(--vx-text-disabled)',
                          }}
                        >
                          {s.flag}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AppCard>
        </div>

        {/* Rule-Based Insights */}
        {analysis.insights.length > 0 ? (
          <AppCard className="space-y-3">
            <h2 className="text-sm font-bold text-[var(--vx-text-primary)]">
              Actionable Insights
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {analysis.insights.map((ins) => (
                <div
                  key={ins.title}
                  className="rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3.5 space-y-2"
                >
                  <p className="text-sm font-semibold text-[var(--vx-text-primary)]">{ins.title}</p>
                  <p className="text-xs text-[var(--vx-text-secondary)]">{ins.detail}</p>
                  <SecondaryButton
                    className="py-1 px-2.5 text-xs"
                    onClick={() => onNavigate(ins.actionRoute)}
                  >
                    {ins.actionLabel}
                  </SecondaryButton>
                </div>
              ))}
            </div>
          </AppCard>
        ) : null}

        {/* Review Wrong Questions -> Mistake Book */}
        {detail.questions.some((q) => q.result === 'wrong') ? (
          <AppCard className="space-y-3">
            <h2 className="text-sm font-bold text-[var(--vx-text-primary)]">
              Wrong Questions (Send to Mistake Book)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {detail.questions
                .filter((q) => q.result === 'wrong')
                .map((q) => (
                  <div
                    key={q.id}
                    className="flex items-center justify-between gap-2 rounded-[12px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-bold text-[var(--vx-danger)]">
                        Q{q.question_number}
                      </span>{' '}
                      <span className="text-[var(--vx-text-secondary)]">
                        {q.error_type ? q.error_type.replace('_', ' ') : 'Untagged'}
                      </span>
                    </div>
                    <SecondaryButton
                      className="!py-1 !px-2 text-[11px]"
                      onClick={() => {
                        createMistake({
                          question: `${attempt.title} — Q${q.question_number} (${q.section_name})`,
                          reason: q.error_type ? `Tagged: ${q.error_type}` : 'Wrong in mock attempt',
                          category: mapMockErrorToMistakeCat(q.error_type),
                        });
                        onToast(`Q${q.question_number} added to Mistake Book.`, 'success');
                      }}
                    >
                      <AlertTriangle className="h-3 w-3" /> Add Mistake
                    </SecondaryButton>
                  </div>
                ))}
            </div>
          </AppCard>
        ) : null}
      </div>
    );
  }

  if (mode === 'new') {
    return (
      <div className="space-y-5 max-w-4xl">
        <div className="flex items-center gap-3">
          <IconButtonSoft aria-label="Back" onClick={() => setMode('list')}>
            <ArrowLeft className="h-4 w-4" />
          </IconButtonSoft>
          <h1 className="text-2xl font-bold text-[var(--vx-text-primary)]">
            Log & Analyze Mock Attempt
          </h1>
        </div>

        <AppCard className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
                Attempt Title *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Full Mock #4"
                className="vx-input w-full px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
                Date
              </label>
              <input
                type="date"
                value={attemptDate}
                onChange={(e) => setAttemptDate(e.target.value)}
                className="vx-input w-full px-3.5 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
                Exam Profile
              </label>
              <select
                value={examId}
                onChange={(e) => setExamId(e.target.value === '' ? '' : Number(e.target.value))}
                className="vx-input w-full px-3 py-2 text-xs"
              >
                <option value="">General</option>
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
                +Marks Correct
              </label>
              <input
                type="number"
                step="0.25"
                value={marksCorrect}
                onChange={(e) => setMarksCorrect(Number(e.target.value) || 1)}
                className="vx-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
                -Marks Wrong
              </label>
              <input
                type="number"
                step="0.25"
                value={marksNegative}
                onChange={(e) => setMarksNegative(Math.max(0, Number(e.target.value) || 0))}
                className="vx-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
                Duration (min)
              </label>
              <input
                type="number"
                min={1}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value) || 60)}
                className="vx-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setEntryMode('quick')}
              className={`rounded-[12px] border px-4 py-2 text-xs font-semibold cursor-pointer ${
                entryMode === 'quick'
                  ? 'border-[var(--vx-primary)] bg-[var(--vx-primary)]/18 text-[var(--vx-primary-soft)]'
                  : 'border-[var(--vx-border)] text-[var(--vx-text-secondary)]'
              }`}
            >
              Quick Entry (Sections)
            </button>
            <button
              type="button"
              onClick={() => setEntryMode('detailed')}
              className={`rounded-[12px] border px-4 py-2 text-xs font-semibold cursor-pointer ${
                entryMode === 'detailed'
                  ? 'border-[var(--vx-primary)] bg-[var(--vx-primary)]/18 text-[var(--vx-primary-soft)]'
                  : 'border-[var(--vx-border)] text-[var(--vx-text-secondary)]'
              }`}
            >
              Detailed Entry (Question Grid)
            </button>
          </div>

          {entryMode === 'quick' ? (
            <div className="space-y-2.5">
              {sections.map((s, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-2 sm:grid-cols-5 gap-2 rounded-[12px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3"
                >
                  <input
                    type="text"
                    value={s.section_name}
                    onChange={(e) =>
                      setSections((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, section_name: e.target.value } : row))
                      )
                    }
                    placeholder="Section"
                    className="vx-input px-2.5 py-1.5 text-xs col-span-2 sm:col-span-1"
                  />
                  <input
                    type="number"
                    min={0}
                    value={s.correct}
                    onChange={(e) =>
                      setSections((prev) =>
                        prev.map((row, i) =>
                          i === idx
                            ? {
                                ...row,
                                correct: Number(e.target.value) || 0,
                                attempted: (Number(e.target.value) || 0) + row.wrong,
                              }
                            : row
                        )
                      )
                    }
                    placeholder="Correct"
                    className="vx-input px-2.5 py-1.5 text-xs font-mono"
                    aria-label="Correct"
                  />
                  <input
                    type="number"
                    min={0}
                    value={s.wrong}
                    onChange={(e) =>
                      setSections((prev) =>
                        prev.map((row, i) =>
                          i === idx
                            ? {
                                ...row,
                                wrong: Number(e.target.value) || 0,
                                attempted: row.correct + (Number(e.target.value) || 0),
                              }
                            : row
                        )
                      )
                    }
                    placeholder="Wrong"
                    className="vx-input px-2.5 py-1.5 text-xs font-mono"
                    aria-label="Wrong"
                  />
                  <input
                    type="number"
                    min={0}
                    value={s.unattempted}
                    onChange={(e) =>
                      setSections((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, unattempted: Number(e.target.value) || 0 } : row
                        )
                      )
                    }
                    placeholder="Left"
                    className="vx-input px-2.5 py-1.5 text-xs font-mono"
                    aria-label="Unattempted"
                  />
                  <input
                    type="number"
                    min={0}
                    value={s.time_minutes}
                    onChange={(e) =>
                      setSections((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, time_minutes: Number(e.target.value) || 0 } : row
                        )
                      )
                    }
                    placeholder="Mins"
                    className="vx-input px-2.5 py-1.5 text-xs font-mono"
                    aria-label="Time minutes"
                  />
                </div>
              ))}
              <SecondaryButton
                className="text-xs py-1.5 px-3"
                onClick={() =>
                  setSections((prev) => [
                    ...prev,
                    {
                      section_name: `Section ${prev.length + 1}`,
                      attempted: 0,
                      correct: 0,
                      wrong: 0,
                      unattempted: 0,
                      time_minutes: 30,
                    },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" /> Add Section
              </SecondaryButton>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <label className="text-[var(--vx-text-secondary)]">Questions:</label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={questionCount}
                  onChange={(e) => rebuildQuestionGrid(Number(e.target.value) || 20)}
                  className="vx-input w-20 px-2.5 py-1 text-xs font-mono"
                />
                <span className="text-[var(--vx-text-disabled)]">
                  Tap a tile to cycle: Blank to Correct to Wrong. Select a Wrong tile below to tag error type.
                </span>
              </div>
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                {questions.map((q, idx) => {
                  const color =
                    q.result === 'correct'
                      ? 'var(--vx-success)'
                      : q.result === 'wrong'
                        ? 'var(--vx-danger)'
                        : 'var(--vx-border)';
                  return (
                    <button
                      key={q.question_number}
                      type="button"
                      onClick={() => {
                        setQuestions((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? {
                                  ...row,
                                  result: cycleStatus(row.result),
                                  error_type:
                                    cycleStatus(row.result) === 'wrong'
                                      ? row.error_type ?? 'concept_gap'
                                      : null,
                                }
                              : row
                          )
                        );
                        setActiveQIndex(idx);
                      }}
                      className="rounded-[10px] border py-2 font-mono text-xs font-bold cursor-pointer"
                      style={{
                        borderColor: color,
                        backgroundColor:
                          q.result === 'unattempted'
                            ? 'var(--vx-surface-elevated)'
                            : `color-mix(in srgb, ${color} 20%, transparent)`,
                        color:
                          q.result === 'unattempted' ? 'var(--vx-text-secondary)' : color,
                      }}
                    >
                      {q.question_number}
                    </button>
                  );
                })}
              </div>

              {activeQIndex != null && questions[activeQIndex]?.result === 'wrong' ? (
                <div className="flex flex-wrap items-center gap-2 rounded-[12px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3 text-xs">
                  <span className="font-mono font-bold">
                    Q{questions[activeQIndex].question_number} error type:
                  </span>
                  <select
                    value={questions[activeQIndex].error_type ?? 'concept_gap'}
                    onChange={(e) =>
                      setQuestions((prev) =>
                        prev.map((row, i) =>
                          i === activeQIndex
                            ? { ...row, error_type: e.target.value as MockErrorType }
                            : row
                        )
                      )
                    }
                    className="vx-input px-2.5 py-1 text-xs"
                  >
                    <option value="concept_gap">Concept gap</option>
                    <option value="silly_mistake">Silly mistake</option>
                    <option value="time_pressure">Time pressure</option>
                    <option value="guess">Guess</option>
                    <option value="not_studied">Not studied</option>
                  </select>
                </div>
              ) : null}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton onClick={() => setMode('list')}>Cancel</SecondaryButton>
            <PrimaryButton onClick={handleSaveAttempt}>Analyze & Save (+50 XP)</PrimaryButton>
          </div>
        </AppCard>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--vx-text-primary)]">
            Mock Test Analysis
          </h1>
          <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
            Exam-aware scoring, error-type marks-lost donut, recoverable marks, and trend insights.
          </p>
        </div>
        <PrimaryButton onClick={() => setMode('new')}>
          <Plus className="h-4 w-4" />
          Log Mock Attempt
        </PrimaryButton>
      </div>

      {/* Trends Banner */}
      <AppCard className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--vx-accent)]">
            Trends Across Attempts
          </p>
          <p className="mt-1 text-sm text-[var(--vx-text-primary)]">{trends.trend.message}</p>
        </div>
        {trends.attempts.length > 0 ? (
          <span className="font-mono text-xs font-bold text-[var(--vx-warning)]">
            Avg recoverable: +{trends.avgRecoverable} marks
          </span>
        ) : null}
      </AppCard>

      {attempts.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="h-6 w-6" />}
          title="No mock attempts analyzed yet"
          description="Log a past or timed mock in Quick or Detailed mode to break down negative marking and recoverable marks."
          actionLabel="Log First Mock"
          onAction={() => setMode('new')}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {attempts.map((a) => (
            <AppCard
              key={a.id}
              interactive
              onClick={() => {
                setSelectedAttemptId(a.id);
                setMode('detail');
              }}
              className="flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[var(--vx-text-primary)] truncate">
                  {a.title}
                </h2>
                <p className="mt-0.5 text-xs font-mono text-[var(--vx-text-secondary)]">
                  {a.attempt_date} · {a.entry_mode} · {a.accuracy_percent}% acc
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="font-mono text-lg font-bold text-[var(--vx-text-primary)]">
                  {a.percentage}%
                </p>
                <p className="font-mono text-[11px] text-[var(--vx-accent)]">
                  {a.net_score}/{a.max_marks}
                </p>
              </div>
            </AppCard>
          ))}
        </div>
      )}
    </div>
  );
}

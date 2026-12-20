import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Pause, Play, Plus, TimerReset, Trash2 } from 'lucide-react';
import { listSubjects } from '../../data/repositories/subjectsRepo';
import { createTest } from '../../data/repositories/testsRepo';
import { createMistake } from '../../data/repositories/mistakesRepo';
import { formatDurationSeconds, toLocalDateKey } from '../../core/dates';
import type { MistakeCategory, RouteKey } from '../../domain/models';
import { AppCard, PrimaryButton, SecondaryButton, TonalButton } from '../../shared/components/ui';
import { EmptyState } from '../../shared/components/EmptyState';

interface PendingMistake {
  question: string;
  wrongAnswer: string;
  correctAnswer: string;
  category: MistakeCategory;
}

export function MockTestView({
  onNavigate,
  onToast,
}: {
  onNavigate: (route: RouteKey) => void;
  onToast: (msg: string, tone?: 'default' | 'success' | 'error') => void;
}) {
  const subjects = useMemo(() => listSubjects(), []);
  const [stage, setStage] = useState<'setup' | 'running' | 'review'>('setup');
  const [subjectId, setSubjectId] = useState<number | ''>(subjects[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [totalMarks, setTotalMarks] = useState(100);
  const [secondsLeft, setSecondsLeft] = useState(3600);
  const [paused, setPaused] = useState(false);

  const [marksObtained, setMarksObtained] = useState('');
  const [remarks, setRemarks] = useState('');
  const [mistakes, setMistakes] = useState<PendingMistake[]>([]);
  const [mq, setMq] = useState('');
  const [mWrong, setMWrong] = useState('');
  const [mCorrect, setMCorrect] = useState('');
  const [mCat, setMCat] = useState<MistakeCategory>('concept_gap');

  useEffect(() => {
    if (stage !== 'running' || paused) return;
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setStage('review');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [stage, paused]);

  const startMock = () => {
    if (subjectId === '') {
      onToast('Choose a subject before starting a mock test.', 'error');
      return;
    }
    if (!title.trim()) {
      onToast('Enter a title for this mock test.', 'error');
      return;
    }
    setSecondsLeft(Math.max(1, durationMinutes) * 60);
    setPaused(false);
    setStage('running');
  };

  const addMistakeRow = () => {
    if (!mq.trim()) return;
    setMistakes((prev) => [
      ...prev,
      {
        question: mq.trim(),
        wrongAnswer: mWrong.trim(),
        correctAnswer: mCorrect.trim(),
        category: mCat,
      },
    ]);
    setMq('');
    setMWrong('');
    setMCorrect('');
  };

  const saveResult = () => {
    if (subjectId === '') return;
    const marks = Number(marksObtained);
    if (Number.isNaN(marks) || marks < 0) {
      onToast('Enter valid marks obtained.', 'error');
      return;
    }
    const elapsedMinutes = Math.max(
      1,
      Math.round((durationMinutes * 60 - secondsLeft) / 60)
    );
    const created = createTest({
      subject_id: Number(subjectId),
      title: title.trim(),
      test_date: toLocalDateKey(),
      marks_obtained: marks,
      total_marks: Math.max(1, totalMarks),
      duration_minutes: elapsedMinutes,
      test_type: 'mock',
      remarks: remarks.trim(),
    });

    for (const m of mistakes) {
      createMistake({
        subject_id: Number(subjectId),
        test_id: created.id,
        question: m.question,
        wrong_answer: m.wrongAnswer,
        correct_answer: m.correctAnswer,
        reason: `Logged from mock test: ${title.trim()}`,
        category: m.category,
      });
    }

    onToast(
      `Mock test saved${mistakes.length > 0 ? ` with ${mistakes.length} mistake${mistakes.length === 1 ? '' : 's'}` : ''}.`,
      'success'
    );
    setStage('setup');
    setTitle('');
    setMarksObtained('');
    setRemarks('');
    setMistakes([]);
  };

  if (subjects.length === 0) {
    return (
      <div className="space-y-5">
        <h1 className="text-2xl font-bold text-[var(--vx-text-primary)]">Mock Test Mode</h1>
        <EmptyState
          icon={<TimerReset className="h-6 w-6" />}
          title="Add a subject first"
          description="Mock tests link to a subject so scores and logged mistakes feed into analytics."
          actionLabel="Open Subjects"
          onAction={() => onNavigate('subjects')}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--vx-text-primary)]">Mock Test Mode</h1>
        <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
          Timed exam simulation that saves straight into Tests and Mistake Book
        </p>
      </div>

      {stage === 'setup' ? (
        <AppCard className="mx-auto max-w-xl space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
              Test Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Physics Full Mock #1"
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
              Subject
            </label>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(Number(e.target.value))}
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
                Duration (minutes)
              </label>
              <input
                type="number"
                min={1}
                max={360}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value) || 60)}
                className="vx-input w-full px-3.5 py-2.5 text-sm font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
                Total Marks
              </label>
              <input
                type="number"
                min={1}
                value={totalMarks}
                onChange={(e) => setTotalMarks(Number(e.target.value) || 100)}
                className="vx-input w-full px-3.5 py-2.5 text-sm font-mono"
              />
            </div>
          </div>
          <PrimaryButton onClick={startMock} className="w-full py-3">
            <Play className="h-4 w-4 fill-current" />
            Start Timed Mock Test
          </PrimaryButton>
        </AppCard>
      ) : null}

      {stage === 'running' ? (
        <AppCard className="mx-auto max-w-xl py-10 flex flex-col items-center text-center gap-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--vx-accent)]">
              Mock Test Running
            </p>
            <h2 className="mt-1 text-xl font-bold text-[var(--vx-text-primary)]">{title}</h2>
          </div>

          <div className="font-mono text-5xl sm:text-6xl font-bold tabular-nums text-[var(--vx-text-primary)]">
            {formatDurationSeconds(secondsLeft)}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <SecondaryButton onClick={() => setPaused((p) => !p)}>
              {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              {paused ? 'Resume' : 'Pause'}
            </SecondaryButton>
            <PrimaryButton onClick={() => setStage('review')}>
              <CheckCircle2 className="h-4 w-4" />
              Finish & Score
            </PrimaryButton>
          </div>
        </AppCard>
      ) : null}

      {stage === 'review' ? (
        <AppCard className="mx-auto max-w-2xl space-y-5">
          <div>
            <h2 className="text-lg font-bold text-[var(--vx-text-primary)]">
              Record Score: {title}
            </h2>
            <p className="text-xs text-[var(--vx-text-secondary)]">
              Save your result to Tests &amp; Marks and optionally log any mistakes.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
                Marks Obtained (out of {totalMarks})
              </label>
              <input
                type="number"
                min={0}
                max={totalMarks * 2}
                value={marksObtained}
                onChange={(e) => setMarksObtained(e.target.value)}
                className="vx-input w-full px-3.5 py-2.5 text-sm font-mono"
                placeholder="e.g., 78"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
                Remarks
              </label>
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                className="vx-input w-full px-3.5 py-2.5 text-sm"
                placeholder="Time pacing, sections..."
              />
            </div>
          </div>

          {/* Optional Per-Question Mistake Logging */}
          <div className="space-y-3 rounded-[16px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-4">
            <p className="text-xs font-semibold text-[var(--vx-text-primary)]">
              Log Mistakes (Optional)
            </p>
            <input
              type="text"
              value={mq}
              onChange={(e) => setMq(e.target.value)}
              placeholder="Question description or number"
              className="vx-input w-full px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={mWrong}
                onChange={(e) => setMWrong(e.target.value)}
                placeholder="Wrong answer"
                className="vx-input px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={mCorrect}
                onChange={(e) => setMCorrect(e.target.value)}
                placeholder="Correct answer"
                className="vx-input px-3 py-2 text-xs"
              />
              <select
                value={mCat}
                onChange={(e) => setMCat(e.target.value as MistakeCategory)}
                className="vx-input px-2.5 py-2 text-xs"
              >
                <option value="concept_gap">Concept gap</option>
                <option value="silly_error">Silly error</option>
                <option value="time_pressure">Time pressure</option>
                <option value="misread">Misread</option>
                <option value="calculation">Calculation</option>
                <option value="memory">Memory</option>
              </select>
            </div>
            <TonalButton tone="primary" onClick={addMistakeRow} className="text-xs py-1.5 px-3">
              <Plus className="h-3.5 w-3.5" />
              Add Mistake
            </TonalButton>

            {mistakes.length > 0 ? (
              <div className="space-y-1.5 pt-2">
                {mistakes.map((m, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between gap-2 rounded-[10px] border border-[var(--vx-border)] bg-[var(--vx-surface)] px-3 py-2 text-xs"
                  >
                    <span className="truncate text-[var(--vx-text-primary)]">{m.question}</span>
                    <button
                      type="button"
                      onClick={() => setMistakes((prev) => prev.filter((_, idx) => idx !== i))}
                      className="text-[var(--vx-danger)] cursor-pointer"
                      aria-label="Remove mistake"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setStage('setup')}>Discard</SecondaryButton>
            <PrimaryButton onClick={saveResult}>Save Mock Test</PrimaryButton>
          </div>
        </AppCard>
      ) : null}
    </div>
  );
}

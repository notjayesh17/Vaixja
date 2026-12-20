import { useMemo, useState } from 'react';
import { Calendar, Check, Sparkles, Trash2 } from 'lucide-react';
import { Modal } from '../../shared/components/Modal';
import { AppChip, PrimaryButton, SecondaryButton } from '../../shared/components/ui';
import { listChapters, listSubjects } from '../../data/repositories/subjectsRepo';
import { listExams } from '../../data/repositories/examsRepo';
import { saveGeneratedRoadmapDraft } from '../../data/repositories/roadmapRepo';
import {
  generateAutoSchedule,
  type ScheduledPhaseDraft,
} from '../../domain/roadmapLogic';
import { addDays, toLocalDateKey } from '../../core/dates';
import { SUBJECT_COLOR_SWATCHES } from '../../core/theme/colors';

const WEEKDAY_LABELS = [
  { key: 1, label: 'Mon' },
  { key: 2, label: 'Tue' },
  { key: 3, label: 'Wed' },
  { key: 4, label: 'Thu' },
  { key: 5, label: 'Fri' },
  { key: 6, label: 'Sat' },
  { key: 0, label: 'Sun' },
];

export function AutoScheduleModal({
  open,
  onClose,
  onSaved,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (roadmapId: number) => void;
  onToast: (msg: string, tone?: 'default' | 'success' | 'error') => void;
}) {
  const subjects = useMemo(() => (open ? listSubjects() : []), [open]);
  const chapters = useMemo(() => (open ? listChapters() : []), [open]);
  const exams = useMemo(() => (open ? listExams() : []), [open]);

  const [step, setStep] = useState<'configure' | 'preview'>('configure');
  const [title, setTitle] = useState('');
  const [goal, setGoal] = useState('');
  const [startDate, setStartDate] = useState(() => toLocalDateKey());
  const [endDate, setEndDate] = useState(() => addDays(toLocalDateKey(), 30));
  const [linkedExamId, setLinkedExamId] = useState<string>('');
  const [hoursPerWeek, setHoursPerWeek] = useState(12);
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [selectedChapterIds, setSelectedChapterIds] = useState<number[]>([]);
  const [coverColor, setCoverColor] = useState<string>(SUBJECT_COLOR_SWATCHES[0]);
  const [draftPhases, setDraftPhases] = useState<ScheduledPhaseDraft[]>([]);

  const toggleWeekday = (day: number) => {
    setWeekdays((prev) =>
      prev.includes(day) ? (prev.length > 1 ? prev.filter((d) => d !== day) : prev) : [...prev, day]
    );
  };

  const toggleChapter = (id: number) => {
    setSelectedChapterIds((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );
  };

  const toggleAllForSubject = (subjectId: number) => {
    const chIds = chapters.filter((c) => c.subject_id === subjectId).map((c) => c.id);
    const allSelected = chIds.every((id) => selectedChapterIds.includes(id));
    if (allSelected) {
      setSelectedChapterIds((prev) => prev.filter((id) => !chIds.includes(id)));
    } else {
      setSelectedChapterIds((prev) => Array.from(new Set([...prev, ...chIds])));
    }
  };

  const handleExamPick = (val: string) => {
    setLinkedExamId(val);
    if (!val) return;
    const exam = exams.find((e) => String(e.id) === val);
    if (exam) {
      if (!title.trim()) setTitle(`${exam.title} Roadmap`);
      if (exam.exam_date >= startDate) setEndDate(exam.exam_date);
    }
  };

  const handleGenerate = () => {
    if (!title.trim()) {
      onToast('Enter a roadmap title.', 'error');
      return;
    }
    if (endDate < startDate) {
      onToast('End date must be on or after start date.', 'error');
      return;
    }
    const chosen = chapters.filter((c) => selectedChapterIds.includes(c.id));
    if (chosen.length === 0) {
      onToast('Select at least one chapter to schedule.', 'error');
      return;
    }
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));
    const inputChapters = chosen.map((ch) => {
      const subj = subjectMap.get(ch.subject_id);
      return {
        chapterId: ch.id,
        subjectId: ch.subject_id,
        subjectName: subj?.name || 'General',
        subjectColor: subj?.color || coverColor,
        chapterName: ch.name,
        difficulty: ch.difficulty,
      };
    });
    const generated = generateAutoSchedule({
      chapters: inputChapters,
      startDate,
      endDate,
      availableWeekdays: weekdays,
      hoursPerWeek: Math.max(2, hoursPerWeek),
    });
    setDraftPhases(generated);
    setStep('preview');
  };

  const updateTaskDate = (pIdx: number, mIdx: number, tIdx: number, dueDate: string) => {
    setDraftPhases((prev) =>
      prev.map((ph, i) =>
        i !== pIdx
          ? ph
          : {
              ...ph,
              milestones: ph.milestones.map((ms, j) =>
                j !== mIdx
                  ? ms
                  : {
                      ...ms,
                      tasks: ms.tasks.map((t, k) => (k !== tIdx ? t : { ...t, dueDate })),
                    }
              ),
            }
      )
    );
  };

  const removeTask = (pIdx: number, mIdx: number, tIdx: number) => {
    setDraftPhases((prev) =>
      prev.map((ph, i) =>
        i !== pIdx
          ? ph
          : {
              ...ph,
              milestones: ph.milestones.map((ms, j) =>
                j !== mIdx ? ms : { ...ms, tasks: ms.tasks.filter((_, k) => k !== tIdx) }
              ),
            }
      )
    );
  };

  const handleSave = () => {
    try {
      const rm = saveGeneratedRoadmapDraft({
        title: title.trim(),
        goal: goal.trim(),
        startDate,
        endDate,
        linkedExamId: linkedExamId ? Number(linkedExamId) : null,
        coverColor,
        phases: draftPhases,
      });
      onToast('Roadmap created from auto-schedule.', 'success');
      setStep('configure');
      onSaved(rm.id);
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save roadmap.', 'error');
    }
  };

  return (
    <Modal
      open={open}
      title={step === 'configure' ? 'Auto-Schedule Roadmap' : 'Review & Edit Draft'}
      onClose={() => {
        setStep('configure');
        onClose();
      }}
      maxWidthClass="max-w-2xl"
    >
      {step === 'configure' ? (
        <div className="space-y-4">
          <p className="text-xs text-[var(--vx-text-secondary)]">
            Generate a difficulty-weighted study schedule completely offline across your selected
            chapters and study days.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                Roadmap Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Finals Study Plan"
                className="vx-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                Link Exam (optional)
              </label>
              <select
                value={linkedExamId}
                onChange={(e) => handleExamPick(e.target.value)}
                className="vx-input w-full px-3.5 py-2.5 text-sm"
              >
                <option value="">No linked exam</option>
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.title} ({ex.exam_date})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
              Goal (optional)
            </label>
            <input
              type="text"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="e.g. Finish all core chapters and two full revision passes"
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="vx-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                Target End Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="vx-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                Hours / Week
              </label>
              <input
                type="number"
                min={2}
                max={80}
                value={hoursPerWeek}
                onChange={(e) => setHoursPerWeek(Number(e.target.value) || 8)}
                className="vx-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1.5">
              Available Study Days
            </label>
            <div className="flex flex-wrap gap-2">
              {WEEKDAY_LABELS.map((d) => (
                <AppChip
                  key={d.key}
                  active={weekdays.includes(d.key)}
                  onClick={() => toggleWeekday(d.key)}
                >
                  {d.label}
                </AppChip>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1.5">
              Accent Strip Color
            </label>
            <div className="flex flex-wrap gap-2">
              {SUBJECT_COLOR_SWATCHES.slice(0, 6).map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setCoverColor(hex)}
                  className="flex h-7 w-7 items-center justify-center rounded-full cursor-pointer"
                  style={{
                    backgroundColor: hex,
                    boxShadow:
                      coverColor === hex ? `0 0 0 2px var(--vx-surface), 0 0 0 4px ${hex}` : undefined,
                  }}
                >
                  {coverColor === hex ? <Check className="h-3.5 w-3.5 text-[#0B0D17]" strokeWidth={3} /> : null}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1.5">
              Select Chapters ({selectedChapterIds.length} selected)
            </label>
            {subjects.length === 0 || chapters.length === 0 ? (
              <div className="rounded-[14px] border border-dashed border-[var(--vx-border)] p-4 text-xs text-[var(--vx-text-secondary)]">
                Add subjects and chapters in Library first to use auto-scheduling.
              </div>
            ) : (
              <div className="max-h-52 overflow-y-auto space-y-2.5 pr-1">
                {subjects.map((subj) => {
                  const chList = chapters.filter((c) => c.subject_id === subj.id);
                  if (chList.length === 0) return null;
                  const allSelected = chList.every((c) => selectedChapterIds.includes(c.id));
                  return (
                    <div
                      key={subj.id}
                      className="rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: subj.color }}
                          />
                          <span className="text-xs font-semibold text-[var(--vx-text-primary)]">
                            {subj.name}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleAllForSubject(subj.id)}
                          className="text-[11px] font-semibold text-[var(--vx-primary-soft)] cursor-pointer"
                        >
                          {allSelected ? 'Clear' : 'Select all'}
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {chList.map((ch) => (
                          <AppChip
                            key={ch.id}
                            active={selectedChapterIds.includes(ch.id)}
                            color={subj.color}
                            onClick={() => toggleChapter(ch.id)}
                          >
                            {ch.name}
                          </AppChip>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton onClick={onClose}>Cancel</SecondaryButton>
            <PrimaryButton onClick={handleGenerate}>
              <Sparkles className="h-4 w-4" />
              Generate Draft
            </PrimaryButton>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="max-h-[55vh] overflow-y-auto space-y-3 pr-1">
            {draftPhases.map((ph, pIdx) => (
              <div
                key={`${ph.name}-${pIdx}`}
                className="rounded-[16px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: ph.color }}
                    />
                    <h4 className="text-sm font-semibold text-[var(--vx-text-primary)]">
                      {ph.name}
                    </h4>
                  </div>
                  <span className="text-xs font-mono text-[var(--vx-text-secondary)]">
                    {ph.startDate} to {ph.endDate}
                  </span>
                </div>
                {ph.milestones.map((ms, mIdx) => (
                  <div key={`${ms.title}-${mIdx}`} className="space-y-1.5 pl-3 border-l-2 border-[var(--vx-border)]">
                    <p className="text-xs font-semibold text-[var(--vx-text-primary)]">
                      {ms.title}
                    </p>
                    {ms.tasks.map((t, tIdx) => (
                      <div
                        key={`${t.title}-${tIdx}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-[var(--vx-surface)] px-2.5 py-2"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-[var(--vx-text-primary)]">
                            {t.title}
                          </p>
                          <p className="text-[11px] text-[var(--vx-text-secondary)]">
                            {t.estimatedMinutes} min · {t.priority}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-[var(--vx-text-disabled)]" />
                          <input
                            type="date"
                            value={t.dueDate}
                            onChange={(e) => updateTaskDate(pIdx, mIdx, tIdx, e.target.value)}
                            className="vx-input px-2 py-1 text-xs font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => removeTask(pIdx, mIdx, tIdx)}
                            aria-label="Remove task from draft"
                            className="rounded-lg p-1 text-[var(--vx-text-disabled)] hover:text-[var(--vx-danger)] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            ))}
          </div>

          <div className="flex justify-between gap-2 pt-2">
            <SecondaryButton onClick={() => setStep('configure')}>Back</SecondaryButton>
            <PrimaryButton onClick={handleSave}>Save Roadmap</PrimaryButton>
          </div>
        </div>
      )}
    </Modal>
  );
}

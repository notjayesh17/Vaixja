import { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Edit2,
  FilePlus2,
  MapPin,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  createExam,
  deleteExam,
  listExams,
  updateExam,
} from '../../data/repositories/examsRepo';
import { listRoadmapTasks } from '../../data/repositories/roadmapRepo';
import { listRevisions } from '../../data/repositories/revisionsRepo';
import { listChapters, listSubjects } from '../../data/repositories/subjectsRepo';
import { getSettings } from '../../data/repositories/settingsRepo';
import {
  addDays,
  formatCountdown,
  formatFullDate,
  formatShortDate,
  formatTime12,
  getMonthGrid,
  getWeekdayLabels,
  parseLocalDate,
  startOfWeek,
  toLocalDateKey,
} from '../../core/dates';
import type { Exam } from '../../domain/models';
import { Modal } from '../../shared/components/Modal';
import { ConfirmDialog } from '../../shared/components/ConfirmDialog';
import { EmptyState } from '../../shared/components/EmptyState';
import { TextImportModal } from '../../shared/components/TextImportModal';
import {
  AppCard,
  IconButtonSoft,
  PrimaryButton,
  SecondaryButton,
} from '../../shared/components/ui';

export function CalendarView({
  onToast,
  refreshKey,
}: {
  onToast: (msg: string, tone?: 'default' | 'success' | 'error') => void;
  refreshKey: number;
}) {
  const todayKey = toLocalDateKey();
  const [viewMode, setViewMode] = useState<'month' | 'week' | 'agenda'>('month');
  const [cursorDate, setCursorDate] = useState(todayKey);
  const [selectedDay, setSelectedDay] = useState(todayKey);

  const data = useMemo(() => {
    void refreshKey;
    const settings = getSettings();
    const subjects = listSubjects();
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));
    const chapters = listChapters();
    const chapterMap = new Map(chapters.map((c) => [c.id, c]));
    const exams = listExams();
    const tasks = listRoadmapTasks();
    const revisions = listRevisions();
    return { settings, subjects, subjectMap, chapterMap, exams, tasks, revisions };
  }, [refreshKey]);

  const cursorObj = parseLocalDate(cursorDate);
  const monthGrid = getMonthGrid(
    cursorObj.getFullYear(),
    cursorObj.getMonth(),
    data.settings.week_start_day
  );
  const weekDays = Array.from({ length: 7 }, (_, i) =>
    addDays(startOfWeek(cursorDate, data.settings.week_start_day), i)
  );
  const weekdays = getWeekdayLabels(data.settings.week_start_day);

  const [examModalOpen, setExamModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<Exam | null>(null);
  const [eTitle, setETitle] = useState('');
  const [eSubjectId, setESubjectId] = useState('');
  const [eDate, setEDate] = useState(todayKey);
  const [eTime, setETime] = useState('09:00');
  const [eVenue, setEVenue] = useState('');
  const [eSyllabus, setESyllabus] = useState('');
  const [eWeightage, setEWeightage] = useState('');
  const [eRemDays, setERemDays] = useState('3');
  const [eRemEnabled, setERemEnabled] = useState(true);
  const [deleteExamId, setDeleteExamId] = useState<number | null>(null);
  const [syllabusImportExamId, setSyllabusImportExamId] = useState<number | null>(null);

  const openNewExam = (date = selectedDay) => {
    setEditingExam(null);
    setETitle('');
    setESubjectId('');
    setEDate(date);
    setETime('09:00');
    setEVenue('');
    setESyllabus('');
    setEWeightage('');
    setERemDays('3');
    setERemEnabled(true);
    setExamModalOpen(true);
  };

  const openEditExam = (ex: Exam) => {
    setEditingExam(ex);
    setETitle(ex.title);
    setESubjectId(ex.subject_id != null ? String(ex.subject_id) : '');
    setEDate(ex.exam_date);
    setETime(ex.exam_time || '');
    setEVenue(ex.venue);
    setESyllabus(ex.syllabus);
    setEWeightage(ex.weightage != null ? String(ex.weightage) : '');
    setERemDays(String(ex.reminder_days_before));
    setERemEnabled(ex.reminder_enabled === 1);
    setExamModalOpen(true);
  };

  const handleSaveExam = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        subject_id: eSubjectId ? Number(eSubjectId) : null,
        title: eTitle,
        exam_date: eDate,
        exam_time: eTime || null,
        venue: eVenue,
        syllabus: eSyllabus,
        weightage: eWeightage.trim() ? Number(eWeightage) : null,
        reminder_days_before: Number(eRemDays) || 0,
        reminder_enabled: eRemEnabled,
      };
      if (editingExam) {
        updateExam(editingExam.id, payload);
        onToast('Exam updated.', 'success');
      } else {
        createExam(payload);
        onToast('Exam scheduled.', 'success');
      }
      setExamModalOpen(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not save exam.', 'error');
    }
  };

  const itemsForDay = (dayKey: string) => ({
    exams: data.exams.filter((e) => e.exam_date === dayKey),
    tasks: data.tasks.filter((t) => t.due_date === dayKey),
    revisions: data.revisions.filter((r) => r.scheduled_date === dayKey),
  });

  const selectedItems = itemsForDay(selectedDay);

  const shiftCursor = (dir: -1 | 1) => {
    const dt = parseLocalDate(cursorDate);
    if (viewMode === 'month') {
      dt.setMonth(dt.getMonth() + dir);
      setCursorDate(toLocalDateKey(dt));
    } else {
      setCursorDate(addDays(cursorDate, dir * 7));
    }
  };

  const agendaDates = Array.from(
    new Set([
      ...data.exams.map((e) => e.exam_date),
      ...data.tasks.filter((t) => t.due_date).map((t) => t.due_date!),
      ...data.revisions.filter((r) => r.is_completed === 0).map((r) => r.scheduled_date),
    ])
  )
    .sort()
    .slice(0, 40);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--vx-text-primary)]">
            Exams & Calendar
          </h1>
          <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
            Unified schedule for exams, roadmap tasks, and spaced revisions.
          </p>
        </div>
        <PrimaryButton onClick={() => openNewExam(selectedDay)}>
          <Plus className="h-4 w-4" />
          Add Exam
        </PrimaryButton>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface)] p-1">
          {(['month', 'week', 'agenda'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setViewMode(m)}
              className={`rounded-[10px] px-3.5 py-1.5 text-xs font-semibold capitalize cursor-pointer ${
                viewMode === m ? 'text-white' : 'text-[var(--vx-text-secondary)]'
              }`}
              style={viewMode === m ? { backgroundImage: 'var(--vx-brand-gradient)' } : undefined}
            >
              {m}
            </button>
          ))}
        </div>

        {viewMode !== 'agenda' ? (
          <div className="flex items-center gap-2">
            <IconButtonSoft onClick={() => shiftCursor(-1)} aria-label="Previous period">
              <ChevronLeft className="h-4 w-4" />
            </IconButtonSoft>
            <span className="min-w-[130px] text-center text-sm font-semibold text-[var(--vx-text-primary)]">
              {cursorObj.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
            </span>
            <IconButtonSoft onClick={() => shiftCursor(1)} aria-label="Next period">
              <ChevronRight className="h-4 w-4" />
            </IconButtonSoft>
            <SecondaryButton
              className="py-1.5 px-3 text-xs"
              onClick={() => {
                setCursorDate(todayKey);
                setSelectedDay(todayKey);
              }}
            >
              Today
            </SecondaryButton>
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8">
          {viewMode === 'month' ? (
            <AppCard className="p-3 sm:p-4">
              <div className="grid grid-cols-7 mb-2">
                {weekdays.map((wd) => (
                  <div
                    key={wd}
                    className="py-1 text-center text-[11px] font-semibold text-[var(--vx-text-disabled)]"
                  >
                    {wd}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {monthGrid.map((dayKey) => {
                  const dt = parseLocalDate(dayKey);
                  const inMonth = dt.getMonth() === cursorObj.getMonth();
                  const isToday = dayKey === todayKey;
                  const isSelected = dayKey === selectedDay;
                  const info = itemsForDay(dayKey);
                  return (
                    <button
                      key={dayKey}
                      type="button"
                      onClick={() => setSelectedDay(dayKey)}
                      className={`flex min-h-[62px] flex-col items-center justify-between rounded-[14px] border p-1.5 transition-all cursor-pointer ${
                        !inMonth ? 'opacity-35' : ''
                      }`}
                      style={
                        isSelected
                          ? {
                              backgroundColor:
                                'color-mix(in srgb, var(--vx-primary) 20%, transparent)',
                              borderColor: 'var(--vx-primary)',
                            }
                          : isToday
                          ? {
                              backgroundColor: 'var(--vx-surface-elevated)',
                              borderColor: 'var(--vx-accent)',
                            }
                          : {
                              backgroundColor: 'var(--vx-surface-elevated)',
                              borderColor: 'transparent',
                            }
                      }
                    >
                      <span
                        className={`font-mono text-xs font-bold tabular-nums ${
                          isToday ? 'text-[var(--vx-accent)]' : 'text-[var(--vx-text-primary)]'
                        }`}
                      >
                        {dt.getDate()}
                      </span>
                      <div className="flex items-center gap-1">
                        {info.exams.length > 0 ? (
                          <span className="h-1.5 w-1.5 rounded-full bg-[var(--vx-danger)]" />
                        ) : null}
                        {info.tasks.length > 0 ? (
                          <span className="h-1.5 w-1.5 rounded-full bg-[var(--vx-primary)]" />
                        ) : null}
                        {info.revisions.length > 0 ? (
                          <span className="h-1.5 w-1.5 rounded-full bg-[var(--vx-success)]" />
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-[var(--vx-text-secondary)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[var(--vx-danger)]" /> Exams
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[var(--vx-primary)]" /> Roadmap Tasks
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[var(--vx-success)]" /> Revisions
                </span>
              </div>
            </AppCard>
          ) : null}

          {viewMode === 'week' ? (
            <div className="space-y-2.5">
              {weekDays.map((dayKey) => {
                const info = itemsForDay(dayKey);
                return (
                  <AppCard
                    key={dayKey}
                    interactive
                    onClick={() => setSelectedDay(dayKey)}
                    className="flex flex-col sm:flex-row sm:items-center gap-3 py-3.5"
                    style={
                      dayKey === selectedDay ? { borderColor: 'var(--vx-primary)' } : undefined
                    }
                  >
                    <div className="w-28 shrink-0">
                      <p
                        className={`text-sm font-bold ${
                          dayKey === todayKey
                            ? 'text-[var(--vx-accent)]'
                            : 'text-[var(--vx-text-primary)]'
                        }`}
                      >
                        {formatShortDate(dayKey)}
                      </p>
                      <p className="text-[11px] text-[var(--vx-text-secondary)]">
                        {parseLocalDate(dayKey).toLocaleDateString(undefined, { weekday: 'long' })}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                      {info.exams.length === 0 &&
                      info.tasks.length === 0 &&
                      info.revisions.length === 0 ? (
                        <span className="text-[var(--vx-text-disabled)]">Nothing scheduled</span>
                      ) : (
                        <>
                          {info.exams.map((ex) => (
                            <span
                              key={`e-${ex.id}`}
                              className="rounded-full px-2.5 py-0.5 font-semibold"
                              style={{
                                backgroundColor:
                                  'color-mix(in srgb, var(--vx-danger) 18%, transparent)',
                                color: 'var(--vx-danger)',
                              }}
                            >
                              Exam: {ex.title}
                            </span>
                          ))}
                          {info.tasks.map((t) => (
                            <span
                              key={`t-${t.id}`}
                              className="rounded-full px-2.5 py-0.5 font-semibold"
                              style={{
                                backgroundColor:
                                  'color-mix(in srgb, var(--vx-primary) 18%, transparent)',
                                color: 'var(--vx-primary-soft)',
                              }}
                            >
                              {t.title}
                            </span>
                          ))}
                          {info.revisions.map((r) => (
                            <span
                              key={`r-${r.id}`}
                              className="rounded-full px-2.5 py-0.5 font-semibold"
                              style={{
                                backgroundColor:
                                  'color-mix(in srgb, var(--vx-success) 18%, transparent)',
                                color: 'var(--vx-success)',
                              }}
                            >
                              Rev: {data.chapterMap.get(r.chapter_id)?.name || 'Chapter'}
                            </span>
                          ))}
                        </>
                      )}
                    </div>
                  </AppCard>
                );
              })}
            </div>
          ) : null}

          {viewMode === 'agenda' ? (
            <AppCard>
              {agendaDates.length === 0 ? (
                <EmptyState
                  bare
                  icon={<CalendarIcon className="h-6 w-6" />}
                  title="Agenda is empty"
                  description="Schedule exams, add roadmap tasks, or study chapters to populate your timeline."
                  actionLabel="Add First Exam"
                  onAction={() => openNewExam(todayKey)}
                />
              ) : (
                <div className="space-y-4">
                  {agendaDates.map((d) => {
                    const info = itemsForDay(d);
                    return (
                      <div key={d} className="border-b border-[var(--vx-border)] pb-3 last:border-0">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-sm font-semibold text-[var(--vx-text-primary)]">
                            {formatFullDate(d)}
                          </span>
                          <span className="font-mono text-xs text-[var(--vx-accent)]">
                            {formatCountdown(d, todayKey)}
                          </span>
                        </div>
                        <div className="space-y-1.5 text-xs">
                          {info.exams.map((ex) => (
                            <p key={`ae-${ex.id}`} className="font-semibold text-[var(--vx-danger)]">
                              Exam · {ex.title}
                              {ex.exam_time ? ` at ${formatTime12(ex.exam_time)}` : ''}
                            </p>
                          ))}
                          {info.tasks.map((t) => (
                            <p key={`at-${t.id}`} className="text-[var(--vx-text-secondary)]">
                              Task · {t.title} ({t.is_completed === 1 ? 'done' : t.priority})
                            </p>
                          ))}
                          {info.revisions.map((r) => (
                            <p key={`ar-${r.id}`} className="text-[var(--vx-success)]">
                              Revision · {data.chapterMap.get(r.chapter_id)?.name || 'Chapter'} (Day +{r.interval_day})
                            </p>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </AppCard>
          ) : null}
        </div>

        {/* Right Panel: Selected Day + All Exams */}
        <div className="lg:col-span-4 space-y-5">
          <AppCard className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[var(--vx-text-primary)]">
                  {formatFullDate(selectedDay)}
                </h2>
                <p className="text-xs font-mono text-[var(--vx-accent)]">
                  {formatCountdown(selectedDay, todayKey)}
                </p>
              </div>
              <SecondaryButton
                className="py-1 px-2.5 text-xs"
                onClick={() => openNewExam(selectedDay)}
              >
                + Exam
              </SecondaryButton>
            </div>

            {selectedItems.exams.length === 0 &&
            selectedItems.tasks.length === 0 &&
            selectedItems.revisions.length === 0 ? (
              <p className="text-xs text-[var(--vx-text-disabled)]">
                Nothing scheduled for this day.
              </p>
            ) : (
              <div className="space-y-2.5">
                {selectedItems.exams.map((ex) => (
                  <div
                    key={ex.id}
                    className="rounded-[12px] border border-[var(--vx-danger)]/40 bg-[var(--vx-surface-elevated)] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[var(--vx-danger)]">{ex.title}</p>
                      <div className="flex items-center gap-1">
                        <IconButtonSoft
                          className="h-7 w-7"
                          title="Import syllabus from text"
                          onClick={() => setSyllabusImportExamId(ex.id)}
                        >
                          <FilePlus2 className="h-3 w-3" />
                        </IconButtonSoft>
                        <IconButtonSoft className="h-7 w-7" onClick={() => openEditExam(ex)}>
                          <Edit2 className="h-3 w-3" />
                        </IconButtonSoft>
                        <IconButtonSoft
                          className="h-7 w-7"
                          tone="danger"
                          onClick={() => setDeleteExamId(ex.id)}
                        >
                          <Trash2 className="h-3 w-3" />
                        </IconButtonSoft>
                      </div>
                    </div>
                    {ex.venue ? (
                      <p className="mt-1 inline-flex items-center gap-1 text-xs text-[var(--vx-text-secondary)]">
                        <MapPin className="h-3 w-3" />
                        {ex.venue}
                      </p>
                    ) : null}
                  </div>
                ))}
                {selectedItems.tasks.map((t) => (
                  <div
                    key={t.id}
                    className="rounded-[12px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3"
                  >
                    <p
                      className={`text-sm font-medium ${
                        t.is_completed === 1
                          ? 'line-through text-[var(--vx-text-disabled)]'
                          : 'text-[var(--vx-text-primary)]'
                      }`}
                    >
                      {t.title}
                    </p>
                    <p className="text-[11px] text-[var(--vx-text-secondary)]">
                      {t.priority} · {t.estimated_minutes}m
                    </p>
                  </div>
                ))}
                {selectedItems.revisions.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-[12px] border border-[var(--vx-success)]/40 bg-[var(--vx-surface-elevated)] p-3"
                  >
                    <p className="text-sm font-semibold text-[var(--vx-success)]">
                      {data.chapterMap.get(r.chapter_id)?.name || 'Chapter'}
                    </p>
                    <p className="text-[11px] text-[var(--vx-text-secondary)]">
                      Revision Day +{r.interval_day}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </AppCard>

          <AppCard className="space-y-3">
            <h2 className="text-base font-bold text-[var(--vx-text-primary)]">
              All Exams ({data.exams.length})
            </h2>
            {data.exams.length === 0 ? (
              <p className="text-xs text-[var(--vx-text-disabled)]">No exams recorded yet.</p>
            ) : (
              <div className="space-y-2.5">
                {data.exams.map((ex) => {
                  const subj = ex.subject_id ? data.subjectMap.get(ex.subject_id) : null;
                  return (
                    <div
                      key={ex.id}
                      className="rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] p-3 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--vx-text-primary)]">
                          {ex.title}
                        </p>
                        <p className="text-xs text-[var(--vx-text-secondary)]">
                          {subj ? `${subj.name} · ` : ''}
                          {formatShortDate(ex.exam_date)}
                          {ex.weightage != null ? ` · ${ex.weightage}%` : ''}
                        </p>
                        <p className="mt-1 font-mono text-[11px] font-bold text-[var(--vx-accent)]">
                          {formatCountdown(ex.exam_date, todayKey)}
                        </p>
                      </div>
                      <div className="flex gap-1">
                        <IconButtonSoft
                          className="h-7 w-7"
                          title="Import syllabus from text"
                          onClick={() => setSyllabusImportExamId(ex.id)}
                        >
                          <FilePlus2 className="h-3 w-3" />
                        </IconButtonSoft>
                        <IconButtonSoft className="h-7 w-7" onClick={() => openEditExam(ex)}>
                          <Edit2 className="h-3 w-3" />
                        </IconButtonSoft>
                        <IconButtonSoft
                          className="h-7 w-7"
                          tone="danger"
                          onClick={() => setDeleteExamId(ex.id)}
                        >
                          <Trash2 className="h-3 w-3" />
                        </IconButtonSoft>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </AppCard>
        </div>
      </div>

      {/* Exam Modal */}
      <Modal
        open={examModalOpen}
        title={editingExam ? 'Edit Exam' : 'Schedule Exam'}
        onClose={() => setExamModalOpen(false)}
      >
        <form onSubmit={handleSaveExam} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
              Exam Title
            </label>
            <input
              type="text"
              required
              value={eTitle}
              onChange={(e) => setETitle(e.target.value)}
              placeholder="e.g. Midterm Examination"
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                Subject
              </label>
              <select
                value={eSubjectId}
                onChange={(e) => setESubjectId(e.target.value)}
                className="vx-input w-full px-3 py-2 text-sm"
              >
                <option value="">General</option>
                {data.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                Weightage (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step="0.5"
                value={eWeightage}
                onChange={(e) => setEWeightage(e.target.value)}
                className="vx-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                Date
              </label>
              <input
                type="date"
                required
                value={eDate}
                onChange={(e) => setEDate(e.target.value)}
                className="vx-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
                Time
              </label>
              <input
                type="time"
                value={eTime}
                onChange={(e) => setETime(e.target.value)}
                className="vx-input w-full px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--vx-text-secondary)] mb-1">
              Venue
            </label>
            <input
              type="text"
              value={eVenue}
              onChange={(e) => setEVenue(e.target.value)}
              placeholder="Room / Hall"
              className="vx-input w-full px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-xs font-semibold text-[var(--vx-text-secondary)]">
                Syllabus
              </label>
              {editingExam ? (
                <button
                  type="button"
                  onClick={() => {
                    const id = editingExam.id;
                    setExamModalOpen(false);
                    setSyllabusImportExamId(id);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--vx-accent)] hover:underline cursor-pointer"
                >
                  <FilePlus2 className="h-3 w-3" />
                  Import syllabus
                </button>
              ) : null}
            </div>
            <textarea
              rows={2}
              value={eSyllabus}
              onChange={(e) => setESyllabus(e.target.value)}
              className="vx-input w-full px-3.5 py-2 text-sm"
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-[var(--vx-text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={eRemEnabled}
                onChange={(e) => setERemEnabled(e.target.checked)}
                className="accent-[var(--vx-primary)]"
              />
              Enable reminder
            </label>
            <div className="flex items-center gap-2 text-xs text-[var(--vx-text-secondary)]">
              <span>Days before</span>
              <input
                type="number"
                min={0}
                max={60}
                value={eRemDays}
                onChange={(e) => setERemDays(e.target.value)}
                className="vx-input w-16 px-2 py-1 text-xs font-mono"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton type="button" onClick={() => setExamModalOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit">Save Exam</PrimaryButton>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteExamId != null}
        title="Delete Exam?"
        message="This exam will be permanently removed from your calendar."
        onConfirm={() => {
          if (deleteExamId != null) {
            deleteExam(deleteExamId);
            setDeleteExamId(null);
            onToast('Exam deleted.', 'default');
          }
        }}
        onCancel={() => setDeleteExamId(null)}
      />

      <TextImportModal
        open={syllabusImportExamId != null}
        target="exam_syllabus"
        contextId={syllabusImportExamId ?? undefined}
        onClose={() => setSyllabusImportExamId(null)}
        onImported={({ summaryText, undo }) => {
          onToast(summaryText, 'success');
          void undo;
        }}
      />
    </div>
  );
}

import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, CheckCircle2, Edit2, Plus, Target, Trash2, TrendingDown } from 'lucide-react';
import {
  createTest,
  deleteTest,
  listTests,
  updateTest,
} from '../../data/repositories/testsRepo';
import { listSubjects } from '../../data/repositories/subjectsRepo';
import { evaluateAndUnlockAchievements } from '../../data/repositories/achievementsRepo';
import { calculateScoreSummary, calculateTestPercentage } from '../../domain/calculations';
import { addDays, formatShortDate, toLocalDateKey } from '../../core/dates';
import type { Achievement, TestRecord, TestType } from '../../domain/models';
import { Modal } from '../../shared/components/Modal';
import { ConfirmDialog } from '../../shared/components/ConfirmDialog';
import { EmptyState } from '../../shared/components/EmptyState';
import {
  AppCard,
  AppChip,
  IconButtonSoft,
  PrimaryButton,
  ProgressRing,
  SecondaryButton,
  StatTile,
} from '../../shared/components/ui';
import { getStaggerDelayMs } from '../../core/theme/motion';

export function TestsView({
  onToast,
  onAchievementUnlocked,
  refreshKey,
}: {
  onToast: (msg: string, tone?: 'default' | 'success' | 'error') => void;
  onAchievementUnlocked?: (items: Achievement[]) => void;
  refreshKey: number;
}) {
  const [filterSubjectId, setFilterSubjectId] = useState<string>('all');
  const [rangeDays, setRangeDays] = useState<'all' | 30 | 90 | 365>('all');
  const todayKey = toLocalDateKey();

  const data = useMemo(() => {
    void refreshKey;
    const subjects = listSubjects();
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));
    const allTests = listTests();
    const cutoff = rangeDays === 'all' ? '' : addDays(todayKey, -(rangeDays - 1));
    const filtered = allTests.filter((t) => {
      if (filterSubjectId !== 'all' && String(t.subject_id) !== filterSubjectId) return false;
      if (cutoff && t.test_date < cutoff) return false;
      return true;
    });
    const summary = calculateScoreSummary(filtered);
    const chartData = [...filtered]
      .sort((a, b) => a.test_date.localeCompare(b.test_date))
      .map((t) => ({
        label: formatShortDate(t.test_date),
        title: t.title,
        percent: calculateTestPercentage(t.marks_obtained, t.total_marks),
      }));
    return { subjects, subjectMap, filtered, summary, chartData };
  }, [filterSubjectId, rangeDays, refreshKey, todayKey]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TestRecord | null>(null);
  const [subjectId, setSubjectId] = useState('');
  const [title, setTitle] = useState('');
  const [testDate, setTestDate] = useState(todayKey);
  const [marks, setMarks] = useState('');
  const [totalMarks, setTotalMarks] = useState('100');
  const [duration, setDuration] = useState('');
  const [testType, setTestType] = useState<TestType>('unit_test');
  const [remarks, setRemarks] = useState('');
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const openNew = () => {
    setEditing(null);
    setSubjectId(data.subjects[0] ? String(data.subjects[0].id) : '');
    setTitle('');
    setTestDate(todayKey);
    setMarks('');
    setTotalMarks('100');
    setDuration('');
    setTestType('unit_test');
    setRemarks('');
    setModalOpen(true);
  };

  const openEdit = (t: TestRecord) => {
    setEditing(t);
    setSubjectId(String(t.subject_id));
    setTitle(t.title);
    setTestDate(t.test_date);
    setMarks(String(t.marks_obtained));
    setTotalMarks(String(t.total_marks));
    setDuration(t.duration_minutes != null ? String(t.duration_minutes) : '');
    setTestType(t.test_type);
    setRemarks(t.remarks);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        subject_id: Number(subjectId),
        title,
        test_date: testDate,
        marks_obtained: Number(marks),
        total_marks: Number(totalMarks),
        duration_minutes: duration.trim() ? Number(duration) : null,
        test_type: testType,
        remarks,
      };
      if (editing) {
        updateTest(editing.id, payload);
        onToast('Test score updated.', 'success');
      } else {
        createTest(payload);
        const unlocked = evaluateAndUnlockAchievements();
        if (unlocked.length > 0 && onAchievementUnlocked) {
          onAchievementUnlocked(unlocked);
        } else if (unlocked.length > 0) {
          onToast(`Achievement unlocked: ${unlocked.map((u) => u.title).join(', ')}`, 'success');
        } else {
          onToast('Test recorded.', 'success');
        }
      }
      setModalOpen(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not save test.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--vx-text-primary)]">
            Tests & Marks
          </h1>
          <p className="mt-1 text-sm text-[var(--vx-text-secondary)]">
            Track assessment scores, averages, and subject trends over time.
          </p>
        </div>
        <PrimaryButton
          type="button"
          onClick={openNew}
          disabled={data.subjects.length === 0}
          className="self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          Record Test
        </PrimaryButton>
      </div>

      {/* Filters */}
      {data.subjects.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <AppChip
            active={filterSubjectId === 'all'}
            onClick={() => setFilterSubjectId('all')}
          >
            All Subjects
          </AppChip>
          {data.subjects.map((s) => (
            <AppChip
              key={s.id}
              active={filterSubjectId === String(s.id)}
              color={s.color}
              onClick={() => setFilterSubjectId(String(s.id))}
            >
              {s.name}
            </AppChip>
          ))}
          <div className="flex items-center gap-1.5 ml-auto">
            {(['all', 30, 90, 365] as const).map((r) => (
              <AppChip
                key={r}
                active={rangeDays === r}
                onClick={() => setRangeDays(r)}
              >
                {r === 'all' ? 'All Time' : `${r}d`}
              </AppChip>
            ))}
          </div>
        </div>
      )}

      {data.filtered.length === 0 ? (
        <EmptyState
          icon={<Target className="h-6 w-6" />}
          title={data.subjects.length === 0 ? 'Add a subject first' : 'No tests recorded yet'}
          description={
            data.subjects.length === 0
              ? 'Tests are linked to subjects so you can inspect performance trends.'
              : 'Record quizzes, mocks, unit tests, and finals to track your accuracy.'
          }
          actionLabel={data.subjects.length > 0 ? 'Record First Test' : undefined}
          onAction={data.subjects.length > 0 ? openNew : undefined}
        />
      ) : (
        <>
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <StatTile
              icon={<CheckCircle2 className="h-4 w-4" />}
              label="Tests Logged"
              numericValue={data.summary.count}
              accentColor="var(--vx-primary)"
            />
            <StatTile
              icon={<Target className="h-4 w-4" />}
              label="Average Score"
              numericValue={data.summary.averagePercent}
              suffix="%"
              accentColor="var(--vx-accent)"
            />
            <StatTile
              icon={<Award className="h-4 w-4" />}
              label="Best Score"
              numericValue={data.summary.bestPercent}
              suffix="%"
              accentColor="var(--vx-success)"
            />
            <StatTile
              icon={<TrendingDown className="h-4 w-4" />}
              label="Lowest Score"
              numericValue={data.summary.worstPercent}
              suffix="%"
              accentColor="var(--vx-danger)"
            />
          </section>

          <AppCard>
            <h2 className="text-base font-semibold text-[var(--vx-text-primary)] mb-4">
              Score Trend
            </h2>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.chartData} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--vx-border)" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 12, fill: 'var(--vx-text-secondary)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    unit="%"
                    tick={{ fontSize: 12, fill: 'var(--vx-text-secondary)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--vx-surface-elevated)',
                      borderColor: 'var(--vx-border)',
                      borderRadius: '14px',
                      color: 'var(--vx-text-primary)',
                      fontSize: '12px',
                    }}
                    formatter={(val: unknown) => [`${val}%`, 'Score']}
                  />
                  <Line
                    type="monotone"
                    dataKey="percent"
                    stroke="var(--vx-primary)"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: 'var(--vx-accent)', strokeWidth: 0 }}
                    activeDot={{ r: 6, fill: 'var(--vx-primary)' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </AppCard>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.filtered.map((t, idx) => {
              const pct = calculateTestPercentage(t.marks_obtained, t.total_marks);
              const subj = data.subjectMap.get(t.subject_id);
              const ringColor =
                pct >= 80
                  ? 'var(--vx-success)'
                  : pct >= 55
                  ? 'var(--vx-warning)'
                  : 'var(--vx-danger)';

              return (
                <AppCard
                  key={t.id}
                  className="vx-animate-stagger flex items-center gap-4"
                  style={{ animationDelay: `${getStaggerDelayMs(idx)}ms` }}
                >
                  <ProgressRing
                    percent={pct}
                    size={64}
                    strokeWidth={6}
                    useGradient={false}
                    color={ringColor}
                    label={
                      <span className="font-mono text-xs font-bold tabular-nums text-[var(--vx-text-primary)]">
                        {Math.round(pct)}%
                      </span>
                    }
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-semibold text-[var(--vx-text-primary)] truncate">
                          {t.title}
                        </h3>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--vx-text-secondary)]">
                          {subj ? (
                            <span className="inline-flex items-center gap-1.5 font-medium">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: subj.color }}
                              />
                              {subj.name}
                            </span>
                          ) : null}
                          <span className="capitalize">{t.test_type.replace('_', ' ')}</span>
                          <span className="tabular-nums">{formatShortDate(t.test_date)}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <IconButtonSoft onClick={() => openEdit(t)} aria-label={`Edit ${t.title}`}>
                          <Edit2 className="h-3.5 w-3.5" />
                        </IconButtonSoft>
                        <IconButtonSoft
                          tone="danger"
                          onClick={() => setDeleteId(t.id)}
                          aria-label={`Delete ${t.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </IconButtonSoft>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                      <span className="font-mono font-bold tabular-nums text-[var(--vx-text-primary)]">
                        {t.marks_obtained} / {t.total_marks}
                      </span>
                      {t.duration_minutes != null ? (
                        <span className="text-[var(--vx-text-secondary)] tabular-nums">
                          {t.duration_minutes} min
                        </span>
                      ) : null}
                      {t.remarks ? (
                        <span className="text-[var(--vx-text-secondary)] truncate max-w-[200px]">
                          {t.remarks}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </AppCard>
              );
            })}
          </div>
        </>
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Edit Test Score' : 'Record Test Score'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label
              htmlFor="t-subj"
              className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
            >
              Subject
            </label>
            <select
              id="t-subj"
              required
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            >
              {data.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="t-title"
              className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
            >
              Test Title
            </label>
            <input
              id="t-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Unit Test 2"
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="t-marks"
                className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
              >
                Obtained
              </label>
              <input
                id="t-marks"
                type="number"
                step="0.5"
                min="0"
                required
                value={marks}
                onChange={(e) => setMarks(e.target.value)}
                className="vx-input w-full px-3.5 py-2.5 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="t-total"
                className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
              >
                Total
              </label>
              <input
                id="t-total"
                type="number"
                step="0.5"
                min="1"
                required
                value={totalMarks}
                onChange={(e) => setTotalMarks(e.target.value)}
                className="vx-input w-full px-3.5 py-2.5 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="t-dur"
                className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
              >
                Minutes
              </label>
              <input
                id="t-dur"
                type="number"
                min="1"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                className="vx-input w-full px-3.5 py-2.5 text-sm font-mono tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="t-date"
                className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
              >
                Date
              </label>
              <input
                id="t-date"
                type="date"
                required
                value={testDate}
                onChange={(e) => setTestDate(e.target.value)}
                className="vx-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="t-type"
                className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
              >
                Type
              </label>
              <select
                id="t-type"
                value={testType}
                onChange={(e) => setTestType(e.target.value as TestType)}
                className="vx-input w-full px-3.5 py-2.5 text-sm"
              >
                <option value="quiz">Quiz</option>
                <option value="unit_test">Unit Test</option>
                <option value="mock">Mock</option>
                <option value="midterm">Midterm</option>
                <option value="final">Final</option>
                <option value="practice">Practice</option>
              </select>
            </div>
          </div>
          <div>
            <label
              htmlFor="t-rem"
              className="block text-xs font-medium text-[var(--vx-text-secondary)] mb-1.5"
            >
              Remarks
            </label>
            <textarea
              id="t-rem"
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              className="vx-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton type="button" onClick={() => setModalOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit">{editing ? 'Save Changes' : 'Record Test'}</PrimaryButton>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteId != null}
        title="Delete Test Record?"
        message="This test score will be permanently deleted. Linked mistakes will remain unlinked."
        onConfirm={() => {
          if (deleteId != null) {
            deleteTest(deleteId);
            onToast('Test deleted.', 'success');
          }
          setDeleteId(null);
        }}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
}

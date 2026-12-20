import { useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpenCheck, CheckCircle2, Sparkles } from 'lucide-react';
import {
  formatMotivationDisplay,
  MOTIVATION_LINES,
  type MotivationLanguage,
} from '../../domain/motivationLogic';
import {
  createExamProfile,
  updateUserProfile,
} from '../../data/repositories/examProfilesRepo';
import { updateSettings } from '../../data/repositories/settingsRepo';
import { ColorPickerRow, PrimaryButton, SecondaryButton } from './ui';
import { addDays, toLocalDateKey } from '../../core/dates';

export function WelcomeOnboarding({
  mode = 'first_launch',
  language = 'both',
  onClose,
  onCompleted,
}: {
  mode?: 'first_launch' | 'add_exam';
  language?: MotivationLanguage;
  onClose?: () => void;
  onCompleted: (examName: string) => void;
}) {
  const [step, setStep] = useState(mode === 'first_launch' ? 0 : 1);
  const [name, setName] = useState('');
  const [avatarColor, setAvatarColor] = useState('#7C5CFF');
  const [examName, setExamName] = useState('');
  const [examDate, setExamDate] = useState(() => addDays(toLocalDateKey(), 90));
  const [targetScore, setTargetScore] = useState('');
  const [sectionsRaw, setSectionsRaw] = useState('');
  const [marksCorrect, setMarksCorrect] = useState(4);
  const [marksNegative, setMarksNegative] = useState(1);
  const [dailyHours, setDailyHours] = useState(3);
  const [wakeTime, setWakeTime] = useState('06:30');
  const [sleepTime, setSleepTime] = useState('23:00');
  const [bestFocusTime, setBestFocusTime] = useState('08:00');
  const [notifStyle, setNotifStyle] = useState<'few' | 'balanced' | 'none'>('balanced');
  const [quietStart, setQuietStart] = useState('22:30');
  const [quietEnd, setQuietEnd] = useState('07:00');
  const [errorMsg, setErrorMsg] = useState('');

  const line = MOTIVATION_LINES[Math.min(MOTIVATION_LINES.length - 1, step * 3 + 1)];
  const formatted = formatMotivationDisplay(line, language);

  const handleFinish = () => {
    setErrorMsg('');
    if (!examName.trim()) {
      setErrorMsg('Enter your exam name to continue.');
      setStep(2);
      return;
    }
    try {
      if (mode === 'first_launch') {
        updateUserProfile({
          name: name.trim(),
          avatar_color: avatarColor,
          onboarding_completed: 1,
        });
      }
      const sections = sectionsRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      createExamProfile({
        name: examName.trim(),
        exam_date: examDate || addDays(toLocalDateKey(), 90),
        target_score: targetScore ? Number(targetScore) : null,
        sections,
        marking_correct: marksCorrect,
        marking_negative: marksNegative,
        daily_hours: dailyHours,
        wake_time: wakeTime,
        sleep_time: sleepTime,
        best_focus_time: bestFocusTime,
        setAsSelected: true,
      });
      updateSettings({
        notification_style: notifStyle,
        quiet_hours_start: quietStart,
        quiet_hours_end: quietEnd,
        daily_study_goal_minutes: Math.round(dailyHours * 60),
      });
      onCompleted(examName.trim());
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save exam profile.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto bg-[var(--vx-bg)] p-4 sm:p-6"
      style={{
        backgroundImage:
          'radial-gradient(circle at 20% 20%, color-mix(in srgb, var(--vx-primary) 22%, transparent), transparent 55%)',
      }}
    >
      <div className="w-full max-w-xl rounded-[28px] border border-[var(--vx-border)] bg-[var(--vx-surface)] p-6 sm:p-8 shadow-2xl space-y-5">
        {/* Header motivation line on every step */}
        {step > 0 ? (
          <div className="rounded-[14px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-3.5 py-2.5 text-center">
            <p className="text-xs font-semibold text-[var(--vx-text-primary)]">{formatted.primary}</p>
            {formatted.secondary ? (
              <p className="mt-0.5 text-[11px] text-[var(--vx-text-secondary)]">{formatted.secondary}</p>
            ) : null}
          </div>
        ) : null}

        {step === 0 ? (
          <div className="py-6 flex flex-col items-center text-center gap-5">
            <div
              className="flex h-16 w-16 items-center justify-center rounded-[22px] text-white vx-glow"
              style={{ backgroundImage: 'var(--vx-brand-gradient)' }}
            >
              <BookOpenCheck className="h-8 w-8" />
            </div>
            <div className="space-y-2">
              <h1 className="text-3xl font-bold tracking-tight text-[var(--vx-text-primary)]">
                Welcome to VAIXJA
              </h1>
              <p className="text-sm text-[var(--vx-text-secondary)]">
                Plan, focus, measure readiness, and recover offline — zero cloud, zero noise.
              </p>
            </div>
            <div className="max-w-md rounded-[16px] border border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] px-4 py-3">
              <p className="text-sm font-medium text-[var(--vx-text-primary)]">{formatted.primary}</p>
              {formatted.secondary ? (
                <p className="mt-1 text-xs text-[var(--vx-text-secondary)]">{formatted.secondary}</p>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <PrimaryButton onClick={() => setStep(1)} className="px-7 py-3">
                Get started
                <ArrowRight className="h-4 w-4" />
              </PrimaryButton>
              <SecondaryButton
                onClick={() => {
                  updateUserProfile({ onboarding_completed: 1 });
                  onClose?.();
                }}
              >
                Skip for now
              </SecondaryButton>
            </div>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="space-y-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-widest text-[var(--vx-accent)]">
                Step 1 of 4 · Profile
              </p>
              <h2 className="mt-1 text-xl font-bold text-[var(--vx-text-primary)]">
                {mode === 'first_launch' ? 'Who is preparing?' : 'Add a new exam'}
              </h2>
            </div>
            {mode === 'first_launch' ? (
              <>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
                    Your Name
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Optional display name"
                    className="vx-input w-full px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--vx-text-secondary)]">
                    Avatar Color
                  </label>
                  <ColorPickerRow value={avatarColor} onChange={setAvatarColor} />
                </div>
              </>
            ) : (
              <p className="text-sm text-[var(--vx-text-secondary)]">
                Create an independent exam profile with its own date, sections, marking scheme, and daily capacity.
              </p>
            )}
            <div className="flex justify-between pt-2">
              {onClose ? (
                <SecondaryButton onClick={onClose}>Cancel</SecondaryButton>
              ) : (
                <SecondaryButton onClick={() => setStep(0)}>
                  <ArrowLeft className="h-4 w-4" /> Back
                </SecondaryButton>
              )}
              <PrimaryButton onClick={() => setStep(2)}>
                Next <ArrowRight className="h-4 w-4" />
              </PrimaryButton>
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-3.5">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-widest text-[var(--vx-accent)]">
                Step 2 of 4 · Exam Profile
              </p>
              <h2 className="mt-1 text-xl font-bold text-[var(--vx-text-primary)]">
                Define your exam & marking scheme
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
                  Exam Name *
                </label>
                <input
                  type="text"
                  value={examName}
                  onChange={(e) => setExamName(e.target.value)}
                  placeholder="e.g., JEE Main, NEET, UPSC, SAT"
                  className="vx-input w-full px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
                  Exam Date
                </label>
                <input
                  type="date"
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  className="vx-input w-full px-3.5 py-2 text-sm font-mono"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
                Sections (comma-separated, optional)
              </label>
              <input
                type="text"
                value={sectionsRaw}
                onChange={(e) => setSectionsRaw(e.target.value)}
                placeholder="e.g., Physics, Chemistry, Mathematics"
                className="vx-input w-full px-3.5 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--vx-text-secondary)]">
                  +Marks Correct
                </label>
                <input
                  type="number"
                  step="0.25"
                  min="0.25"
                  value={marksCorrect}
                  onChange={(e) => setMarksCorrect(Number(e.target.value) || 1)}
                  className="vx-input w-full px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--vx-text-secondary)]">
                  -Marks Wrong
                </label>
                <input
                  type="number"
                  step="0.25"
                  min="0"
                  value={marksNegative}
                  onChange={(e) => setMarksNegative(Math.max(0, Number(e.target.value) || 0))}
                  className="vx-input w-full px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--vx-text-secondary)]">
                  Target Score
                </label>
                <input
                  type="number"
                  value={targetScore}
                  onChange={(e) => setTargetScore(e.target.value)}
                  placeholder="Optional"
                  className="vx-input w-full px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>
            {errorMsg ? (
              <p className="text-xs font-medium" style={{ color: 'var(--vx-danger)' }}>
                {errorMsg}
              </p>
            ) : null}
            <div className="flex justify-between pt-2">
              <SecondaryButton onClick={() => setStep(1)}>
                <ArrowLeft className="h-4 w-4" /> Back
              </SecondaryButton>
              <PrimaryButton onClick={() => setStep(3)}>
                Next <ArrowRight className="h-4 w-4" />
              </PrimaryButton>
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="space-y-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-widest text-[var(--vx-accent)]">
                Step 3 of 4 · Daily Capacity & Schedule
              </p>
              <h2 className="mt-1 text-xl font-bold text-[var(--vx-text-primary)]">
                Size plans to your real day
              </h2>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
                  Daily Study Hours
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="14"
                  value={dailyHours}
                  onChange={(e) => setDailyHours(Math.max(0.5, Number(e.target.value) || 3))}
                  className="vx-input w-full px-3.5 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
                  Best Focus Time
                </label>
                <input
                  type="time"
                  value={bestFocusTime}
                  onChange={(e) => setBestFocusTime(e.target.value)}
                  className="vx-input w-full px-3.5 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
                  Wake Time
                </label>
                <input
                  type="time"
                  value={wakeTime}
                  onChange={(e) => setWakeTime(e.target.value)}
                  className="vx-input w-full px-3.5 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
                  Sleep Time
                </label>
                <input
                  type="time"
                  value={sleepTime}
                  onChange={(e) => setSleepTime(e.target.value)}
                  className="vx-input w-full px-3.5 py-2 text-sm font-mono"
                />
              </div>
            </div>
            <div className="flex justify-between pt-2">
              <SecondaryButton onClick={() => setStep(2)}>
                <ArrowLeft className="h-4 w-4" /> Back
              </SecondaryButton>
              <PrimaryButton onClick={() => setStep(4)}>
                Next <ArrowRight className="h-4 w-4" />
              </PrimaryButton>
            </div>
          </div>
        ) : null}

        {step === 4 ? (
          <div className="space-y-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-widest text-[var(--vx-accent)]">
                Step 4 of 4 · Reminders & Finish
              </p>
              <h2 className="mt-1 text-xl font-bold text-[var(--vx-text-primary)]">
                You&apos;re ready to start
              </h2>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--vx-text-secondary)]">
                Notification Style
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['few', 'balanced', 'none'] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setNotifStyle(opt)}
                    className={`rounded-[12px] border px-3 py-2 text-xs font-semibold capitalize cursor-pointer ${
                      notifStyle === opt
                        ? 'border-[var(--vx-primary)] bg-[var(--vx-primary)]/15 text-[var(--vx-primary-soft)]'
                        : 'border-[var(--vx-border)] bg-[var(--vx-surface-elevated)] text-[var(--vx-text-secondary)]'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
                  Quiet Hours Start
                </label>
                <input
                  type="time"
                  value={quietStart}
                  onChange={(e) => setQuietStart(e.target.value)}
                  className="vx-input w-full px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--vx-text-secondary)]">
                  Quiet Hours End
                </label>
                <input
                  type="time"
                  value={quietEnd}
                  onChange={(e) => setQuietEnd(e.target.value)}
                  className="vx-input w-full px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-[14px] border border-[var(--vx-success)]/30 bg-[var(--vx-success)]/10 px-3.5 py-2.5 text-xs text-[var(--vx-text-primary)]">
              <Sparkles className="h-4 w-4 shrink-0" style={{ color: 'var(--vx-success)' }} />
              After saving, you can paste your syllabus anytime from Subjects or Import Center.
            </div>
            <div className="flex justify-between pt-2">
              <SecondaryButton onClick={() => setStep(3)}>
                <ArrowLeft className="h-4 w-4" /> Back
              </SecondaryButton>
              <PrimaryButton onClick={handleFinish}>
                <CheckCircle2 className="h-4 w-4" />
                Save Exam Profile
              </PrimaryButton>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function toLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isoToLocalDateKey(iso: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso.slice(0, 10);
  return toLocalDateKey(parsed);
}

export function parseLocalDate(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

export function addDays(dateKey: string, days: number): string {
  const dt = parseLocalDate(dateKey);
  dt.setDate(dt.getDate() + days);
  return toLocalDateKey(dt);
}

export function daysBetween(fromKey: string, toKey: string): number {
  const a = parseLocalDate(fromKey);
  const b = parseLocalDate(toKey);
  const diff = b.getTime() - a.getTime();
  return Math.round(diff / 86400000);
}

export function startOfWeek(dateKey: string, weekStartDay: number): string {
  const dt = parseLocalDate(dateKey);
  const day = dt.getDay();
  const diff = (day - weekStartDay + 7) % 7;
  dt.setDate(dt.getDate() - diff);
  return toLocalDateKey(dt);
}

export function getMonthGrid(year: number, monthIndex: number, weekStartDay: number): string[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const firstKey = toLocalDateKey(firstOfMonth);
  const gridStart = startOfWeek(firstKey, weekStartDay);
  const days: string[] = [];
  for (let i = 0; i < 42; i++) {
    days.push(addDays(gridStart, i));
  }
  return days;
}

export function formatShortDate(dateKey: string): string {
  const dt = parseLocalDate(dateKey);
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatFullDate(dateKey: string): string {
  const dt = parseLocalDate(dateKey);
  return dt.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatCountdown(targetDateKey: string, todayKey: string = toLocalDateKey()): string {
  const diff = daysBetween(todayKey, targetDateKey);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff > 1) return `${diff} days left`;
  return `${Math.abs(diff)} days ago`;
}

export function formatDurationSeconds(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatMinutesCompact(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatTime12(time24: string | null): string {
  if (!time24) return '';
  const [hStr, mStr] = time24.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return time24;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
}

export function isDateOverdue(dateKey: string | null, todayKey: string = toLocalDateKey()): boolean {
  if (!dateKey) return false;
  return dateKey < todayKey;
}

export function nextRepeatDate(currentDateKey: string, rule: string): string | null {
  if (rule === 'none') return null;
  if (rule === 'daily') return addDays(currentDateKey, 1);
  if (rule === 'weekly') return addDays(currentDateKey, 7);
  if (rule === 'weekdays') {
    const dt = parseLocalDate(currentDateKey);
    const day = dt.getDay();
    if (day === 5) return addDays(currentDateKey, 3);
    if (day === 6) return addDays(currentDateKey, 2);
    return addDays(currentDateKey, 1);
  }
  if (rule === 'monthly') {
    const dt = parseLocalDate(currentDateKey);
    dt.setMonth(dt.getMonth() + 1);
    return toLocalDateKey(dt);
  }
  return null;
}

export function getWeekdayLabels(weekStartDay: number): string[] {
  const base = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return [...base.slice(weekStartDay), ...base.slice(0, weekStartDay)];
}

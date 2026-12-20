import { toLocalDateKey, daysBetween } from './dates';
import type { Exam, Revision, Settings, Task } from '../domain/models';

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export async function requestNotificationPermission(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (!isNotificationSupported()) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  const result = await Notification.requestPermission();
  return result === 'granted' ? 'granted' : 'denied';
}

export function showLocalNotification(title: string, body: string): void {
  if (!isNotificationSupported() || Notification.permission !== 'granted') return;
  try {
    new Notification(title, { body, silent: false });
  } catch {
    // Some iframe environments restrict Notification constructor
  }
}

const NOTIFIED_KEY = 'vaixja_notified_date';

export function checkAndNotifyDueItems(params: {
  settings: Settings;
  exams: Exam[];
  revisions: Revision[];
  tasks: Task[];
}): number {
  const { settings, exams, revisions, tasks } = params;
  if (!settings.notifications_enabled || !isNotificationSupported() || Notification.permission !== 'granted') {
    return 0;
  }
  const today = toLocalDateKey();
  try {
    if (localStorage.getItem(NOTIFIED_KEY) === today) return 0;
  } catch {
    return 0;
  }

  let total = 0;
  const lines: string[] = [];

  if (settings.exam_reminders_enabled) {
    const dueExams = exams.filter((e) => {
      if (!e.reminder_enabled) return false;
      const diff = daysBetween(today, e.exam_date);
      return diff >= 0 && diff <= e.reminder_days_before;
    });
    if (dueExams.length > 0) {
      total += dueExams.length;
      lines.push(`${dueExams.length} upcoming exam${dueExams.length === 1 ? '' : 's'}`);
    }
  }

  if (settings.revision_reminders_enabled) {
    const dueRevs = revisions.filter((r) => r.is_completed === 0 && r.scheduled_date <= today);
    if (dueRevs.length > 0) {
      total += dueRevs.length;
      lines.push(`${dueRevs.length} revision${dueRevs.length === 1 ? '' : 's'} due`);
    }
  }

  if (settings.task_reminders_enabled) {
    const dueTasks = tasks.filter(
      (t) => t.is_completed === 0 && t.reminder_enabled === 1 && t.due_date != null && t.due_date <= today
    );
    if (dueTasks.length > 0) {
      total += dueTasks.length;
      lines.push(`${dueTasks.length} task${dueTasks.length === 1 ? '' : 's'} due`);
    }
  }

  if (total > 0) {
    showLocalNotification('VAIXJA Study Reminders', lines.join(' · '));
    try {
      localStorage.setItem(NOTIFIED_KEY, today);
    } catch {
      // ignore storage errors
    }
  }
  return total;
}

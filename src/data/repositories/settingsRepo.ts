import { queryOne, execute } from '../db';
import { nowIso } from '../../core/dates';
import type { Settings } from '../../domain/models';

export function getSettings(): Settings {
  const row = queryOne<Settings>('SELECT * FROM settings WHERE id = 1;');
  if (!row) {
    throw new Error('Settings record missing from database.');
  }
  return row;
}

export function updateSettings(patch: Partial<Omit<Settings, 'id' | 'updated_at'>>): Settings {
  const current = getSettings();
  const merged = { ...current, ...patch, updated_at: nowIso() };
  execute(
    `UPDATE settings SET
      theme_mode = ?,
      accent_color = ?,
      week_start_day = ?,
      pomodoro_focus_minutes = ?,
      pomodoro_short_break_minutes = ?,
      pomodoro_long_break_minutes = ?,
      pomodoro_rounds_before_long = ?,
      revision_intervals = ?,
      daily_study_goal_minutes = ?,
      notifications_enabled = ?,
      exam_reminders_enabled = ?,
      revision_reminders_enabled = ?,
      task_reminders_enabled = ?,
      play_music_during_focus = ?,
      default_playlist_id = ?,
      reduce_motion = ?,
      haptics_enabled = ?,
      app_lock_enabled = ?,
      pin_hash = ?,
      pin_salt = ?,
      biometric_enabled = ?,
      lock_delay_seconds = ?,
      weekly_review_day = ?,
      auto_backup_enabled = ?,
      auto_backup_frequency = ?,
      auto_backup_keep_count = ?,
      last_backup_at = ?,
      recent_searches = ?,
      motivation_language = ?,
      show_pre_home_motivation = ?,
      show_daily_line_card = ?,
      notification_style = ?,
      quiet_hours_start = ?,
      quiet_hours_end = ?,
      setup_prompt_dismissed = ?,
      updated_at = ?
     WHERE id = 1;`,
    [
      merged.theme_mode,
      merged.accent_color,
      merged.week_start_day,
      Math.max(1, Math.min(180, Number(merged.pomodoro_focus_minutes) || 25)),
      Math.max(1, Math.min(60, Number(merged.pomodoro_short_break_minutes) || 5)),
      Math.max(1, Math.min(90, Number(merged.pomodoro_long_break_minutes) || 15)),
      Math.max(1, Math.min(12, Number(merged.pomodoro_rounds_before_long) || 4)),
      merged.revision_intervals.trim() || '1,3,7,14,30',
      Math.max(5, Math.min(1440, Number(merged.daily_study_goal_minutes) || 120)),
      merged.notifications_enabled ? 1 : 0,
      merged.exam_reminders_enabled ? 1 : 0,
      merged.revision_reminders_enabled ? 1 : 0,
      merged.task_reminders_enabled ? 1 : 0,
      merged.play_music_during_focus ? 1 : 0,
      merged.default_playlist_id ?? null,
      merged.reduce_motion ? 1 : 0,
      merged.haptics_enabled ? 1 : 0,
      merged.app_lock_enabled ? 1 : 0,
      merged.pin_hash ?? null,
      merged.pin_salt ?? null,
      merged.biometric_enabled ? 1 : 0,
      Math.max(0, Math.min(3600, Number(merged.lock_delay_seconds) || 0)),
      Math.max(0, Math.min(6, Number(merged.weekly_review_day) || 0)),
      merged.auto_backup_enabled ? 1 : 0,
      merged.auto_backup_frequency === 'weekly' ? 'weekly' : 'daily',
      Math.max(1, Math.min(30, Number(merged.auto_backup_keep_count) || 7)),
      merged.last_backup_at ?? null,
      merged.recent_searches || '[]',
      merged.motivation_language === 'en' ||
      merged.motivation_language === 'hinglish' ||
      merged.motivation_language === 'both'
        ? merged.motivation_language
        : 'both',
      merged.show_pre_home_motivation === 0 ? 0 : 1,
      merged.show_daily_line_card === 0 ? 0 : 1,
      merged.notification_style === 'few' ||
      merged.notification_style === 'balanced' ||
      merged.notification_style === 'none'
        ? merged.notification_style
        : 'balanced',
      merged.quiet_hours_start || '22:30',
      merged.quiet_hours_end || '07:00',
      merged.setup_prompt_dismissed ? 1 : 0,
      merged.updated_at,
    ]
  );
  return getSettings();
}

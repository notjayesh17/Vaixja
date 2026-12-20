import { execute, queryAll } from '../db';
import { nowIso, toLocalDateKey } from '../../core/dates';
import {
  getDailyMotivationLine,
  pickNextNoRepeatLine,
  type MotivationLine,
} from '../../domain/motivationLogic';

export function getShownMotivationIds(): number[] {
  return queryAll<{ line_id: number }>('SELECT line_id FROM shown_motivation;').map(
    (r) => r.line_id
  );
}

/**
 * Picks and persists the next non-repeating motivational line across all 36 lines.
 * Automatically reshuffles once all 36 have been shown.
 */
export function drawNextMotivationLine(): MotivationLine {
  const shown = getShownMotivationIds();
  const { line, resetCycle } = pickNextNoRepeatLine(shown);
  if (resetCycle) {
    execute('DELETE FROM shown_motivation;');
  }
  execute('INSERT OR REPLACE INTO shown_motivation (line_id, shown_at) VALUES (?, ?);', [
    line.id,
    nowIso(),
  ]);
  return line;
}

export function getTodayMotivationLine(offset = 0, dateKey: string = toLocalDateKey()): MotivationLine {
  return getDailyMotivationLine(dateKey, offset);
}

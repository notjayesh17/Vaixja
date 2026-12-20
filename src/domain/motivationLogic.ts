import rawLines from '../data/motivationLines.json';

export interface MotivationLine {
  id: number;
  en: string;
  hinglish: string;
}

export type MotivationLanguage = 'en' | 'hinglish' | 'both';

export const MOTIVATION_LINES: readonly MotivationLine[] = rawLines as MotivationLine[];

/**
 * Picks a deterministic daily motivation line derived from a YYYY-MM-DD date string.
 * Remains identical all day across reloads.
 */
export function getDailyMotivationLine(
  dateKey: string,
  offset = 0,
  lines: readonly MotivationLine[] = MOTIVATION_LINES
): MotivationLine {
  if (lines.length === 0) {
    return {
      id: 0,
      en: 'Begin now. Your next level is one session away.',
      hinglish: 'Abhi shuru karo. Agla level bas ek session door hai.',
    };
  }
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  const idx = (hash + Math.max(0, offset)) % lines.length;
  return lines[idx];
}

/**
 * Picks the next line randomly without repeating any ID in shownIds until all lines
 * have been shown, at which point it signals a cycle reset.
 */
export function pickNextNoRepeatLine(
  shownIds: readonly number[],
  rng: () => number = Math.random,
  lines: readonly MotivationLine[] = MOTIVATION_LINES
): { line: MotivationLine; resetCycle: boolean } {
  const shownSet = new Set(shownIds);
  const remaining = lines.filter((l) => !shownSet.has(l.id));
  if (remaining.length === 0) {
    const idx = Math.floor(rng() * lines.length) % lines.length;
    return { line: lines[idx], resetCycle: true };
  }
  const idx = Math.floor(rng() * remaining.length) % remaining.length;
  return { line: remaining[idx], resetCycle: false };
}

export function formatMotivationDisplay(
  line: MotivationLine,
  language: MotivationLanguage
): { primary: string; secondary: string | null } {
  if (language === 'en') return { primary: line.en, secondary: null };
  if (language === 'hinglish') return { primary: line.hinglish, secondary: null };
  return { primary: line.en, secondary: line.hinglish };
}

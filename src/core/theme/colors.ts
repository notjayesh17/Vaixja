import type { AccentKey, ThemeMode } from '../../domain/models';

export interface ThemeTokenSet {
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceHighlight: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textDisabled: string;
  primary: string;
  primarySoft: string;
  accent: string;
  success: string;
  warning: string;
  danger: string;
  info: string;
  gradientStart: string;
  gradientEnd: string;
  glow: string;
}

export const DARK_THEME_TOKENS: ThemeTokenSet = {
  background: '#0B0D17',
  surface: '#141829',
  surfaceElevated: '#1B2038',
  surfaceHighlight: '#242A4A',
  border: '#2A3052',
  textPrimary: '#EEF0FF',
  textSecondary: '#9AA3C7',
  textDisabled: '#5C6489',
  primary: '#7C5CFF',
  primarySoft: '#A78BFA',
  accent: '#22D3EE',
  success: '#34D399',
  warning: '#FBBF24',
  danger: '#F87171',
  info: '#60A5FA',
  gradientStart: '#7C5CFF',
  gradientEnd: '#22D3EE',
  glow: 'rgba(124, 92, 255, 0.25)',
};

export const LIGHT_THEME_TOKENS: ThemeTokenSet = {
  background: '#F6F7FB',
  surface: '#FFFFFF',
  surfaceElevated: '#EEF0F8',
  surfaceHighlight: '#E6E9F5',
  border: '#E1E4F0',
  textPrimary: '#151833',
  textSecondary: '#5B6285',
  textDisabled: '#8B92B2',
  primary: '#5B3DF5',
  primarySoft: '#7C5CFF',
  accent: '#0891B2',
  success: '#059669',
  warning: '#D97706',
  danger: '#DC2626',
  info: '#2563EB',
  gradientStart: '#5B3DF5',
  gradientEnd: '#0891B2',
  glow: 'rgba(91, 61, 245, 0.16)',
};

export interface AccentPreset {
  key: AccentKey;
  label: string;
  darkPrimary: string;
  darkPrimarySoft: string;
  darkAccent: string;
  lightPrimary: string;
  lightPrimarySoft: string;
  lightAccent: string;
  glowDark: string;
  glowLight: string;
}

export const ACCENT_PRESETS: AccentPreset[] = [
  {
    key: 'violet',
    label: 'Violet Cyan',
    darkPrimary: '#7C5CFF',
    darkPrimarySoft: '#A78BFA',
    darkAccent: '#22D3EE',
    lightPrimary: '#5B3DF5',
    lightPrimarySoft: '#7C5CFF',
    lightAccent: '#0891B2',
    glowDark: 'rgba(124, 92, 255, 0.28)',
    glowLight: 'rgba(91, 61, 245, 0.16)',
  },
  {
    key: 'cobalt',
    label: 'Electric Blue',
    darkPrimary: '#60A5FA',
    darkPrimarySoft: '#93C5FD',
    darkAccent: '#22D3EE',
    lightPrimary: '#2563EB',
    lightPrimarySoft: '#3B82F6',
    lightAccent: '#0891B2',
    glowDark: 'rgba(96, 165, 250, 0.26)',
    glowLight: 'rgba(37, 99, 235, 0.16)',
  },
  {
    key: 'emerald',
    label: 'Emerald Pulse',
    darkPrimary: '#34D399',
    darkPrimarySoft: '#6EE7B7',
    darkAccent: '#22D3EE',
    lightPrimary: '#059669',
    lightPrimarySoft: '#10B981',
    lightAccent: '#0891B2',
    glowDark: 'rgba(52, 211, 153, 0.24)',
    glowLight: 'rgba(5, 150, 105, 0.15)',
  },
  {
    key: 'rose',
    label: 'Magenta Glow',
    darkPrimary: '#F472B6',
    darkPrimarySoft: '#F9A8D4',
    darkAccent: '#A78BFA',
    lightPrimary: '#DB2777',
    lightPrimarySoft: '#EC4899',
    lightAccent: '#7C3AED',
    glowDark: 'rgba(244, 114, 182, 0.26)',
    glowLight: 'rgba(219, 39, 119, 0.15)',
  },
  {
    key: 'teal',
    label: 'Arctic Teal',
    darkPrimary: '#2DD4BF',
    darkPrimarySoft: '#5EEAD4',
    darkAccent: '#60A5FA',
    lightPrimary: '#0D9488',
    lightPrimarySoft: '#14B8A6',
    lightAccent: '#2563EB',
    glowDark: 'rgba(45, 212, 191, 0.24)',
    glowLight: 'rgba(13, 148, 136, 0.15)',
  },
  {
    key: 'amber',
    label: 'Solar Amber',
    darkPrimary: '#FBBF24',
    darkPrimarySoft: '#FCD34D',
    darkAccent: '#FB923C',
    lightPrimary: '#D97706',
    lightPrimarySoft: '#F59E0B',
    lightAccent: '#EA580C',
    glowDark: 'rgba(251, 191, 36, 0.22)',
    glowLight: 'rgba(217, 119, 6, 0.15)',
  },
  {
    key: 'crimson',
    label: 'Coral Red',
    darkPrimary: '#F87171',
    darkPrimarySoft: '#FCA5A5',
    darkAccent: '#FB923C',
    lightPrimary: '#DC2626',
    lightPrimarySoft: '#EF4444',
    lightAccent: '#EA580C',
    glowDark: 'rgba(248, 113, 113, 0.24)',
    glowLight: 'rgba(220, 38, 38, 0.15)',
  },
  {
    key: 'lime',
    label: 'Volt Lime',
    darkPrimary: '#A3E635',
    darkPrimarySoft: '#BEF264',
    darkAccent: '#2DD4BF',
    lightPrimary: '#65A30D',
    lightPrimarySoft: '#84CC16',
    lightAccent: '#0D9488',
    glowDark: 'rgba(163, 230, 53, 0.22)',
    glowLight: 'rgba(101, 163, 13, 0.15)',
  },
];

export const SUBJECT_COLOR_SWATCHES = [
  '#7C5CFF',
  '#22D3EE',
  '#34D399',
  '#FBBF24',
  '#F87171',
  '#F472B6',
  '#60A5FA',
  '#FB923C',
  '#A3E635',
  '#2DD4BF',
] as const;

export const SUBJECT_ICON_KEYS = [
  'book-open',
  'calculator',
  'flask-conical',
  'atom',
  'code',
  'globe',
  'landmark',
  'pen-tool',
  'music',
  'brain',
  'microscope',
  'scale',
] as const;

export function getAccentPreset(key: AccentKey | string): AccentPreset {
  return ACCENT_PRESETS.find((p) => p.key === key) || ACCENT_PRESETS[0];
}

export function resolveIsDark(mode: ThemeMode): boolean {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return true;
}

export function getActiveTokens(mode: ThemeMode, accent: AccentKey): ThemeTokenSet {
  const isDark = resolveIsDark(mode);
  const base = isDark ? DARK_THEME_TOKENS : LIGHT_THEME_TOKENS;
  const preset = getAccentPreset(accent);
  return {
    ...base,
    primary: isDark ? preset.darkPrimary : preset.lightPrimary,
    primarySoft: isDark ? preset.darkPrimarySoft : preset.lightPrimarySoft,
    accent: isDark ? preset.darkAccent : preset.lightAccent,
    gradientStart: isDark ? preset.darkPrimary : preset.lightPrimary,
    gradientEnd: isDark ? preset.darkAccent : preset.lightAccent,
    glow: isDark ? preset.glowDark : preset.glowLight,
  };
}

export function applyTheme(mode: ThemeMode, accent: AccentKey, reduceMotion = false): void {
  const isDark = resolveIsDark(mode);
  const tokens = getActiveTokens(mode, accent);
  const root = document.documentElement;
  root.classList.toggle('dark', isDark);
  root.classList.toggle('reduce-motion', reduceMotion);

  root.style.setProperty('--vx-bg', tokens.background);
  root.style.setProperty('--vx-surface', tokens.surface);
  root.style.setProperty('--vx-surface-elevated', tokens.surfaceElevated);
  root.style.setProperty('--vx-surface-highlight', tokens.surfaceHighlight);
  root.style.setProperty('--vx-border', tokens.border);
  root.style.setProperty('--vx-text-primary', tokens.textPrimary);
  root.style.setProperty('--vx-text-secondary', tokens.textSecondary);
  root.style.setProperty('--vx-text-disabled', tokens.textDisabled);
  root.style.setProperty('--vx-primary', tokens.primary);
  root.style.setProperty('--vx-primary-soft', tokens.primarySoft);
  root.style.setProperty('--vx-accent', tokens.accent);
  root.style.setProperty('--vx-success', tokens.success);
  root.style.setProperty('--vx-warning', tokens.warning);
  root.style.setProperty('--vx-danger', tokens.danger);
  root.style.setProperty('--vx-info', tokens.info);
  root.style.setProperty('--vx-grad-start', tokens.gradientStart);
  root.style.setProperty('--vx-grad-end', tokens.gradientEnd);
  root.style.setProperty(
    '--vx-brand-gradient',
    `linear-gradient(135deg, ${tokens.gradientStart} 0%, ${tokens.gradientEnd} 100%)`
  );
  root.style.setProperty('--vx-glow', tokens.glow);
  root.style.setProperty('--vx-primary-alpha-12', isDark ? 'rgba(124, 92, 255, 0.14)' : 'rgba(91, 61, 245, 0.10)');
}

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const RADIUS = {
  card: 20,
  button: 14,
  chip: 999,
  sheet: 28,
} as const;

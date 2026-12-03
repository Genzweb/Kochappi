export type ThemeId = 'default' | 'netflix' | 'prime' | 'hulu' | 'hbo';

export interface AppTheme {
  id: ThemeId;
  name: string;
  tagline: string;
  bg: string;
  surface: string;
  elevated: string;
  accent: string;
  accentHover: string;
  accentFg: string;
  accentGlow: string;
  accentGradient: string;
  swatchStart: string;
  swatchEnd: string;
}

export const APP_THEMES: Record<ThemeId, AppTheme> = {
  default: {
    id: 'default',
    name: 'Midnight (Default)',
    tagline: 'Deep navy & cyan-mint aurora',
    bg: '#050C1B',
    surface: '#0A162B',
    elevated: '#102240',
    accent: '#00DFC2',
    accentHover: '#1CF0D5',
    accentFg: '#04101D',
    accentGlow: 'rgba(0, 223, 194, 0.35)',
    accentGradient: 'linear-gradient(90deg, #00B8FF 0%, #00DFC2 55%, #00F59B 100%)',
    swatchStart: '#00B8FF',
    swatchEnd: '#00F59B',
  },
  netflix: {
    id: 'netflix',
    name: 'Netflix',
    tagline: 'Pitch black & cinema crimson',
    bg: '#0A0A0A',
    surface: '#141414',
    elevated: '#1F1F1F',
    accent: '#E50914',
    accentHover: '#F6121D',
    accentFg: '#FFFFFF',
    accentGlow: 'rgba(229, 9, 20, 0.38)',
    accentGradient: 'linear-gradient(90deg, #E50914 0%, #FF2A36 100%)',
    swatchStart: '#E50914',
    swatchEnd: '#B20710',
  },
  prime: {
    id: 'prime',
    name: 'Prime Video',
    tagline: 'Midnight slate & Prime blue',
    bg: '#0B1117',
    surface: '#131D27',
    elevated: '#1C2A38',
    accent: '#00A8E1',
    accentHover: '#1CC1FA',
    accentFg: '#05141E',
    accentGlow: 'rgba(0, 168, 225, 0.35)',
    accentGradient: 'linear-gradient(90deg, #00A8E1 0%, #24C4FF 100%)',
    swatchStart: '#00A8E1',
    swatchEnd: '#0073A8',
  },
  hulu: {
    id: 'hulu',
    name: 'Hulu',
    tagline: 'Obsidian dark & electric mint',
    bg: '#090D10',
    surface: '#11181D',
    elevated: '#1A242C',
    accent: '#1CE783',
    accentHover: '#3BF297',
    accentFg: '#04150B',
    accentGlow: 'rgba(28, 231, 131, 0.35)',
    accentGradient: 'linear-gradient(90deg, #1CE783 0%, #00D26A 100%)',
    swatchStart: '#1CE783',
    swatchEnd: '#0A8A4B',
  },
  hbo: {
    id: 'hbo',
    name: 'HBO Max',
    tagline: 'Royal indigo & cinema violet',
    bg: '#080514',
    surface: '#120D26',
    elevated: '#1D153B',
    accent: '#8B5CF6',
    accentHover: '#A17BFF',
    accentFg: '#FFFFFF',
    accentGlow: 'rgba(139, 92, 246, 0.38)',
    accentGradient: 'linear-gradient(90deg, #5B2EFF 0%, #9E6BFF 100%)',
    swatchStart: '#5B2EFF',
    swatchEnd: '#A855F7',
  },
};

export const THEME_LIST: AppTheme[] = [
  APP_THEMES.default,
  APP_THEMES.netflix,
  APP_THEMES.prime,
  APP_THEMES.hulu,
  APP_THEMES.hbo,
];

const THEME_STORAGE_KEY = 'kochappi_theme';

export function loadSavedThemeId(): ThemeId {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY) as ThemeId | null;
    if (saved && saved in APP_THEMES) return saved;
  } catch {
    // ignore
  }
  return 'default';
}

export function applyThemeToDocument(themeId: ThemeId): AppTheme {
  const theme = APP_THEMES[themeId] ?? APP_THEMES.default;
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.style.setProperty('--theme-bg', theme.bg);
    root.style.setProperty('--theme-surface', theme.surface);
    root.style.setProperty('--theme-elevated', theme.elevated);
    root.style.setProperty('--theme-accent', theme.accent);
    root.style.setProperty('--theme-accent-hover', theme.accentHover);
    root.style.setProperty('--theme-accent-fg', theme.accentFg);
    root.style.setProperty('--theme-accent-glow', theme.accentGlow);
    root.style.setProperty('--theme-gradient', theme.accentGradient);
    document.body.style.backgroundColor = theme.bg;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', theme.bg);
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme.id);
  } catch {
    // ignore
  }
  return theme;
}

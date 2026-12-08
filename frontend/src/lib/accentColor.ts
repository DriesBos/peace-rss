import { navCopy } from '@/content/nav';

export const ACCENT_COLOR_STORAGE_KEY = 'peace-rss-accent';

/**
 * Accent ("support") colour: the pulses and highlights. Apple's macOS system
 * accent colours, Green by default. Values live in styles/app.css under
 * data-accent.
 * The Night theme ignores the choice and stays red.
 */
export const ACCENT_COLOR_VALUES = [
  'blue',
  'purple',
  'pink',
  'orange',
  'yellow',
  'green',
] as const;

export type AccentColor = (typeof ACCENT_COLOR_VALUES)[number];

export const DEFAULT_ACCENT_COLOR: AccentColor = 'green';

/** Copy lives in src/content/nav.ts. */
export const ACCENT_COLOR_LABELS: Record<AccentColor, string> = navCopy.settings.options.accent;

function isAccentColor(value: string | null | undefined): value is AccentColor {
  return (
    typeof value === 'string' &&
    (ACCENT_COLOR_VALUES as readonly string[]).includes(value)
  );
}

export function getStoredAccentColor(): AccentColor {
  if (typeof window === 'undefined') return DEFAULT_ACCENT_COLOR;
  const stored = window.localStorage.getItem(ACCENT_COLOR_STORAGE_KEY);
  return isAccentColor(stored) ? stored : DEFAULT_ACCENT_COLOR;
}

/** data-accent on <html>, see styles/app.css. */
export function applyAccentColor(accent: AccentColor) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.accent = accent;
}

export function setAccentColor(accent: AccentColor) {
  applyAccentColor(accent);
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(ACCENT_COLOR_STORAGE_KEY, accent);
  }
}

export function getAppliedAccentColor(): AccentColor {
  if (typeof document === 'undefined') return DEFAULT_ACCENT_COLOR;
  const applied = document.documentElement.dataset.accent;
  return isAccentColor(applied) ? applied : DEFAULT_ACCENT_COLOR;
}

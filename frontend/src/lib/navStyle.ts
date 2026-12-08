import { navCopy } from '@/content/nav';

export const NAV_STYLE_STORAGE_KEY = 'peace-rss-nav-style';

export const NAV_STYLE_VALUES = ['glass', 'dark'] as const;

export type NavStyle = (typeof NAV_STYLE_VALUES)[number];

export const DEFAULT_NAV_STYLE: NavStyle = 'glass';

/** Copy lives in src/content/nav.ts. */
export const NAV_STYLE_LABELS: Record<NavStyle, string> = navCopy.settings.options.navStyle;

function isNavStyle(value: string | null | undefined): value is NavStyle {
  return (
    typeof value === 'string' &&
    (NAV_STYLE_VALUES as readonly string[]).includes(value)
  );
}

export function getStoredNavStyle(): NavStyle {
  if (typeof window === 'undefined') return DEFAULT_NAV_STYLE;
  const stored = window.localStorage.getItem(NAV_STYLE_STORAGE_KEY);
  return isNavStyle(stored) ? stored : DEFAULT_NAV_STYLE;
}

/** Menu and dock colours: data-nav-style on <html>, see styles/app.css. */
export function applyNavStyle(style: NavStyle) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.navStyle = style;
}

export function setNavStyle(style: NavStyle) {
  applyNavStyle(style);
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(NAV_STYLE_STORAGE_KEY, style);
  }
}

export function getAppliedNavStyle(): NavStyle {
  if (typeof document === 'undefined') return DEFAULT_NAV_STYLE;
  const applied = document.documentElement.dataset.navStyle;
  return isNavStyle(applied) ? applied : DEFAULT_NAV_STYLE;
}

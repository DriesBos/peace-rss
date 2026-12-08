import { navCopy } from '@/content/nav';

export const LIST_LAYOUT_STORAGE_KEY = 'peace-rss-list-layout';

export const LIST_LAYOUT_VALUES = ['chronological', 'stacked'] as const;

export type ListLayout = (typeof LIST_LAYOUT_VALUES)[number];

/**
 * Chronological: every post, newest first. New readers see all posts of the
 * sources they add; Stacked (one card per source, newest post on top) is
 * offered later by a one-time tip, see `shouldNudgeStacked`.
 */
export const DEFAULT_LIST_LAYOUT: ListLayout = 'chronological';

/** Copy lives in src/content/nav.ts. */
export const LIST_LAYOUT_LABELS: Record<ListLayout, string> = navCopy.settings.options.listLayout;

/** Set once the "Try Stacked" tip has shown, so it never shows again. */
export const STACKED_NUDGE_STORAGE_KEY = 'peace-rss-stacked-nudge-shown';

/** The tip needs this many sources, so a first feed doesn't trigger it. */
export const STACKED_NUDGE_MIN_SOURCES = 5;

/** ...and one source with at least this many unread posts. */
export const STACKED_NUDGE_MIN_UNREAD = 10;

export function shouldNudgeStacked(
  layout: ListLayout,
  feeds: readonly { unread_count?: number }[],
): boolean {
  if (layout !== 'chronological') return false;
  if (feeds.length < STACKED_NUDGE_MIN_SOURCES) return false;
  if (!feeds.some((feed) => (feed.unread_count ?? 0) >= STACKED_NUDGE_MIN_UNREAD)) {
    return false;
  }
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(STACKED_NUDGE_STORAGE_KEY) === null;
}

export function markStackedNudgeShown() {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STACKED_NUDGE_STORAGE_KEY, '1');
}

export function isListLayout(
  value: string | null | undefined,
): value is ListLayout {
  return (
    typeof value === 'string' &&
    (LIST_LAYOUT_VALUES as readonly string[]).includes(value)
  );
}

export function getStoredListLayout(): ListLayout {
  if (typeof window === 'undefined') return DEFAULT_LIST_LAYOUT;
  const stored = window.localStorage.getItem(LIST_LAYOUT_STORAGE_KEY);
  return isListLayout(stored) ? stored : DEFAULT_LIST_LAYOUT;
}

export function persistListLayout(layout: ListLayout) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(LIST_LAYOUT_STORAGE_KEY, layout);
}

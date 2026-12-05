export const LIST_LAYOUT_STORAGE_KEY = 'peace-rss-list-layout';

export const LIST_LAYOUT_VALUES = ['stacked', 'chronological'] as const;

export type ListLayout = (typeof LIST_LAYOUT_VALUES)[number];

/** Stacked: one card per source, its newest post on top. */
export const DEFAULT_LIST_LAYOUT: ListLayout = 'stacked';

export const LIST_LAYOUT_LABELS: Record<ListLayout, string> = {
  stacked: 'Stacked',
  chronological: 'Chronological',
};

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

/**
 * Organize's sort, per device: A–Z or Newest; tapping the active pill again
 * flips it (Z–A, Oldest). The tag clouds in Add feed and Edit feed follow
 * the same setting, so every tag list matches.
 */
export type SortOrder = 'az' | 'za' | 'newest' | 'oldest';

export const SORT_KEY = 'organize-sort';

const SORT_ORDERS: readonly SortOrder[] = ['az', 'za', 'newest', 'oldest'];

export const readSort = (): SortOrder => {
  if (typeof window === 'undefined') return 'az';
  const stored = window.localStorage.getItem(SORT_KEY);
  return SORT_ORDERS.includes(stored as SortOrder) ? (stored as SortOrder) : 'az';
};

/** The same pill tapped again: A–Z ↔ Z–A, Newest ↔ Oldest. */
const FLIPPED: Record<SortOrder, SortOrder> = {
  az: 'za',
  za: 'az',
  newest: 'oldest',
  oldest: 'newest',
};

export const flipSort = (order: SortOrder): SortOrder => FLIPPED[order];

/** By title (A–Z / Z–A) or by age (highest id = created last). */
export const sortBy = <T extends { id: number; title: string }>(list: T[], order: SortOrder) =>
  [...list].sort((a, b) => {
    switch (order) {
      case 'newest':
        return b.id - a.id;
      case 'oldest':
        return a.id - b.id;
      case 'za':
        return b.title.localeCompare(a.title, undefined, { sensitivity: 'base', numeric: true });
      default:
        return a.title.localeCompare(b.title, undefined, { sensitivity: 'base', numeric: true });
    }
  });

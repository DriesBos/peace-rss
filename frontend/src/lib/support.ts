/**
 * Optional one-time support (tips) through Stripe. Shared by the server
 * route and the forms. Stripe only allows "donations" for charities, so the
 * copy says support or tip, never donate.
 */
export const SUPPORT_CURRENCY = 'eur';
export const SUPPORT_PRESETS = [3, 5, 10, 25] as const;
export const SUPPORT_DEFAULT = 5;
export const SUPPORT_MIN = 1;
export const SUPPORT_MAX = 500;

/** Euros (as typed, "7,50" or "7.5") to whole cents, or null when out of range. */
export function supportCents(euros: number | string): number | null {
  const value =
    typeof euros === 'number' ? euros : Number(euros.trim().replace(',', '.'));
  if (!Number.isFinite(value)) return null;
  const cents = Math.round(value * 100);
  if (cents < SUPPORT_MIN * 100 || cents > SUPPORT_MAX * 100) return null;
  return cents;
}

export function formatEuros(cents: number): string {
  return cents % 100 === 0
    ? `€${cents / 100}`
    : `€${(cents / 100).toFixed(2).replace('.', ',')}`;
}

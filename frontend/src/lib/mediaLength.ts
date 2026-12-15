/**
 * Short length for the list's media mark (Dries, Dec 15 2026):
 * under an hour "52 min", from an hour "1h05" (minutes padded, no spaces).
 */
export function formatMediaLength(minutes: number | undefined): string | undefined {
  if (!minutes || minutes <= 0) return undefined;
  const total = Math.max(1, Math.round(minutes));
  if (total < 60) return `${total} min`;
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return `${hours}h${String(rest).padStart(2, '0')}`;
}

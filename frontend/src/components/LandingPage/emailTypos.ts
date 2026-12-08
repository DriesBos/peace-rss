/** A plausible address: something@domain.tld, no spaces. */
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/;

// Common misspellings of the big providers' names.
const PROVIDERS: Record<string, string[]> = {
  gmail: ['gmial', 'gmai', 'gmal', 'gnail', 'gamil', 'gmaill', 'gmali', 'gmil', 'gmall', 'gmaul', 'gimail'],
  hotmail: ['hotmial', 'hotmai', 'hotmal', 'hotmil', 'hotmali', 'hotnail', 'hotmaill', 'hotamil'],
  outlook: ['outlok', 'outloo', 'outlool', 'outllok', 'otlook', 'outlookk', 'oulook'],
  yahoo: ['yaho', 'yahooo', 'yhoo', 'yahho', 'yaoo'],
  icloud: ['iclod', 'icoud', 'iclould', 'icluod', 'iclud', 'icloude', 'icould'],
};
const TYPO_TO_PROVIDER = new Map(
  Object.entries(PROVIDERS).flatMap(([name, typos]) => typos.map((typo) => [typo, name] as const)),
);
// Endings that are almost always a slip on the way to ".com".
const COM_TYPOS = new Set(['con', 'cmo', 'ocm', 'vom', 'xom', 'comm', 'cpm']);
// Real country endings (.co, .cm, .om), but the providers above use .com.
const PROVIDER_COM_TYPOS = new Set([...COM_TYPOS, 'co', 'cm', 'om']);

/**
 * The address with a likely typo in its domain fixed ("name@gmial.com" →
 * "name@gmail.com"), or null when it looks right.
 */
export function suggestEmail(value: string): string | null {
  const email = value.trim();
  const at = email.lastIndexOf('@');
  if (at < 1) return null;
  const parts = email.slice(at + 1).toLowerCase().split('.');
  if (parts.length < 2 || parts.some((part) => !part)) return null;

  const fixed = [...parts];
  const name = parts[0] ?? '';
  const provider = TYPO_TO_PROVIDER.get(name) ?? (name in PROVIDERS ? name : null);
  if (provider) fixed[0] = provider;
  const tld = parts[parts.length - 1] ?? '';
  if (parts.length === 2 && provider && PROVIDER_COM_TYPOS.has(tld)) fixed[1] = 'com';
  else if (COM_TYPOS.has(tld)) fixed[fixed.length - 1] = 'com';

  const domain = fixed.join('.');
  return domain === parts.join('.') ? null : `${email.slice(0, at)}@${domain}`;
}

/**
 * Optional one-time donations through Stripe. Shared by the server route and
 * the forms, so nothing here may import server-only modules.
 *
 * Three currencies (Dries, Dec 23 2026, same as Kyō no Kyōto): yen in Japan,
 * euro in Europe, dollars anywhere else, picked from the browser's time zone
 * (the VPS has no geolocation header), with a ¥ € $ switch for travellers.
 * Fixed round amounts per currency, no exchange rates. Amounts are whole
 * units here; Stripe gets minor units (yen has none).
 */
export type SupportCurrency = 'jpy' | 'eur' | 'usd';

type CurrencyRules = {
  symbol: string;
  presets: readonly [number, number, number];
  default: number;
  min: number;
  max: number;
  /** Stripe's minor units per unit: 1 for zero-decimal yen, 100 for cents. */
  minor: number;
};

export const SUPPORT_CURRENCIES: Record<SupportCurrency, CurrencyRules> = {
  // ≈ $6.50 / $10 / $19 at ¥155–160 per dollar (Dec 2026), as on Kyō no Kyōto
  jpy: { symbol: '¥', presets: [1000, 1500, 3000], default: 1500, min: 100, max: 100000, minor: 1 },
  eur: { symbol: '€', presets: [5, 10, 20], default: 10, min: 1, max: 1000, minor: 100 },
  usd: { symbol: '$', presets: [5, 10, 20], default: 10, min: 1, max: 1000, minor: 100 },
};

export const SUPPORT_CURRENCY_ORDER: readonly SupportCurrency[] = ['jpy', 'eur', 'usd'];

export const isSupportCurrency = (value: unknown): value is SupportCurrency =>
  value === 'jpy' || value === 'eur' || value === 'usd';

/**
 * The visitor's currency from the browser: time zone first (Asia/Tokyo →
 * yen, Europe/* → euro), then the language's region (ja → yen), else dollars.
 * Browser only; the server never guesses.
 */
export function detectSupportCurrency(): SupportCurrency {
  let zone = '';
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
  } catch {
    // very old browsers: fall through to the language
  }
  if (zone === 'Asia/Tokyo') return 'jpy';
  // Europe/* covers the EU, UK, Switzerland, Norway etc.; Atlantic/* adds the
  // Canaries, Madeira, Azores, Faroes and Reykjavik.
  if (zone.startsWith('Europe/') || /^Atlantic\/(Canary|Madeira|Azores|Faroe|Reykjavik)$/.test(zone)) {
    return 'eur';
  }
  if (zone) return 'usd';
  const language = typeof navigator === 'undefined' ? '' : navigator.language ?? '';
  return /^ja\b/i.test(language) ? 'jpy' : 'usd';
}

/** An amount as typed ("2,000", "¥1500", "7,50", 10) in whole units, or null when out of range. */
export function supportAmount(input: unknown, currency: SupportCurrency): number | null {
  const rules = SUPPORT_CURRENCIES[currency];
  let raw = NaN;
  if (typeof input === 'number') raw = input;
  else if (typeof input === 'string') {
    let text = input.replace(/[¥￥€$\s]/g, '');
    if (rules.minor === 1) {
      // Yen has no decimals, so commas and dots are thousands separators.
      text = text.replace(/[.,]/g, '');
    } else if (/,\d{1,2}$/.test(text)) {
      // "7,50" is a decimal comma; any other comma groups thousands.
      text = text.replace(/\./g, '').replace(',', '.');
    } else {
      text = text.replace(/,/g, '');
    }
    raw = text ? Number(text) : NaN;
  }
  if (!Number.isFinite(raw)) return null;
  const amount = Math.round(raw * rules.minor) / rules.minor;
  return amount >= rules.min && amount <= rules.max ? amount : null;
}

/** Whole units → Stripe's integer amount (¥1,000 → 1000, €10 → 1000). */
export const toStripeAmount = (amount: number, currency: SupportCurrency) =>
  Math.round(amount * SUPPORT_CURRENCIES[currency].minor);

/** "¥1,500", "€10", "€7.50", "$20". */
export function formatSupport(amount: number, currency: SupportCurrency): string {
  const { symbol, minor } = SUPPORT_CURRENCIES[currency];
  const whole = Number.isInteger(amount);
  return `${symbol}${amount.toLocaleString('en-US', {
    minimumFractionDigits: minor > 1 && !whole ? 2 : 0,
    maximumFractionDigits: minor > 1 ? 2 : 0,
  })}`;
}

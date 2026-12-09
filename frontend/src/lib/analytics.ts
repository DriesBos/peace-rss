// Google Analytics 4 (property "Komorebi Reader", account "Dries Bos").
// The Measurement ID is public: it ships in the page anyway.
export const GA_MEASUREMENT_ID = 'G-97DQ2QRBFG';

// Only the live site reports. Local `next start` builds (e2e, visual
// checks) and any other host stay silent.
export const GA_HOST = 'komorebi-reader.com';

type Gtag = (...args: unknown[]) => void;

function gtag(): Gtag | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { gtag?: Gtag }).gtag;
}

// GA starts with every consent type denied (see Analytics.tsx): no cookies,
// only cookieless pings. Call this from the future cookie banner once the
// person accepts analytics, and `denyAnalytics()` when they decline/revoke.
export function grantAnalytics() {
  gtag()?.('consent', 'update', { analytics_storage: 'granted' });
}

export function denyAnalytics() {
  gtag()?.('consent', 'update', { analytics_storage: 'denied' });
}

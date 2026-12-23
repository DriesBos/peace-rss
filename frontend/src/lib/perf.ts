/**
 * Speed measuring. Web Vitals (LCP, CLS, INP, FCP, TTFB) and our own
 * "time to list" go to Google Analytics as events on the live site, and to
 * the console under `pnpm dev`. Nothing is sent when gtag isn't loaded.
 */
type Gtag = (...args: unknown[]) => void;

function send(name: string, params: Record<string, unknown>) {
  if (typeof window === 'undefined') return;
  if (process.env.NODE_ENV !== 'production') {
    console.debug('[perf]', name, params);
  }
  const gtag = (window as unknown as { gtag?: Gtag }).gtag;
  gtag?.('event', name, { ...params, non_interaction: true });
}

/** Home Screen app or browser tab: the two open very differently. */
function displayMode(): 'standalone' | 'browser' {
  if (typeof window === 'undefined') return 'browser';
  const iosStandalone =
    (navigator as unknown as { standalone?: boolean }).standalone === true;
  return iosStandalone || window.matchMedia('(display-mode: standalone)').matches
    ? 'standalone'
    : 'browser';
}

export type WebVital = {
  id: string;
  name: string;
  value: number;
  delta: number;
  rating?: string;
};

/** One Web Vital, in the shape GA4 expects (CLS scaled to a whole number). */
export function reportWebVital(metric: WebVital) {
  const scale = metric.name === 'CLS' ? 1000 : 1;
  send(metric.name, {
    value: Math.round(metric.delta * scale),
    metric_id: metric.id,
    metric_value: Math.round(metric.value * scale),
    metric_rating: metric.rating,
    display_mode: displayMode(),
  });
}

let listMarked = false;

/**
 * The posts are on screen. Called once per page load; the value is the
 * milliseconds since the page started loading. `source` says whether the
 * list came from this device's copy or had to wait for the server.
 */
export function markListVisible(source: 'device' | 'network') {
  if (listMarked || typeof performance === 'undefined') return;
  listMarked = true;
  performance.mark('komorebi:list-visible');
  send('time_to_list', {
    value: Math.round(performance.now()),
    source,
    display_mode: displayMode(),
  });
}

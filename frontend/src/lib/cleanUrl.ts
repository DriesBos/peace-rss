/**
 * Drops tracking parameters (utm_*, fbclid, gclid, …) from a pasted link, so
 * a URL copied from Instagram or a newsletter is subscribed in its clean form.
 * Adds https:// to a bare domain. Leaves other non-URL input untouched.
 */
const TRACKING_PARAM_RE =
  /^(utm_[a-z_]+|fbclid|gclid|dclid|gbraid|wbraid|msclkid|yclid|twclid|igshid|igsh|mc_cid|mc_eid|_hsenc|_hsmi|mkt_tok|vero_id|ref_src|si)$/i;

export function stripTrackingParams(input: string): string {
  let trimmed = input.trim();
  // "example.com/blog" (no scheme, as the field's placeholder suggests):
  // treat it as https. Bare words stay as they are (YouTube handles).
  if (/^[^\s/:@]+\.[^\s/:]{2,}(\/\S*)?$/.test(trimmed)) {
    trimmed = `https://${trimmed}`;
  }
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return trimmed;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return trimmed;

  const keys = Array.from(url.searchParams.keys());
  const drop = keys.filter((key) => TRACKING_PARAM_RE.test(key));
  if (drop.length === 0) return trimmed;
  for (const key of drop) url.searchParams.delete(key);
  return url.toString();
}

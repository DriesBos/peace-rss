/**
 * Full-text extraction rules for sites where Miniflux's automatic
 * extraction (readability) picks the wrong part of the page.
 *
 * Each value is a CSS selector that Miniflux saves as the feed's
 * `scraper_rules`; when the article is fetched, every match is kept, in page
 * order, and everything else (header, share buttons, ads) is dropped.
 * Miniflux only applies a feed's rules when the article stays on the same
 * site, so a rule can't affect other sites.
 *
 * Add a site only after checking the selector against a real article.
 */
const SITE_SCRAPER_RULES: Record<string, string> = {
  // Body is split over several containers with ads between them, so
  // readability keeps the header ("Save this story" buttons) instead.
  'newyorker.com': '.body__inner-container',
};

/** The rule for a page or feed URL (subdomains included), or null. */
export function scraperRulesForUrl(rawUrl: string | undefined | null): string | null {
  if (!rawUrl) return null;
  let host: string;
  try {
    host = new URL(rawUrl).hostname.toLowerCase();
  } catch {
    return null;
  }
  for (const [domain, rules] of Object.entries(SITE_SCRAPER_RULES)) {
    if (host === domain || host.endsWith(`.${domain}`)) return rules;
  }
  return null;
}

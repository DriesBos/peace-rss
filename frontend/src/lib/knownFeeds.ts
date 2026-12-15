/**
 * Official feeds of big publishers whose pages block automated requests
 * (bot walls answer 403), so discovery can't read them, while the feeds
 * themselves, often on a separate host, stay open to feed readers.
 *
 * Every feed is still checked before it is shown (`verifyDiscoveredFeeds`),
 * so a feed that moves just drops out of the list. Check them all with
 * `scripts/check-known-feeds.sh` (run on the VPS, with the app's user agent).
 * Add a site only when its pages are blocked and its feeds load.
 */

export type KnownFeed = {
  title: string;
  url: string;
  /** Page paths this feed is for: nytimes.com/section/technology -> Technology. */
  paths?: string[];
};

const nyt = (name: string, title: string, paths: string[] = []): KnownFeed => ({
  title: `NYT > ${title}`,
  url: `https://rss.nytimes.com/services/xml/rss/nyt/${name}.xml`,
  paths,
});

const wsj = (name: string, title: string, paths: string[] = []): KnownFeed => ({
  title: `WSJ: ${title}`,
  url: `https://feeds.content.dowjones.io/public/rss/${name}`,
  paths,
});

const wapo = (path: string, title: string, paths: string[] = []): KnownFeed => ({
  title: `Washington Post: ${title}`,
  url: `https://feeds.washingtonpost.com/rss/${path}`,
  paths,
});

const bloomberg = (section: string, title: string, paths = [`/${section}`]): KnownFeed => ({
  title: `Bloomberg ${title}`,
  url: `https://feeds.bloomberg.com/${section}/news.rss`,
  paths,
});

const economist = (section: string, title: string): KnownFeed => ({
  title: `The Economist: ${title}`,
  url: `https://www.economist.com/${section}/rss.xml`,
  paths: [`/${section}`],
});

/** Keyed by host without www. */
const KNOWN_FEEDS: Record<string, KnownFeed[]> = {
  'nytimes.com': [
    nyt('HomePage', 'Home Page'),
    nyt('World', 'World News', ['/section/world', '/international']),
    nyt('US', 'U.S. News', ['/section/us']),
    nyt('Politics', 'Politics', ['/section/politics']),
    nyt('Business', 'Business', ['/section/business']),
    nyt('Technology', 'Technology', ['/section/technology']),
    nyt('Science', 'Science', ['/section/science']),
    nyt('Climate', 'Climate', ['/section/climate']),
    nyt('Health', 'Health', ['/section/health', '/section/well']),
    nyt('Arts', 'Arts', ['/section/arts']),
    nyt('Books', 'Books', ['/section/books']),
    nyt('Movies', 'Movies', ['/section/movies']),
    nyt('Style', 'Style', ['/section/style']),
    nyt('Travel', 'Travel', ['/section/travel']),
    nyt('Opinion', 'Opinion', ['/section/opinion']),
    nyt('Sports', 'Sports', ['/section/sports']),
  ],
  'wsj.com': [
    wsj('RSSWorldNews', 'World News', ['/world']),
    wsj('RSSUSnews', 'U.S. News', ['/us-news']),
    wsj('RSSMarketsMain', 'Markets', ['/finance', '/markets']),
    wsj('RSSWSJD', 'Technology', ['/tech']),
    wsj('RSSOpinion', 'Opinion', ['/opinion']),
    wsj('RSSLifestyle', 'Lifestyle', ['/lifestyle']),
  ],
  'washingtonpost.com': [
    wapo('world', 'World', ['/world']),
    wapo('national', 'National', ['/national', '/nation']),
    wapo('politics', 'Politics', ['/politics']),
    wapo('business', 'Business', ['/business']),
    wapo('business/technology', 'Technology', ['/technology']),
    wapo('opinions', 'Opinions', ['/opinions']),
  ],
  'bloomberg.com': [
    bloomberg('markets', 'Markets'),
    bloomberg('technology', 'Technology'),
    bloomberg('politics', 'Politics'),
    bloomberg('economics', 'Economics'),
    bloomberg('wealth', 'Wealth'),
    bloomberg('business', 'Business', []),
    bloomberg('industries', 'Industries'),
    bloomberg('bview', 'Opinion', ['/opinion']),
    bloomberg('businessweek', 'Businessweek'),
    bloomberg('crypto', 'Crypto'),
  ],
  'ft.com': [{ title: 'Financial Times', url: 'https://www.ft.com/rss/home' }],
  'economist.com': [
    { title: 'The Economist: Latest', url: 'https://www.economist.com/latest/rss.xml' },
    economist('the-world-this-week', 'The world this week'),
    economist('business', 'Business'),
    economist('finance-and-economics', 'Finance & economics'),
    economist('science-and-technology', 'Science & technology'),
    economist('culture', 'Culture'),
  ],
};

function hostKey(url: URL): string {
  return url.hostname.toLowerCase().replace(/^www\./, '');
}

/** The listed feeds for a typed address's site, or none. */
export function knownFeedsFor(url: URL): KnownFeed[] {
  return KNOWN_FEEDS[hostKey(url)] ?? [];
}

/** A listed feed is for the typed page: its path starts with one of the feed's paths. */
export function isKnownPathMatch(url: URL, feed: KnownFeed): boolean {
  const path = url.pathname.toLowerCase().replace(/\/+$/, '');
  return (feed.paths ?? []).some((p) => path === p || path.startsWith(`${p}/`));
}

/** Every listed feed URL with its site, for the check script. */
export function allKnownFeeds(): { host: string; feed: KnownFeed }[] {
  return Object.entries(KNOWN_FEEDS).flatMap(([host, feeds]) =>
    feeds.map((feed) => ({ host, feed })),
  );
}

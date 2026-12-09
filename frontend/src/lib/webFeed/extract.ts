import { apiCopy } from '@/content/api';

/**
 * Web feeds: turn a web page without RSS into feed items.
 *
 * List mode finds a group of links that repeat with the same structure
 * (a blog index, a list of works) and turns each link into an item. The
 * group is remembered as a "signature": the tag and class path from the
 * link up to a few ancestors. Watch mode reads the page's main text so a
 * change can become an item.
 *
 * Pure functions over parsed HTML: fetching and storage live elsewhere.
 */

import {
  classesOf,
  contains,
  findAll,
  findFirst,
  parseHtml,
  textOf,
  type HtmlNode,
} from './html';

export type ListRule = {
  mode: 'list';
  /** Tag/class path from the link up, e.g. "main > ul.works > li > a". */
  signature: string;
  /** How many levels above the link the item's box is (0 = the link). */
  itemUp: number;
};
export type WatchRule = { mode: 'watch' };
export type WebFeedRule = ListRule | WatchRule;

export type WebFeedItem = {
  link: string;
  title: string;
  summary: string;
  image: string | null;
  /** ISO date when the page shows one. */
  publishedAt: string | null;
};

export type ListCandidate = {
  rule: ListRule;
  label: string;
  count: number;
  preview: WebFeedItem[];
  score: number;
};

export type SitePage = { label: string; url: string };

export type Detection = {
  pageTitle: string;
  candidates: ListCandidate[];
  /** Other pages on the site that may hold a list (Works, Blog…). */
  pages: SitePage[];
  /** Enough text to watch for changes. */
  canWatch: boolean;
  /** The page is mostly empty: it is likely built by JavaScript. */
  looksScripted: boolean;
};

const SIGNATURE_DEPTH = 5;
const MAX_ITEM_UP = 5;
const MIN_ITEMS = 3;
const MAX_ITEMS = 100;

const STATE_CLASS = /^(?:is-|has-|js-)|active|current|selected|open|hover|focus|first|last|odd|even|visible|hidden|show|lazy|loaded|animate|aos|swiper-slide-/i;
const CHROME_WORD = /(?:^|[-_\s])(?:nav|navbar|navigation|menu|footer|header|breadcrumbs?|pagination|pager|social|share|sharing|cookie|skip|lang|language|login|account|cart|search)(?:$|[-_\s])/i;
const CHROME_TAG = new Set(['nav', 'header', 'footer', 'aside', 'form']);
const GENERIC_TEXT = /^(?:read more|more|continue reading|view|view more|see more|details|learn more|→|›|»|>|next|previous|prev|\d+)$/i;
const LIST_PAGE_WORD = /\b(?:blog|news|journal|works?|projects?|essays?|writings?|articles?|posts?|stories|archive|updates|notes|press|events|releases|collections?|portfolio|diary|log|feed|magazine|library|index)\b/i;

function stableClasses(node: HtmlNode): string[] {
  return classesOf(node)
    .filter((c) => !STATE_CLASS.test(c) && c.length < 40)
    .sort()
    .slice(0, 2);
}

function step(node: HtmlNode): string {
  const classes = stableClasses(node);
  return classes.length ? `${node.tag}.${classes.join('.')}` : node.tag;
}

export function signatureOf(anchor: HtmlNode): string {
  const steps: string[] = [];
  for (let n: HtmlNode | null = anchor; n && steps.length <= SIGNATURE_DEPTH; n = n.parent) {
    if (n.tag === '#root' || n.tag === 'html' || n.tag === 'body') break;
    steps.unshift(step(n));
  }
  return steps.join(' > ');
}

function up(node: HtmlNode, levels: number): HtmlNode {
  let n = node;
  for (let i = 0; i < levels && n.parent && n.parent.tag !== '#root'; i += 1) n = n.parent;
  return n;
}

function baseUrlOf(doc: HtmlNode, pageUrl: string): string {
  const href = findFirst(doc, (n) => n.tag === 'base' && Boolean(n.attrs.href))?.attrs.href;
  if (!href) return pageUrl;
  try {
    return new URL(href, pageUrl).toString();
  } catch {
    return pageUrl;
  }
}

function resolve(href: string | undefined, base: string): string | null {
  if (!href) return null;
  const trimmed = href.trim();
  if (!trimmed || /^(?:javascript|mailto|tel|data):/i.test(trimmed)) return null;
  try {
    const url = new URL(trimmed, base);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

function withoutHash(url: string): string {
  const i = url.indexOf('#');
  return i === -1 ? url : url.slice(0, i);
}

function hostKey(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function pageTitleOf(doc: HtmlNode): string {
  const og = findFirst(doc, (n) => n.tag === 'meta' && (n.attrs.property === 'og:site_name' || n.attrs.property === 'og:title'));
  const title = findFirst(doc, (n) => n.tag === 'title');
  const text = (title ? textOf(title) : '') || og?.attrs.content || '';
  return text.trim().slice(0, 120);
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

function isoDate(y: number, m: number, d: number): string | null {
  if (y < 1995 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const date = new Date(Date.UTC(y, m - 1, d, 12));
  if (Number.isNaN(date.getTime()) || date.getUTCDate() !== d) return null;
  if (date.getTime() > Date.now() + 2 * 86_400_000) return null;
  return date.toISOString();
}

/** A date written on the page: 2026-12-08, 2026.12.08, 8 Dec 2026, December 8, 2026. */
export function parseLooseDate(text: string): string | null {
  const iso = text.match(/(?<!\d)(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?!\d)/);
  if (iso) {
    const full = Date.parse(text.trim());
    if (/T\d{2}:/.test(text) && !Number.isNaN(full) && full <= Date.now() + 2 * 86_400_000) {
      return new Date(full).toISOString();
    }
    return isoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  }
  const dayFirst = text.match(/\b(\d{1,2})(?:st|nd|rd|th)?\.?\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})\b/);
  if (dayFirst) {
    const month = MONTHS[dayFirst[2]!.slice(0, 4).toLowerCase()] ?? MONTHS[dayFirst[2]!.slice(0, 3).toLowerCase()];
    if (month) return isoDate(Number(dayFirst[3]), month, Number(dayFirst[1]));
  }
  const monthFirst = text.match(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/);
  if (monthFirst) {
    const month = MONTHS[monthFirst[1]!.slice(0, 4).toLowerCase()] ?? MONTHS[monthFirst[1]!.slice(0, 3).toLowerCase()];
    if (month) return isoDate(Number(monthFirst[3]), month, Number(monthFirst[2]));
  }
  return null;
}

function imageOf(box: HtmlNode, base: string): string | null {
  const img = box.tag === 'img' ? box : findFirst(box, (n) => n.tag === 'img');
  if (img) {
    const srcset = img.attrs['data-srcset'] || img.attrs.srcset || '';
    const fromSet = srcset.split(',').map((s) => s.trim().split(/\s+/)[0]).filter(Boolean).pop();
    const src = img.attrs['data-src'] || img.attrs['data-lazy-src'] || img.attrs.src || fromSet;
    const url = resolve(src && !src.startsWith('data:') ? src : fromSet, base);
    if (url) return url;
  }
  const styled = [box, ...findAll(box, (n) => Boolean(n.attrs.style))].find((n) =>
    /background(?:-image)?\s*:[^;]*url\(/i.test(n.attrs.style ?? ''),
  );
  const bg = styled?.attrs.style?.match(/url\(\s*['"]?([^'")]+)['"]?\s*\)/i)?.[1];
  return resolve(bg, base);
}

function dateOf(box: HtmlNode): string | null {
  const time = findFirst(box, (n) => n.tag === 'time');
  if (time) {
    const fromAttr = time.attrs.datetime ? parseLooseDate(time.attrs.datetime) : null;
    if (fromAttr) return fromAttr;
    const fromText = parseLooseDate(textOf(time));
    if (fromText) return fromText;
  }
  return parseLooseDate(textOf(box).slice(0, 400));
}

function titleOf(anchor: HtmlNode, box: HtmlNode, link: string): string {
  const own = textOf(anchor);
  if (own.length >= 2 && !GENERIC_TEXT.test(own)) return own.slice(0, 200);
  const heading = findFirst(box, (n) => /^h[1-6]$/.test(n.tag));
  if (heading && textOf(heading)) return textOf(heading).slice(0, 200);
  const label = anchor.attrs['aria-label'] || anchor.attrs.title;
  if (label) return label.slice(0, 200);
  const alt = findFirst(box, (n) => n.tag === 'img' && Boolean(n.attrs.alt))?.attrs.alt;
  if (alt) return alt.slice(0, 200);
  const text = textOf(box);
  if (text) return text.slice(0, 120);
  try {
    const last = new URL(link).pathname.split('/').filter(Boolean).pop() ?? '';
    return decodeURIComponent(last).replace(/\.\w+$/, '').replace(/[-_]+/g, ' ').trim() || link;
  } catch {
    return link;
  }
}

function itemOf(anchor: HtmlNode, rule: ListRule, base: string): WebFeedItem | null {
  const link = resolve(anchor.attrs.href, base);
  if (!link) return null;
  const box = up(anchor, rule.itemUp);
  const title = titleOf(anchor, box, link);
  let summary = textOf(box);
  if (summary.startsWith(title)) summary = summary.slice(title.length).trim();
  return {
    link: withoutHash(link),
    title,
    summary: summary.slice(0, 300),
    image: imageOf(box, base),
    publishedAt: dateOf(box),
  };
}

function anchorsOf(doc: HtmlNode, base: string): HtmlNode[] {
  const pageNoHash = withoutHash(base);
  return findAll(doc, (n) => {
    if (n.tag !== 'a') return false;
    const url = resolve(n.attrs.href, base);
    return Boolean(url) && withoutHash(url!) !== pageNoHash;
  });
}

/** Distinct links in document order (an image link and a title link to the same post count once). */
function distinctByLink(anchors: HtmlNode[], base: string): HtmlNode[] {
  const seen = new Set<string>();
  const kept: HtmlNode[] = [];
  for (const a of anchors) {
    const url = resolve(a.attrs.href, base);
    if (!url) continue;
    const key = withoutHash(url);
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(a);
  }
  return kept;
}

/** Climb from the links while each item still has its own box. */
function itemUpFor(anchors: HtmlNode[]): number {
  let best = 0;
  for (let k = 1; k <= MAX_ITEM_UP; k += 1) {
    const boxes = new Set(anchors.map((a) => up(a, k)));
    if (boxes.size !== anchors.length) break;
    best = k;
  }
  return best;
}

function isChrome(node: HtmlNode): boolean {
  for (let n: HtmlNode | null = node; n && n.tag !== '#root'; n = n.parent) {
    if (CHROME_TAG.has(n.tag)) return true;
    if (n.attrs.role === 'navigation' || n.attrs.role === 'banner' || n.attrs.role === 'contentinfo') return true;
    if (CHROME_WORD.test(`${n.attrs.id ?? ''} ${n.attrs.class ?? ''}`)) return true;
  }
  return false;
}

function inMain(node: HtmlNode): boolean {
  for (let n: HtmlNode | null = node; n; n = n.parent) {
    if (n.tag === 'main' || n.tag === 'article' || n.attrs.role === 'main') return true;
  }
  return false;
}

function commonAncestor(nodes: HtmlNode[]): HtmlNode | null {
  const [first, ...rest] = nodes;
  if (!first) return null;
  for (let n: HtmlNode | null = first.parent; n; n = n.parent) {
    if (rest.every((other) => contains(n!, other))) return n;
  }
  return null;
}

/**
 * A name for a group: the heading just before it, else the page's own name
 * (class names like "gap-x-12" read as nonsense).
 */
function labelFor(anchors: HtmlNode[], fallback: string): string {
  const box = commonAncestor(anchors);
  if (!box) return fallback;
  for (let n: HtmlNode | null = box; n && n.tag !== '#root' && n.tag !== 'body'; n = n.parent) {
    const parent = n.parent;
    if (!parent) break;
    const index = parent.children.indexOf(n);
    for (let i = index - 1; i >= 0 && i >= index - 3; i -= 1) {
      const sibling = parent.children[i];
      if (!sibling || typeof sibling === 'string') continue;
      const heading = /^h[1-6]$/.test(sibling.tag) ? sibling : findFirst(sibling, (x) => /^h[1-6]$/.test(x.tag));
      const text = heading ? textOf(heading) : '';
      if (text && text.length <= 60) return text;
    }
    const own = findFirst(n, (x) => /^h[1-6]$/.test(x.tag));
    if (own && !anchors.some((a) => contains(own, a) || contains(a, own))) {
      const text = textOf(own);
      if (text && text.length <= 60) return text;
    }
  }
  return fallback;
}

function scoreGroup(anchors: HtmlNode[], items: WebFeedItem[], pageUrl: string): number {
  const n = items.length;
  const site = hostKey(pageUrl);
  const sameSite = items.filter((i) => hostKey(i.link) === site || hostKey(i.link).endsWith(`.${site}`)).length / n;
  const avgTitle = items.reduce((sum, i) => sum + i.title.length, 0) / n;
  const dated = items.filter((i) => i.publishedAt).length / n;
  const pictured = items.filter((i) => i.image).length / n;
  const deep = items.filter((i) => {
    try {
      return new URL(i.link).pathname.replace(/\/+$/, '').length > 1;
    } catch {
      return false;
    }
  }).length / n;
  const chrome = anchors.filter(isChrome).length / n;

  let score = Math.min(n, 30);
  if (sameSite < 0.5) score *= 0.3;
  if (avgTitle < 6) score *= 0.3;
  else if (avgTitle < 12) score *= 0.7;
  else if (avgTitle <= 160) score *= 1.5;
  score *= 1 + dated;
  score *= 1 + 0.5 * pictured;
  if (deep < 0.5) score *= 0.5;
  if (chrome > 0.5) score *= 0.2;
  if (anchors.some(inMain)) score *= 1.3;
  return Math.round(score * 10) / 10;
}

/** Links in the site's menu that may lead to a list page (Works, Blog…). */
function sitePagesOf(doc: HtmlNode, anchors: HtmlNode[], pageUrl: string): SitePage[] {
  const site = hostKey(pageUrl);
  // "/index.html" is the home page; the home page isn't a section.
  const clean = (url: string) => withoutHash(url).replace(/\/index\.html?$/i, '').replace(/\/+$/, '');
  const current = clean(pageUrl);
  let origin = '';
  try {
    origin = new URL(pageUrl).origin;
  } catch {
    // keep empty
  }
  const seen = new Set<string>();
  const pages: Array<SitePage & { rank: number }> = [];
  for (const a of anchors) {
    const url = resolve(a.attrs.href, pageUrl);
    if (!url || hostKey(url) !== site) continue;
    const key = clean(url);
    if (key === current || key === origin || seen.has(key)) continue;
    const label = textOf(a);
    if (label.length < 2 || label.length > 30 || GENERIC_TEXT.test(label)) continue;
    // Only the site's menus: links in the content are posts, not sections.
    if (!isChrome(a)) continue;
    const listy = LIST_PAGE_WORD.test(label) || LIST_PAGE_WORD.test(new URL(url).pathname);
    seen.add(key);
    pages.push({ label, url: withoutHash(url), rank: listy ? 0 : 1 });
  }
  void doc;
  return pages
    .sort((x, y) => x.rank - y.rank)
    .slice(0, 6)
    .map(({ label, url }) => ({ label, url }));
}

const WATCH_SKIP = new Set(['nav', 'header', 'footer', 'aside', 'form', 'button', 'select']);

/** The page's main text, one line per block, for Watch mode. */
export function mainTextOf(doc: HtmlNode): string {
  const main =
    findFirst(doc, (n) => n.tag === 'main' || n.attrs.role === 'main') ??
    findFirst(doc, (n) => n.tag === 'article') ??
    findFirst(doc, (n) => n.tag === 'body') ??
    doc;
  const strip = (node: HtmlNode): HtmlNode => ({
    ...node,
    children: node.children
      .filter((c) => typeof c === 'string' || (!WATCH_SKIP.has(c.tag) && !isChromeOwn(c)))
      .map((c) => (typeof c === 'string' ? c : strip(c))),
  });
  return textOf(strip(main), true).slice(0, 50_000);
}

function isChromeOwn(node: HtmlNode): boolean {
  return node.attrs.role === 'navigation' || CHROME_WORD.test(`${node.attrs.id ?? ''} ${node.attrs.class ?? ''}`);
}

/**
 * "Reviews" for lwlies.com/reviews: the page title without the site's name
 * ("Reviews | Little White Lies"), else the last path segment, else the title.
 */
function pageNameOf(doc: HtmlNode, pageTitle: string, pageUrl: string): string {
  const siteName = findFirst(doc, (n) => n.tag === 'meta' && n.attrs.property === 'og:site_name')
    ?.attrs.content?.trim()
    .toLowerCase();
  const parts = pageTitle.split(/\s[|·–—:-]\s/).map((p) => p.trim()).filter(Boolean);
  if (parts.length > 1) {
    const own = parts.filter((p) => p.toLowerCase() !== siteName);
    const name = (own.length < parts.length ? own[0] : parts[0]) ?? '';
    if (name && name.length <= 40) return name;
  }
  try {
    const segment = new URL(pageUrl).pathname.split('/').filter(Boolean).pop();
    if (segment && !/^\d+$/.test(segment)) {
      const words = decodeURIComponent(segment).replace(/\.[a-z]+$/i, '').replace(/[-_]+/g, ' ').trim();
      if (words) return words[0]!.toUpperCase() + words.slice(1);
    }
  } catch {
    // Fall through to the title.
  }
  return pageTitle;
}

export function detect(html: string, pageUrl: string): Detection {
  const doc = parseHtml(html);
  const base = baseUrlOf(doc, pageUrl);
  const pageTitle = pageTitleOf(doc);
  const anchors = anchorsOf(doc, base);

  const groups = new Map<string, HtmlNode[]>();
  for (const a of anchors) {
    const sig = signatureOf(a);
    const list = groups.get(sig);
    if (list) list.push(a);
    else groups.set(sig, [a]);
  }

  const scored: ListCandidate[] = [];
  for (const [signature, all] of groups) {
    const distinct = distinctByLink(all, base);
    if (distinct.length < MIN_ITEMS || distinct.length > MAX_ITEMS * 3) continue;
    const rule: ListRule = { mode: 'list', signature, itemUp: itemUpFor(distinct) };
    const items = distinct
      .map((a) => itemOf(a, rule, base))
      .filter((i): i is WebFeedItem => Boolean(i))
      .slice(0, MAX_ITEMS);
    if (items.length < MIN_ITEMS) continue;
    const score = scoreGroup(distinct, items, pageUrl);
    scored.push({
      rule,
      label: labelFor(distinct, pageNameOf(doc, pageTitle, pageUrl) || apiCopy.webFeeds.linksLabel),
      count: items.length,
      preview: items.slice(0, 3),
      score,
    });
  }

  // Best first; drop groups that are mostly the same links as a better one.
  scored.sort((a, b) => b.score - a.score);
  const candidates: ListCandidate[] = [];
  const taken: Array<Set<string>> = [];
  for (const candidate of scored) {
    if (candidate.score < 4) break;
    const links = new Set(
      extractList(doc, candidate.rule, base).map((i) => i.link),
    );
    const overlaps = taken.some((set) => {
      let shared = 0;
      links.forEach((l) => {
        if (set.has(l)) shared += 1;
      });
      return shared / links.size > 0.5;
    });
    if (overlaps) continue;
    candidates.push(candidate);
    taken.push(links);
    if (candidates.length === 3) break;
  }

  const mainText = mainTextOf(doc);
  return {
    pageTitle,
    candidates,
    pages: sitePagesOf(doc, anchors, base),
    canWatch: mainText.length >= 40,
    // Next to no text in the content area: built by JavaScript in the browser.
    looksScripted: candidates.length === 0 && mainText.length < 80,
  };
}

function extractList(doc: HtmlNode, rule: ListRule, base: string): WebFeedItem[] {
  const matching = anchorsOf(doc, base).filter((a) => signatureOf(a) === rule.signature);
  return distinctByLink(matching, base)
    .map((a) => itemOf(a, rule, base))
    .filter((i): i is WebFeedItem => Boolean(i))
    .slice(0, MAX_ITEMS);
}

/** Items for a saved List rule. Empty when the page no longer has that list. */
export function extractItems(html: string, pageUrl: string, rule: ListRule): WebFeedItem[] {
  const doc = parseHtml(html);
  return extractList(doc, rule, baseUrlOf(doc, pageUrl));
}

export function isWebFeedRule(value: unknown): value is WebFeedRule {
  if (!value || typeof value !== 'object') return false;
  const rule = value as Partial<Omit<ListRule, 'mode'>> & { mode?: unknown };
  if (rule.mode === 'watch') return true;
  return (
    rule.mode === 'list' &&
    typeof rule.signature === 'string' &&
    rule.signature.length > 0 &&
    rule.signature.length < 600 &&
    Number.isInteger(rule.itemUp) &&
    (rule.itemUp as number) >= 0 &&
    (rule.itemUp as number) <= MAX_ITEM_UP
  );
}

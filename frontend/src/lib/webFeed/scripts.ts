/**
 * Web feeds for pages that are built by JavaScript (the HTML is an empty
 * shell and the list comes from a data file, like sogenhanda.com's
 * data.js). The site's own scripts usually still name every page they
 * link to, often next to a title and an image. Links are grouped by the
 * shape of their path (/project-*.html, /blog/*), and each group with
 * three or more links can become a feed.
 */

import type { WebFeedItem } from './extract';

export type ScriptRule = {
  mode: 'script';
  /** Path shape, e.g. "/project-*.html" or "/blog/*". */
  pattern: string;
};

export type ScriptCandidate = {
  rule: ScriptRule;
  label: string;
  count: number;
  preview: WebFeedItem[];
  score: number;
};

const ASSET = /\.(?:js|mjs|css|map|json|xml|txt|png|jpe?g|gif|webp|avif|svg|ico|mp4|webm|mov|mp3|wav|ogg|m4a|woff2?|ttf|otf|eot|pdf|zip)$/i;
const IMAGE = /\.(?:png|jpe?g|gif|webp|avif)(?:\?|$)/i;
const MAX_SCRIPTS = 6;
const MAX_SCRIPT_ITEMS = 100;

/** Inline script bodies and same-site script URLs on the page. */
export function scriptSourcesOf(html: string, pageUrl: string): { inline: string[]; srcs: string[] } {
  const inline: string[] = [];
  const srcs: string[] = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
  let host = '';
  try {
    host = new URL(pageUrl).hostname;
  } catch {
    return { inline, srcs };
  }
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const attrs = m[1] ?? '';
    const body = m[2] ?? '';
    const src = attrs.match(/\bsrc\s*=\s*["']?([^"'\s>]+)/i)?.[1];
    if (src) {
      try {
        const url = new URL(src, pageUrl);
        if (url.hostname === host && srcs.length < MAX_SCRIPTS) srcs.push(url.toString());
      } catch {
        // skip
      }
    } else if (body.trim()) {
      inline.push(body);
    }
  }
  return { inline, srcs };
}

/** "/project-liquid-lithography.html" → "/project-*.html"; "/blog/my-post" → "/blog/*". */
export function patternOf(pathname: string): string {
  const parts = pathname.split('/');
  const last = parts.pop() ?? '';
  const ext = last.match(/\.[a-z0-9]{2,5}$/i)?.[0] ?? '';
  const stem = ext ? last.slice(0, -ext.length) : last;
  const prefix = stem.match(/^([a-zA-Z]+[-_])/)?.[1];
  const wild = prefix && stem.length > prefix.length + 1 ? `${prefix}*${ext}` : `*${ext}`;
  return [...parts, wild].join('/');
}

function matchesPattern(pathname: string, pattern: string): boolean {
  if (!pathname || pathname.endsWith('/')) return false;
  return patternOf(pathname) === pattern;
}

/** The object literal around position `at`: from its "{" to its "}". */
function objectAround(text: string, at: number): string {
  let depth = 0;
  let start = -1;
  for (let i = at; i >= 0 && at - i < 6000; i -= 1) {
    const c = text[i];
    if (c === '}') depth += 1;
    else if (c === '{') {
      if (depth === 0) {
        start = i;
        break;
      }
      depth -= 1;
    }
  }
  if (start === -1) return text.slice(Math.max(0, at - 300), at + 300);
  depth = 0;
  for (let i = start; i < text.length && i - start < 12000; i += 1) {
    const c = text[i];
    if (c === '{') depth += 1;
    else if (c === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return text.slice(start, start + 600);
}

function unescapeJs(value: string): string {
  return value
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\(["'\\/])/g, '$1')
    .replace(/\\n/g, ' ');
}

function stringValue(object: string, keys: string[]): string | null {
  for (const key of keys) {
    const m = object.match(new RegExp(`["']?${key}["']?\\s*:\\s*(["'])((?:\\\\.|(?!\\1).)*)\\1`));
    if (m?.[2]) return unescapeJs(m[2]).trim();
  }
  return null;
}

function numberValue(object: string, key: string): number | null {
  const m = object.match(new RegExp(`["']?${key}["']?\\s*:\\s*(\\d{4})\\b`));
  return m ? Number(m[1]) : null;
}

type Found = WebFeedItem & { index: number };

function withoutIndex(item: Found): WebFeedItem {
  return { link: item.link, title: item.title, summary: item.summary, image: item.image, publishedAt: item.publishedAt };
}

/** Same-site page links named in the scripts, with what sits next to them. */
function linksIn(texts: string[], pageUrl: string): Found[] {
  const page = new URL(pageUrl);
  const found: Found[] = [];
  const seen = new Set<string>();
  let index = 0;
  for (const text of texts) {
    const re = /(["'`])((?:https?:\/\/[^"'`\s]+)|(?:\/?[\w%.\-~]+(?:\/[\w%.\-~]+)*\/?))\1/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      const raw = m[2]!;
      if (!/[/.]/.test(raw) && !raw.includes('-')) continue;
      if (raw.length < 3 || raw.length > 300 || ASSET.test(raw)) continue;
      // A relative name needs a page-like ending or a slash to count as a link.
      if (!raw.startsWith('http') && !raw.startsWith('/') && !/\.html?$/i.test(raw)) continue;
      let url: URL;
      try {
        url = new URL(raw, page);
      } catch {
        continue;
      }
      if (url.hostname !== page.hostname || url.pathname === '/' || url.pathname === page.pathname) continue;
      url.hash = '';
      const link = url.toString();
      if (seen.has(link)) continue;
      seen.add(link);
      const object = objectAround(text, m.index);
      const title =
        stringValue(object, ['title', 'name', 'headline', 'label']) ??
        decodeURIComponent(url.pathname.split('/').pop() ?? '').replace(/\.\w+$/, '').replace(/^[a-z]+-/, '').replace(/[-_]+/g, ' ');
      const imagePath = stringValue(object, ['image', 'thumbnail', 'thumb', 'cover', 'img', 'src']);
      let image: string | null = null;
      if (imagePath && IMAGE.test(imagePath)) {
        try {
          image = new URL(imagePath, page).toString();
        } catch {
          image = null;
        }
      }
      const summary = stringValue(object, ['summary', 'description', 'excerpt', 'subtitle', 'formLabel']) ?? '';
      const date = stringValue(object, ['date', 'published', 'publishedAt', 'published_at', 'created_at']);
      const parsed = date ? Date.parse(date) : NaN;
      const year = numberValue(object, 'year');
      found.push({
        link,
        title: title.slice(0, 200),
        summary: [summary, year ? String(year) : ''].filter(Boolean).join(' · ').slice(0, 300),
        image,
        publishedAt: Number.isNaN(parsed) ? null : new Date(parsed).toISOString(),
        index: index++,
      });
    }
  }
  return found;
}

function scriptLabel(pattern: string): string {
  const bits = pattern.split('/').filter(Boolean);
  const last = bits.pop() ?? '';
  const prefix = last.replace(/\*.*$/, '').replace(/[-_]$/, '');
  const word = prefix || bits.pop() || '';
  return word ? word[0]!.toUpperCase() + word.slice(1) : 'Pages';
}

export function detectFromScripts(texts: string[], pageUrl: string): ScriptCandidate[] {
  const all = linksIn(texts, pageUrl);
  const groups = new Map<string, Found[]>();
  for (const item of all) {
    const pattern = patternOf(new URL(item.link).pathname);
    if (pattern.endsWith('/*') && pattern.split('/').length <= 2) continue; // "/*": every top-level page, too broad
    const list = groups.get(pattern);
    if (list) list.push(item);
    else groups.set(pattern, [item]);
  }
  const candidates: ScriptCandidate[] = [];
  for (const [pattern, items] of groups) {
    if (items.length < 3) continue;
    const named = items.filter((i) => i.title.length >= 4).length / items.length;
    const pictured = items.filter((i) => i.image).length / items.length;
    const score = Math.min(items.length, 30) * (0.5 + named) * (1 + 0.5 * pictured);
    candidates.push({
      rule: { mode: 'script', pattern },
      label: scriptLabel(pattern),
      count: Math.min(items.length, MAX_SCRIPT_ITEMS),
      preview: items.slice(0, 3).map(withoutIndex),
      score: Math.round(score * 10) / 10,
    });
  }
  return candidates.sort((a, b) => b.score - a.score).slice(0, 3);
}

export function extractFromScripts(texts: string[], pageUrl: string, rule: ScriptRule): WebFeedItem[] {
  return linksIn(texts, pageUrl)
    .filter((item) => matchesPattern(new URL(item.link).pathname, rule.pattern))
    .slice(0, MAX_SCRIPT_ITEMS)
    .map(withoutIndex);
}

export function isScriptRule(value: unknown): value is ScriptRule {
  if (!value || typeof value !== 'object') return false;
  const rule = value as Partial<ScriptRule>;
  return rule.mode === 'script' && typeof rule.pattern === 'string' && rule.pattern.startsWith('/') && rule.pattern.length < 300;
}

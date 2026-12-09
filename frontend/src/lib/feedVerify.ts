import 'server-only';

import { createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { postDatesFromFeedText, statsFromDates, type FeedStats } from '@/lib/feedStats';

/**
 * Checks Miniflux's discovery results before we offer them.
 *
 * When a page has no <link rel="alternate"> tags, Miniflux guesses common
 * paths (/atom.xml, /feed/, /rss.xml, /index.xml, …) and lists every one that
 * answers 200. Sites that serve their HTML for any path (a catch-all route,
 * e.g. sogenhanda.com) then show up to 9 "feeds" that are all the same web
 * page, and subscribing to any of them fails. Here each candidate is fetched
 * once: HTML is dropped, and candidates that turn out to be the same feed
 * (redirects, /feed vs /feed/) are merged. A candidate we can't reach is kept,
 * so a site that only blocks us doesn't lose a real feed.
 */

const VERIFY_TIMEOUT_MS = 6000;
const MAX_BYTES = 256 * 1024;
const MAX_REDIRECTS = 4;
const USER_AGENT =
  'Mozilla/5.0 (compatible; KomorebiReader/1.0; +https://komorebi-reader.com)';

type Candidate = { url: string; title: string; type: string };

type Verdict =
  | { kind: 'feed'; finalUrl: string; fingerprint: string; stats: FeedStats; title: string }
  | { kind: 'not_feed' }
  /** `blocked`: the site answered 401/403/429/503, as bot walls do. */
  | { kind: 'unknown'; blocked?: boolean };

function isPrivateAddress(address: string): boolean {
  const v4 = address.startsWith('::ffff:') ? address.slice(7) : address;
  if (isIP(v4) === 4) {
    const [a = 0, b = 0] = v4.split('.').map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224
    );
  }
  const v6 = address.toLowerCase();
  return (
    v6 === '::' ||
    v6 === '::1' ||
    v6.startsWith('fc') ||
    v6.startsWith('fd') ||
    v6.startsWith('fe8') ||
    v6.startsWith('fe9') ||
    v6.startsWith('fea') ||
    v6.startsWith('feb')
  );
}

/** Only public http(s) hosts: never our own containers or the LAN. */
export async function isPublicHttpUrl(url: URL): Promise<boolean> {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!host.includes('.') && isIP(host) === 0) return false;
  try {
    const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
    return addresses.length > 0 && addresses.every(({ address }) => !isPrivateAddress(address));
  } catch {
    return false;
  }
}

async function readHead(res: Response): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    chunks.push(value);
    size += value.byteLength;
  }
  await reader.cancel().catch(() => {});
  return Buffer.concat(chunks).toString('utf8');
}

/** Is this the start of an RSS, Atom, RDF or JSON Feed document? */
export function looksLikeFeed(body: string): boolean {
  const text = body.replace(/^﻿/, '').trimStart();
  if (text.startsWith('{')) {
    return /"version"\s*:\s*"https?:\/\/jsonfeed\.org\/version\//.test(text.slice(0, 2000));
  }
  // Skip the XML declaration, comments, processing instructions and doctype
  // to reach the root element.
  const root = text
    .slice(0, 4000)
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!DOCTYPE[^>]*>/gi, '')
    .trimStart()
    .match(/^<([a-zA-Z][\w:.-]*)/)?.[1]
    ?.toLowerCase();
  if (!root) return false;
  return root === 'rss' || root === 'feed' || root === 'rdf:rdf' || root.endsWith(':rdf');
}

/** The feed's own name (its first <title>, or JSON Feed "title"), for feeds Miniflux didn't name. */
function feedTitleOf(body: string): string {
  const text = body.trimStart();
  const raw = text.startsWith('{')
    ? text.match(/"title"\s*:\s*"([^"]{1,200})"/)?.[1]
    : text.match(/<title[^>]*>\s*(?:<!\[CDATA\[)?([\s\S]{0,300}?)(?:\]\]>)?\s*<\/title>/i)?.[1];
  return (raw ?? '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();
}

async function verifyCandidate(rawUrl: string): Promise<Verdict> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return { kind: 'not_feed' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), VERIFY_TIMEOUT_MS);
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      if (!(await isPublicHttpUrl(url))) return { kind: 'unknown' };
      const res = await fetch(url, {
        headers: {
          'User-Agent': USER_AGENT,
          Accept:
            'application/rss+xml, application/atom+xml, application/feed+json, application/xml;q=0.9, text/xml;q=0.9, */*;q=0.5',
        },
        redirect: 'manual',
        cache: 'no-store',
        signal: controller.signal,
      });
      const location = res.headers.get('location');
      if (res.status >= 300 && res.status < 400 && location) {
        await res.body?.cancel().catch(() => {});
        url = new URL(location, url);
        continue;
      }
      if (!res.ok) {
        await res.body?.cancel().catch(() => {});
        // 404/410: the guessed path isn't there. Anything else (403, 429,
        // 5xx): we can't tell, keep it.
        return res.status === 404 || res.status === 410
          ? { kind: 'not_feed' }
          : { kind: 'unknown', blocked: [401, 403, 429, 503].includes(res.status) };
      }
      const body = await readHead(res);
      if (!looksLikeFeed(body)) return { kind: 'not_feed' };
      return {
        kind: 'feed',
        finalUrl: url.toString(),
        fingerprint: createHash('sha1').update(body).digest('hex'),
        stats: statsFromDates(postDatesFromFeedText(body)),
        title: feedTitleOf(body),
      };
    }
    return { kind: 'unknown' };
  } catch {
    return { kind: 'unknown' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Keeps the candidates that really are feeds, without duplicates, in
 * Miniflux's order (of two copies of the same feed, the first is kept).
 */
export async function verifyDiscoveredFeeds<T extends Candidate>(
  candidates: T[],
): Promise<Array<T & Partial<FeedStats> & { blocked?: boolean }>> {
  if (candidates.length === 0) return candidates;
  const verdicts = await Promise.all(candidates.map((c) => verifyCandidate(c.url)));

  const seenFinal = new Set<string>();
  const seenFingerprint = new Set<string>();
  const kept: Array<T & Partial<FeedStats> & { blocked?: boolean }> = [];
  candidates.forEach((candidate, index) => {
    const verdict = verdicts[index];
    if (!verdict || verdict.kind === 'not_feed') return;
    if (verdict.kind === 'feed') {
      if (seenFinal.has(verdict.finalUrl) || seenFingerprint.has(verdict.fingerprint)) return;
      seenFinal.add(verdict.finalUrl);
      seenFingerprint.add(verdict.fingerprint);
      kept.push({ ...candidate, ...verdict.stats, title: candidate.title || verdict.title });
      return;
    }
    kept.push(verdict.blocked ? { ...candidate, blocked: true } : candidate);
  });
  return kept;
}

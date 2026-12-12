import { createEntryPreview, getEntryListMeta } from '@/lib/entryListMeta';

/** Automatic tags: set on a post when it is mirrored. */

export const AUTO_TAGS = [
  { slug: 'video', title: 'Video' },
  { slug: 'audio', title: 'Audio' },
  { slug: 'newsletter', title: 'Newsletter' },
] as const;

/**
 * Feeds we serve ourselves for email newsletters (/feeds/newsletter/<token>,
 * see lib/newsletterEmail). Every post from one gets the Newsletter tag.
 * Keep in sync with newsletterTokenOf() and migration v5.
 */
export const NEWSLETTER_FEED_URL_RE = /\/feeds\/newsletter\/[A-Za-z0-9_-]{16,64}\/?$/;

export function isNewsletterFeedUrl(feedUrl: string | null | undefined): boolean {
  return Boolean(feedUrl && NEWSLETTER_FEED_URL_RE.test(feedUrl));
}

export type AutoTagSlug = (typeof AUTO_TAGS)[number]['slug'];

export type Enclosure = {
  url?: string;
  mime_type?: string;
};

export type DetectableEntry = {
  url?: string;
  content?: string;
  reading_time?: number;
  enclosures?: Enclosure[] | null;
  /** The post comes from one of our newsletter feeds. */
  fromNewsletter?: boolean;
};

const VIDEO_HOSTS = [
  'youtube.com',
  'youtu.be',
  'youtube-nocookie.com',
  'vimeo.com',
  'twitch.tv',
  'dailymotion.com',
];

const VIDEO_EMBED_RE =
  /<(?:iframe|embed)\b[^>]*\bsrc\s*=\s*["'][^"']*(?:youtube\.com|youtube-nocookie\.com|youtu\.be|player\.vimeo\.com|player\.twitch\.tv|dailymotion\.com)[^"']*["']/i;
const VIDEO_TAG_RE = /<video\b/i;
const AUDIO_TAG_RE = /<audio\b/i;

function hostMatches(url: string | undefined, hosts: string[]): boolean {
  if (!url) return false;
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\.|^m\./, '');
    return hosts.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

function hasEnclosure(
  enclosures: Enclosure[] | null | undefined,
  prefix: string,
): boolean {
  return (enclosures ?? []).some((enclosure) =>
    (enclosure.mime_type ?? '').toLowerCase().startsWith(prefix),
  );
}

/**
 * Same rule as the audio player (LIST_COLUMNS in lib/reader/queries.ts):
 * an audio/* enclosure, or one whose URL ends in a known audio extension,
 * because some podcast feeds label their files wrong or not at all.
 * Keep in sync with that query and migration v7.
 */
const AUDIO_URL_RE = /\.(mp3|m4a|aac|ogg|oga|opus|wav)([?#]|$)/i;

function hasAudioFile(enclosures: Enclosure[] | null | undefined): boolean {
  return (enclosures ?? []).some(
    (enclosure) =>
      (enclosure.mime_type ?? '').toLowerCase().startsWith('audio/') ||
      AUDIO_URL_RE.test(enclosure.url ?? ''),
  );
}

export function htmlToText(html: string | undefined): string {
  if (!html) return '';
  return html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectAutoTags(entry: DetectableEntry): AutoTagSlug[] {
  const tags: AutoTagSlug[] = [];
  const content = entry.content ?? '';

  const isVideo =
    hostMatches(entry.url, VIDEO_HOSTS) ||
    hasEnclosure(entry.enclosures, 'video/') ||
    VIDEO_EMBED_RE.test(content) ||
    VIDEO_TAG_RE.test(content);
  if (isVideo) tags.push('video');

  const isAudio =
    hasAudioFile(entry.enclosures) || AUDIO_TAG_RE.test(content);
  if (isAudio) tags.push('audio');

  if (entry.fromNewsletter) tags.push('newsletter');

  return tags;
}

export type DerivedEntryFields = {
  thumbnailUrl: string | null;
  preview: string | null;
  contentText: string;
  autoTags: AutoTagSlug[];
};

const MAX_SEARCH_TEXT_LENGTH = 20000;

export function deriveEntryFields(entry: DetectableEntry): DerivedEntryFields {
  // Same rule as the Miniflux-backed list: image enclosures first (also
  // when Miniflux stores them as application/octet-stream, as it does for
  // The Guardian's media:content), then the first image in the HTML.
  return {
    thumbnailUrl: getEntryListMeta(entry).thumbnail_url ?? null,
    preview: createEntryPreview(entry.content, 200) || null,
    contentText: htmlToText(entry.content).slice(0, MAX_SEARCH_TEXT_LENGTH),
    autoTags: detectAutoTags(entry),
  };
}

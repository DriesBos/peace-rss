import { createHash } from 'node:crypto';

export type AtomItem = {
  guid: string;
  link: string;
  title: string;
  summary: string;
  /** HTML body; falls back to the summary. */
  content: string | null;
  image: string | null;
  publishedAt: Date;
};

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    // XML 1.0 can't carry most control characters.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '');
}

function imageType(url: string): string {
  const ext = url.split(/[?#]/)[0]!.split('.').pop()?.toLowerCase();
  if (ext === 'png') return 'image/png';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'avif') return 'image/avif';
  return 'image/jpeg';
}

export function htmlParagraphs(text: string): string {
  return text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p>${esc(line)}</p>`)
    .join('');
}

/** An Atom document Miniflux can read like any other feed. */
export function renderAtom(feed: {
  id: string;
  title: string;
  pageUrl: string;
  selfUrl: string;
  items: AtomItem[];
}): string {
  const updated = (feed.items[0]?.publishedAt ?? new Date(0)).toISOString();
  const entries = feed.items
    .map((item) => {
      const id = createHash('sha1').update(item.guid).digest('hex');
      const body =
        (item.image ? `<p><img src="${esc(item.image)}" alt=""></p>` : '') +
        (item.content ?? htmlParagraphs(item.summary));
      return [
        '<entry>',
        `<id>urn:komorebi:${esc(feed.id)}:${id}</id>`,
        `<title>${esc(item.title || item.link)}</title>`,
        `<link rel="alternate" href="${esc(item.link)}"/>`,
        item.image ? `<link rel="enclosure" type="${imageType(item.image)}" href="${esc(item.image)}"/>` : '',
        `<published>${item.publishedAt.toISOString()}</published>`,
        `<updated>${item.publishedAt.toISOString()}</updated>`,
        item.summary ? `<summary>${esc(item.summary)}</summary>` : '',
        body ? `<content type="html">${esc(body)}</content>` : '',
        '</entry>',
      ]
        .filter(Boolean)
        .join('');
    })
    .join('\n');
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<feed xmlns="http://www.w3.org/2005/Atom">',
    `<id>urn:komorebi:${esc(feed.id)}</id>`,
    `<title>${esc(feed.title)}</title>`,
    `<link rel="alternate" href="${esc(feed.pageUrl)}"/>`,
    `<link rel="self" href="${esc(feed.selfUrl)}"/>`,
    `<updated>${updated}</updated>`,
    '<generator>Komorebi Web feeds</generator>',
    entries,
    '</feed>',
  ].join('\n');
}

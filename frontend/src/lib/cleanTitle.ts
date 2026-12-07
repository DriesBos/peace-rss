/**
 * Feed titles sometimes carry inline HTML (The Atlantic sends
 * "<em>SNL</em> Gets Why…") or HTML entities. Titles are shown as plain
 * text everywhere, so strip tags and decode entities once, on the server.
 */

// Only real-looking tags: "<" followed by a letter or "/letter". Keeps text
// like "a < b" or "<3" intact.
const TAG_RE = /<\/?[a-zA-Z][^<>]*>/g;

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  laquo: '«',
  raquo: '»',
  middot: '·',
  bull: '•',
  copy: '©',
  reg: '®',
  trade: '™',
  shy: '',
};

function decodeEntities(value: string): string {
  return value.replace(
    /&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g,
    (match, code: string) => {
      if (code[0] === '#') {
        const point =
          code[1] === 'x' || code[1] === 'X'
            ? parseInt(code.slice(2), 16)
            : parseInt(code.slice(1), 10);
        if (!Number.isFinite(point) || point <= 0 || point > 0x10ffff) {
          return match;
        }
        try {
          return String.fromCodePoint(point);
        } catch {
          return match;
        }
      }
      return NAMED_ENTITIES[code.toLowerCase()] ?? match;
    },
  );
}

export function cleanTitle(value: string | null | undefined): string {
  if (!value) return '';
  // Strip, decode, strip again: the second pass catches tags that arrived
  // entity-encoded ("&lt;em&gt;").
  const once = value.replace(TAG_RE, '');
  return decodeEntities(once)
    .replace(TAG_RE, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * A first pass over newsletter HTML before it's stored. Miniflux sanitises
 * every post again when it reads the feed, so this only removes what has no
 * place in a post: scripts, styles, forms, embedded frames, event handlers,
 * javascript: links, tracking pixels and inline (cid:) images. Remote
 * images stay as they are.
 */

const DROP_WITH_CONTENT = ['head', 'script', 'style', 'noscript', 'iframe', 'object', 'template', 'title', 'form'];
const DROP_TAG_ONLY = ['embed', 'link', 'meta', 'base', 'input', 'button', 'select', 'textarea'];

export function sanitizeNewsletterHtml(html: string): string {
  let out = html;
  // Only the body, when there is one.
  const body = /<body[^>]*>([\s\S]*)<\/body>/i.exec(out);
  if (body) out = body[1]!;

  out = out.replace(/<!--[\s\S]*?-->/g, '');
  for (const tag of DROP_WITH_CONTENT) {
    out = out.replace(new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}\\s*>`, 'gi'), '');
    out = out.replace(new RegExp(`<${tag}\\b[^>]*>`, 'gi'), '');
  }
  for (const tag of DROP_TAG_ONLY) {
    out = out.replace(new RegExp(`<\\/?${tag}\\b[^>]*>`, 'gi'), '');
  }

  // Event handlers (onclick=…) and inline styles.
  out = out.replace(/\s(?:on[a-z]+|style)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  // Script and data URLs in links and sources.
  out = out.replace(
    /\s(href|src|action|formaction)\s*=\s*(["']?)\s*(?:javascript|vbscript|data):[^"'\s>]*\2/gi,
    '',
  );

  // Tracking pixels (1×1 or 0×0 images) and inline cid: images.
  out = out.replace(/<img\b[^>]*>/gi, (img) => {
    if (/\ssrc\s*=\s*["']?cid:/i.test(img)) return '';
    const size = (name: string) => /^\d+$/.test(attr(img, name) ?? '') ? Number(attr(img, name)) : null;
    const width = size('width');
    const height = size('height');
    if ((width !== null && width <= 1) || (height !== null && height <= 1)) return '';
    return img;
  });

  return out.trim();
}

function attr(tag: string, name: string): string | null {
  const match = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
  return match ? (match[1] ?? match[2] ?? match[3] ?? '') : null;
}

/** The newsletter's "View in browser" link, when it has one. */
export function webVersionLink(html: string): string | null {
  const anchors = html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi);
  for (const [, attrs, inner] of anchors) {
    const label = inner!.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
    if (!/(view|read|open)\b.*\b(browser|online|web)|web version|online version/.test(label)) continue;
    const href = attr(`<a${attrs}>`, 'href');
    if (href && /^https:\/\//i.test(href)) return href.replace(/&amp;/g, '&');
  }
  return null;
}

/** Plain text from HTML, for summaries. */
export function textFromHtml(html: string): string {
  return html
    .replace(/<(br|\/p|\/div|\/h\d|\/li|\/tr)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/[ \t\r\f\v]+/g, ' ')
    .replace(/\n\s*/g, '\n')
    .trim();
}

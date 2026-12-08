/**
 * A small, forgiving HTML parser for Web feeds. It builds a plain element
 * tree from a page's markup: enough to find repeated link lists and read
 * text, titles, dates and images. Scripts, styles and comments are skipped.
 * No dependencies, so it runs anywhere the app runs.
 */

export type HtmlNode = {
  tag: string;
  attrs: Record<string, string>;
  children: Array<HtmlNode | string>;
  parent: HtmlNode | null;
};

const VOID = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta',
  'param', 'source', 'track', 'wbr',
]);
/** Their content is skipped whole. */
const RAW = new Set(['script', 'style', 'noscript', 'template', 'textarea', 'svg', 'iframe']);
/** Opening one of these closes an open one of the same group first. */
const AUTO_CLOSE: Record<string, string[]> = {
  p: ['p'],
  li: ['li'],
  dt: ['dt', 'dd'],
  dd: ['dt', 'dd'],
  tr: ['tr', 'td', 'th'],
  td: ['td', 'th'],
  th: ['td', 'th'],
  option: ['option'],
};
/** Auto-closing stops at these (a nested list keeps its parent's li open). */
const SCOPE = new Set(['ul', 'ol', 'dl', 'table', 'tbody', 'thead', 'select', 'div', 'section', 'article', 'main', 'body']);

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–',
  mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“',
  middot: '·', copy: '©', reg: '®', trade: '™', laquo: '«', raquo: '»',
  bull: '•', times: '×', eacute: 'é', egrave: 'è', uuml: 'ü', ouml: 'ö',
  auml: 'ä', ccedil: 'ç', aacute: 'á', iacute: 'í', oacute: 'ó', uacute: 'ú',
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === '#') {
      const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
    }
    return ENTITIES[code.toLowerCase()] ?? match;
  });
}

function parseAttrs(source: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source))) {
    const name = m[1]!.toLowerCase();
    if (name in attrs) continue;
    attrs[name] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return attrs;
}

export function parseHtml(html: string): HtmlNode {
  const root: HtmlNode = { tag: '#root', attrs: {}, children: [], parent: null };
  const stack: HtmlNode[] = [root];
  const top = () => stack[stack.length - 1]!;
  const re = /<!--[\s\S]*?(?:-->|$)|<![^>]*>|<\?[^>]*>|<\/\s*([a-zA-Z][\w:-]*)\s*>|<([a-zA-Z][\w:-]*)((?:\s+(?:[^>"']|"[^"]*"|'[^']*')*?)?)\s*(\/?)>/g;
  let last = 0;
  let m: RegExpExecArray | null;

  const addText = (raw: string) => {
    if (!raw) return;
    const text = decodeEntities(raw);
    if (text.trim()) top().children.push(text);
    else if (text) top().children.push(' ');
  };

  while ((m = re.exec(html))) {
    addText(html.slice(last, m.index));
    last = re.lastIndex;
    const [, closeName, openName, attrSource = '', selfClose] = m;

    if (closeName) {
      const name = closeName.toLowerCase();
      for (let i = stack.length - 1; i > 0; i -= 1) {
        if (stack[i]!.tag === name) {
          stack.length = i;
          break;
        }
      }
      continue;
    }
    if (!openName) continue; // comment, doctype

    const tag = openName.toLowerCase();
    if (RAW.has(tag)) {
      if (!selfClose) {
        const end = html.toLowerCase().indexOf(`</${tag}`, last);
        const close = end === -1 ? -1 : html.indexOf('>', end);
        last = close === -1 ? html.length : close + 1;
        re.lastIndex = last;
      }
      continue;
    }

    const closes = AUTO_CLOSE[tag];
    if (closes) {
      for (let i = stack.length - 1; i > 0; i -= 1) {
        const open = stack[i]!.tag;
        if (closes.includes(open)) {
          stack.length = i;
          break;
        }
        if (SCOPE.has(open)) break;
      }
    }

    const node: HtmlNode = { tag, attrs: parseAttrs(attrSource), children: [], parent: top() };
    top().children.push(node);
    if (!VOID.has(tag) && !selfClose) stack.push(node);
  }
  addText(html.slice(last));
  return root;
}

export function isNode(child: HtmlNode | string): child is HtmlNode {
  return typeof child !== 'string';
}

/** Every element under `node`, depth first, in document order. */
export function* walk(node: HtmlNode): Generator<HtmlNode> {
  for (const child of node.children) {
    if (isNode(child)) {
      yield child;
      yield* walk(child);
    }
  }
}

export function findAll(node: HtmlNode, test: (n: HtmlNode) => boolean): HtmlNode[] {
  const found: HtmlNode[] = [];
  for (const n of walk(node)) if (test(n)) found.push(n);
  return found;
}

export function findFirst(node: HtmlNode, test: (n: HtmlNode) => boolean): HtmlNode | null {
  for (const n of walk(node)) if (test(n)) return n;
  return null;
}

const BLOCK = new Set([
  'p', 'div', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'br', 'tr', 'section',
  'article', 'header', 'footer', 'ul', 'ol', 'dd', 'dt', 'blockquote', 'figure',
  'figcaption', 'main', 'aside', 'nav', 'table', 'pre', 'hr',
]);

/** Inline tags that sit inside a word or sentence: no space around them. */
const INLINE = new Set(['a', 'b', 'i', 'em', 'strong', 'u', 's', 'small', 'sup', 'sub', 'mark', 'abbr', 'code', 'q', 'cite', 'bdi', 'bdo', 'wbr']);

/** Visible text, whitespace collapsed. Block elements become line breaks when `lines` is set. */
export function textOf(node: HtmlNode | string, lines = false): string {
  const parts: string[] = [];
  const visit = (n: HtmlNode | string) => {
    if (typeof n === 'string') {
      parts.push(n);
      return;
    }
    const block = lines && BLOCK.has(n.tag);
    const gap = block ? '\n' : INLINE.has(n.tag) ? '' : ' ';
    parts.push(gap);
    n.children.forEach(visit);
    parts.push(gap);
  };
  visit(node);
  const joined = parts.join('');
  if (!lines) return joined.replace(/\s+/g, ' ').trim();
  return joined
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

export function classesOf(node: HtmlNode): string[] {
  return (node.attrs.class ?? '').split(/\s+/).filter(Boolean);
}

export function contains(ancestor: HtmlNode, node: HtmlNode): boolean {
  for (let n: HtmlNode | null = node; n; n = n.parent) if (n === ancestor) return true;
  return false;
}

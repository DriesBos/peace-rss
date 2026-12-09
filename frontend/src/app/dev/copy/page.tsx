import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { readerCopy } from '@/content/reader';
import { navCopy } from '@/content/nav';
import { landingCopy } from '@/content/landing';
import { emailCopy } from '@/content/emails';
import { tipsCopy } from '@/content/tips';
import { apiCopy } from '@/content/api';
import { tsunagiCopy } from '@/content/tsunagi';
import { textPage } from '@/lib/textPage';
import { PageShell } from '@/components/PageShell/PageShell';
import { EscapeToHome } from '@/components/EscapeToHome/EscapeToHome';
import { BackButton } from '@/components/BackButton/BackButton';

export const metadata: Metadata = {
  title: 'Copy',
  robots: { index: false, follow: false },
};

/** Each file in src/content, with the name to look it up by. */
const SOURCES = [
  { file: 'content/reader.ts', name: 'readerCopy', copy: readerCopy },
  { file: 'content/nav.ts', name: 'navCopy', copy: navCopy },
  { file: 'content/landing.ts', name: 'landingCopy', copy: landingCopy },
  { file: 'content/emails.ts', name: 'emailCopy', copy: emailCopy },
  { file: 'content/tips.ts', name: 'tipsCopy', copy: tipsCopy },
  { file: 'content/api.ts', name: 'apiCopy', copy: apiCopy },
  { file: 'content/tsunagi.ts', name: 'tsunagiCopy', copy: tsunagiCopy },
] as const;

type Row = { key: string; text: string; template: boolean };

/**
 * A function's parameter names, so `(site, count) => ...` shows as
 * "{site} has {count} feeds". Falls back to {1}, {2}… if they can't be read.
 */
function paramNames(fn: (...args: never[]) => unknown): string[] {
  const match = fn.toString().match(/^(?:function[^(]*)?\(?([^)=]*)\)?\s*=>|^function[^(]*\(([^)]*)\)/);
  const list = (match?.[1] ?? match?.[2] ?? '').split(',').map((p) => p.trim().split(/[\s:=]/)[0] ?? '');
  return Array.from({ length: fn.length }, (_, i) => list[i] || String(i + 1));
}

function flatten(value: unknown, path: string, rows: Row[]): Row[] {
  if (typeof value === 'string') {
    rows.push({ key: path, text: value, template: false });
  } else if (typeof value === 'function') {
    const fn = value as (...args: string[]) => unknown;
    const text = fn(...paramNames(fn).map((name) => `{${name}}`));
    rows.push({ key: path, text: String(text), template: true });
  } else if (Array.isArray(value)) {
    value.forEach((item, index) => flatten(item, `${path}[${index}]`, rows));
  } else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) flatten(item, path ? `${path}.${key}` : key, rows);
  }
  return rows;
}

/**
 * Dev only: every UI string from src/content on one page, so copy can be
 * reviewed without reaching each state in the app. {name} marks a value
 * filled in at runtime.
 */
export default function CopyPage() {
  if (process.env.NODE_ENV === 'production') notFound();

  return (
    <PageShell>
      <div className={textPage.root}>
        <EscapeToHome />
        <div className={textPage.content}>
          <BackButton />
          <div className={textPage.textBlock}>
            <h1 className={textPage.sectionTitle}>Copy</h1>
            <p className={textPage.lead}>
              Every string in src/content, by file. {'{name}'} marks a value filled in at
              runtime. Dev only.
            </p>
          </div>
          {SOURCES.map((source) => {
            const rows = flatten(source.copy, '', []);
            return (
              <section key={source.file} className={textPage.textBlock}>
                <h2 className={textPage.sectionTitle}>
                  {source.file}{' '}
                  <span className="text-fg-muted">
                    ({source.name}, {rows.length})
                  </span>
                </h2>
                <dl className="flex flex-col gap-4">
                  {rows.map((row) => (
                    <div key={row.key} className="flex flex-col gap-1 border-t border-line pt-3">
                      <dt className="text-small text-fg-muted">
                        {row.key}
                        {row.template ? ' · template' : ''}
                      </dt>
                      <dd className="whitespace-pre-wrap">{row.text}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            );
          })}
        </div>
      </div>
    </PageShell>
  );
}

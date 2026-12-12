import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { textPage } from '@/lib/textPage';
import { PageShell } from '@/components/PageShell/PageShell';
import { EscapeToHome } from '@/components/EscapeToHome/EscapeToHome';
import { BackButton } from '@/components/BackButton/BackButton';

export const metadata: Metadata = {
  title: 'Dev tools',
  robots: { index: false, follow: false },
};

const TOOLS = [
  {
    href: '/tools/tsunagi',
    name: 'Tsunagi Grid Tool',
    about: 'Draw shapes on a grid, round the corners, connect diagonals, export SVG.',
  },
  {
    href: '/dev/article',
    name: 'Test article',
    about: 'A mock post with every kind of markup (quotes, code, lists, tables, images), in the real article view.',
  },
  {
    href: '/dev/copy',
    name: 'Copy',
    about: 'Every string in src/content on one page.',
  },
] as const;

/** Dev only: the list of dev pages (plus Tsunagi, which is public). Linked from Settings under `pnpm dev`. */
export default function DevToolsPage() {
  if (process.env.NODE_ENV === 'production') notFound();

  return (
    <PageShell>
      <div className={textPage.root}>
        <EscapeToHome />
        <div className={textPage.content}>
          <BackButton />
          <div className={textPage.textBlock}>
            <h1 className={textPage.sectionTitle}>Dev tools</h1>
            <p className={textPage.lead}>Pages that only exist in development.</p>
            <ul className="flex flex-col">
              {TOOLS.map((tool) => (
                <li key={tool.href} className="flex flex-col gap-1 border-t border-line py-3">
                  <Link href={tool.href} className="underline underline-offset-4">
                    {tool.name}
                  </Link>
                  <span className="text-fg-muted">{tool.about}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </PageShell>
  );
}

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PageShell } from '@/components/PageShell/PageShell';
import { DevArticle } from './DevArticle';

export const metadata: Metadata = {
  title: 'Test article',
  robots: { index: false, follow: false },
};

/**
 * Dev only: a mock post with every kind of markup (mockArticle.ts),
 * rendered by the real article view, for styling entry-content.css.
 */
export default function DevArticlePage() {
  if (process.env.NODE_ENV === 'production') notFound();

  return (
    <PageShell>
      <DevArticle />
    </PageShell>
  );
}

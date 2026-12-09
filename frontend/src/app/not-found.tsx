import type { Metadata } from 'next';
import { NotFoundPage } from '@/components/NotFoundPage/NotFoundPage';
import { landingCopy } from '@/content/landing';
import { getSession } from '@/lib/auth';

export const metadata: Metadata = {
  title: landingCopy.notFound.metaTitle,
  robots: { index: false },
};

/** Any unknown URL (and every notFound() call). */
export default async function NotFound() {
  const session = await getSession();
  return <NotFoundPage signedIn={Boolean(session)} />;
}

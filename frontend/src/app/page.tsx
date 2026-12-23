import { LandingPage } from '@/components/LandingPage/LandingPage';
import { landingCopy } from '@/content/landing';
import { PageShell } from '@/components/PageShell/PageShell';
import { getSession } from '@/lib/auth';
import { getReaderBootState } from '@/lib/reader/account';
import type { Metadata } from 'next';
import { ReaderLoader } from './_reader/ReaderLoader';

const TITLE = landingCopy.meta.homeTitle;
const DESCRIPTION = landingCopy.meta.homeDescription;

// What search results and shared links show. The share image is
// opengraph-image.jpg / twitter-image.jpg next to this file.
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    url: '/',
    siteName: 'Komorebi Reader',
    title: TITLE,
    description: DESCRIPTION,
    locale: 'en',
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
  },
};

/**
 * Home: the sign-in page or the reader. Deciding here (not in the root
 * layout) means the sign-in page doesn't load the reader's code, and the
 * other pages can be static.
 */
export default async function Home() {
  const session = await getSession();
  if (!session) return <LandingPage />;

  const boot = await getReaderBootState(session.user.id);
  return (
    <PageShell>
      <ReaderLoader
        userId={session.user.id}
        initialProvisioned={boot.ready}
        initialPreferences={boot.preferences}
      />
    </PageShell>
  );
}

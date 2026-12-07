import { LandingPage } from '@/components/LandingPage/LandingPage';
import { PageShell } from '@/components/PageShell/PageShell';
import { getSession } from '@/lib/auth';
import { getReaderBootState } from '@/lib/reader/account';
import { ReaderLoader } from './_reader/ReaderLoader';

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
        initialProvisioned={boot.ready}
        initialPreferences={boot.preferences}
      />
    </PageShell>
  );
}

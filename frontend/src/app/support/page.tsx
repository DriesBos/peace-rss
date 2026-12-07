import type { Metadata } from 'next';
import { textPage } from '@/lib/textPage';
import { EscapeToHome } from '@/components/EscapeToHome/EscapeToHome';
import { BackButton } from '@/components/BackButton/BackButton';
import { PageShell } from '@/components/PageShell/PageShell';
import { SupportForm } from '@/components/Support/SupportForm';

export const metadata: Metadata = { title: 'Support Komorebi' };

/**
 * Public support page: linked from the sign-in page and About. A wallet
 * payment that needed a redirect returns here with ?redirect_status.
 */
export default async function SupportPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect_status?: string }>;
}) {
  const { redirect_status } = await searchParams;
  let outcome: 'paid' | 'pending' | null = null;
  if (redirect_status === 'succeeded') outcome = 'paid';
  else if (redirect_status === 'processing') outcome = 'pending';
  return (
    <PageShell>
      <div className={textPage.root}>
        <EscapeToHome />
        <div className={textPage.content}>
          <BackButton />
          <div className={textPage.textBlock}>
            <h2 className={textPage.sectionTitle}>Support Komorebi</h2>
            <p className={textPage.lead}>
              Komorebi has no ads, no tracking and no subscription. It is made by
              one person and runs on a small server in Frankfurt. If it gives you
              calmer reading, a one-time tip helps keep it that way.
            </p>
            <div className="w-full max-w-[400px]">
              <SupportForm variant="page" initialOutcome={outcome} />
            </div>
          </div>
        </div>
      </div>
    </PageShell>
  );
}

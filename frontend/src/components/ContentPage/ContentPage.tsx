import type { ReactNode } from 'react';
import { landingCopy } from '@/content/landing';
import Link from 'next/link';
import { textPage } from '@/lib/textPage';
import { EscapeToHome } from '@/components/EscapeToHome/EscapeToHome';
import { BackButton } from '@/components/BackButton/BackButton';
import { PageShell } from '@/components/PageShell/PageShell';
import { getSession } from '@/lib/auth';
import { ABOUT, AboutBody } from './about';
import { LegalBody, LEGAL, LEGAL_UPDATED, type LegalKind } from './legal';
import { LandingContentShell, LandingTipButton } from './LandingContentShell';
import { LANDING_CLASSES, type ContentClasses } from './richText';

const APP_CLASSES: ContentClasses = {
  section: 'flex flex-col gap-3',
  heading: textPage.sectionTitle,
  lead: textPage.lead,
  list: 'list-outside list-disc [&>li]:ml-6 [&>li]:list-outside [&>li]:list-disc',
  numbered: textPage.numberedList,
  link: 'underline underline-offset-4',
};

/** A text page in the app's style (like Tips and Updates), following the reader's theme. */
function AppContentShell({ title, meta, children }: { title?: string; meta?: string; children: ReactNode }) {
  return (
    <PageShell>
      <div className={textPage.root}>
        <EscapeToHome />
        <div className={textPage.content}>
          <BackButton />
          <div className={textPage.textBlock}>
            {title ? <h1 className={textPage.sectionTitle}>{title}</h1> : null}
            {meta ? <p className={textPage.lead}>{meta}</p> : null}
            {children}
          </div>
        </div>
      </div>
    </PageShell>
  );
}

/*
 * About, Terms and Privacy: one URL each, two looks, like the home page.
 * Signed in (from Menu > Info) they look like the app's text pages; signed
 * out (from the landing's footer) like the landing. The words come from
 * src/content/*.json, so both looks always say the same thing.
 */

export async function LegalPage({ kind }: { kind: LegalKind }) {
  const session = await getSession();
  const meta = landingCopy.lastUpdated(LEGAL_UPDATED);
  if (!session) {
    return (
      <LandingContentShell title={LEGAL[kind].title} meta={meta}>
        <LegalBody kind={kind} classes={LANDING_CLASSES} />
      </LandingContentShell>
    );
  }
  return (
    <AppContentShell title={LEGAL[kind].title} meta={meta}>
      <LegalBody kind={kind} classes={APP_CLASSES} />
    </AppContentShell>
  );
}

export async function AboutPage() {
  const session = await getSession();
  if (!session) {
    return (
      <LandingContentShell title={ABOUT.title}>
        <AboutBody classes={LANDING_CLASSES} support={<LandingTipButton />} />
      </LandingContentShell>
    );
  }
  // The app's About has no page title: it opens with the lead.
  return (
    <AppContentShell>
      <AboutBody
        classes={APP_CLASSES}
        support={
          <Link href="/support" className="inline-flex h-11 items-center rounded-full bg-fg px-5 text-app">
            {landingCopy.tip.link}
          </Link>
        }
      />
    </AppContentShell>
  );
}

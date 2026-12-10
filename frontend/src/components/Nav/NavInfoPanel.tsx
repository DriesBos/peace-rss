'use client';

import { useState } from 'react';
import { navCopy } from '@/content/nav';
import { landingCopy } from '@/content/landing';
import Link from 'next/link';
import { IconWrapper } from '@/components/icons/IconWrapper/IconWrapper';
import { IconArrowShortRight } from '@/components/icons/IconArrowShortRight';
import { IconArrowShortUpRight } from '@/components/icons/IconArrowShortUpRight';
import { SupportForm } from '@/components/Support/SupportForm';
import { FeedbackForm } from '@/components/Feedback/FeedbackForm';
import { authClient } from '@/lib/authClient';
import { lastUpdateLabel } from '@/lib/updates';
import { LabelCount, NavLinkRow, NotchDivider, Note, PanelHeader } from './navUi';

const rowClass =
  'flex h-10 w-full shrink-0 items-center justify-between gap-2 rounded-(--nav-radius-item) pr-3 pl-2.5 text-body/[1.25] text-(--nav-fg)';

type Page = { href: string; label: string; withLastUpdate?: boolean };
const UPDATES: Page = { href: '/updates', label: navCopy.info.updates, withLastUpdate: true };
const TIPS: Page = { href: '/tips', label: navCopy.info.tips };
const ABOUT: Page = { href: '/about', label: navCopy.info.about };

// External links open in a new tab, so the reader stays where it was
// (mail opens the mail app). Terms and Privacy too, for now.
const CONTACT = [
  { href: 'mailto:hello@driesbos.com?subject=Komorebi Reader', label: navCopy.info.contact },
  { href: 'https://www.instagram.com/dries_bos', label: navCopy.info.instagram },
];
const LEGAL = [
  { href: '/terms', label: navCopy.info.terms },
  { href: '/privacy', label: navCopy.info.privacy },
];

function ExternalRow({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target={href.startsWith('mailto:') ? undefined : '_blank'}
      rel="noopener noreferrer"
      className={rowClass}
    >
      <span>{label}</span>
      <IconWrapper>
        <IconArrowShortUpRight />
      </IconWrapper>
    </a>
  );
}

function PageRow({ page, lastUpdate }: { page: Page; lastUpdate?: string }) {
  return (
    <Link href={page.href} className={rowClass}>
      <LabelCount label={page.label} count={page.withLastUpdate ? lastUpdate : undefined} />
      <IconWrapper>
        <IconArrowShortRight />
      </IconWrapper>
    </Link>
  );
}

/** Info tab in four groups: Updates, Tips / About, Feedback, Contact, Instagram / Donate / Terms, Privacy. Feedback and Donate push panels. */
export function NavInfoPanel() {
  const [pushed, setPushed] = useState<'support' | 'feedback' | null>(null);
  const [feedbackSent, setFeedbackSent] = useState(false);
  const openFeedback = () => {
    setFeedbackSent(false);
    setPushed('feedback');
  };
  const { data: session } = authClient.useSession();
  const lastUpdate = lastUpdateLabel();

  if (pushed === 'support') {
    // Extra bottom padding (8px with the panel's 4px) shows the panel ends here.
    return (
      <div className="flex flex-col gap-1 pb-1">
        <PanelHeader title={navCopy.info.donate} onBack={() => setPushed(null)} />
        <Note>{navCopy.supportForm.intro}</Note>
        <NotchDivider />
        <SupportForm variant="nav" />
      </div>
    );
  }
  if (pushed === 'feedback') {
    return (
      <div className="nav-type flex flex-col gap-1 pb-1">
        <PanelHeader title={feedbackSent ? navCopy.info.feedbackSent : navCopy.info.feedback} onBack={() => setPushed(null)} />
        {feedbackSent ? null : (
          <>
            <Note>{landingCopy.feedback.intro}</Note>
            <NotchDivider />
          </>
        )}
        {/* The account's email, still editable (replies may go elsewhere).
            Once sent, it returns to the Info list after 5 seconds. */}
        <FeedbackForm
          key={session?.user.email ?? ''}
          variant="nav"
          source="app"
          defaultEmail={session?.user.email ?? ''}
          onSent={() => setFeedbackSent(true)}
          onDone={() => setPushed(null)}
        />
      </div>
    );
  }

  // Groups: what's new / about Komorebi and its maker / donate / legal.
  return (
    <>
      <PageRow page={UPDATES} lastUpdate={lastUpdate} />
      <PageRow page={TIPS} />
      <NotchDivider />
      <PageRow page={ABOUT} />
      <NavLinkRow label={navCopy.info.feedback} onClick={openFeedback} />
      {CONTACT.map((link) => (
        <ExternalRow key={link.href} {...link} />
      ))}
      <NotchDivider />
      <NavLinkRow label={navCopy.info.donate} onClick={() => setPushed('support')} />
      <NotchDivider />
      {LEGAL.map((link) => (
        <ExternalRow key={link.href} {...link} />
      ))}
    </>
  );
}

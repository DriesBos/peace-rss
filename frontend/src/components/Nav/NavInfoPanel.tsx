'use client';

import { useState } from 'react';
import Link from 'next/link';
import { IconWrapper } from '@/components/icons/IconWrapper/IconWrapper';
import { IconArrowShortRight } from '@/components/icons/IconArrowShortRight';
import { IconExit } from '@/components/icons/IconExit';
import { SupportForm } from '@/components/Support/SupportForm';
import { FeedbackForm } from '@/components/Feedback/FeedbackForm';
import { authClient } from '@/lib/authClient';
import { lastUpdateLabel } from '@/lib/updates';
import { LabelCount, NavLinkRow, PanelHeader } from './navUi';

const rowClass =
  'flex h-10 w-full shrink-0 items-center justify-between gap-2 rounded-(--nav-radius-item) pr-3 pl-2.5 text-body/[1.25] text-(--nav-fg)';

const PAGES = [
  { href: '/about', label: 'About', withLastUpdate: false },
  { href: '/updates', label: 'Updates', withLastUpdate: true },
  { href: '/tips', label: 'Tips', withLastUpdate: false },
];

// Terms and Privacy open in a new tab, so the reader stays where it was.
const EXTERNAL = [
  { href: 'mailto:hello@driesbos.com?subject=Komorebi Reader', label: 'Contact' },
  { href: 'https://www.instagram.com/dries_bos', label: 'Instagram' },
  { href: '/terms', label: 'Terms' },
  { href: '/privacy', label: 'Privacy' },
];

/** Info tab: the app's own pages, Support Komorebi and Feedback (pushed panels), contact links, then Terms and Privacy. */
export function NavInfoPanel() {
  const [pushed, setPushed] = useState<'support' | 'feedback' | null>(null);
  const { data: session } = authClient.useSession();
  const lastUpdate = lastUpdateLabel();

  if (pushed === 'support') {
    // Extra bottom padding (8px with the panel's 4px) shows the panel ends here.
    return (
      <div className="flex flex-col gap-1 pb-1">
        <PanelHeader title="Support Komorebi" onBack={() => setPushed(null)} />
        <SupportForm variant="nav" />
      </div>
    );
  }
  if (pushed === 'feedback') {
    return (
      <div className="nav-type flex flex-col gap-1 pb-1">
        <PanelHeader title="Feedback" onBack={() => setPushed(null)} />
        {/* The account's email, still editable (replies may go elsewhere). */}
        <FeedbackForm key={session?.user.email ?? ''} variant="nav" source="app" defaultEmail={session?.user.email ?? ''} />
      </div>
    );
  }

  return (
    <>
      {PAGES.map((page) => (
        <Link key={page.href} href={page.href} className={rowClass}>
          <LabelCount
            label={page.label}
            count={page.withLastUpdate ? lastUpdate : undefined}
          />
          <IconWrapper>
            <IconArrowShortRight />
          </IconWrapper>
        </Link>
      ))}
      <NavLinkRow label="Support Komorebi" onClick={() => setPushed('support')} />
      <NavLinkRow label="Feedback" onClick={() => setPushed('feedback')} />
      {EXTERNAL.map((link) => (
        <a
          key={link.href}
          href={link.href}
          target={link.href.startsWith('mailto:') ? undefined : '_blank'}
          rel="noopener noreferrer"
          className={rowClass}
        >
          <span>{link.label}</span>
          <IconWrapper variant="small">
            <IconExit />
          </IconWrapper>
        </a>
      ))}
    </>
  );
}

'use client';

import { useState } from 'react';
import Link from 'next/link';
import { IconWrapper } from '@/components/icons/IconWrapper/IconWrapper';
import { IconArrowShortRight } from '@/components/icons/IconArrowShortRight';
import { IconExit } from '@/components/icons/IconExit';
import { SupportForm } from '@/components/Support/SupportForm';
import { lastUpdateLabel } from '@/lib/updates';
import { LabelCount, NavLinkRow, PanelHeader } from './navUi';

const rowClass =
  'flex h-10 w-full shrink-0 items-center justify-between gap-2 rounded-(--nav-radius-item) pr-3 pl-2.5 text-body/[1.25] text-(--nav-fg)';

const PAGES = [
  { href: '/about', label: 'About', withLastUpdate: false },
  { href: '/updates', label: 'Updates', withLastUpdate: true },
  { href: '/tips', label: 'Tips', withLastUpdate: false },
];

const EXTERNAL = [
  { href: 'mailto:hello@driesbos.com?subject=Komorebi Reader', label: 'Contact' },
  { href: 'https://www.instagram.com/dries_bos', label: 'Instagram' },
];

/** Info tab: the app's own pages, Support Komorebi (pushed panel), then contact links. */
export function NavInfoPanel() {
  const [supporting, setSupporting] = useState(false);
  const lastUpdate = lastUpdateLabel();

  if (supporting) {
    // Extra bottom padding (8px with the panel's 4px) shows the panel ends here.
    return (
      <div className="flex flex-col gap-1 pb-1">
        <PanelHeader title="Support Komorebi" onBack={() => setSupporting(false)} />
        <SupportForm variant="nav" />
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
      <NavLinkRow label="Support Komorebi" onClick={() => setSupporting(true)} />
      {EXTERNAL.map((link) => (
        <a
          key={link.href}
          href={link.href}
          target={link.href.startsWith('http') ? '_blank' : undefined}
          rel="noreferrer"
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

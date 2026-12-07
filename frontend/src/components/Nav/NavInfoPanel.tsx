'use client';

import Link from 'next/link';
import { IconWrapper } from '@/components/icons/IconWrapper/IconWrapper';
import { IconArrowShortRight } from '@/components/icons/IconArrowShortRight';
import { IconExit } from '@/components/icons/IconExit';
import { lastUpdateLabel } from '@/lib/updates';
import { LabelCount } from './navUi';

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

/** Info tab: the app's own pages, then contact links. */
export function NavInfoPanel() {
  const lastUpdate = lastUpdateLabel();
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

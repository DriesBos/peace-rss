'use client';

import { createPortal } from 'react-dom';
import { readerCopy } from '@/content/reader';
import { useRouter } from 'next/navigation';
import { NavDock } from '@/components/Nav/NavDock';
import { useHideOnScroll } from '@/hooks/useHideOnScroll';
import { useHydrated } from '@/hooks/useHydrated';

export type BackButtonProps = {
  /** Where the back arrow goes. Defaults to the home feed. */
  href?: string;
  ariaLabel?: string;
};

/**
 * Floating dock for secondary pages (About, Updates, Tips, Notifications):
 * back arrow + burger, same as in an article. The burger returns home with
 * the menu open, since the menu needs the feed's data.
 */
export function BackButton({
  href = '/',
  ariaLabel = readerCopy.pages.backToHome,
}: BackButtonProps) {
  const router = useRouter();
  const backHidden = useHideOnScroll(true);
  const hydrated = useHydrated();

  if (!hydrated) return null;
  const portalTarget = document.body;

  return createPortal(
    <NavDock
      back={{ label: ariaLabel, onBack: () => router.push(href) }}
      backHidden={backHidden}
      onOpen={() => router.push('/?menu=open')}
    />,
    portalTarget,
  );
}

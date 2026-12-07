'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { NavDock } from '@/components/Nav/NavMenu';
import { useHideOnScroll } from '@/hooks/useHideOnScroll';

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
  ariaLabel = 'Back to home',
}: BackButtonProps) {
  const router = useRouter();
  const backHidden = useHideOnScroll(true);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setPortalTarget(document.body);
  }, []);

  if (!portalTarget) return null;

  return createPortal(
    <NavDock
      back={{ label: ariaLabel, onBack: () => router.push(href) }}
      backHidden={backHidden}
      onOpen={() => router.push('/?menu=open')}
    />,
    portalTarget,
  );
}

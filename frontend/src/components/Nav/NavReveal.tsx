'use client';

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { gsap } from 'gsap';
import { NAV_MORPH_DURATION } from '@/lib/nav/menuMorph';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { usePanelResize } from './panelResize';

const FADE_IN = 0.25;
const FADE_IN_DELAY = NAV_MORPH_DURATION * 0.1;
const FADE_OUT = 0.15;

/**
 * Content that opens and closes inside a menu panel (a tag's feed list, the
 * Add feed choices): height and opacity tween with the menu's morph timing,
 * and the menu's glass follows the height.
 */
export function NavReveal({
  open,
  children,
  className = 'flex flex-col gap-1 pt-1',
}: {
  open: boolean;
  children: ReactNode;
  /** Classes for the inner wrapper. */
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  const reducedMotion = usePrefersReducedMotion();
  const followPanel = usePanelResize();
  const wasOpen = useRef(open);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || wasOpen.current === open) return;
    const appearing = !wasOpen.current && !node.style.height;
    wasOpen.current = open;
    gsap.killTweensOf(node);
    if (reducedMotion) {
      gsap.set(node, { clearProps: 'height,opacity' });
      // Unmount right away when there's no collapse animation to wait for.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (!open) setMounted(false);
      return;
    }
    // From wherever it is (mid-tween included) to its full or zero height.
    const from = appearing ? 0 : node.offsetHeight;
    const to = open ? node.scrollHeight : 0;
    followPanel(NAV_MORPH_DURATION, to - from);
    gsap.fromTo(
      node,
      { height: from },
      {
        height: to,
        duration: NAV_MORPH_DURATION,
        ease: 'expo.out',
        onComplete: () => {
          if (open) gsap.set(node, { clearProps: 'height' });
          else setMounted(false);
        },
      },
    );
    if (appearing) gsap.set(node, { opacity: 0 });
    gsap.to(node, {
      opacity: open ? 1 : 0,
      duration: open ? FADE_IN : FADE_OUT,
      delay: open ? FADE_IN_DELAY : 0,
      ease: 'power1.out',
    });
  }, [open, reducedMotion, followPanel]);

  if (!mounted) return null;
  return (
    <div ref={ref} className="overflow-hidden" inert={!open}>
      <div className={className}>{children}</div>
    </div>
  );
}

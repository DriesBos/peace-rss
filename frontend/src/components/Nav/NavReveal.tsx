'use client';

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { gsap } from 'gsap';
import { NAV_MORPH_DURATION } from '@/lib/nav/menuMorph';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { usePanelResize } from './panelResize';
import { rectCover, revealCovered } from './coverReveal';

/**
 * Content that opens and closes inside a menu panel (a tag's feed list, the
 * Add feed choices): height tweens with the menu's morph timing, the menu's
 * glass follows the height, and each row fades in once the growing height
 * uncovers it (out bottom row first when closing): see coverReveal.ts.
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
    // Rows under the current height show; closing, all fade, farthest first.
    const revealRows = () => {
      const box = node.getBoundingClientRect();
      const rows = Array.from(node.firstElementChild?.children ?? []).filter(
        (row): row is HTMLElement => row instanceof HTMLElement,
      );
      revealCovered(rows, {
        open,
        animate: !reducedMotion,
        covered: rectCover({
          left: box.left - 8,
          right: box.right + 8,
          top: box.top - 8,
          bottom: box.bottom + 8,
        }),
        origin: { x: box.left, y: box.top },
      });
    };
    if (reducedMotion) {
      gsap.set(node, { clearProps: 'height,opacity' });
      revealRows();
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
        onUpdate: revealRows,
        onComplete: () => {
          revealRows();
          if (open) gsap.set(node, { clearProps: 'height' });
          else setMounted(false);
        },
      },
    );
    revealRows();
  }, [open, reducedMotion, followPanel]);

  if (!mounted) return null;
  return (
    <div ref={ref} className="overflow-hidden" inert={!open}>
      <div className={className}>{children}</div>
    </div>
  );
}

'use client';

import { useLayoutEffect, useRef } from 'react';
import { gsap } from 'gsap';

// The same organic fade as an article opening.
const FADE_SECONDS = 0.45;

// The first page of a visit is already painted by the server: fading it
// would blank it for a moment. Only later, client-side navigations fade in.
let hasShownFirstPage = false;

/**
 * Re-mounted by Next.js on every navigation, so each page (About, Updates,
 * Tips, back to the reader…) fades in. The floating nav and the back button
 * are portalled to <body>, outside this wrapper, so they don't fade.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!hasShownFirstPage) {
      hasShownFirstPage = true;
      return;
    }
    if (!node) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const tween = gsap.fromTo(
      node,
      { opacity: 0 },
      {
        opacity: 1,
        duration: FADE_SECONDS,
        ease: 'power2.out',
        // Leave no inline opacity behind once faded in.
        clearProps: 'opacity',
      },
    );
    return () => {
      tween.kill();
    };
  }, []);

  return (
    <div ref={ref} className="min-h-[inherit]">
      {children}
    </div>
  );
}

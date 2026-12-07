'use client';

import { useEffect, useState } from 'react';
import { NAV_MORPH_DURATION } from '@/lib/nav/menuMorph';

/** Continuous scroll down (px) before the back button hides. */
const HIDE_AFTER = 80;
/** Scroll up (px) before it shows again; stops flicker on tiny scrolls. */
const SHOW_AFTER = 24;
/** Always shown this close to the top of the page (px). */
const TOP_ZONE = 40;
/** No new toggle while the dock is still morphing from the last one (ms). */
const SETTLE_MS = NAV_MORPH_DURATION * 1000 + 100;

/**
 * Hides the dock's back button while the page scrolls down and shows it again
 * on scroll up, near the top, and near the bottom (where the article footer
 * is). Reads the document scroll; the rubber-band bounce on iOS is ignored.
 */
export function useHideOnScroll(enabled: boolean, bottomZone = 320): boolean {
  const [hidden, setHidden] = useState(false);
  // Every time it is enabled again, it starts shown.
  const [wasEnabled, setWasEnabled] = useState(enabled);
  if (enabled !== wasEnabled) {
    setWasEnabled(enabled);
    if (enabled) setHidden(false);
  }

  useEffect(() => {
    if (!enabled) return;
    let state = false;
    let lastY = Math.max(0, window.scrollY);
    let anchor = lastY;
    let dir = 0;
    let lastToggle = -Infinity;
    let frame = 0;
    let retry = 0;

    const evaluate = () => {
      frame = 0;
      const root = document.documentElement;
      const max = Math.max(0, root.scrollHeight - window.innerHeight);
      // Clamp, so the bounce past either end reads as no movement.
      const y = Math.min(Math.max(window.scrollY, 0), max);
      const delta = y - lastY;
      lastY = y;

      let next = state;
      if (y <= TOP_ZONE || y >= max - bottomZone) {
        next = false;
      } else if (delta !== 0) {
        const d = delta > 0 ? 1 : -1;
        if (d !== dir) {
          dir = d;
          anchor = y - delta;
        }
        const run = Math.abs(y - anchor);
        if (d > 0 && run >= HIDE_AFTER) next = true;
        if (d < 0 && run >= SHOW_AFTER) next = false;
      }
      if (next === state) return;

      const wait = lastToggle + SETTLE_MS - performance.now();
      if (wait > 0) {
        // Still morphing: look again once it has settled.
        window.clearTimeout(retry);
        retry = window.setTimeout(evaluate, wait);
        return;
      }
      state = next;
      lastToggle = performance.now();
      anchor = y;
      setHidden(next);
    };

    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(evaluate);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(frame);
      window.clearTimeout(retry);
    };
  }, [enabled, bottomZone]);

  return enabled && hidden;
}

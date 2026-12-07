'use client';

import { useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { NAV_MORPH_DURATION } from '@/lib/nav/menuMorph';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

/**
 * A number that eases to `target` with GSAP (expo.out, the nav's morph
 * timing) and re-renders on every frame. Instant with reduced motion.
 * Starts at `target` on mount, so nothing animates on first paint.
 */
export function useTweenedNumber(target: number, duration = NAV_MORPH_DURATION): number {
  const reducedMotion = usePrefersReducedMotion();
  const [value, setValue] = useState(target);
  const proxy = useRef({ value: target });

  useEffect(() => {
    const tween = gsap.to(proxy.current, {
      value: target,
      duration: reducedMotion ? 0 : duration,
      ease: 'expo.out',
      onUpdate: () => setValue(proxy.current.value),
    });
    return () => {
      tween.kill();
    };
  }, [target, duration, reducedMotion]);

  return value;
}

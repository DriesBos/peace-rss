'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';

/** Scroll speed in px per second, and the space between loops. */
const SPEED = 30;
const GAP = 40;

/**
 * One line of text. Fits: shown as is. Too long: while `active`, it scrolls
 * right to left in an endless loop (after `delay` ms) with soft edges;
 * otherwise, and with reduced motion, it ends in an ellipsis.
 */
export function MarqueeText({
  text,
  active = true,
  delay = 0,
  className,
}: {
  text: string;
  active?: boolean;
  delay?: number;
  className?: string;
}) {
  const reducedMotion = usePrefersReducedMotion();
  const boxRef = useRef<HTMLSpanElement | null>(null);
  const runRef = useRef<HTMLSpanElement | null>(null);
  const firstRef = useRef<HTMLSpanElement | null>(null);
  const [overflows, setOverflows] = useState(false);

  useLayoutEffect(() => {
    const box = boxRef.current;
    const first = firstRef.current;
    if (!box || !first) return;
    const measure = () => setOverflows(first.scrollWidth > box.clientWidth + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [text]);

  const scrolling = overflows && active && !reducedMotion;

  useLayoutEffect(() => {
    const run = runRef.current;
    const first = firstRef.current;
    if (!run || !first || !scrolling) return;
    const distance = first.scrollWidth + GAP;
    const animation = run.animate(
      [{ transform: 'translateX(0)' }, { transform: `translateX(-${distance}px)` }],
      {
        duration: (distance / SPEED) * 1000,
        delay,
        iterations: Infinity,
        easing: 'linear',
      },
    );
    return () => animation.cancel();
  }, [scrolling, text, delay]);

  return (
    <span
      ref={boxRef}
      className={cn(
        // iOS text autosizing enlarges long single lines (one title came out
        // bigger than another); a capped height and 100% adjust switch it off.
        'block max-h-[2em] w-full overflow-hidden whitespace-nowrap [-webkit-text-size-adjust:100%] [text-size-adjust:100%]',
        scrolling &&
          '[mask-image:linear-gradient(90deg,transparent,#000_6px,#000_calc(100%-16px),transparent)]',
        className,
      )}
    >
      <span ref={runRef} className={cn('inline-flex', !scrolling && 'w-full')}>
        <span ref={firstRef} className={cn(!scrolling && 'min-w-0 truncate')}>
          {text}
        </span>
        {scrolling ? (
          <span aria-hidden style={{ paddingLeft: GAP }}>
            {text}
          </span>
        ) : null}
      </span>
    </span>
  );
}

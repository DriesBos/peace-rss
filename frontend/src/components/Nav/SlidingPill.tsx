'use client';

import { useLayoutEffect, useRef, useState } from 'react';

type PillBox = { x: number; y: number; width: number; height: number };

/**
 * One selected background per option group that glides to the active option
 * (marked with data-pill-active) instead of each option drawing its own.
 * Give the group `relative` and its options `relative` so they sit above it.
 * `activeKey` is the selected value: the pill moves when it changes.
 */
export function useSlidingPill<T extends HTMLElement>(activeKey: string) {
  const groupRef = useRef<T>(null);
  const [box, setBox] = useState<PillBox | null>(null);

  useLayoutEffect(() => {
    const group = groupRef.current;
    if (!group) return;
    const measure = () => {
      const active = group.querySelector<HTMLElement>('[data-pill-active]');
      setBox(
        active
          ? {
              x: active.offsetLeft,
              y: active.offsetTop,
              width: active.offsetWidth,
              height: active.offsetHeight,
            }
          : null,
      );
    };
    measure();
    // Type size, font or panel width changes move the options too.
    const observer = new ResizeObserver(measure);
    observer.observe(group);
    for (const child of group.querySelectorAll('button')) observer.observe(child);
    return () => observer.disconnect();
  }, [activeKey]);

  return { groupRef, box };
}

/**
 * The moving background. Rendered only once measured, so it appears in place
 * and only slides on later changes. Reduced motion: it jumps.
 */
export function SlidingPill({ box }: { box: PillBox | null }) {
  if (!box) return null;
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute top-0 left-0 rounded-full bg-(--nav-selected) transition-[transform,width,height] duration-(--duration-base) ease-out motion-reduce:transition-none"
      style={{
        transform: `translate(${box.x}px, ${box.y}px)`,
        width: box.width,
        height: box.height,
      }}
    />
  );
}

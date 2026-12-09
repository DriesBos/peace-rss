'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn';

type Place = { left: number; top?: number; bottom?: number };

const CARD_WIDTH = 220;
const EDGE = 8;

/**
 * A very small question mark in a neutral circle, placed right after a
 * label. Press it and a helper card opens next to it; a press anywhere else,
 * Escape or scrolling closes it. With a mouse, hovering the mark shows the
 * card too. The mark is 14px, the press area 28px (negative margins keep the
 * row's height and spacing as they were).
 *
 * `label` is the button's accessible name ("About Spread"); `text` is the
 * card's copy, where a line break starts a new line. Both come from
 * src/content. `tone="nav"` is for the floating nav's glass. Never put it
 * inside a <label>.
 */
export function HelpIcon({
  label,
  text,
  tone = 'page',
  className,
}: {
  label: string;
  text: string;
  tone?: 'page' | 'nav';
  className?: string;
}) {
  const [place, setPlace] = useState<Place | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  // Opened by a mouse hover: leaving closes it, a click keeps it.
  const hovered = useRef(false);
  const open = place !== null;

  useEffect(() => {
    if (!open) return;
    const close = () => setPlace(null);
    const onDown = (event: PointerEvent) => {
      if (event.target instanceof Node && buttonRef.current?.contains(event.target)) return;
      close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', close, { capture: true, passive: true });
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', close, { capture: true });
      window.removeEventListener('resize', close);
    };
  }, [open]);

  const show = () => {
    const box = buttonRef.current?.getBoundingClientRect();
    if (!box) return;
    const left = Math.max(EDGE, Math.min(box.left + 3, window.innerWidth - CARD_WIDTH - EDGE));
    // Below the mark, or above it in the lower part of the screen.
    setPlace(
      box.bottom > window.innerHeight * 0.7
        ? { left, bottom: window.innerHeight - box.top }
        : { left, top: box.bottom },
    );
  };
  const toggle = () => {
    if (open && !hovered.current) setPlace(null);
    else show();
    hovered.current = false;
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={toggle}
        onPointerEnter={(event) => {
          if (event.pointerType !== 'mouse' || open) return;
          hovered.current = true;
          show();
        }}
        onPointerLeave={() => {
          if (!hovered.current) return;
          hovered.current = false;
          setPlace(null);
        }}
        className={cn(
          'group/help -mx-1.5 -my-1.75 grid size-7 shrink-0 cursor-pointer place-items-center',
          tone === 'nav' ? 'text-(--nav-fg)' : 'text-fg',
          className,
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'grid size-3.5 place-items-center rounded-full text-[10px]/none font-semibold tracking-normal transition-colors',
            tone === 'nav'
              ? open
                ? 'bg-(--nav-fg) text-app'
                : 'bg-[color-mix(in_srgb,var(--nav-fg)_10%,transparent)] group-hover/help:bg-(--nav-fg) group-hover/help:text-app'
              : open
                ? 'bg-fg text-app'
                : 'bg-(--card-fill) group-hover/help:bg-fg group-hover/help:text-app',
          )}
        >
          ?
        </span>
      </button>
      {/* On <body>: inside the nav, a fixed box would be placed and clipped by the glass. */}
      {place
        ? createPortal(
            <div
              role="tooltip"
              style={place}
              className="pointer-events-none fixed z-(--z-nav) max-w-55 rounded-[8px] bg-fg px-2.5 py-2 font-sans text-[12px]/[1.35] font-normal tracking-normal whitespace-pre-line text-app normal-case"
            >
              {text}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

import { useEffect, useState } from 'react';

// Below this, a visual viewport change is the browser toolbar, not a keyboard.
const KEYBOARD_MIN_PX = 120;

/**
 * Tracks the on-screen keyboard through `visualViewport` and exposes it as
 * CSS variables on <html>, so fixed UI can sit above it (iOS Safari overlays
 * the keyboard instead of resizing the layout):
 * - `--keyboard-inset`: how much of the layout viewport's bottom is hidden.
 * - `--visual-height`: the visible height while the keyboard is open.
 * Both are removed while no keyboard is open, so `var(--x, fallback)` applies.
 * Returns whether the keyboard is open.
 */
export function useKeyboardInset(enabled = true): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!enabled || !viewport) return;
    const root = document.documentElement;
    let frame = 0;

    const clear = () => {
      root.style.removeProperty('--keyboard-inset');
      root.style.removeProperty('--visual-height');
      setOpen(false);
    };
    const update = () => {
      frame = 0;
      const inset = Math.round(
        window.innerHeight - viewport.height - viewport.offsetTop,
      );
      if (inset < KEYBOARD_MIN_PX) {
        clear();
        return;
      }
      root.style.setProperty('--keyboard-inset', `${inset}px`);
      root.style.setProperty('--visual-height', `${Math.round(viewport.height)}px`);
      setOpen(true);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    update();
    viewport.addEventListener('resize', schedule);
    viewport.addEventListener('scroll', schedule);
    return () => {
      viewport.removeEventListener('resize', schedule);
      viewport.removeEventListener('scroll', schedule);
      if (frame) cancelAnimationFrame(frame);
      clear();
    };
  }, [enabled]);
  return enabled && open;
}

/**
 * Where the feed was left: the window's scroll, plus one card and how far it
 * sat from the top of the screen. Restoring scrolls back to the pixel first,
 * then lines the card up again, so the spot survives cards above it changing
 * height (a stack moving on to its next post, a thumbnail loading).
 */
export type FeedScrollMark = {
  y: number;
  selector: string | null;
  top: number | null;
};

export function markFeedScroll(selector: string | null): FeedScrollMark {
  const el = selector ? document.querySelector(selector) : null;
  return {
    y: window.scrollY,
    selector: el ? selector : null,
    top: el ? el.getBoundingClientRect().top : null,
  };
}

/** The list is virtualized and measures rows after a scroll: a few passes. */
const ALIGN_PASSES = 3;

/** Returns a cancel function (for an effect cleanup). */
export function restoreFeedScroll(mark: FeedScrollMark): () => void {
  // 'instant': the page sets scroll-behavior: smooth.
  window.scrollTo({ top: mark.y, left: 0, behavior: 'instant' });
  const { selector, top } = mark;
  if (!selector || top === null) return () => {};

  let expected = window.scrollY;
  let passes = 0;
  let frame = 0;
  const align = () => {
    // Someone else scrolled (the reader, or a filter going to the top): stop.
    if (Math.abs(window.scrollY - expected) > 1) return;
    const el = document.querySelector(selector);
    if (el) {
      const delta = el.getBoundingClientRect().top - top;
      if (Math.abs(delta) > 1) {
        window.scrollBy({ top: delta, left: 0, behavior: 'instant' });
        expected = window.scrollY;
      }
    }
    passes += 1;
    if (passes < ALIGN_PASSES) frame = window.requestAnimationFrame(align);
  };
  frame = window.requestAnimationFrame(align);
  return () => window.cancelAnimationFrame(frame);
}

export const entryCardSelector = (entryId: number) =>
  `[data-entry-id="${entryId}"]`;
export const feedCardSelector = (feedId: number) =>
  `[data-feed-id="${feedId}"]`;

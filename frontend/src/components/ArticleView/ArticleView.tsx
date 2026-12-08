'use client';

import { useLayoutEffect, useRef, type RefObject } from 'react';
import { readerCopy } from '@/content/reader';
import { gsap } from 'gsap';
import { cn } from '@/lib/cn';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import {
  markFeedScroll,
  restoreFeedScroll,
  type FeedScrollMark,
} from '@/lib/scrollAnchor';

/**
 * Where the article is in its open/close fade.
 *   closed   nothing rendered, the feed is the page
 *   opening  the article is the page (feed hidden) and fades in
 *   open     the article is the page
 *   closing  the article fades out where it was read; then the feed
 *            comes back at its old scroll position
 *
 * The article is always in normal flow, scrolled by the window. It is never
 * a full-screen fixed layer: iOS 26 Safari paints its status bar and toolbar
 * areas solid (and stops drawing content under them) when a fixed element
 * covers the screen edges, which cut the article off at top and bottom.
 */
export type ArticlePhase = 'closed' | 'opening' | 'open' | 'closing';

const OPEN_DURATION_SECONDS = 0.35;
const CLOSE_DURATION_SECONDS = 0.25;

type ArticleViewProps = {
  isOpen: boolean;
  phase: ArticlePhase;
  onPhaseChange: (phase: ArticlePhase) => void;
  onAfterClose?: () => void;
  ariaLabel?: string;
  /** Focused when the article has opened. */
  focusRef?: RefObject<HTMLElement | null>;
  /** The opened post's card in the feed: lined up again on close. */
  anchorSelector?: string | null;
  children: React.ReactNode;
};

const getWindow = () => (typeof window === 'undefined' ? null : window);

export function ArticleView({
  isOpen,
  phase,
  onPhaseChange,
  onAfterClose,
  ariaLabel = readerCopy.article.label,
  focusRef,
  anchorSelector = null,
  children,
}: ArticleViewProps) {
  const reducedMotion = usePrefersReducedMotion();
  const shellRef = useRef<HTMLDivElement | null>(null);
  /** True while an open starts from nothing (not from a close in progress). */
  const freshOpenRef = useRef(false);
  /** True from the end of a close until the feed's scroll is restored. */
  const restoreFeedRef = useRef(false);
  /** Where the feed was when the article opened. */
  const feedScrollRef = useRef<FeedScrollMark | null>(null);
  const anchorSelectorRef = useRef(anchorSelector);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  // Latest callbacks, so a parent re-render doesn't restart a fade.
  const onPhaseChangeRef = useRef(onPhaseChange);
  const onAfterCloseRef = useRef(onAfterClose);
  useLayoutEffect(() => {
    onPhaseChangeRef.current = onPhaseChange;
    onAfterCloseRef.current = onAfterClose;
    anchorSelectorRef.current = anchorSelector;
  });

  // Open and close requests move the phase on. Each change is one commit,
  // so the feed (hidden or shown by the parent) and the article switch
  // together, before the browser paints.
  useLayoutEffect(() => {
    const win = getWindow();
    if (!win) return;
    if (isOpen && (phase === 'closed' || phase === 'closing')) {
      freshOpenRef.current = phase === 'closed';
      if (phase === 'closed') {
        feedScrollRef.current = markFeedScroll(anchorSelectorRef.current);
        returnFocusRef.current =
          document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
      }
      onPhaseChange('opening');
      return;
    }
    if (!isOpen && (phase === 'open' || phase === 'opening')) {
      onPhaseChange('closing');
    }
  }, [isOpen, phase, onPhaseChange]);

  // Scroll work for the phase just committed.
  useLayoutEffect(() => {
    const win = getWindow();
    if (!win) return;
    // 'instant': the page sets scroll-behavior: smooth.
    if (phase === 'opening' && freshOpenRef.current) {
      win.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      return;
    }
    if (phase === 'open') {
      focusRef?.current?.focus({ preventScroll: true });
      return;
    }
    if (phase === 'closed' && restoreFeedRef.current) {
      // The feed is back in the page: put it where it was left, with the
      // opened post's card where it was on screen.
      restoreFeedRef.current = false;
      const mark = feedScrollRef.current;
      if (mark) return restoreFeedScroll(mark);
    }
  }, [phase, focusRef]);

  // The fades.
  useLayoutEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    if (phase === 'opening') {
      gsap.killTweensOf(shell);
      if (freshOpenRef.current) gsap.set(shell, { opacity: 0 });
      const tween = gsap.to(shell, {
        opacity: 1,
        duration: reducedMotion ? 0 : OPEN_DURATION_SECONDS,
        ease: 'power2.out',
        onComplete: () => onPhaseChangeRef.current('open'),
      });
      return () => {
        tween.kill();
      };
    }
    if (phase === 'closing') {
      gsap.killTweensOf(shell);
      const tween = gsap.to(shell, {
        opacity: 0,
        duration: reducedMotion ? 0 : CLOSE_DURATION_SECONDS,
        ease: 'power2.in',
        onComplete: () => {
          restoreFeedRef.current = true;
          onPhaseChangeRef.current('closed');
          onAfterCloseRef.current?.();
          const previous = returnFocusRef.current;
          returnFocusRef.current = null;
          if (previous && document.contains(previous)) {
            previous.focus({ preventScroll: true });
          }
        },
      });
      return () => {
        tween.kill();
      };
    }
    if (phase === 'open') {
      gsap.set(shell, { opacity: 1 });
    }
  }, [phase, reducedMotion]);

  if (phase === 'closed') return null;

  return (
    <div
      ref={shellRef}
      className={cn('relative bg-app outline-none')}
      data-phase={phase}
      role="region"
      aria-label={ariaLabel}
    >
      <div className="relative flex flex-col gap-section pt-page-top select-auto">
        {children}
      </div>
    </div>
  );
}

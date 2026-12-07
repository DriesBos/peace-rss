'use client';

import { useLayoutEffect, useRef, type RefObject } from 'react';
import { gsap } from 'gsap';
import { cn } from '@/lib/cn';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';

/**
 * Where the article is in its open/close fade.
 *   closed   nothing rendered, the feed is the page
 *   opening  the article fades in as a fixed layer over the feed
 *   open     the article is the page: in normal flow, scrolled by the window,
 *            so iOS runs it under the status bar like the feed. The feed is
 *            hidden (but stays mounted) while this phase lasts.
 *   closing  the article is a fixed layer again (at the same scroll
 *            position), fading out over the feed restored underneath
 */
export type ArticlePhase = 'closed' | 'opening' | 'open' | 'closing';

const OPEN_DURATION_SECONDS = 0.45;
const CLOSE_DURATION_SECONDS = 0.35;

type ArticleViewProps = {
  isOpen: boolean;
  phase: ArticlePhase;
  onPhaseChange: (phase: ArticlePhase) => void;
  onAfterClose?: () => void;
  ariaLabel?: string;
  /** Focused when the article has opened. */
  focusRef?: RefObject<HTMLElement | null>;
  children: React.ReactNode;
};

const getWindow = () => (typeof window === 'undefined' ? null : window);

export function ArticleView({
  isOpen,
  phase,
  onPhaseChange,
  onAfterClose,
  ariaLabel = 'Article',
  focusRef,
  children,
}: ArticleViewProps) {
  const reducedMotion = usePrefersReducedMotion();
  const shellRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  /** True while an open starts from nothing (not from a close in progress). */
  const freshOpenRef = useRef(false);
  /** Feed scroll position when the article opened. */
  const feedScrollRef = useRef(0);
  /** Article scroll position when it started closing. */
  const articleScrollRef = useRef(0);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  // Latest callbacks, so a parent re-render doesn't restart a fade.
  const onPhaseChangeRef = useRef(onPhaseChange);
  const onAfterCloseRef = useRef(onAfterClose);
  useLayoutEffect(() => {
    onPhaseChangeRef.current = onPhaseChange;
    onAfterCloseRef.current = onAfterClose;
  });

  // Open and close requests move the phase on. Each change is one commit,
  // so the feed (hidden or shown by the parent) and the article's layout
  // switch together, before the browser paints.
  useLayoutEffect(() => {
    const win = getWindow();
    if (!win) return;
    if (isOpen && (phase === 'closed' || phase === 'closing')) {
      freshOpenRef.current = phase === 'closed';
      if (phase === 'closed') {
        feedScrollRef.current = win.scrollY;
        returnFocusRef.current =
          document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
      }
      articleScrollRef.current = 0;
      onPhaseChange('opening');
      return;
    }
    if (!isOpen && (phase === 'open' || phase === 'opening')) {
      articleScrollRef.current = phase === 'open' ? win.scrollY : 0;
      onPhaseChange('closing');
    }
  }, [isOpen, phase, onPhaseChange]);

  // Layout work for the phase just committed.
  useLayoutEffect(() => {
    const win = getWindow();
    const content = contentRef.current;
    if (!win) return;
    if (phase === 'opening' && content) {
      content.style.transform = '';
      return;
    }
    if (phase === 'open') {
      if (content) content.style.transform = '';
      // 'instant': the page sets scroll-behavior: smooth.
      win.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      focusRef?.current?.focus({ preventScroll: true });
      return;
    }
    if (phase === 'closing') {
      // Keep the article where it was read, now as a fixed layer...
      if (content && articleScrollRef.current) {
        content.style.transform = `translateY(${-articleScrollRef.current}px)`;
      }
      // ...and put the feed, back in the page, where it was left.
      win.scrollTo({
        top: feedScrollRef.current,
        left: 0,
        behavior: 'instant',
      });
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
        ease: 'power2.inOut',
        onComplete: () => {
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

  const isLayer = phase !== 'open';

  return (
    <div
      ref={shellRef}
      className={cn(
        'bg-app outline-none',
        isLayer
          ? // A layer over the feed while fading; padded like <main> so the
            // content sits exactly where it does in the page.
            'fixed inset-0 z-(--z-panel) overflow-hidden pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]'
          : 'relative',
      )}
      data-phase={phase}
      role="region"
      aria-label={ariaLabel}
    >
      <div
        ref={contentRef}
        className="relative flex min-h-dvh flex-col gap-section pt-page-top select-auto"
      >
        {children}
      </div>
    </div>
  );
}

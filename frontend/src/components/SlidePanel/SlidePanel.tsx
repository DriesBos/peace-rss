'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { gsap } from 'gsap';
import { useGSAP } from '@gsap/react';
import { cn } from '@/lib/cn';
import { Button } from '@/components/Button/Button';
import { IconArrowLeft } from '@/components/icons/IconArrowLeft';
import { useDisableScroll } from '@/hooks/useDisableScroll';
import { IconWrapper } from '@/components/icons/IconWrapper/IconWrapper';
import { useKeydown } from '@/hooks/useKeydown';
import { MainKomorebiLayer } from '@/components/MainKomorebiLayer/MainKomorebiLayer';
import { trapTabFocus } from '@/lib/focusTrap';

gsap.registerPlugin(useGSAP);

const OPEN_DURATION_SECONDS = 0.42;
const CLOSE_DURATION_SECONDS = 0.32;
const OVERLAY_DURATION_SECONDS = 0.2;

function getClosedPanelOffset(panel: HTMLDivElement) {
  const rectWidth = panel.getBoundingClientRect().width;

  if (rectWidth > 0) {
    return Math.ceil(rectWidth);
  }

  if (typeof window !== 'undefined') {
    return Math.ceil(window.visualViewport?.width ?? window.innerWidth);
  }

  return 0;
}

type SlidePanelProps = {
  isOpen: boolean;
  onClose: () => void;
  onAfterClose?: () => void;
  ariaLabel?: string;
  children: React.ReactNode;
  scrollContainerRef?: RefObject<HTMLDivElement | null>;
};

export function SlidePanel({
  isOpen,
  onClose,
  onAfterClose,
  ariaLabel = 'Detail panel',
  children,
  scrollContainerRef,
}: SlidePanelProps) {
  const [isPresent, setIsPresent] = useState(isOpen);
  useDisableScroll(isOpen || isPresent);

  const [portalTarget, setPortalTarget] = useState<Element | null>(null);
  const [isA11yHidden, setIsA11yHidden] = useState(!isOpen);
  const [isHeaderStuck, setIsHeaderStuck] = useState(false);

  const overlayRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const internalContainerRef = useRef<HTMLDivElement | null>(null);
  const containerRef = scrollContainerRef ?? internalContainerRef;
  const headerRef = useRef<HTMLDivElement | null>(null);
  const previouslyFocusedElementRef = useRef<HTMLElement | null>(null);
  const hasCapturedFocusRef = useRef(false);
  const hasPrimedEntranceRef = useRef(false);

  useEffect(() => {
    if (typeof document === 'undefined') return;

    let cancelled = false;
    const schedule =
      typeof queueMicrotask === 'function'
        ? queueMicrotask
        : (callback: () => void) => Promise.resolve().then(callback);

    schedule(() => {
      if (cancelled) return;
      setPortalTarget(document.getElementById('modal-root') ?? document.body);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const restoreFocus = useCallback(() => {
    if (typeof document === 'undefined') return;

    const previous = previouslyFocusedElementRef.current;
    const active = document.activeElement;
    const container = containerRef.current;

    const activeIsInsidePanel =
      container &&
      active instanceof HTMLElement &&
      (active === container || container.contains(active));

    if (activeIsInsidePanel && active instanceof HTMLElement) {
      active.blur();
    }

    if (
      previous &&
      typeof previous.focus === 'function' &&
      document.contains(previous)
    ) {
      previous.focus({ preventScroll: true });
    }
  }, [containerRef]);

  const requestClose = useCallback(() => {
    restoreFocus();
    onClose();
  }, [onClose, restoreFocus]);

  const shouldRender = isOpen || isPresent;

  const syncHeaderStickyState = useCallback(() => {
    const container = containerRef.current;
    const header = headerRef.current;
    if (!container || !header) return;

    const containerTop = container.getBoundingClientRect().top;
    const headerTop = header.getBoundingClientRect().top;
    setIsHeaderStuck(headerTop <= containerTop + 0.5);
  }, [containerRef]);

  useLayoutEffect(() => {
    if (typeof document === 'undefined') return;

    if (isOpen) {
      if (!isPresent) {
        const schedule =
          typeof queueMicrotask === 'function'
            ? queueMicrotask
            : (callback: () => void) => Promise.resolve().then(callback);

        schedule(() => {
          setIsPresent(true);
        });
      }

      setIsA11yHidden(false);

      if (!hasCapturedFocusRef.current) {
        previouslyFocusedElementRef.current =
          document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
        hasCapturedFocusRef.current = true;
      }

      const container = containerRef.current;
      if (container) {
        container.focus({ preventScroll: true });
      }
      return;
    }

    if (!isPresent) return;

    restoreFocus();
    setIsA11yHidden(true);
    hasCapturedFocusRef.current = false;
    previouslyFocusedElementRef.current = null;
  }, [containerRef, isOpen, isPresent, restoreFocus]);

  useEffect(() => {
    if (!shouldRender) return;

    syncHeaderStickyState();

    const container = containerRef.current;
    if (!container) return;

    const onScroll = () => {
      syncHeaderStickyState();
    };

    const onResize = () => {
      syncHeaderStickyState();
    };

    container.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);

    return () => {
      container.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
  }, [containerRef, shouldRender, syncHeaderStickyState]);

  // Handle Escape key to close panel
  useKeydown(
    (event) => {
      if (event.key !== 'Escape') return;

      event.preventDefault();
      requestClose();
    },
    {
      enabled: isOpen,
      target: typeof document !== 'undefined' ? document : null,
    },
  );

  useGSAP(
    () => {
      if (!shouldRender) return;

      const overlay = overlayRef.current;
      const panel = panelRef.current;
      if (!overlay || !panel) return;

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const openDuration = prefersReducedMotion ? 0 : OPEN_DURATION_SECONDS;
      const closeDuration = prefersReducedMotion ? 0 : CLOSE_DURATION_SECONDS;
      const overlayDuration = prefersReducedMotion ? 0 : OVERLAY_DURATION_SECONDS;

      gsap.killTweensOf(overlay);
      gsap.killTweensOf(panel);

      if (isOpen) {
        const closedOffset = getClosedPanelOffset(panel);

        if (!hasPrimedEntranceRef.current) {
          gsap.set(overlay, { autoAlpha: 0 });
          gsap.set(panel, {
            force3D: true,
            x: closedOffset,
          });
          hasPrimedEntranceRef.current = true;
        }

        gsap.to(overlay, {
          autoAlpha: 1,
          duration: overlayDuration,
          ease: 'power2.out',
          overwrite: 'auto',
        });
        gsap.to(panel, {
          duration: openDuration,
          ease: 'power3.out',
          force3D: true,
          overwrite: 'auto',
          x: 0,
        });
        return;
      }

      const closedOffset = getClosedPanelOffset(panel);

      gsap.to(overlay, {
        autoAlpha: 0,
        duration: overlayDuration,
        ease: 'power2.inOut',
        overwrite: 'auto',
      });
      gsap.to(panel, {
        duration: closeDuration,
        ease: 'power3.in',
        force3D: true,
        overwrite: 'auto',
        x: closedOffset,
        onComplete: () => {
          hasPrimedEntranceRef.current = false;
          setIsPresent(false);
          onAfterClose?.();
        },
      });
    },
    {
      scope: overlayRef,
      dependencies: [containerRef, isOpen, onAfterClose, shouldRender],
    },
  );

  const ariaHidden = isOpen ? false : isA11yHidden;

  const panel = (
    <>
      {/* Backdrop overlay */}
      <div
        className="pointer-events-none fixed inset-0 z-[calc(var(--z-panel)-1)] bg-scrim opacity-0 data-[open=true]:pointer-events-auto"
        ref={overlayRef}
        onClick={() => {
          if (!isOpen) return;
          requestClose();
        }}
        aria-hidden={ariaHidden}
        data-open={isOpen}
      />

      {/* Slide panel */}
        <div
          className="pointer-events-none fixed inset-0 z-(--z-panel) flex justify-end"
          aria-hidden={ariaHidden}
          data-open={isOpen}
        >
          <div
            className={cn(
              'pointer-events-auto relative h-dvh min-h-dvh w-screen max-w-full overflow-hidden bg-app outline-none',
              // GSAP animates transform inline, so the start offset is a transform too, not translate.
              '[transform:translate3d(100%,0,0)] backface-hidden [contain:paint] overscroll-none will-change-transform',
            )}
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={ariaLabel}
            aria-hidden={ariaHidden}
            data-open={isOpen}
            onKeyDown={(event) => trapTabFocus(event, panelRef.current)}
          >
            <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[color-mix(in_srgb,var(--color-app)_82%,transparent)]" aria-hidden="true">
              <MainKomorebiLayer />
            </div>
            <div
              className="relative z-1 h-full min-h-full overflow-y-auto overscroll-contain [scrollbar-width:none] [-webkit-overflow-scrolling:touch] [&::-webkit-scrollbar]:hidden"
              ref={containerRef}
              tabIndex={-1}
            >
              <div className="relative flex min-h-full grow flex-col gap-section pt-page-top">
                <div
                  ref={headerRef}
                  className={cn(
                    'sticky top-0 z-1 flex h-[50px] shrink-0 items-center px-gutter',
                    'border-b-0 border-b-line bg-transparent data-[stuck=true]:border-b data-[stuck=true]:bg-app',
                    '[transition:background-color_var(--duration-slow)_ease,border-bottom-width_var(--duration-fast)_ease]',
                  )}
                  data-stuck={isHeaderStuck}
                >
                  <Button
                    type="button"
                    variant="nav"
                    onClick={requestClose}
                    aria-label="Close detail panel"
                  >
                    <IconWrapper variant="wide">
                      <IconArrowLeft />
                    </IconWrapper>
                    <span>Back</span>
                  </Button>
                </div>
                {children}
              </div>
            </div>
          </div>
        </div>
    </>
  );

  if (!portalTarget || !shouldRender) return null;
  return createPortal(panel, portalTarget);
}

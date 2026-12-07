'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { IconWrapper } from '@/components/icons/IconWrapper/IconWrapper';
import { IconClose } from '@/components/icons/IconClose';
import { stepRowsPath } from '@/lib/nav/shapePath';
import { useTweenedNumber } from '@/hooks/useTweenedNumber';
import { Chip, LabelCount } from './navUi';

// 40px items with 8px padding to the card edge.
const PAD = 8;
const PILL_W = 100; // 2 modules (84) + padding
const ROW = 56;
/** Scroll distance that closes the open filter list. */
const SCROLL_CLOSE_PX = 8;
/** Landscape and desktop (the tablet breakpoint): the panel hugs its chips. */
const FIT_QUERY = '(width >= 745px)';
/** Widest the hugging panel gets before its chips wrap. */
const FIT_MAX_W = 640;

const FILTER_PANEL_ID = 'filter-panel';

export type FilterItem = { key: string; label: string; onRemove: () => void };

/**
 * Active filters at the top of the feed, styled like the article footer.
 * Closed: a "Filters N" text button. Open: it merges into a panel listing
 * every filter (× removes one) and clear. Hidden when nothing filters.
 */
export function FilterBar({
  items,
  onClearAll,
  forceCollapsed = false,
}: {
  items: FilterItem[];
  onClearAll: () => void;
  /** Collapse the list (e.g. while the nav menu is open). */
  forceCollapsed?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  // Opening the nav menu collapses the list, independent of the tap handler.
  if (forceCollapsed && isOpen) setIsOpen(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(364);
  // Row width inside the gutter: the panel's limit when it hugs its chips.
  const [available, setAvailable] = useState(364);
  const [fitContent, setFitContent] = useState(false);

  useEffect(() => {
    const query = window.matchMedia(FIT_QUERY);
    const update = () => setFitContent(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  const [panelHeight, setPanelHeight] = useState(40);

  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const update = () => {
      // Fill the row (inside the page gutter).
      const style = window.getComputedStyle(wrap);
      const inner =
        wrap.clientWidth -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight);
      const row = Math.max(200, Math.floor(inner));
      setAvailable(row);
      const panel = panelRef.current;
      // Mobile fills the row; wider screens hug the chips (panel is
      // max-content there, so its width doesn't depend on the card's).
      setWidth(
        fitContent && panel
          ? Math.min(row, Math.max(PILL_W, Math.ceil(panel.offsetWidth) + PAD * 2))
          : row,
      );
      if (panel) setPanelHeight(panel.offsetHeight);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(wrap);
    if (panelRef.current) observer.observe(panelRef.current);
    return () => observer.disconnect();
  }, [isOpen, items.length, fitContent]);

  // Collapse on a scroll (past a little jitter), a tap outside, or Escape.
  // The tap listener only observes (no preventDefault or stopPropagation),
  // so the tap still reaches whatever was tapped, e.g. the menu button.
  useEffect(() => {
    if (!isOpen) return;
    const close = () => setIsOpen(false);
    const scrollStart = new Map<EventTarget, number>();
    const scrollTop = (target: EventTarget) =>
      target instanceof Element ? target.scrollTop : window.scrollY;
    const onScroll = (event: Event) => {
      const target = event.target === document ? window : event.target;
      if (!target) return;
      const top = scrollTop(target);
      const start = scrollStart.get(target);
      if (start === undefined) scrollStart.set(target, top);
      else if (Math.abs(top - start) > SCROLL_CLOSE_PX) close();
    };
    // Start from the current positions, so the first scroll event counts too.
    scrollStart.set(window, window.scrollY);
    const onPointerDown = (event: PointerEvent) => {
      const wrap = wrapRef.current;
      if (wrap && event.target instanceof Node && wrap.contains(event.target)) return;
      close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('scroll', onScroll, { capture: true });
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  // 0 = the closed pill, 1 = open with the panel; eases between them.
  const progress = useTweenedNumber(isOpen ? 1 : 0);
  // The panel stays mounted until the card has closed over it.
  const showPanel = isOpen || progress > 0.005;
  const panelReveal = Math.min(1, Math.max(0, (progress - 0.5) / 0.5));

  const shape = useMemo(
    () =>
      // Row 1 ends 8px under the pill; row 2 grows from that 8px strip under
      // the pill (closed: one 100 x 56 pill) to the full panel below it.
      stepRowsPath(
        [
          { w: PILL_W, h: ROW - PAD },
          {
            w: PILL_W + (width - PILL_W) * progress,
            h: PAD + (panelHeight + PAD) * progress,
          },
        ],
        'left',
      ),
    [panelHeight, progress, width],
  );

  if (items.length === 0) return null;

  return (
    <div ref={wrapRef} className="nav-type px-gutter">
      <div className="relative text-fg" style={{ width: shape.width, height: shape.height }}>
        <svg
          aria-hidden
          className="pointer-events-none absolute inset-0"
          width={shape.width}
          height={shape.height}
          viewBox={`0 0 ${shape.width} ${shape.height}`}
        >
          <path d={shape.d} fill="var(--card-fill)" />
        </svg>
        <button
          type="button"
          onClick={() => setIsOpen((open) => !open)}
          aria-expanded={isOpen}
          aria-controls={isOpen ? FILTER_PANEL_ID : undefined}
          className="absolute top-2 left-2 flex h-10 w-[84px] cursor-pointer items-center rounded-[20px] px-3.5 text-body/[1.25]"
        >
          <LabelCount label="Filters" count={items.length} countClassName="text-small/none text-fg" />
        </button>

        {showPanel ? (
          <div
            ref={panelRef}
            id={FILTER_PANEL_ID}
            // Closing: still drawn while the card folds, but out of reach.
            inert={!isOpen}
            className="absolute top-14 left-2 flex flex-wrap items-center gap-1"
            style={{
              ...(fitContent
                ? {
                    width: 'max-content',
                    maxWidth: Math.min(available, FIT_MAX_W) - PAD * 2,
                  }
                : { width: width - PAD * 2 }),
              opacity: panelReveal,
              pointerEvents: panelReveal < 0.5 ? 'none' : undefined,
            }}
          >
            {items.map((item) => (
              <Chip
                surface="card"
                key={item.key}
                label={item.label}
                ariaLabel={`Remove filter ${item.label}`}
                on
                onClick={item.onRemove}
                trailing={
                  <IconWrapper variant="small">
                    <IconClose />
                  </IconWrapper>
                }
              />
            ))}
            <button
              type="button"
              onClick={() => {
                onClearAll();
                setIsOpen(false);
              }}
              className="ml-auto flex h-8 cursor-pointer items-center px-3 text-body/[1.25] underline underline-offset-2"
              aria-label="Clear all filters"
            >
              clear
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { IconWrapper } from '@/components/icons/IconWrapper/IconWrapper';
import { IconClose } from '@/components/icons/IconClose';
import { stepRowsPath } from '@/lib/nav/shapePath';
import { useTweenedNumber } from '@/hooks/useTweenedNumber';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { CLOSE_LEAD } from './navMorphDom';
import { pathCover, useCoverReveal } from './coverReveal';
import { ActionButton, LabelCount, SecondaryButton } from './navUi';
import { TagCloud, TagCloudActions, TagDoneButton, TagName } from './TagCloud';
import { navCopy } from '@/content/nav';

// Closed: one 40 x 84 pill (1 x 2 nav modules, like the footer Tags pill).
// Open: chips sit 4px (gutter) under it, 8px from the card edge.
const PAD = 8;
const GUTTER = 4;
const PILL_W = 84;
const PILL_H = 40;
/** Scroll distance that closes the open filter list. */
const SCROLL_CLOSE_PX = 8;
/** Landscape and desktop (the tablet breakpoint): the panel hugs its chips. */
const FIT_QUERY = '(width >= 745px)';
/** Widest the hugging panel gets before its chips wrap. */
const FIT_MAX_W = 640;

const FILTER_PANEL_ID = 'filter-panel';

export type FilterItem = {
  key: string;
  label: string;
  onRemove: () => void;
  /** A tag (shown as "#name"); Saved and a stack's source are not. */
  isTag?: boolean;
  /** Small icon before the label (Saved shows a filled bookmark). */
  icon?: ReactNode;
};

/**
 * Active filters at the top of the feed, styled like the article footer.
 * Closed: a "Filters N" text button. Open: it merges into a panel listing
 * every filter (× removes one) and clear. Hidden when nothing filters.
 */
export function FilterBar({
  items,
  onClearAll,
  forceCollapsed = false,
  addableTags = [],
  onAddTag,
}: {
  items: FilterItem[];
  onClearAll: () => void;
  /** Tags not filtering yet, offered by "Add" inside the cloud. */
  addableTags?: { id: number; title: string }[];
  onAddTag?: (tagId: number) => void;
  /** Collapse the list (e.g. while the nav menu is open). */
  forceCollapsed?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  // "Add": the cloud lists the tags that aren't on yet, until Done.
  const [isAdding, setIsAdding] = useState(false);
  // Opening the nav menu collapses the list, independent of the tap handler.
  if (forceCollapsed && isOpen) setIsOpen(false);
  if (!isOpen && isAdding) setIsAdding(false);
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
  }, [isOpen, isAdding, items.length, addableTags.length, fitContent]);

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
  // Closing, the chips fade out first and the card follows CLOSE_LEAD later.
  const progress = useTweenedNumber(isOpen ? 1 : 0, undefined, isOpen ? 0 : CLOSE_LEAD);
  // The panel stays mounted until the card has closed over it.
  const showPanel = isOpen || progress > 0.005;
  const reducedMotion = usePrefersReducedMotion();
  const pathRef = useRef<SVGPathElement | null>(null);

  // Each chip and "clear" fade in once the growing card covers them, and out
  // (farthest from the pill first) before it shrinks: see coverReveal.ts.
  useCoverReveal(panelRef, () => {
    const svg = pathRef.current?.ownerSVGElement;
    if (!svg) return null;
    const origin = svg.getBoundingClientRect();
    return {
      open: isOpen,
      animate: !reducedMotion,
      // Tested a little inside each item: items in the cloud sit 12px from
      // the card edge, close enough to its rounded corners to fail otherwise.
      covered: (box) => {
        const inset = 8;
        return pathCover(pathRef.current)({
          left: box.left + inset,
          top: box.top + inset,
          right: box.right - inset,
          bottom: box.bottom - inset,
        });
      },
      origin: { x: origin.left, y: origin.top },
    };
  });

  const shape = useMemo(
    () =>
      // Row 1 is the pill; row 2 grows from nothing (closed: just the
      // 40 x 84 pill) to the full panel below it.
      stepRowsPath(
        [
          { w: PILL_W, h: PILL_H },
          {
            w: PILL_W + (width - PILL_W) * progress,
            h: (GUTTER + panelHeight + PAD) * progress,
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
          <path ref={pathRef} d={shape.d} fill="var(--card-fill)" />
        </svg>
        <button
          type="button"
          onClick={() => setIsOpen((open) => !open)}
          aria-expanded={isOpen}
          aria-controls={isOpen ? FILTER_PANEL_ID : undefined}
          className="absolute top-0 left-0 flex h-10 w-[84px] cursor-pointer items-center rounded-[20px] px-2.5 text-body/[1.25]"
        >
          <LabelCount label={navCopy.filterBar.filters} count={items.length} countClassName="text-small/none text-fg" />
        </button>

        {showPanel ? (
          // Clipped to the card as a safety net: nothing shows outside it.
          <div
            className="pointer-events-none absolute inset-0"
            style={{ clipPath: `path('${shape.d}')` }}
          >
            <div
              ref={panelRef}
              id={FILTER_PANEL_ID}
              // Closing: still drawn while the card folds, but out of reach.
              inert={!isOpen}
              className="pointer-events-auto absolute top-11 left-2 flex flex-wrap items-center gap-1"
              style={
                fitContent
                  ? {
                      width: 'max-content',
                      maxWidth: Math.min(available, FIT_MAX_W) - PAD * 2,
                    }
                  : { width: width - PAD * 2 }
              }
            >
              {/* The panel's only child, so the reveal steps into it and
                  fades each chip. No tint of its own: the card is the cloud, so
                  there are two layers (card, chips), not three. "clear"
                  sits last inside it, right after the chips. */}
              <TagCloud
                bare
                className="gap-1"
                label={isAdding ? navCopy.tagCloud.chooseLabel : navCopy.filterCloudLabel}
              >
                {items.map((item) => (
                  <SecondaryButton
                    surface="card"
                    key={item.key}
                    label={
                      item.isTag ? (
                        <TagName title={item.label} />
                      ) : item.icon ? (
                        <span className="inline-flex items-center gap-1">
                          <span aria-hidden="true" className="inline-flex [&_svg]:size-[0.9em]">
                            {item.icon}
                          </span>
                          {item.label}
                        </span>
                      ) : (
                        item.label
                      )
                    }
                    ariaLabel={navCopy.filterBar.removeFilter(item.label)}
                    on
                    onClick={item.onRemove}
                    trailing={
                      <IconWrapper variant="small">
                        <IconClose />
                      </IconWrapper>
                    }
                  />
                ))}
                {isAdding
                  ? addableTags.map((tag) => (
                      <SecondaryButton
                        surface="card"
                        key={`add-${tag.id}`}
                        label={<TagName title={tag.title} />}
                        on={false}
                        onClick={() => onAddTag?.(tag.id)}
                      />
                    ))
                  : null}
                {/* Own row at the end. Inset (pr, pb) so the last button
                    clears the card's rounded corner: the reveal only shows
                    a button once the glass fully covers it. */}
                <TagCloudActions className="pr-2.5 pb-1">
                  {isAdding ? (
                    <TagDoneButton onClick={() => setIsAdding(false)} />
                  ) : onAddTag && addableTags.length > 0 ? (
                    <ActionButton onClick={() => setIsAdding(true)}>
                      {navCopy.tagCloud.edit}
                    </ActionButton>
                  ) : null}
                  <ActionButton
                    aria-label={navCopy.filterBar.clearAllLabel}
                    onClick={() => {
                      onClearAll();
                      setIsOpen(false);
                    }}
                  >
                    {navCopy.filterBar.clear}
                  </ActionButton>
                </TagCloudActions>
              </TagCloud>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

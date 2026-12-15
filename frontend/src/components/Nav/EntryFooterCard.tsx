'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { cn } from '@/lib/cn';
import { IconWrapper } from '@/components/icons/IconWrapper/IconWrapper';
import { IconBookmark } from '@/components/icons/IconBookmark';
import { IconArrowShortUpRight } from '@/components/icons/IconArrowShortUpRight';
import { IconArrowShortLeft } from '@/components/icons/IconArrowShortLeft';
import { IconArrowShortRight } from '@/components/icons/IconArrowShortRight';
import { IconReload } from '@/components/icons/IconReload';
import { IconCheck } from '@/components/icons/IconCheck';
import { roundedPolygonPath, stepRowsPath } from '@/lib/nav/shapePath';
import { useTweenedNumber } from '@/hooks/useTweenedNumber';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import type { Tag } from '@/app/_lib/types';
import { CLOSE_LEAD } from './navMorphDom';
import { pathCover, useCoverReveal } from './coverReveal';
import { ActionButton, LabelCount, SecondaryButton } from './navUi';
import { TagCloudActions, TagDoneButton, TagName } from './TagCloud';
import { navCopy } from '@/content/nav';

export type EntryFooterCardProps = {
  /** The article's own tags (feed tags and automatic ones). */
  entryTags: Tag[];
  /** Every tag a person can put on an article, for "Edit". */
  assignableTags: Tag[];
  entryTagIds: number[];
  onToggleTag: (tagId: number, on: boolean) => void;
  /** Tapping a tag: back to the feed with only that tag on. */
  onFilterByTag: (tagId: number) => void;
  isSaved: boolean;
  isTogglingSave: boolean;
  onToggleSave: () => void;
  url: string;
  onOpenExternalLink: () => void;
  fetchingOriginal: boolean;
  originalFetchStatus?: 'success' | 'error';
  onFetchOriginal: () => void;
  isUnread: boolean;
  isUpdatingStatus: boolean;
  onToggleStatus: () => void;
  /** The article's feed, named in the unsubscribe confirm. */
  feedTitle?: string;
  /** Unsubscribe from the article's feed (asked to confirm first). */
  onUnsubscribe: () => Promise<boolean>;
  hasPrev: boolean;
  hasNext: boolean;
  onNavigatePrev: () => void;
  onNavigateNext: () => void;
};

// 40px modules, 4px gutter, 8px padding to the card edge.
const PAD = 8;
const ITEM = 40;
const PITCH = ITEM + PAD; // row to row
const MIN_W = 320; // 7 modules (304) + padding; the card fills wider rows
const SEGMENT_W = 100;
const PILL_W = 84; // the Tags pill: 2 modules
/** Corner radii of the tags shape: the pill's own, and where the panel meets it. */
const TAG_RADIUS = 20;
const TAG_NOTCH = 8; // Prev / Next: 2 modules + padding
/** Landscape and desktop (the tablet breakpoint). */
const WIDE_QUERY = '(width >= 745px)';

const itemClass = cn(
  'absolute flex h-10 cursor-pointer items-center gap-1.5 px-2.5 text-body/[1.25] text-fg',
  'disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled)',
);

/**
 * Article footer: one stepped card in the article flow.
 * Row 1: Tags N, Save, Source link. Row 2: fetch source, mark as read.
 * Row 3: Unsubscribe (narrow only; wide, it ends row 2). Row 4: Prev and
 * Next. Tags N (collapsed by default) opens the article's tags above row 1,
 * as filled chips like the open filter bar.
 */
export function EntryFooterCard(props: EntryFooterCardProps) {
  const {
    entryTags,
    assignableTags,
    entryTagIds,
    onToggleTag,
    onFilterByTag,
    isSaved,
    isTogglingSave,
    onToggleSave,
    url,
    onOpenExternalLink,
    fetchingOriginal,
    originalFetchStatus,
    onFetchOriginal,
    isUnread,
    isUpdatingStatus,
    onToggleStatus,
    feedTitle,
    onUnsubscribe,
    hasPrev,
    hasNext,
    onNavigatePrev,
    onNavigateNext,
  } = props;

  const [tagsMode, setTagsMode] = useState<'closed' | 'open' | 'adding'>('closed');
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [panelHeight, setPanelHeight] = useState(40);
  const [panelWidth, setPanelWidth] = useState(PILL_W);

  useLayoutEffect(() => {
    const node = panelRef.current;
    if (!node || tagsMode === 'closed') return;
    const update = () => {
      setPanelHeight(node.offsetHeight);
      setPanelWidth(Math.max(PILL_W, Math.ceil(node.offsetWidth)));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [tagsMode]);

  // Fill the available width (the article's side padding comes from the parent).
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [W, setW] = useState(MIN_W);
  useLayoutEffect(() => {
    const node = wrapRef.current;
    if (!node) return;
    const update = () => setW(Math.max(MIN_W, Math.floor(node.clientWidth)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const INDENT_W = W - 44; // row 2 is one module narrower

  // Landscape/desktop: all tags inline in row 1, all actions in row 2.
  const [isWide, setIsWide] = useState(false);
  useEffect(() => {
    const query = window.matchMedia(WIDE_QUERY);
    const update = () => setIsWide(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  const segmentW = SEGMENT_W;
  const navItemW = segmentW - PAD * 2;

  // Rows start this much lower: room above row 1 for the tags panel
  // (collapsed by default), eased open and closed. Closing, its chips fade
  // out first and the card follows.
  const top = useTweenedNumber(
    tagsMode === 'closed' ? 0 : panelHeight + PAD,
    undefined,
    tagsMode === 'closed' ? CLOSE_LEAD : 0,
  );
  // The panel stays mounted until the card has closed over it.
  const showPanel = tagsMode !== 'closed' || top > 0.5;
  const reducedMotion = usePrefersReducedMotion();

  // The Tags pill's tint grows into the panel, like the Filters card:
  // closed it is the 84 x 40 pill, open a tinted block above it (as wide as
  // its chips on wide screens, the full card on phones) merged with the pill.
  const progress = Math.min(1, top / (panelHeight + PAD));
  const tagShape = useMemo(
    () =>
      stepRowsPath(
        [
          { w: PILL_W + (panelWidth - PILL_W) * progress, h: top },
          { w: PILL_W, h: ITEM },
        ],
        'left',
        TAG_RADIUS,
        TAG_NOTCH,
      ),
    [panelWidth, progress, top],
  );
  const tagPathRef = useRef<SVGPathElement | null>(null);

  // Each tag fades in once the growing tint covers it, and out (farthest
  // first) before it shrinks: see coverReveal.ts.
  useCoverReveal(panelRef, () => {
    const svg = tagPathRef.current?.ownerSVGElement;
    if (!showPanel || !svg) return null;
    const origin = svg.getBoundingClientRect();
    return {
      open: tagsMode !== 'closed',
      animate: !reducedMotion,
      // Tested a little inside each item, clear of the rounded corners.
      covered: (box) => {
        const inset = 8;
        return pathCover(tagPathRef.current)({
          left: box.left + inset,
          top: box.top + inset,
          right: box.right - inset,
          bottom: box.bottom - inset,
        });
      },
      origin: { x: origin.left, y: origin.top + top },
    };
  });
  // Narrow: Unsubscribe gets its own indented row under row 2.
  const extra = isWide ? 0 : PITCH;
  const height = top + PAD + PITCH * 3 + extra;

  const d = useMemo(
    () =>
      roundedPolygonPath([
        [0, 0],
        [W, 0],
        [W, top + PAD + PITCH], // row 1 ends 8px under its items
        [INDENT_W, top + PAD + PITCH],
        [INDENT_W, top + PAD + PITCH + ITEM + extra],
        [W, top + PAD + PITCH + ITEM + extra],
        [W, height],
        [W - segmentW, height],
        [W - segmentW, top + PAD + PITCH * 2 + extra],
        [segmentW, top + PAD + PITCH * 2 + extra],
        [segmentW, height],
        [0, height],
      ]),
    [height, top, W, INDENT_W, segmentW, extra],
  );

  // Source status (the full article is fetched on every open):
  // fetching = spinning ↻ "Source" (muted); fetched = ✓ "Source" (muted, not
  // a button); failed = ↻ "Retry source" (button; spins while it retries).
  const sourceFailed = originalFetchStatus === 'error' && !fetchingOriginal;
  const sourceDone = originalFetchStatus === 'success' && !fetchingOriginal;
  const fetchLabel = sourceFailed
    ? navCopy.articleFooter.retrySource
    : navCopy.articleFooter.source;

  const [unsubscribing, setUnsubscribing] = useState(false);
  const unsubscribe = async () => {
    if (!confirm(navCopy.articleFooter.confirmUnsubscribe(feedTitle))) return;
    setUnsubscribing(true);
    try {
      await onUnsubscribe();
    } finally {
      setUnsubscribing(false);
    }
  };

  const shownTags = tagsMode === 'adding' ? assignableTags : entryTags;

  // The tags panel, laid out like the open filter bar: two layers (card,
  // chips), tags filled so they never read as the underlined action links.
  // Adding, the tags on this article are filled and the rest are bare.
  const tagItems = (
    <>
      {shownTags.map((tag) =>
        tagsMode === 'adding' ? (
          <SecondaryButton
            surface="card"
            key={tag.id}
            label={<TagName title={tag.title} />}
            on={entryTagIds.includes(tag.id)}
            onClick={() => onToggleTag(tag.id, !entryTagIds.includes(tag.id))}
          />
        ) : (
          <SecondaryButton
            surface="card"
            key={tag.id}
            label={<TagName title={tag.title} />}
            on
            ariaLabel={navCopy.articleFooter.filterByTag(tag.title)}
            onClick={() => onFilterByTag(tag.id)}
          />
        ),
      )}
      {tagsMode === 'adding' ? (
        <TagCloudActions className="pr-1.5">
          <TagDoneButton onClick={() => setTagsMode('open')} />
        </TagCloudActions>
      ) : assignableTags.length > 0 ? (
        <TagCloudActions className="pr-1.5">
          <ActionButton onClick={() => setTagsMode('adding')}>{navCopy.articleFooter.editTags}</ActionButton>
        </TagCloudActions>
      ) : null}
    </>
  );

  const saveButton = (className: string) => (
    <button
      type="button"
      onClick={onToggleSave}
      disabled={isTogglingSave}
      aria-pressed={isSaved}
      className={cn(itemClass, className)}
      style={{ top: top + PAD }}
    >
      <IconWrapper>
        <IconBookmark filled={isSaved} />
      </IconWrapper>
      <span className="underline underline-offset-2">{isSaved ? navCopy.articleFooter.saved : navCopy.articleFooter.save}</span>
    </button>
  );
  const sourceLink = (className: string) => (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      onClick={onOpenExternalLink}
      onAuxClick={onOpenExternalLink}
      className={cn(itemClass, className)}
      style={{ top: top + PAD, left: W - PAD - 128 }}
    >
      <span className="underline underline-offset-2">{navCopy.articleFooter.sourceLink}</span>
      <IconWrapper>
        <IconArrowShortUpRight />
      </IconWrapper>
    </a>
  );
  // The ↻ turns while fetching and always stops on a full turn.
  const [reloadSpinning, setReloadSpinning] = useState(false);
  if (fetchingOriginal && !reloadSpinning && !reducedMotion) setReloadSpinning(true);
  const sourceIcon =
    sourceDone && !reloadSpinning ? (
      <IconCheck />
    ) : (
      <span
        className={cn('flex size-full', reloadSpinning && 'animate-spin')}
        onAnimationIteration={() => {
          if (!fetchingOriginal) setReloadSpinning(false);
        }}
      >
        <IconReload />
      </span>
    );
  const fetchButton = (
    <button
      type="button"
      onClick={() => {
        if (!reducedMotion) setReloadSpinning(true);
        onFetchOriginal();
      }}
      // Only a failed (or not yet started) fetch is worth tapping.
      disabled={fetchingOriginal || sourceDone}
      aria-live="polite"
      aria-label={
        fetchingOriginal
          ? navCopy.articleFooter.fetchingSource
          : sourceDone
            ? navCopy.articleFooter.sourceFetched
            : undefined
      }
      className={cn(
        itemClass,
        'static min-w-0 text-left disabled:cursor-default disabled:opacity-100',
        !sourceFailed && 'text-fg-muted',
      )}
    >
      <IconWrapper>{sourceIcon}</IconWrapper>
      <span className={cn(sourceFailed && 'underline underline-offset-2')}>{fetchLabel}</span>
    </button>
  );
  const statusButton = (
    <button
      type="button"
      onClick={onToggleStatus}
      disabled={isUpdatingStatus}
      className={cn(itemClass, 'static min-w-0 text-right')}
    >
      <span className="underline underline-offset-2">
        {isUnread ? navCopy.articleFooter.markRead : navCopy.articleFooter.markUnread}
      </span>
    </button>
  );

  const unsubscribeButton = (className: string, style?: CSSProperties) => (
    <button
      type="button"
      onClick={() => void unsubscribe()}
      disabled={unsubscribing}
      className={cn(itemClass, className)}
      style={style}
    >
      <span className="underline underline-offset-2">
        {unsubscribing ? navCopy.articleFooter.unsubscribing : navCopy.articleFooter.unsubscribe}
      </span>
    </button>
  );

  return (
    // Width comes from the article column (720px on landscape/desktop).
    <div ref={wrapRef} className="nav-type w-full">
    <div className="relative" style={{ width: W, height }}>
      <svg
        aria-hidden
        className="pointer-events-none absolute inset-0"
        width={W}
        height={height}
        viewBox={`0 0 ${W} ${height}`}
      >
        <path d={d} fill="var(--card-fill)" />
      </svg>
      {/* The Tags pill's tint, growing into the tags panel. */}
      <svg
        aria-hidden
        className="pointer-events-none absolute top-2 left-2"
        width={tagShape.width}
        height={tagShape.height}
        viewBox={`0 0 ${tagShape.width} ${tagShape.height}`}
      >
        <path ref={tagPathRef} d={tagShape.d} fill="var(--card-fill)" />
      </svg>
      {showPanel ? (
        // Clipped to the tint: nothing shows outside it while it moves.
        <div
          className="pointer-events-none absolute top-2 left-2"
          style={{
            width: tagShape.width,
            height: tagShape.height,
            clipPath: `path('${tagShape.d}')`,
          }}
        >
          <div
            ref={panelRef}
            className="pointer-events-auto absolute top-0 left-0 flex flex-wrap items-center gap-1 p-1 text-fg"
            style={
              isWide
                ? { width: 'max-content', maxWidth: W - PAD * 2 }
                : { width: W - PAD * 2 }
            }
            // Closing: still drawn while the card folds, but out of reach.
            inert={tagsMode === 'closed'}
            role="group"
            aria-label={tagsMode === 'adding' ? navCopy.tagCloud.chooseLabel : navCopy.tagCloud.label}
          >
            {tagItems}
          </div>
        </div>
      ) : null}

      {/* Row 1: Tags N toggles the tags panel above it; Save; Source link. */}
      <button
        type="button"
        onClick={() => setTagsMode((mode) => (mode === 'closed' ? 'open' : 'closed'))}
        aria-expanded={tagsMode !== 'closed'}
        className={cn(itemClass, 'left-2 w-[84px] rounded-[20px] px-3.5')}
        style={{ top: top + PAD }}
      >
        <LabelCount label={navCopy.articleFooter.tags} count={entryTags.length} />
      </button>
      {saveButton('left-24 w-[84px]')}
      {sourceLink('w-32 justify-between')}

      {/*
        Row 2: one line each while both labels fit the indented row; on a
        narrow card the longer label wraps instead of overlapping. Wide,
        Unsubscribe ends this row; narrow, it gets row 3.
      */}
      <div
        className={cn(
          'absolute left-2 flex h-10 items-center gap-1',
          isWide ? 'justify-start gap-2' : 'justify-between',
        )}
        style={{ top: top + PAD + PITCH, width: INDENT_W - PAD * 2 }}
      >
        {fetchButton}
        {statusButton}
        {isWide ? unsubscribeButton('static') : null}
      </div>
      {isWide ? null : unsubscribeButton('left-2', { top: top + PAD + PITCH * 2 })}

      {/* Last row */}
      <button
        type="button"
        onClick={onNavigatePrev}
        disabled={!hasPrev}
        className={cn(itemClass, 'left-2')}
        style={{ top: top + PAD + PITCH * 2 + extra, width: navItemW }}
      >
        <IconWrapper>
          <IconArrowShortLeft />
        </IconWrapper>
        <span>{navCopy.articleFooter.prev}</span>
      </button>
      <button
        type="button"
        onClick={onNavigateNext}
        disabled={!hasNext}
        className={cn(itemClass, 'justify-end')}
        style={{ top: top + PAD + PITCH * 2 + extra, left: W - PAD - navItemW, width: navItemW }}
      >
        <span>{navCopy.articleFooter.next}</span>
        <IconWrapper>
          <IconArrowShortRight />
        </IconWrapper>
      </button>
    </div>
    </div>
  );
}

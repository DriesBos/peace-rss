'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { cn } from '@/lib/cn';
import { IconWrapper } from '@/components/icons/IconWrapper/IconWrapper';
import { IconBookmark } from '@/components/icons/IconBookmark';
import { IconArrowShortUpRight } from '@/components/icons/IconArrowShortUpRight';
import { IconArrowShortLeft } from '@/components/icons/IconArrowShortLeft';
import { IconArrowShortRight } from '@/components/icons/IconArrowShortRight';
import { roundedPolygonPath } from '@/lib/nav/shapePath';
import { useTweenedNumber } from '@/hooks/useTweenedNumber';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import type { Tag } from '@/app/_lib/types';
import { CLOSE_LEAD } from './navMorphDom';
import { rectCover, useCoverReveal } from './coverReveal';
import { Chip, LabelCount } from './navUi';
import { TagCloud, TagCloudActions, TagDoneButton, TagName, TagTextButton } from './TagCloud';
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
const SEGMENT_W = 100; // Prev / Next: 2 modules + padding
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
 * Next. Tags opens a list above row 1, merged with its pill.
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

  useLayoutEffect(() => {
    const node = panelRef.current;
    if (!node || tagsMode === 'closed') return;
    const update = () => setPanelHeight(node.offsetHeight);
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

  // Wide: row 1 lists every tag inline and grows when the chips wrap.
  const tagsRowRef = useRef<HTMLDivElement | null>(null);
  const [tagsRowHeight, setTagsRowHeight] = useState(ITEM);
  useLayoutEffect(() => {
    const node = tagsRowRef.current;
    if (!isWide || !node) return;
    const update = () => setTagsRowHeight(Math.max(ITEM, node.offsetHeight));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [isWide]);

  // Rows 2 and 3 start this much lower. Narrow: room above row 1 for the
  // tags panel, eased open and closed. Wide: extra lines of wrapped tags.
  // Closing the tags panel, its chips fade out first and the card follows.
  const top = useTweenedNumber(
    isWide
      ? tagsRowHeight - ITEM
      : tagsMode === 'closed'
        ? 0
        : panelHeight + PAD,
    undefined,
    !isWide && tagsMode === 'closed' ? CLOSE_LEAD : 0,
  );
  // The panel stays mounted until the card has closed over it.
  const showPanel = !isWide && (tagsMode !== 'closed' || top > 0.5);
  const panelShown = Math.max(0, top - PAD);
  const reducedMotion = usePrefersReducedMotion();

  // Each tag fades in once the opening slot uncovers it, top row first, and
  // out (bottom row first) before the slot closes: see coverReveal.ts.
  useCoverReveal(panelRef, () => {
    const panel = panelRef.current;
    if (!showPanel || !panel) return null;
    const box = panel.getBoundingClientRect();
    return {
      open: tagsMode !== 'closed',
      animate: !reducedMotion,
      covered: rectCover({
        left: box.left - PAD,
        right: box.right + PAD,
        top: box.top - PAD,
        bottom: box.top + panelShown,
      }),
      origin: { x: box.left, y: box.top },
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

  const fetchLabel = fetchingOriginal
    ? navCopy.articleFooter.fetchingSource
    : originalFetchStatus === 'success'
      ? navCopy.articleFooter.sourceFetched
      : originalFetchStatus === 'error'
        ? navCopy.articleFooter.retrySource
        : navCopy.articleFooter.fetchSource;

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

  // The tag cloud's content: tag chips plus "Edit" / "Done" (on their own row), in the
  // narrow panel and the wide row 1. Viewing, tags are plain "#name" (the
  // cloud is their background); adding, the ones on this article are filled.
  const hasCloud = shownTags.length > 0 || assignableTags.length > 0;
  const tagItems = (
    <>
      {shownTags.map((tag) =>
        tagsMode === 'adding' ? (
          <Chip
            surface="card"
            key={tag.id}
            label={<TagName title={tag.title} />}
            on={entryTagIds.includes(tag.id)}
            onClick={() => onToggleTag(tag.id, !entryTagIds.includes(tag.id))}
          />
        ) : (
          <Chip
            surface="card"
            key={tag.id}
            label={<TagName title={tag.title} />}
            onClick={() => onFilterByTag(tag.id)}
          />
        ),
      )}
      {tagsMode === 'adding' ? (
        <TagCloudActions>
          <TagDoneButton onClick={() => setTagsMode(isWide ? 'closed' : 'open')} />
        </TagCloudActions>
      ) : assignableTags.length > 0 ? (
        <TagCloudActions>
          <TagTextButton label={navCopy.articleFooter.editTags} onClick={() => setTagsMode('adding')} />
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
      style={isWide ? undefined : { top: top + PAD }}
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
      style={isWide ? undefined : { top: top + PAD, left: W - PAD - 128 }}
    >
      <span className="underline underline-offset-2">{navCopy.articleFooter.sourceLink}</span>
      <IconWrapper>
        <IconArrowShortUpRight />
      </IconWrapper>
    </a>
  );
  const fetchButton = (
    <button
      type="button"
      onClick={onFetchOriginal}
      disabled={fetchingOriginal}
      className={cn(
        itemClass,
        'static min-w-0 text-left',
        originalFetchStatus === 'success' && !fetchingOriginal && 'text-fg-muted',
      )}
    >
      <span>{fetchLabel}</span>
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
      {showPanel ? (
        <div
          ref={panelRef}
          className="absolute top-2 left-2 flex flex-wrap items-center gap-1.5 rounded-[20px] rounded-bl-none bg-(--card-fill) p-1.5 text-fg"
          style={{
            width: W - PAD * 2,
            // Revealed from the top as the card opens; each tag fades in
            // once uncovered (useCoverReveal above).
            clipPath: `inset(0 0 ${Math.max(0, panelHeight - panelShown)}px 0)`,
          }}
          // Closing: still drawn while the card folds, but out of reach.
          inert={tagsMode === 'closed'}
          role="group"
          aria-label={tagsMode === 'adding' ? navCopy.tagCloud.chooseLabel : navCopy.tagCloud.label}
        >
          {tagItems}
        </div>
      ) : null}

      {isWide ? (
        <>
          {/* Row 1 (wide): every tag inline, chips wrap onto more lines. */}
          {/* Hidden (not unmounted) when empty, so the row measure keeps it. */}
          <TagCloud
            ref={tagsRowRef}
            className={cn('absolute top-2 left-2 w-fit text-fg', !hasCloud && 'hidden')}
            style={{ maxWidth: W - PAD * 2 }}
            label={tagsMode === 'adding' ? navCopy.tagCloud.chooseLabel : navCopy.tagCloud.label}
          >
            {tagItems}
          </TagCloud>
          {/* Row 2 (wide): every article action on one line, from the start. */}
          <div
            className="absolute left-2 flex h-10 items-center justify-start gap-2"
            style={{ top: top + PAD + PITCH, width: INDENT_W - PAD * 2 }}
          >
            {saveButton('static')}
            {fetchButton}
            {statusButton}
            {sourceLink('static gap-2')}
            {unsubscribeButton('static')}
          </div>
        </>
      ) : (
        <>
          {/* Row 1 */}
          <button
            type="button"
            onClick={() => setTagsMode((mode) => (mode === 'closed' ? 'open' : 'closed'))}
            aria-expanded={tagsMode !== 'closed'}
            className={cn(
              itemClass,
              'left-2 w-[84px] rounded-[20px] bg-(--card-fill) px-3.5',
              showPanel && 'rounded-t-none',
            )}
            style={{ top: top + PAD }}
          >
            <LabelCount label={navCopy.articleFooter.tags} count={entryTags.length} />
            {showPanel ? (
              <span aria-hidden className="pointer-events-none absolute inset-x-0 -top-2 h-2 bg-(--card-fill)">
                <span className="absolute top-0 -right-2 size-2 bg-[radial-gradient(circle_at_100%_100%,transparent_8px,var(--card-fill)_8.5px)]" />
              </span>
            ) : null}
          </button>
          {saveButton('left-24 w-[84px]')}
          {sourceLink('w-32 justify-between')}

          {/*
            Row 2: one line each while both labels fit the indented row; on a
            narrow card the longer label wraps instead of overlapping.
          */}
          <div
            className="absolute left-2 flex h-10 items-center justify-between gap-1"
            style={{ top: top + PAD + PITCH, width: INDENT_W - PAD * 2 }}
          >
            {fetchButton}
            {statusButton}
          </div>
          {/* Row 3 (narrow) */}
          {unsubscribeButton('left-2', { top: top + PAD + PITCH * 2 })}
        </>
      )}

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

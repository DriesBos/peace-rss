'use client';

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { IconWrapper } from '@/components/icons/IconWrapper/IconWrapper';
import { IconStar } from '@/components/icons/IconStar';
import { IconExit } from '@/components/icons/IconExit';
import { IconPlus } from '@/components/icons/IconPlus';
import { IconArrowShortLeft } from '@/components/icons/IconArrowShortLeft';
import { IconArrowShortRight } from '@/components/icons/IconArrowShortRight';
import { roundedPolygonPath } from '@/lib/nav/shapePath';
import type { Tag } from '@/app/_lib/types';
import { Chip, LabelCount } from './navUi';
import { GridOverlay } from './GridOverlay';

export type EntryFooterCardProps = {
  /** The article's own tags (feed tags and automatic ones). */
  entryTags: Tag[];
  /** Every tag a person can put on an article, for "Add tag". */
  assignableTags: Tag[];
  entryTagIds: number[];
  onToggleTag: (tagId: number, on: boolean) => void;
  /** Tapping a tag: back to the feed with only that tag on. */
  onFilterByTag: (tagId: number) => void;
  isStarred: boolean;
  isTogglingStar: boolean;
  onToggleStar: () => void;
  url: string;
  onOpenExternalLink: () => void;
  fetchingOriginal: boolean;
  originalFetchStatus?: 'success' | 'error';
  onFetchOriginal: () => void;
  isUnread: boolean;
  isUpdatingStatus: boolean;
  onToggleStatus: () => void;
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

const itemClass = cn(
  'absolute flex h-10 cursor-pointer items-center gap-1.5 px-2.5 text-body/[1.25] text-fg',
  'disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled)',
);

/**
 * Article footer: one stepped card in the article flow.
 * Row 1: Tags N, Star, Source link. Row 2: fetch source, mark as read.
 * Row 3: Prev and Next. Tags opens a list above row 1, merged with its pill.
 */
export function EntryFooterCard(props: EntryFooterCardProps) {
  const {
    entryTags,
    assignableTags,
    entryTagIds,
    onToggleTag,
    onFilterByTag,
    isStarred,
    isTogglingStar,
    onToggleStar,
    url,
    onOpenExternalLink,
    fetchingOriginal,
    originalFetchStatus,
    onFetchOriginal,
    isUnread,
    isUpdatingStatus,
    onToggleStatus,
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

  const top = tagsMode === 'closed' ? 0 : panelHeight + PAD;
  const height = top + PAD + PITCH * 3;

  const d = useMemo(
    () =>
      roundedPolygonPath([
        [0, 0],
        [W, 0],
        [W, top + PAD + PITCH], // row 1 ends 8px under its items
        [INDENT_W, top + PAD + PITCH],
        [INDENT_W, top + PAD + PITCH + ITEM],
        [W, top + PAD + PITCH + ITEM],
        [W, height],
        [W - SEGMENT_W, height],
        [W - SEGMENT_W, top + PAD + PITCH * 2],
        [SEGMENT_W, top + PAD + PITCH * 2],
        [SEGMENT_W, height],
        [0, height],
      ]),
    [height, top, W, INDENT_W],
  );

  const fetchLabel = fetchingOriginal
    ? 'Fetching source…'
    : originalFetchStatus === 'success'
      ? 'Source fetched'
      : originalFetchStatus === 'error'
        ? 'Retry source'
        : 'Fetch source';

  const shownTags = tagsMode === 'adding' ? assignableTags : entryTags;

  return (
    <div ref={wrapRef} className="w-full">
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
      <GridOverlay width={W} height={height} />

      {tagsMode !== 'closed' ? (
        <div
          ref={panelRef}
          className="absolute top-2 left-2 flex flex-wrap items-center gap-1.5 rounded-[20px] rounded-bl-none bg-(--card-fill) p-1.5 text-fg"
          style={{ width: W - PAD * 2 }}
          role="group"
          aria-label={tagsMode === 'adding' ? 'Choose tags' : 'Tags'}
        >
          {shownTags.map((tag) =>
            tagsMode === 'adding' ? (
              <Chip
                key={tag.id}
                label={tag.title}
                on={entryTagIds.includes(tag.id)}
                onClick={() => onToggleTag(tag.id, !entryTagIds.includes(tag.id))}
              />
            ) : (
              <Chip
                key={tag.id}
                label={tag.title}
                on
                onClick={() => onFilterByTag(tag.id)}
              />
            ),
          )}
          {tagsMode === 'adding' ? (
            <button
              type="button"
              onClick={() => setTagsMode('open')}
              className="flex h-8 cursor-pointer items-center px-3 text-body/[1.25] underline underline-offset-2"
            >
              Done
            </button>
          ) : assignableTags.length > 0 ? (
            <button
              type="button"
              onClick={() => setTagsMode('adding')}
              className="flex h-8 cursor-pointer items-center gap-1 px-2 text-body/[1.25]"
            >
              <IconWrapper>
                <IconPlus />
              </IconWrapper>
              <span>Add tag</span>
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Row 1 */}
      <button
        type="button"
        onClick={() => setTagsMode((mode) => (mode === 'closed' ? 'open' : 'closed'))}
        aria-expanded={tagsMode !== 'closed'}
        className={cn(
          itemClass,
          'left-2 w-[84px] rounded-[20px] bg-(--card-fill) px-3.5',
          tagsMode !== 'closed' && 'rounded-t-none',
        )}
        style={{ top: top + PAD }}
      >
        <LabelCount label="Tags" count={entryTags.length} />
        {tagsMode !== 'closed' ? (
          <span aria-hidden className="pointer-events-none absolute inset-x-0 -top-2 h-2 bg-(--card-fill)">
            <span className="absolute top-0 -right-2 size-2 bg-[radial-gradient(circle_at_100%_100%,transparent_8px,var(--card-fill)_8.5px)]" />
          </span>
        ) : null}
      </button>
      <button
        type="button"
        onClick={onToggleStar}
        disabled={isTogglingStar}
        aria-pressed={isStarred}
        className={cn(itemClass, 'left-24 w-[84px]')}
        style={{ top: top + PAD }}
      >
        <IconWrapper>
          <IconStar />
        </IconWrapper>
        <span className="underline underline-offset-2">{isStarred ? 'Unstar' : 'Star'}</span>
      </button>
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        onClick={onOpenExternalLink}
        onAuxClick={onOpenExternalLink}
        className={cn(itemClass, 'w-32 justify-between')}
        style={{ top: top + PAD, left: W - PAD - 128 }}
      >
        <span className="underline underline-offset-2">Source link</span>
        <IconWrapper variant="small">
          <IconExit />
        </IconWrapper>
      </a>

      {/* Row 2 */}
      <button
        type="button"
        onClick={onFetchOriginal}
        disabled={fetchingOriginal}
        className={cn(
          itemClass,
          'left-2 w-32',
          originalFetchStatus === 'success' && !fetchingOriginal && 'text-fg-muted',
        )}
        style={{ top: top + PAD + PITCH }}
      >
        <span>{fetchLabel}</span>
      </button>
      <button
        type="button"
        onClick={onToggleStatus}
        disabled={isUpdatingStatus}
        className={cn(itemClass, 'w-32')}
        style={{ top: top + PAD + PITCH, left: INDENT_W - PAD - 128 }}
      >
        <span className="underline underline-offset-2">
          {isUnread ? 'Mark as read' : 'Mark as unread'}
        </span>
      </button>

      {/* Row 3 */}
      <button
        type="button"
        onClick={onNavigatePrev}
        disabled={!hasPrev}
        className={cn(itemClass, 'left-2 w-[84px]')}
        style={{ top: top + PAD + PITCH * 2 }}
      >
        <IconWrapper>
          <IconArrowShortLeft />
        </IconWrapper>
        <span>Prev</span>
      </button>
      <button
        type="button"
        onClick={onNavigateNext}
        disabled={!hasNext}
        className={cn(itemClass, 'w-[84px] justify-end')}
        style={{ top: top + PAD + PITCH * 2, left: W - PAD - 84 }}
      >
        <span>Next</span>
        <IconWrapper>
          <IconArrowShortRight />
        </IconWrapper>
      </button>
    </div>
    </div>
  );
}

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { readerCopy } from '@/content/reader';
import { useWindowVirtualizer } from '@tanstack/react-virtual';
import { EntryItem } from '@/components/EntryItem/EntryItem';
import { Button } from '@/components/Button/Button';
import type { Entry, Feed } from '@/app/_lib/types';

const ROW_GAP = 24;
/** `pnpm dev` only: a card on top of the feed that opens /dev/article. */
const SHOW_DEV_ARTICLE = process.env.NODE_ENV === 'development';
const LOAD_MORE_THRESHOLD_ROWS = 3;

function formatDate(value?: string): string {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

function getColumnCount(width: number): number {
  if (width >= 2000) return 5;
  if (width >= 1600) return 4;
  if (width >= 1200) return 3;
  if (width >= 800) return 2;
  return 1;
}

function chunkEntries(entries: Entry[], columnCount: number): Entry[][] {
  const rows: Entry[][] = [];
  for (let i = 0; i < entries.length; i += columnCount) {
    rows.push(entries.slice(i, i + columnCount));
  }
  return rows;
}

const SKELETON_CARD_COUNT = 6;

export type EntryListProps = {
  entries: Entry[];
  selectedEntryId: number | null;
  feedsById: Map<number, Feed>;
  onEntrySelect: (id: number) => void;
  /** A finger or cursor is on a card: load that post ahead. */
  onEntryIntent?: (id: number) => void;
  canLoadMore: boolean;
  isLoading: boolean;
  onLoadMore: () => void;
  searchMode: boolean;
  isAllEntriesView: boolean;
  isSavedView: boolean;
  /** The account has no feeds yet: show the welcome text instead. */
  isEmptyAccount?: boolean;
  /** Opens the menu from the welcome text's "the menu" link. */
  onOpenMenu?: () => void;
  /** Stacked layout: open one source's posts from its stack label. */
  onStackOpen?: (feedId: number) => void;
  /** Hold off loading more (an article is open and the window scrolls it). */
  paused?: boolean;
};

/** How long posts of a just-added feed carry the "New" pill. */
const NEW_FEED_MS = 24 * 60 * 60 * 1000;

export function EntryList({
  entries,
  selectedEntryId,
  feedsById,
  onEntrySelect,
  onEntryIntent,
  canLoadMore,
  isLoading,
  onLoadMore,
  searchMode,
  isAllEntriesView,
  isSavedView,
  isEmptyAccount = false,
  onOpenMenu,
  onStackOpen,
  paused = false,
}: EntryListProps) {
  const router = useRouter();
  const listRef = useRef<HTMLDivElement>(null);
  const [columnCount, setColumnCount] = useState(1);
  const [scrollMargin, setScrollMargin] = useState(0);
  // Feeds added in the last day get a "New" pill. The clock is read once per
  // mount, so the pill doesn't flicker while scrolling.
  const [mountedAt] = useState(() => Date.now());
  const isNewFeed = (feed: Feed | undefined) => {
    if (!feed?.created_at) return false;
    const addedAt = Date.parse(feed.created_at);
    return Number.isFinite(addedAt) && mountedAt - addedAt < NEW_FEED_MS;
  };
  const rows = useMemo(
    () => chunkEntries(entries, columnCount),
    [entries, columnCount],
  );
  const rowVirtualizer = useWindowVirtualizer({
    count: rows.length,
    estimateSize: () => 180,
    gap: ROW_GAP,
    overscan: 6,
    scrollMargin,
    // Key rows by their entries so cached heights follow the content, not the index.
    getItemKey: (index) =>
      rows[index]?.map((entry) => entry.id).join('-') ?? index,
  });

  // Web fonts change line wrapping after the first measure; re-measure once they load.
  useEffect(() => {
    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (cancelled) return;
      setScrollMargin(listRef.current?.offsetTop ?? 0);
      rowVirtualizer.measure();
    });
    return () => {
      cancelled = true;
    };
  }, [rowVirtualizer]);

  useEffect(() => {
    const updateLayout = () => {
      setColumnCount(getColumnCount(window.innerWidth));
      setScrollMargin(listRef.current?.offsetTop ?? 0);
    };

    updateLayout();
    window.addEventListener('resize', updateLayout);
    return () => window.removeEventListener('resize', updateLayout);
  }, []);

  const virtualItems = rowVirtualizer.getVirtualItems();
  const lastVisibleIndex = virtualItems[virtualItems.length - 1]?.index ?? -1;

  // Infinite scroll: fetch the next page when the last rendered row nears the end.
  // Only once per list length, so a failed fetch doesn't retry in a loop
  // (the Load more button stays as a fallback).
  const autoLoadedAtRef = useRef<number | null>(null);
  useEffect(() => {
    // Not while an article is open: the window then scrolls the article.
    if (paused || !canLoadMore || isLoading || rows.length === 0) return;
    if (lastVisibleIndex < rows.length - 1 - LOAD_MORE_THRESHOLD_ROWS) return;
    if (autoLoadedAtRef.current === entries.length) return;
    autoLoadedAtRef.current = entries.length;
    onLoadMore();
  }, [
    lastVisibleIndex,
    rows.length,
    entries.length,
    canLoadMore,
    isLoading,
    onLoadMore,
    paused,
  ]);

  const emptyMessage = searchMode
    ? readerCopy.list.noResults
    : isAllEntriesView
    ? readerCopy.list.noEntries
    : isSavedView
    ? readerCopy.list.noSaved
    : readerCopy.list.allCaughtUp;

  return (
    <section aria-label="Posts" className="flex flex-col px-gutter">
      {SHOW_DEV_ARTICLE && !searchMode ? (
        <div
          className="grid gap-6"
          style={{
            gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`,
            marginBottom: `${ROW_GAP}px`,
          }}
        >
          <EntryItem
            title="Test article: every kind of markup"
            feedTitle="Dev only"
            author="Komorebi"
            preview="Quotes, code, lists, tables, images and real-world feed markup, in the real article view. Only shown under pnpm dev."
            thumbnailUrl="/landing/feed/doc-forest-v2.webp"
            marked={false}
            onClick={() => router.push('/dev/article')}
          />
        </div>
      ) : null}
      {isEmptyAccount && !searchMode ? (
        <div className="flex max-w-[34rem] flex-col gap-2 py-2">
          <h2 className="text-title font-normal text-fg">{readerCopy.list.emptyAccountTitle}</h2>
          <p className="text-body text-fg-muted">
            {readerCopy.list.emptyAccountBodyBefore}
            {onOpenMenu ? (
              <button
                type="button"
                onClick={onOpenMenu}
                className="cursor-pointer underline underline-offset-4 hover:text-fg"
              >
                {readerCopy.list.emptyAccountBodyLink}
              </button>
            ) : (
              readerCopy.list.emptyAccountBodyLink
            )}
            {readerCopy.list.emptyAccountBodyAfter}
          </p>
        </div>
      ) : entries.length === 0 && isLoading ? (
        <div
          className="grid gap-6"
          style={{
            gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`,
          }}
          role="status"
          aria-label={readerCopy.entry.loadingEntries}
        >
          {Array.from({ length: SKELETON_CARD_COUNT }, (_, index) => (
            <div
              key={index}
              className="h-24 rounded-sm"
              data-loading="true"
            />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <div className="py-2 text-body text-fg-muted italic">{emptyMessage}</div>
      ) : (
        <div
          ref={listRef}
          className="relative"
          style={{ height: `${rowVirtualizer.getTotalSize()}px` }}
        >
          {/* Rows sit in normal flow inside one translated wrapper, so a row
              that grows after measuring pushes the next one down instead of
              overlapping it. */}
          <div
            className="absolute top-0 left-0 flex w-full flex-col"
            style={{
              gap: `${ROW_GAP}px`,
              transform: `translateY(${
                (virtualItems[0]?.start ?? 0) -
                rowVirtualizer.options.scrollMargin
              }px)`,
            }}
          >
            {virtualItems.map((virtualRow) => {
              const row = rows[virtualRow.index] ?? [];
              return (
                <div
                  key={virtualRow.key}
                  data-index={virtualRow.index}
                  ref={rowVirtualizer.measureElement}
                  className="grid gap-6"
                  style={{
                    gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`,
                  }}
                >
                  {row.map((entry) => {
                    const feedTitle =
                      entry.feed_title ??
                      entry.feed?.title ??
                      feedsById.get(entry.feed_id)?.title;
                    return (
                      <EntryItem
                        key={entry.id}
                        entryId={entry.id}
                        feedId={entry.feed_id}
                        title={entry.title}
                        author={entry.author}
                        feedTitle={feedTitle}
                        publishedAt={formatDate(entry.published_at)}
                        active={entry.id === selectedEntryId}
                        marked={entry.status === 'read'}
                        starred={entry.starred}
                        preview={entry.preview}
                        thumbnailUrl={entry.thumbnail_url}
                        stackCount={entry.stack_count}
                        media={entry.media}
                        mediaMinutes={entry.media_minutes}
                        isNewSource={isNewFeed(feedsById.get(entry.feed_id))}
                        onStackClick={
                          onStackOpen
                            ? () => onStackOpen(entry.feed_id)
                            : undefined
                        }
                        onClick={() => onEntrySelect(entry.id)}
                        onIntent={
                          onEntryIntent
                            ? () => onEntryIntent(entry.id)
                            : undefined
                        }
                      />
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}
      <div className="flex justify-center px-gutter py-8">
        {canLoadMore && (
          <Button
            variant="primary"
            onClick={onLoadMore}
            disabled={isLoading}
          >
            {readerCopy.entry.loadMore}
          </Button>
        )}
      </div>
    </section>
  );
}

'use client';

import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { IconPlus } from '@/components/icons/IconPlus';
import { IconChevronRight } from '@/components/icons/IconChevronRight';
import { IconArrowShortUpRight } from '@/components/icons/IconArrowShortUpRight';
import { IconWrapper } from '@/components/icons/IconWrapper/IconWrapper';
import { isProtectedCategoryTitle } from '@/lib/protectedCategories';
import type { Feed, Tag } from '@/app/_lib/types';
import { toast } from 'sonner';
import { navCopy } from '@/content/nav';
import { readerCopy } from '@/content/reader';
import {
  LabelCount,
  NavField,
  NavRow,
  NavToggleRow,
  Note,
  PanelActions,
  PrimaryButton,
  RowIconButton,
  RowMoreMenu,
  NotchDivider,
  secondaryButtonClass,
} from './navUi';
import { TagName } from './TagCloud';
import { NavReveal } from './NavReveal';

export type ReadingView = 'unread' | 'all' | 'starred';

export type NavTagsPanelProps = {
  tags: Tag[];
  feeds: Feed[];
  /** Number shown on the Organize tab. */
  tagCount: number;
  selectedTagIds: number[];
  view: ReadingView;
  counts: { unread: number; all: number; starred: number };
  /** Feed is refetching. Rows stay usable so the list doesn't flash. */
  isLoading: boolean;
  onSelectView: (view: ReadingView) => void;
  onToggleTag: (tagId: number) => void;
  onClearTags: () => void;
  onOpenFeed: (feedId: number) => void;
  onAddFeed: () => void;
  onEditTag: (tag: Tag) => void;
  onEditFeed: (feed: Feed) => void;
  /** Delete from the "inactive feed" popover. */
  onDeleteFeed: (feedId: number) => Promise<boolean>;
  /** Called after an action that leaves the menu (opening a feed). */
  onAfterNavigate: () => void;
  /** Create a tag right here: offered while there are feeds but no tags yet. */
  newTag: {
    title: string;
    setTitle: (value: string) => void;
    loading: boolean;
    error: string | null;
    add: (e: React.FormEvent) => Promise<boolean>;
  };
};

const VIEWS: { id: ReadingView; label: string }[] = [
  { id: 'all', label: navCopy.organize.views.all },
  { id: 'unread', label: navCopy.organize.views.unread },
  { id: 'starred', label: navCopy.organize.views.starred },
];

type SortOrder = 'az' | 'newest';
const SORT_KEY = 'organize-sort';
const SORT_OPTIONS = [
  { value: 'az', label: navCopy.organize.sortOptions.az },
  { value: 'newest', label: navCopy.organize.sortOptions.newest },
] as const satisfies readonly { value: SortOrder; label: string }[];

const readSort = (): SortOrder =>
  typeof window !== 'undefined' && window.localStorage.getItem(SORT_KEY) === 'newest'
    ? 'newest'
    : 'az';

/** A–Z by title, or newest first (highest id = created last). */
const sortBy = <T extends { id: number; title: string }>(list: T[], order: SortOrder) =>
  [...list].sort((a, b) =>
    order === 'newest'
      ? b.id - a.id
      : a.title.localeCompare(b.title, undefined, { sensitivity: 'base', numeric: true }),
  );

/**
 * Organize tab, three zones: All / Unread / Saved fixed on top; between
 * two notches the scrolling list ("Feeds" with Clear + sort, then every
 * tag); "Add feed" fixed at the bottom.
 * Tapping a tag filters the feed (several combine); the caret (right, before
 * the ⋮ menu with Edit) shows its feeds, indented 16px;
 * the pencil edits it.
 */
export function NavTagsPanel({
  tags,
  feeds,
  selectedTagIds,
  view,
  counts,
  onSelectView,
  onToggleTag,
  onClearTags,
  onOpenFeed,
  onAddFeed,
  onEditTag,
  onEditFeed,
  onDeleteFeed,
  onAfterNavigate,
  newTag,
}: NavTagsPanelProps) {
  const [expanded, setExpanded] = useState<Set<number | 'untagged'>>(
    () => new Set(),
  );

  // Per device. The menu only renders on the client, so reading storage
  // in the initializer can't cause a hydration mismatch.
  const [sort, setSort] = useState<SortOrder>(readSort);
  const changeSort = (order: SortOrder) => {
    setSort(order);
    window.localStorage.setItem(SORT_KEY, order);
  };

  const sortedFeeds = useMemo(() => sortBy(feeds, sort), [feeds, sort]);
  const manualTags = useMemo(
    () =>
      sortBy(
        tags.filter(
          (tag) => tag.kind === 'manual' && !isProtectedCategoryTitle(tag.title),
        ),
        sort,
      ),
    [tags, sort],
  );
  const autoTags = useMemo(
    () => sortBy(tags.filter((tag) => tag.kind === 'auto' && tag.has_entries), sort),
    [tags, sort],
  );
  const untaggedFeeds = useMemo(
    () => sortedFeeds.filter((feed) => (feed.tag_ids ?? []).length === 0),
    [sortedFeeds],
  );

  // The middle list scrolls on its own; soft fades while there is more.
  const listRef = useRef<HTMLDivElement | null>(null);
  const [listFade, setListFade] = useState({ top: false, bottom: false });
  const updateListFade = useCallback(() => {
    const node = listRef.current;
    const top = !!node && node.scrollTop > 1;
    const bottom = !!node && node.scrollHeight - node.scrollTop - node.clientHeight > 1;
    setListFade((current) =>
      current.top === top && current.bottom === bottom ? current : { top, bottom },
    );
  }, []);
  useLayoutEffect(() => {
    const node = listRef.current;
    if (!node) return;
    updateListFade();
    const observer = new ResizeObserver(updateListFade);
    observer.observe(node);
    for (const child of Array.from(node.children)) observer.observe(child);
    const mutations = new MutationObserver(() => {
      for (const child of Array.from(node.children)) observer.observe(child);
      updateListFade();
    });
    mutations.observe(node, { childList: true });
    return () => {
      observer.disconnect();
      mutations.disconnect();
    };
  }, [updateListFade]);

  // One dropdown open at a time: opening a tag collapses the previous one.
  const toggleExpanded = (key: number | 'untagged') => {
    setExpanded((prev) => (prev.has(key) ? new Set() : new Set([key])));
  };

  // One "inactive feed" note open at a time, shown in place under its row.
  const [noteFeedId, setNoteFeedId] = useState<number | null>(null);

  const feedRows = (list: Feed[]) =>
    list.map((feed) => {
      const inactive = isInactive(feed);
      const noteOpen = noteFeedId === feed.id;
      return (
        <div key={feed.id} className="flex flex-col">
          <NavRow
            indent
            muted
            label={feed.title}
            count={feed.unread_count || undefined}
            onClick={() => {
              onOpenFeed(feed.id);
              onAfterNavigate();
            }}
            title={navCopy.organize.showOnly(feed.title)}
            action={
              <>
                {inactive ? (
                  <InactiveFeedMark
                    feed={feed}
                    open={noteOpen}
                    onToggle={() => setNoteFeedId(noteOpen ? null : feed.id)}
                  />
                ) : null}
                <RowMoreMenu label={feed.title} onEdit={() => onEditFeed(feed)} />
              </>
            }
          />
          {inactive ? (
            <NavReveal open={noteOpen} className="flex flex-col">
              <InactiveFeedNote
                feed={feed}
                onDelete={async () => {
                  const ok = await onDeleteFeed(feed.id);
                  if (ok) setNoteFeedId(null);
                  return ok;
                }}
              />
            </NavReveal>
          ) : null}
        </div>
      );
    });

  const expandButton = (key: number | 'untagged', label: string) => {
    const isOpen = expanded.has(key);
    return (
      <RowIconButton
        onClick={() => toggleExpanded(key)}
        aria-expanded={isOpen}
        aria-label={`${isOpen ? 'Hide' : 'Show'} feeds in ${label}`}
      >
        <IconChevronRight
          className={cn(
            'transition-transform duration-300 ease-out motion-reduce:transition-none',
            isOpen && 'rotate-90',
          )}
        />
      </RowIconButton>
    );
  };

  return (
    <>
      <div className="flex h-10 shrink-0 items-center gap-1" role="group" aria-label="Show">
        {VIEWS.map((item) => {
          const isActive = view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              aria-pressed={isActive}
              className={cn(
                // 32px pills like the footer's tag chips, centred in a 40px grid row.
                // Text starts at the same x as the list rows below (1px border + 10px).
                'flex h-8 cursor-pointer items-center rounded-full border px-2.5 text-body/[1.25] text-(--nav-fg)',
                'border-transparent',
                isActive && 'bg-(--nav-selected)',
                'disabled:cursor-not-allowed',
              )}
            >
              <LabelCount label={item.label} count={counts[item.id]} />
            </button>
          );
        })}
      </div>

      <NotchDivider />

      {/* Middle zone: the only part that scrolls, between two notches. */}
      <div
        ref={listRef}
        data-panel-scroll
        data-reveal-children
        onScroll={updateListFade}
        className={cn(
          'flex min-h-0 shrink! flex-col gap-1 overflow-x-hidden overflow-y-auto overscroll-contain wrap-anywhere [&>*]:shrink-0',
          '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&::-webkit-scrollbar]:size-0',
        )}
        style={
          listFade.top || listFade.bottom
            ? {
                maskImage: `linear-gradient(to bottom, ${
                  listFade.top ? 'transparent, black 32px' : 'black'
                }, ${listFade.bottom ? 'black calc(100% - 32px), transparent' : 'black'})`,
              }
            : undefined
        }
      >
        <NavToggleRow
          staticLabel
          label={
            <span className="flex min-w-0 items-center gap-1.5">
              <LabelCount label={navCopy.organize.feeds} count={feeds.length} />
              {selectedTagIds.length > 0 ? (
                <button
                  type="button"
                  onClick={onClearTags}
                  aria-label={navCopy.organize.clearTagsLabel}
                  className="cursor-pointer px-1 text-small text-(--nav-fg-muted) underline underline-offset-2 hover:text-(--nav-fg)"
                >
                  {navCopy.organize.clearTags}
                </button>
              ) : null}
            </span>
          }
          options={SORT_OPTIONS}
          value={sort}
          onChange={changeSort}
        />

        {feeds.length > 0 && manualTags.length === 0 ? (
          // First tag: feeds exist but nothing groups them yet. Same guide
          // pulse as "Add your first feed"; gone once a tag exists.
          <form
            onSubmit={async (event) => {
              const ok = await newTag.add(event);
              if (ok) toast.success(readerCopy.toasts.tagCreated);
            }}
            className="nav-section relative isolate flex flex-col gap-2 rounded-(--nav-radius-item) p-1 pt-2 animate-guide-pulse [--guide-pulse-base:var(--nav-selected)] motion-reduce:animate-none"
          >
            <div className="flex flex-col gap-0.5 px-2.5">
              <span className="text-body/[1.25] text-(--nav-fg)">{navCopy.organize.groupWithTags}</span>
              <span className="text-small text-(--nav-fg-muted)">
                {navCopy.organize.groupWithTagsHint}
              </span>
            </div>
            <NavField
              id="nav-organize-first-tag"
              label={navCopy.tagCloud.newTag}
              value={newTag.title}
              onChange={newTag.setTitle}
              placeholder={navCopy.tagCloud.tagName}
              disabled={newTag.loading}
            />
            {newTag.error ? <Note tone="error">{newTag.error}</Note> : null}
            <div className="flex justify-end">
              <PrimaryButton type="submit" disabled={newTag.loading || !newTag.title.trim()}>
                {newTag.loading ? navCopy.tagCloud.creating : navCopy.tagCloud.createTag}
              </PrimaryButton>
            </div>
          </form>
        ) : null}


        {manualTags.map((tag) => {
          const tagFeeds = sortedFeeds.filter((feed) =>
            (feed.tag_ids ?? []).includes(tag.id),
          );
          const isOn = selectedTagIds.includes(tag.id);
          return (
            <div key={tag.id} className="flex flex-col">
              <NavRow
                label={<TagName title={tag.title} />}
                count={tag.total_unread || undefined}
                selected={isOn}
                muted
                ariaPressed={isOn}
                onClick={() => onToggleTag(tag.id)}
                action={
                  <>
                    {tagFeeds.length > 0 ? (
                      expandButton(tag.id, tag.title)
                    ) : (
                      <span className="w-9 shrink-0" />
                    )}
                    <RowMoreMenu label={tag.title} onEdit={() => onEditTag(tag)} />
                  </>
                }
              />
              <NavReveal open={expanded.has(tag.id)}>{feedRows(tagFeeds)}</NavReveal>
            </div>
          );
        })}

        {untaggedFeeds.length > 0 ? (
          <div className="flex flex-col">
            <NavRow
              label={navCopy.organize.untagged}
              count={untaggedFeeds.length}
              muted
              onClick={() => toggleExpanded('untagged')}
              action={
                <>
                  {expandButton('untagged', navCopy.organize.untagged)}
                  <span className="w-9 shrink-0" />
                </>
              }
            />
            <NavReveal open={expanded.has('untagged')}>
              {feedRows(untaggedFeeds)}
            </NavReveal>
          </div>
        ) : null}

        {autoTags.length > 0 ? (
          <>
            {/* Section break: a notch, then a heading (not a row) in small
                muted text sitting close to the rows it introduces. */}
            <NotchDivider />
            <p className="mx-2.5 pt-3 pb-0.5 text-small/[1] text-(--nav-fg-muted)">
              {navCopy.organize.automaticTags}
            </p>
            {autoTags.map((tag) => {
              const isOn = selectedTagIds.includes(tag.id);
              return (
                <NavRow
                  key={tag.id}
                  label={<TagName title={tag.title} />}
                  count={tag.total_unread || undefined}
                  selected={isOn}
                  muted
                  ariaPressed={isOn}
                  onClick={() => onToggleTag(tag.id)}
                />
              );
            })}
          </>
        ) : null}
      </div>

      <NotchDivider />
      <PanelActions
        primary={
          <PrimaryButton type="button" onClick={onAddFeed} icon={<IconPlus />}>
            {navCopy.organize.addFeed}
          </PrimaryButton>
        }
      />
    </>
  );
}

const INACTIVE_DAYS = 30;
const DAY_MS = 86_400_000;

/**
 * Last post over a month ago. A feed with no posts at all counts once it
 * has been followed for a week (a brand-new feed may still be loading).
 */
function isInactive(feed: Feed): boolean {
  const now = Date.now();
  const last = feed.last_post_at ? Date.parse(feed.last_post_at) : NaN;
  if (!Number.isNaN(last)) return now - last > INACTIVE_DAYS * DAY_MS;
  const added = feed.created_at ? Date.parse(feed.created_at) : NaN;
  return !Number.isNaN(added) && now - added > 7 * DAY_MS;
}

function lastPostText(feed: Feed): string {
  const last = feed.last_post_at ? Date.parse(feed.last_post_at) : NaN;
  if (Number.isNaN(last)) return navCopy.organize.inactive.noPostsInMonth;
  const date = new Date(last).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: new Date(last).getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  });
  return navCopy.organize.inactive.noPostsSince(date);
}

/** Small red "!" on a feed that has gone quiet. Opens its note under the row. */
function InactiveFeedMark({
  feed,
  open,
  onToggle,
}: {
  feed: Feed;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-label={`${feed.title} looks inactive`}
      className="flex size-10 shrink-0 cursor-pointer items-center justify-center text-(--nav-error)"
    >
      <span className="flex size-4 items-center justify-center rounded-full border border-current text-[10px]/none font-medium">
        !
      </span>
    </button>
  );
}

/**
 * Inline note under an inactive feed's row: why it's marked, then Open site
 * and Delete. In place (not floating) so the scrolling panel never cuts it off.
 */
function InactiveFeedNote({ feed, onDelete }: { feed: Feed; onDelete: () => Promise<boolean> }) {
  const remove = async () => {
    if (!confirm(navCopy.edit.confirmDeleteNamed(feed.title))) return;
    if (await onDelete()) toast.success(readerCopy.toasts.feedDeleted);
  };
  return (
    <div className="nav-section mb-1 ml-4 flex flex-col gap-2 rounded-(--nav-radius-item) px-2.5 py-2.5">
      <p className="text-small text-(--nav-fg)">
        {lastPostText(feed)} {navCopy.organize.inactive.mayHaveStopped}
      </p>
      {/* Menu action order: underlined secondary left of the filled primary, right-aligned. */}
      <PanelActions
        className="p-0"
        secondary={
          feed.site_url ? (
            <a href={feed.site_url} target="_blank" rel="noreferrer" className={secondaryButtonClass}>
              {navCopy.organize.inactive.openSite}
              <IconWrapper as="span" variant="small" className="shrink-0">
                <IconArrowShortUpRight />
              </IconWrapper>
            </a>
          ) : null
        }
        primary={
          <PrimaryButton type="button" onClick={() => void remove()} className="text-(--nav-error)">
            {navCopy.organize.inactive.delete}
          </PrimaryButton>
        }
      />
    </div>
  );
}

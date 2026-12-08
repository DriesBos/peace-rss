'use client';

import { useMemo, useState } from 'react';
import { cn } from '@/lib/cn';
import { IconPlus } from '@/components/icons/IconPlus';
import { IconChevronRight } from '@/components/icons/IconChevronRight';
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
  PrimaryButton,
  RowIconButton,
  RowMoreMenu,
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
  /** Make a tag right here: offered while there are feeds but no tags yet. */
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
 * Organize tab: All / Unread / Starred, then "All feeds +", then every tag.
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

      <NavRow
        label={navCopy.organize.allFeeds}
        count={feeds.length}
        muted={selectedTagIds.length > 0}
        onClick={onClearTags}
        title={navCopy.organize.showEveryFeed}
        action={
          <RowIconButton onClick={onAddFeed} aria-label={navCopy.organize.addFeed}>
            <IconPlus />
          </RowIconButton>
        }
      />

      {feeds.length > 0 && manualTags.length === 0 ? (
        // First tag: feeds exist but nothing groups them yet. Same guide
        // pulse as "Add your first source"; gone once a tag exists.
        <form
          onSubmit={async (event) => {
            const ok = await newTag.add(event);
            if (ok) toast.success(readerCopy.toasts.tagAdded);
          }}
          className="relative isolate flex flex-col gap-2 rounded-(--nav-radius-item) p-1 pt-2 animate-guide-pulse [--guide-pulse-base:transparent] motion-reduce:animate-none"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] bg-(--nav-fg) opacity-5"
          />
          <div className="flex flex-col gap-0.5 px-2.5">
            <span className="text-body/[1.25] text-(--nav-fg)">{navCopy.organize.groupWithTags}</span>
            <span className="text-small text-(--nav-fg-muted)">
              Make a tag like News or Design, then add feeds to it from a feed&apos;s Edit. Tap
              tags here to filter your list.
            </span>
          </div>
          <NavField
            id="nav-organize-first-tag"
            label={navCopy.organize.newTag}
            value={newTag.title}
            onChange={newTag.setTitle}
            placeholder={navCopy.organize.tagName}
            disabled={newTag.loading}
          />
          {newTag.error ? <Note tone="error">{newTag.error}</Note> : null}
          <div className="flex justify-end">
            <PrimaryButton type="submit" disabled={newTag.loading || !newTag.title.trim()}>
              {newTag.loading ? navCopy.organize.adding : navCopy.organize.addTag}
            </PrimaryButton>
          </div>
        </form>
      ) : null}

      <NavToggleRow label={navCopy.organize.sort} options={SORT_OPTIONS} value={sort} onChange={changeSort} />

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
          {/* Section heading, not a row: a hairline above, small muted
              text sitting close to the rows it introduces. */}
          <p className="mx-2.5 mt-3 border-t border-(--nav-hairline) pt-4 pb-0.5 text-small/[1] text-(--nav-fg-muted)">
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
  const pill =
    'flex h-8 cursor-pointer items-center rounded-full border border-(--nav-hairline) px-3 text-body/[1.25] whitespace-nowrap';
  return (
    <div className="mb-1 ml-4 flex flex-col gap-2 rounded-(--nav-radius-item) bg-(--nav-selected) px-2.5 py-2.5">
      <p className="text-small text-(--nav-fg)">
        {lastPostText(feed)} {navCopy.organize.inactive.mayHaveStopped}
      </p>
      <div className="flex items-center gap-1.5">
        {feed.site_url ? (
          <a href={feed.site_url} target="_blank" rel="noreferrer" className={cn(pill, 'text-(--nav-fg)')}>
            {navCopy.organize.inactive.openSite}
          </a>
        ) : null}
        <button type="button" onClick={() => void remove()} className={cn(pill, 'text-(--nav-error)')}>
          {navCopy.organize.inactive.delete}
        </button>
      </div>
    </div>
  );
}

'use client';

import { useMemo, useState } from 'react';
import { cn } from '@/lib/cn';
import { IconPlus } from '@/components/icons/IconPlus';
import { IconChevronRight } from '@/components/icons/IconChevronRight';
import { isProtectedCategoryTitle } from '@/lib/protectedCategories';
import type { Feed, Tag } from '@/app/_lib/types';
import { toast } from 'sonner';
import { NOTIFICATION_COPY } from '@/lib/notificationCopy';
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
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'starred', label: 'Starred' },
];

type SortOrder = 'az' | 'newest';
const SORT_KEY = 'organize-sort';
const SORT_OPTIONS = [
  { value: 'az', label: 'A–Z' },
  { value: 'newest', label: 'Newest' },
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

  const toggleExpanded = (key: number | 'untagged') => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const feedRows = (list: Feed[]) =>
    list.map((feed) => (
      <NavRow
        key={feed.id}
        indent
        muted
        label={feed.title}
        count={feed.unread_count || undefined}
        onClick={() => {
          onOpenFeed(feed.id);
          onAfterNavigate();
        }}
        title={`Show only ${feed.title}`}
        action={
          <RowMoreMenu label={feed.title} onEdit={() => onEditFeed(feed)} />
        }
      />
    ));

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
        label="All feeds"
        count={feeds.length}
        muted={selectedTagIds.length > 0}
        onClick={onClearTags}
        title="Show every feed"
        action={
          <RowIconButton onClick={onAddFeed} aria-label="Add feed">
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
            if (ok) toast.success(NOTIFICATION_COPY.app.tagAdded);
          }}
          className="relative isolate flex flex-col gap-2 rounded-(--nav-radius-item) p-1 pt-2 animate-guide-pulse [--guide-pulse-base:transparent] motion-reduce:animate-none"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] bg-(--nav-fg) opacity-5"
          />
          <div className="flex flex-col gap-0.5 px-2.5">
            <span className="text-body/[1.25] text-(--nav-fg)">Group your feeds with tags</span>
            <span className="text-small text-(--nav-fg-muted)">
              Make a tag like News or Design, then add feeds to it from a feed&apos;s Edit. Tap
              tags here to filter your list.
            </span>
          </div>
          <NavField
            id="nav-organize-first-tag"
            label="New tag"
            value={newTag.title}
            onChange={newTag.setTitle}
            placeholder="Tag name"
            disabled={newTag.loading}
          />
          {newTag.error ? <Note>{newTag.error}</Note> : null}
          <div className="flex justify-end">
            <PrimaryButton type="submit" disabled={newTag.loading || !newTag.title.trim()}>
              {newTag.loading ? 'Adding…' : 'Add tag'}
            </PrimaryButton>
          </div>
        </form>
      ) : null}

      <NavToggleRow label="Sort" options={SORT_OPTIONS} value={sort} onChange={changeSort} />

      {manualTags.map((tag) => {
        const tagFeeds = sortedFeeds.filter((feed) =>
          (feed.tag_ids ?? []).includes(tag.id),
        );
        const isOn = selectedTagIds.includes(tag.id);
        return (
          <div key={tag.id} className="flex flex-col">
            <NavRow
              label={tag.title}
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
            label="Untagged"
            count={untaggedFeeds.length}
            muted
            onClick={() => toggleExpanded('untagged')}
            action={
              <>
                {expandButton('untagged', 'Untagged')}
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
            Automatic tags
          </p>
          {autoTags.map((tag) => {
            const isOn = selectedTagIds.includes(tag.id);
            return (
              <NavRow
                key={tag.id}
                label={tag.title}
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

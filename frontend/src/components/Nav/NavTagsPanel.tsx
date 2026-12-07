'use client';

import { useMemo, useState } from 'react';
import { cn } from '@/lib/cn';
import { IconPlus } from '@/components/icons/IconPlus';
import { IconEdit } from '@/components/icons/IconEdit';
import { isProtectedCategoryTitle } from '@/lib/protectedCategories';
import type { Feed, Tag } from '@/app/_lib/types';
import { IconMinus, LabelCount, NavRow, RowIconButton } from './navUi';

export type ReadingView = 'unread' | 'all' | 'starred';

export type NavTagsPanelProps = {
  tags: Tag[];
  feeds: Feed[];
  /** Number shown on the Tags tab. */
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
};

const VIEWS: { id: ReadingView; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'starred', label: 'Starred' },
];

/**
 * Tags tab: All / Unread / Starred, then "All feeds +", then every tag.
 * Tapping a tag filters the feed (several combine); +/− shows its feeds;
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
}: NavTagsPanelProps) {
  const [expanded, setExpanded] = useState<Set<number | 'untagged'>>(
    () => new Set(),
  );

  const manualTags = useMemo(
    () =>
      tags.filter(
        (tag) => tag.kind === 'manual' && !isProtectedCategoryTitle(tag.title),
      ),
    [tags],
  );
  const autoTags = useMemo(
    () => tags.filter((tag) => tag.kind === 'auto' && tag.has_entries),
    [tags],
  );
  const untaggedFeeds = useMemo(
    () => feeds.filter((feed) => (feed.tag_ids ?? []).length === 0),
    [feeds],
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
          <RowIconButton
            onClick={() => onEditFeed(feed)}
            aria-label={`Edit feed ${feed.title}`}
          >
            <IconEdit />
          </RowIconButton>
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
        {isOpen ? <IconMinus /> : <IconPlus />}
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

      {manualTags.map((tag) => {
        const tagFeeds = feeds.filter((feed) =>
          (feed.tag_ids ?? []).includes(tag.id),
        );
        const isOn = selectedTagIds.includes(tag.id);
        return (
          <div key={tag.id} className="flex flex-col gap-1">
            <NavRow
              label={tag.title}
              count={tag.total_unread || undefined}
              selected={isOn}
              muted
              ariaPressed={isOn}
              onClick={() => onToggleTag(tag.id)}
              lead={
                tagFeeds.length > 0 ? (
                  expandButton(tag.id, tag.title)
                ) : (
                  <span className="w-9 shrink-0" />
                )
              }
              action={
                <RowIconButton
                  onClick={() => onEditTag(tag)}
                  aria-label={`Edit tag ${tag.title}`}
                >
                  <IconEdit />
                </RowIconButton>
              }
            />
            {expanded.has(tag.id) ? feedRows(tagFeeds) : null}
          </div>
        );
      })}

      {untaggedFeeds.length > 0 ? (
        <div className="flex flex-col gap-1">
          <NavRow
            label="Untagged"
            count={untaggedFeeds.length}
            muted
            onClick={() => toggleExpanded('untagged')}
            lead={expandButton('untagged', 'Untagged')}
          />
          {expanded.has('untagged') ? feedRows(untaggedFeeds) : null}
        </div>
      ) : null}

      {autoTags.length > 0 ? (
        <>
          <p className="px-2.5 pt-3 pb-1 text-small text-(--nav-fg-muted)">
            Automatic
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

'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/cn';
import { NOTIFICATION_COPY } from '@/lib/notificationCopy';
import type { DiscoveredFeed, Tag } from '@/app/_lib/types';
import {
  Chip,
  NavField,
  NavRow,
  Note,
  PanelHeader,
  PrimaryButton,
  QuietButton,
} from './navUi';
import { NavReveal } from './NavReveal';
import { NAV_MORPH_DURATION } from '@/lib/nav/menuMorph';

export type NavAddFeedPanelProps = {
  onBack: () => void;
  /** Tags that can be put on a feed. */
  tags: Tag[];
  newTagTitle: string;
  setNewTagTitle: (value: string) => void;
  addTagLoading: boolean;
  addTagError: string | null;
  addTag: (e: React.FormEvent) => Promise<boolean>;
  newFeedUrl: string;
  setNewFeedUrl: (value: string) => void;
  newFeedTagIds: number[];
  setNewFeedTagIds: (value: number[]) => void;
  discoveredFeeds: DiscoveredFeed[];
  selectedDiscoveredFeedUrl: string;
  setSelectedDiscoveredFeedUrl: (value: string) => void;
  addFeedLoading: boolean;
  addFeedError: string | null;
  addFeed: (e: React.FormEvent) => Promise<boolean>;
  isLoading: boolean;
};

/** Pushed panel in the Organize tab: URL, tags to put on it, Add. */
export function NavAddFeedPanel({
  onBack,
  tags,
  newTagTitle,
  setNewTagTitle,
  addTagLoading,
  addTagError,
  addTag,
  newFeedUrl,
  setNewFeedUrl,
  newFeedTagIds,
  setNewFeedTagIds,
  discoveredFeeds,
  selectedDiscoveredFeedUrl,
  setSelectedDiscoveredFeedUrl,
  addFeedLoading,
  addFeedError,
  addFeed,
  isLoading,
}: NavAddFeedPanelProps) {
  const [isNamingTag, setIsNamingTag] = useState(false);
  const isChoosing = discoveredFeeds.length > 0;
  const canSubmit = isChoosing
    ? Boolean(selectedDiscoveredFeedUrl)
    : Boolean(newFeedUrl.trim());
  const busy = addFeedLoading || isLoading;
  const isSingleSuggestion = discoveredFeeds.length === 1;
  const hasNoTags = tags.length === 0;
  const guideNewTag = hasNoTags && !isChoosing && Boolean(newFeedUrl.trim()) && !busy;
  const selectedFeed = discoveredFeeds.find((feed) => feed.url === selectedDiscoveredFeedUrl);
  const choicesRef = useRef<HTMLDivElement | null>(null);

  // When choices appear, once the reveal has run: drop focus from the URL
  // field (closes the phone keyboard) and bring the choices into view.
  // No programmatic focus on the row: Safari would draw its square focus ring.
  useEffect(() => {
    if (!isChoosing) return;
    const timer = window.setTimeout(() => {
      const field = document.getElementById('nav-add-feed-url');
      if (document.activeElement === field) field?.blur();
      choicesRef.current
        ?.querySelector('button[aria-pressed="true"]')
        ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, NAV_MORPH_DURATION * 1000);
    return () => window.clearTimeout(timer);
  }, [isChoosing, discoveredFeeds]);

  const submitFeed = async (event: React.FormEvent) => {
    const ok = await addFeed(event);
    if (ok) {
      toast.success(NOTIFICATION_COPY.app.feedAdded);
      onBack();
    }
  };

  const submitTag = async (event: React.FormEvent) => {
    event.stopPropagation();
    const ok = await addTag(event);
    if (ok) {
      toast.success(NOTIFICATION_COPY.app.tagAdded);
      setIsNamingTag(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <PanelHeader title="Add feed" onBack={onBack} />
      <form onSubmit={submitFeed} className="flex flex-col gap-2">
        {/* Address section: the URL and any follow-up it needs (pick a feed,
            confirm a suggestion) expand inside it, apart from the tags. */}
        <div
          className={cn(
            'relative isolate flex flex-col rounded-(--nav-radius-item) p-1 pt-2',
            // While it asks for a pick: the same accent pulse as "Add your
            // first source", over and over, until a feed is subscribed or
            // the URL changes.
            isChoosing &&
              'animate-guide-pulse [--guide-pulse-base:transparent] motion-reduce:animate-none',
          )}
        >
          {/* The section's resting tint, over the pulse. */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] bg-(--nav-fg) opacity-5"
          />
          <NavField
            id="nav-add-feed-url"
            label="Feed or website URL"
            value={newFeedUrl}
            onChange={setNewFeedUrl}
            placeholder="example.com"
            disabled={busy}
            type="url"
            autoFocus
          />

          <NavReveal open={isChoosing} className="pt-1">
            <div
              ref={choicesRef}
              className="flex flex-col gap-1"
              role="radiogroup"
              aria-labelledby="nav-add-feed-choices"
            >
              <div className="flex flex-col gap-0.5 px-2.5 pt-2 pb-1" aria-live="polite">
                <span id="nav-add-feed-choices" className="text-body/[1.25] text-(--nav-fg)">
                  {isSingleSuggestion
                    ? 'Is this the right feed?'
                    : `Found ${discoveredFeeds.length} feeds, pick one`}
                </span>
                <span className="text-small text-(--nav-fg-muted)">
                  {isSingleSuggestion
                    ? 'Nothing matched that exact address. This is the closest feed on the site.'
                    : 'This site has more than one feed.'}
                </span>
              </div>
              {discoveredFeeds.map((feed) => (
                <NavRow
                  key={feed.url}
                  label={feed.title || feed.url}
                  count={feed.type.toUpperCase()}
                  selected={selectedDiscoveredFeedUrl === feed.url}
                  muted
                  ariaPressed={selectedDiscoveredFeedUrl === feed.url}
                  onClick={() => setSelectedDiscoveredFeedUrl(feed.url)}
                />
              ))}
            </div>
          </NavReveal>
        </div>

        <span className="pt-1 pl-3.5 text-small text-(--nav-fg-muted)">Tags</span>
        {hasNoTags ? (
          <span className="-mt-1 pl-3.5 text-small text-(--nav-fg-muted)">
            Group feeds under a tag, like News or Design, to filter your list later.
          </span>
        ) : null}
        <div className="flex flex-wrap gap-1.5 px-1 text-(--nav-fg)">
          {tags.map((tag) => {
            const isOn = newFeedTagIds.includes(tag.id);
            return (
              <Chip
                key={tag.id}
                label={tag.title}
                on={isOn}
                disabled={busy}
                onClick={() =>
                  setNewFeedTagIds(
                    isOn
                      ? newFeedTagIds.filter((id) => id !== tag.id)
                      : [...newFeedTagIds, tag.id],
                  )
                }
              />
            );
          })}
          {!isNamingTag ? (
            <Chip
              label="+ New tag"
              onClick={() => setIsNamingTag(true)}
              disabled={busy}
              // First tag: same guide pulse as "Add your first source", once a
              // URL is typed and no feed choice is asking for attention.
              className={cn(
                guideNewTag &&
                  'animate-guide-pulse [--guide-pulse-base:transparent] motion-reduce:animate-none',
              )}
            />
          ) : null}
        </div>

        {addFeedError ? <Note>{addFeedError}</Note> : null}

        <div className="flex items-center justify-end gap-2 pt-1">
          <PrimaryButton type="submit" disabled={busy || !canSubmit}>
            {addFeedLoading ? (
              'Adding…'
            ) : isChoosing ? (
              <span className="max-w-56 truncate">
                {selectedFeed?.title ? `Subscribe to ${selectedFeed.title}` : 'Subscribe'}
              </span>
            ) : (
              'Add'
            )}
          </PrimaryButton>
        </div>
      </form>

      {isNamingTag ? (
        <form onSubmit={submitTag} className="flex flex-col gap-2 pt-2">
          <NavField
            id="nav-new-tag"
            label="New tag"
            value={newTagTitle}
            onChange={setNewTagTitle}
            placeholder="Tag name"
            disabled={addTagLoading}
            autoFocus
          />
          {addTagError ? <Note>{addTagError}</Note> : null}
          <div className="flex items-center justify-end gap-2">
            <QuietButton onClick={() => setIsNamingTag(false)}>Cancel</QuietButton>
            <PrimaryButton type="submit" disabled={addTagLoading || !newTagTitle.trim()}>
              {addTagLoading ? 'Adding…' : 'Add tag'}
            </PrimaryButton>
          </div>
        </form>
      ) : null}
    </div>
  );
}

'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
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
  const selectedFeed = discoveredFeeds.find((feed) => feed.url === selectedDiscoveredFeedUrl);
  const choicesRef = useRef<HTMLDivElement | null>(null);

  // When choices appear, move focus to the picked one once the reveal has
  // run: it closes the phone keyboard and brings the choices into view.
  useEffect(() => {
    if (!isChoosing) return;
    const timer = window.setTimeout(() => {
      const picked = choicesRef.current?.querySelector<HTMLButtonElement>(
        'button[aria-pressed="true"]',
      );
      picked?.focus({ preventScroll: true });
      picked?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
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
        <div className="relative isolate flex flex-col rounded-(--nav-radius-item) bg-(--nav-fg)/5 p-1 pt-2">
          {isChoosing ? (
            // Fresh key per discovery, so the pulse plays once each time.
            <span
              key={discoveredFeeds.map((feed) => feed.url).join('|')}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] bg-(--nav-fg)/10 opacity-0 animate-attention motion-reduce:animate-none"
            />
          ) : null}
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
            <Chip label="+ New tag" onClick={() => setIsNamingTag(true)} disabled={busy} />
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

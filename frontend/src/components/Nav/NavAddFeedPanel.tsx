'use client';

import { useState } from 'react';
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

/** Pushed panel in the Tags tab: URL, tags to put on it, Add. */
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

        {isChoosing ? (
          <div className="flex flex-col gap-1" role="radiogroup" aria-label="Choose feed">
            <span className="pl-3.5 text-small text-(--nav-fg-muted)">
              Choose a feed
            </span>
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
        ) : null}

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
            {addFeedLoading ? 'Adding…' : isChoosing ? 'Subscribe' : 'Add'}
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

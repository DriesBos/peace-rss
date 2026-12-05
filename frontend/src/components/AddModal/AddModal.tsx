'use client';

import { useMemo } from 'react';
import { ModalContainer } from '@/components/ModalContainer/ModalContainer';
import { LabeledInput } from '@/components/LabeledInput/LabeledInput';
import { LabeledSelect } from '@/components/LabeledSelect/LabeledSelect';
import { TagPicker } from '@/components/TagPicker/TagPicker';
import type { DiscoveredFeed, Tag } from '@/app/_lib/types';
import { toast } from 'sonner';
import { NOTIFICATION_COPY } from '@/lib/notificationCopy';
import { useKeydown } from '@/hooks/useKeydown';
import { Button } from '@/components/Button/Button';

export type AddModalProps = {
  isOpen: boolean;
  onClose: () => void;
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

export function AddModal({
  isOpen,
  onClose,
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
}: AddModalProps) {
  const isChoosingDiscoveredFeed = discoveredFeeds.length > 0;
  const canSubmitFeed = isChoosingDiscoveredFeed
    ? Boolean(selectedDiscoveredFeedUrl)
    : Boolean(newFeedUrl.trim());

  const handleAddTag = async (event: React.FormEvent) => {
    const didSucceed = await addTag(event);
    if (didSucceed) {
      toast.success(NOTIFICATION_COPY.app.tagAdded);
    }
  };

  const handleAddFeed = async (event: React.FormEvent) => {
    const didSucceed = await addFeed(event);
    if (didSucceed) {
      toast.success(NOTIFICATION_COPY.app.feedAdded);
      onClose();
    }
  };

  useKeydown(
    (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    },
    {
      enabled: isOpen,
      target: typeof document !== 'undefined' ? document : null,
    },
  );

  const discoveredFeedOptions = useMemo(() => {
    return discoveredFeeds.map((feed) => ({
      value: feed.url,
      label: `${feed.title || feed.url} (${feed.type.toUpperCase()})`,
    }));
  }, [discoveredFeeds]);

  return (
    <ModalContainer isOpen={isOpen} onClose={onClose} ariaLabel="Add">
      <div className="flex flex-col gap-12 px-gutter-modal py-12">
        <form onSubmit={handleAddFeed} className="flex flex-col gap-4">
          <LabeledInput
            id="add-feed-url"
            label="Add content"
            value={newFeedUrl}
            onChange={setNewFeedUrl}
            placeholder="Add web address..."
            disabled={addFeedLoading || isLoading}
          />
          <TagPicker
            label="Tags"
            tags={tags}
            selectedIds={newFeedTagIds}
            onToggle={(tagId, on) =>
              setNewFeedTagIds(
                on
                  ? [...newFeedTagIds, tagId]
                  : newFeedTagIds.filter((id) => id !== tagId),
              )
            }
            disabled={addFeedLoading || isLoading}
            emptyHint="No tags yet. Add one below; tags are optional."
          />
          {isChoosingDiscoveredFeed ? (
            <>
              <LabeledSelect
                id="add-feed-discovered"
                label="Choose feed"
                value={selectedDiscoveredFeedUrl}
                onChange={setSelectedDiscoveredFeedUrl}
                placeholder="Choose discovered feed"
                options={discoveredFeedOptions}
                disabled={addFeedLoading || isLoading}
              />
              <div className="text-body text-fg-muted">
                Choose a discovered feed and submit again.
              </div>
            </>
          ) : null}
          <button
            type="submit"
            disabled={addFeedLoading || isLoading || !canSubmitFeed}
            className="w-fit cursor-pointer appearance-none border-0 bg-transparent p-0 text-body text-fg underline underline-offset-2 disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled)"
          >
            {addFeedLoading
              ? 'Adding...'
              : isChoosingDiscoveredFeed
                ? 'Subscribe selected feed'
                : 'Add feed'}
          </button>
          {addFeedError && <div className="border border-fg-muted bg-surface px-3 py-[10px] text-[13px] whitespace-pre-wrap text-fg wrap-anywhere">{addFeedError}</div>}
        </form>

        <form onSubmit={handleAddTag} className="flex flex-col gap-4">
          <LabeledInput
            id="add-tag-title"
            label="New tag"
            value={newTagTitle}
            onChange={setNewTagTitle}
            placeholder="Tag name.."
            disabled={addTagLoading || isLoading}
          />
          <Button
            type="submit"
            variant="primary"
            disabled={addTagLoading || isLoading || !newTagTitle.trim()}
          >
            {addTagLoading ? 'Adding...' : 'Add tag'}
          </Button>
          {addTagError && <div className="border border-fg-muted bg-surface px-3 py-[10px] text-[13px] whitespace-pre-wrap text-fg wrap-anywhere">{addTagError}</div>}
        </form>
      </div>
    </ModalContainer>
  );
}

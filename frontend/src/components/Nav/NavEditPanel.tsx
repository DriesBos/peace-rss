'use client';

import { useMemo, useState } from 'react';
import { readSort, sortBy } from '@/lib/nav/organizeSort';
import { cn } from '@/lib/cn';
import { toast } from 'sonner';
import { navCopy } from '@/content/nav';
import { readerCopy } from '@/content/reader';
import type { Tag } from '@/app/_lib/types';
import {
  SecondaryButton,
  NavField,
  Note,
  PanelHeader,
  NotchDivider,
  PanelActions,
  PrimaryButton,
  DeleteButton,
} from './navUi';
import { NewTagForm, TagCloud, TagCloudSection, TagName, type NewTagFlow } from './TagCloud';

export type NavEditPanelProps = {
  onBack: () => void;
  editType: 'feed' | 'tag' | null;
  editItemId: number | null;
  /** Tags that can be put on a feed. */
  tags: Tag[];
  editTitle: string;
  editFeedUrl: string;
  editTagIds: number[];
  editLoading: boolean;
  editError: string | null;
  onDeleteTag: (tagId: number) => Promise<boolean>;
  onDeleteFeed: (feedId: number) => Promise<boolean>;
  onUpdateTag: (e: React.FormEvent) => Promise<boolean>;
  onUpdateFeed: (e: React.FormEvent) => Promise<boolean>;
  onChangeTitle: (value: string) => void;
  onChangeFeedUrl: (value: string) => void;
  onChangeTagIds: (value: number[]) => void;
  /** Naming a new tag from the feed's tag cloud. */
  newTag: NewTagFlow;
};

/** Pushed panel in the Organize tab: edit a tag (name) or a feed (title, URL, tags). */
export function NavEditPanel({
  onBack,
  editType,
  editItemId,
  tags,
  editTitle,
  editFeedUrl,
  editTagIds,
  editLoading,
  editError,
  onDeleteTag,
  onDeleteFeed,
  onUpdateTag,
  onUpdateFeed,
  onChangeTitle,
  onChangeFeedUrl,
  onChangeTagIds,
  newTag,
}: NavEditPanelProps) {
  const [isNamingTag, setIsNamingTag] = useState(false);
  // A tag created here is meant for this feed: it comes in selected and
  // flashes once so it's clear it's on.
  const [createdTagId, setCreatedTagId] = useState<number | null>(null);
  // Same order as Organize (A–Z or Newest). The menu only renders on the
  // client, so reading storage here can't cause a hydration mismatch.
  const [sort] = useState(readSort);
  const sortedTags = useMemo(() => sortBy(tags, sort), [tags, sort]);
  if (!editType || editItemId === null) return null;
  const isTag = editType === 'tag';

  const remove = async () => {
    const ok = isTag ? await onDeleteTag(editItemId) : await onDeleteFeed(editItemId);
    if (ok) {
      toast.success(
        isTag ? readerCopy.toasts.tagDeleted : readerCopy.toasts.feedDeleted,
      );
      onBack();
    }
  };

  const save = async (event: React.FormEvent) => {
    const ok = isTag ? await onUpdateTag(event) : await onUpdateFeed(event);
    if (ok) {
      toast.success(
        isTag ? readerCopy.toasts.tagUpdated : readerCopy.toasts.feedUpdated,
      );
      onBack();
    }
  };

  return (
    <form onSubmit={save} className="flex flex-col gap-2 pb-1">
      <PanelHeader title={editTitle || (isTag ? navCopy.edit.tag : navCopy.edit.feed)} onBack={onBack} />
      <NavField
        id="nav-edit-title"
        label={isTag ? navCopy.editForm.name : navCopy.editForm.title}
        value={editTitle}
        onChange={onChangeTitle}
        disabled={editLoading}
      />
      {!isTag ? (
        <>
          <NavField
            id="nav-edit-url"
            label={navCopy.editForm.feedUrl}
            value={editFeedUrl}
            onChange={onChangeFeedUrl}
            disabled={editLoading}
            type="url"
          />
          <TagCloudSection
            heading={navCopy.tagCloud.heading}
            onNewTag={isNamingTag ? undefined : () => setIsNamingTag(true)}
            newTagDisabled={editLoading}
          >
            {isNamingTag ? (
              <NewTagForm
                id="nav-edit-new-tag"
                flow={newTag}
                onClose={() => setIsNamingTag(false)}
                onCreated={(tagId) => {
                  if (!editTagIds.includes(tagId)) onChangeTagIds([...editTagIds, tagId]);
                  setCreatedTagId(tagId);
                }}
              />
            ) : tags.length > 0 ? (
              <TagCloud bare className="text-(--nav-fg)">
                {sortedTags.map((tag) => {
                  const isOn = editTagIds.includes(tag.id);
                  return (
                    <SecondaryButton
                      key={tag.id}
                      label={<TagName title={tag.title} />}
                      on={isOn}
                      disabled={editLoading}
                      className={cn(
                        tag.id === createdTagId &&
                          isOn &&
                          'animate-tag-pulse motion-reduce:animate-none',
                      )}
                      onClick={() =>
                        onChangeTagIds(
                          isOn
                            ? editTagIds.filter((id) => id !== tag.id)
                            : [...editTagIds, tag.id],
                        )
                      }
                    />
                  );
                })}
              </TagCloud>
            ) : null}
          </TagCloudSection>
        </>
      ) : null}
      {editError ? <Note tone="error">{editError}</Note> : null}
      <NotchDivider />
      {/* Delete sits next to Save; a second tap confirms it. */}
      <PanelActions
        secondary={
          <DeleteButton
            label={isTag ? navCopy.editForm.deleteTag : navCopy.editForm.deleteFeed}
            confirmLabel={isTag ? navCopy.editForm.confirmDeleteTag : navCopy.editForm.confirmDeleteFeed}
            onConfirm={() => void remove()}
            disabled={editLoading}
          />
        }
        primary={
          <PrimaryButton type="submit" disabled={editLoading || !editTitle.trim()}>
            {editLoading ? navCopy.editForm.saving : navCopy.editForm.save}
          </PrimaryButton>
        }
      />
    </form>
  );
}

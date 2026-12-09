'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { navCopy } from '@/content/nav';
import { readerCopy } from '@/content/reader';
import type { Tag } from '@/app/_lib/types';
import {
  Chip,
  NavField,
  Note,
  PanelHeader,
  NotchDivider,
  PanelActions,
  PrimaryButton,
  SecondaryButton,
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
  if (!editType || editItemId === null) return null;
  const isTag = editType === 'tag';

  const remove = async () => {
    const question = isTag
      ? navCopy.edit.confirmDeleteTag
      : navCopy.edit.confirmDeleteFeed;
    if (!confirm(question)) return;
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
            onClear={
              editTagIds.length > 0 && !isNamingTag ? () => onChangeTagIds([]) : undefined
            }
            clearDisabled={editLoading}
            onNewTag={isNamingTag ? undefined : () => setIsNamingTag(true)}
            newTagDisabled={editLoading}
          >
            {isNamingTag ? (
              <NewTagForm
                id="nav-edit-new-tag"
                flow={newTag}
                onClose={() => setIsNamingTag(false)}
              />
            ) : tags.length > 0 ? (
              <TagCloud bare className="text-(--nav-fg)">
                {tags.map((tag) => {
                  const isOn = editTagIds.includes(tag.id);
                  return (
                    <Chip
                      key={tag.id}
                      label={<TagName title={tag.title} />}
                      on={isOn}
                      disabled={editLoading}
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
      {/* Delete sits next to Save; it still asks to confirm. */}
      <PanelActions
        secondary={
          <SecondaryButton onClick={() => void remove()} disabled={editLoading}>
            {isTag ? navCopy.editForm.deleteTag : navCopy.editForm.deleteFeed}
          </SecondaryButton>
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

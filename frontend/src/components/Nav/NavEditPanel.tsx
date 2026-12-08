'use client';

import { toast } from 'sonner';
import { NOTIFICATION_COPY } from '@/lib/notificationCopy';
import type { Tag } from '@/app/_lib/types';
import {
  Chip,
  NavField,
  Note,
  PanelHeader,
  PrimaryButton,
  QuietButton,
} from './navUi';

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
}: NavEditPanelProps) {
  if (!editType || editItemId === null) return null;
  const isTag = editType === 'tag';

  const remove = async () => {
    const question = isTag
      ? 'Delete this tag? Feeds and posts keep existing, they only lose the tag.'
      : 'Are you sure you want to delete this feed?';
    if (!confirm(question)) return;
    const ok = isTag ? await onDeleteTag(editItemId) : await onDeleteFeed(editItemId);
    if (ok) {
      toast.success(
        isTag ? NOTIFICATION_COPY.app.tagDeleted : NOTIFICATION_COPY.app.feedDeleted,
      );
      onBack();
    }
  };

  const save = async (event: React.FormEvent) => {
    const ok = isTag ? await onUpdateTag(event) : await onUpdateFeed(event);
    if (ok) {
      toast.success(
        isTag ? NOTIFICATION_COPY.app.tagUpdated : NOTIFICATION_COPY.app.feedUpdated,
      );
      onBack();
    }
  };

  return (
    <form onSubmit={save} className="flex flex-col gap-2 pb-1">
      <PanelHeader title={editTitle || (isTag ? 'Tag' : 'Feed')} onBack={onBack} />
      <NavField
        id="nav-edit-title"
        label={isTag ? 'Name' : 'Title'}
        value={editTitle}
        onChange={onChangeTitle}
        disabled={editLoading}
      />
      {!isTag ? (
        <>
          <NavField
            id="nav-edit-url"
            label="Feed URL"
            value={editFeedUrl}
            onChange={onChangeFeedUrl}
            disabled={editLoading}
            type="url"
          />
          <span className="pt-1 pl-3.5 text-small text-(--nav-fg-muted)">Tags</span>
          <div className="flex flex-wrap gap-1.5 px-1 text-(--nav-fg)">
            {tags.map((tag) => {
              const isOn = editTagIds.includes(tag.id);
              return (
                <Chip
                  key={tag.id}
                  label={tag.title}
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
          </div>
        </>
      ) : null}
      {editError ? <Note tone="error">{editError}</Note> : null}
      <div className="flex items-center justify-between gap-2 pt-1">
        <QuietButton onClick={() => void remove()} disabled={editLoading}>
          {isTag ? 'Delete tag' : 'Delete feed'}
        </QuietButton>
        <PrimaryButton type="submit" disabled={editLoading || !editTitle.trim()}>
          {editLoading ? 'Saving…' : 'Save'}
        </PrimaryButton>
      </div>
    </form>
  );
}

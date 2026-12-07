'use client';

import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { fetchJson } from '@/app/_lib/fetchJson';
import type { DiscoveredFeed, Feed, Tag } from '@/app/_lib/types';
import { isProtectedCategoryTitle } from '@/lib/protectedCategories';

type Modal = 'none' | 'menu' | 'add' | 'edit';

type AddFeedSelectionResponse = {
  requires_selection: true;
  subscriptions: DiscoveredFeed[];
  source?: 'input_url' | 'base_url';
  notice?: string;
};

function isAddFeedSelectionResponse(
  value: unknown,
): value is AddFeedSelectionResponse {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as {
    requires_selection?: unknown;
    subscriptions?: unknown;
  };
  return (
    candidate.requires_selection === true &&
    Array.isArray(candidate.subscriptions)
  );
}

type FeedManagementDeps = {
  setActiveModal: (modal: Modal) => void;
  invalidateReaderData: () => Promise<void>;
  setIsLoading: (loading: boolean) => void;
  setError: (message: string | null) => void;
  setSelectedTagIds: React.Dispatch<React.SetStateAction<number[]>>;
};

/**
 * Form state and actions for adding, editing and deleting feeds and tags
 * (the Organize panel and the Add/Edit views in the menu).
 */
export function useFeedManagement({
  setActiveModal,
  invalidateReaderData,
  setIsLoading,
  setError,
  setSelectedTagIds,
}: FeedManagementDeps) {
  const [newFeedUrl, setNewFeedUrl] = useState('');
  const [newFeedTagIds, setNewFeedTagIds] = useState<number[]>([]);
  const [addFeedLoading, setAddFeedLoading] = useState(false);
  const [addFeedError, setAddFeedError] = useState<string | null>(null);
  const [discoveredFeeds, setDiscoveredFeeds] = useState<DiscoveredFeed[]>([]);
  const [selectedDiscoveredFeedUrl, setSelectedDiscoveredFeedUrl] =
    useState('');
  const [newTagTitle, setNewTagTitle] = useState('');
  const [addTagLoading, setAddTagLoading] = useState(false);
  const [addTagError, setAddTagError] = useState<string | null>(null);

  // Edit modal form state
  const [editType, setEditType] = useState<'feed' | 'tag' | null>(null);
  const [editItemId, setEditItemId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editFeedUrl, setEditFeedUrl] = useState('');
  const [editTagIds, setEditTagIds] = useState<number[]>([]);
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const resetAddModalForm = useCallback(() => {
    setNewTagTitle('');
    setAddTagError(null);
    setNewFeedUrl('');
    setNewFeedTagIds([]);
    setAddFeedError(null);
    setDiscoveredFeeds([]);
    setSelectedDiscoveredFeedUrl('');
  }, []);

  const openAddModal = useCallback(() => {
    resetAddModalForm();
    setActiveModal('add');
  }, [resetAddModalForm, setActiveModal]);

  const closeAddModal = useCallback(() => {
    resetAddModalForm();
    setActiveModal('menu');
  }, [resetAddModalForm, setActiveModal]);

  const handleSetNewFeedUrl = useCallback((value: string) => {
    setNewFeedUrl(value);
    setDiscoveredFeeds([]);
    setSelectedDiscoveredFeedUrl('');
    setAddFeedError(null);
  }, []);

  const resetEditModalForm = useCallback(() => {
    setEditType(null);
    setEditItemId(null);
    setEditTitle('');
    setEditFeedUrl('');
    setEditTagIds([]);
    setEditError(null);
  }, []);

  const openEditModal = useCallback(
    (type: 'feed' | 'tag', item: Feed | Tag) => {
      if (type === 'tag') {
        const tag = item as Tag;
        if (tag.kind === 'auto' || isProtectedCategoryTitle(tag.title)) {
          toast.error('This tag is managed automatically.');
          return;
        }
      }
      resetEditModalForm();
      setEditType(type);
      setEditItemId(item.id);
      setEditTitle(item.title);
      if (type === 'feed') {
        const feed = item as Feed;
        setEditFeedUrl(feed.feed_url || '');
        setEditTagIds(feed.tag_ids ?? []);
      }
      setActiveModal('edit');
      setEditError(null);
    },
    [resetEditModalForm, setActiveModal],
  );

  const closeEditModal = useCallback(() => {
    resetEditModalForm();
    setActiveModal('menu');
  }, [resetEditModalForm, setActiveModal]);

  async function addFeed(e: React.FormEvent): Promise<boolean> {
    e.preventDefault();

    const trimmedUrl = newFeedUrl.trim();
    const trimmedSelectedFeedUrl = selectedDiscoveredFeedUrl.trim();
    if (!trimmedUrl && !trimmedSelectedFeedUrl) {
      setAddFeedError('Enter a feed URL.');
      return false;
    }

    setAddFeedLoading(true);
    setAddFeedError(null);

    try {
      const requestBody: {
        feed_url?: string;
        selected_feed_url?: string;
        tag_ids: number[];
      } = { tag_ids: newFeedTagIds };
      if (trimmedUrl) {
        requestBody.feed_url = trimmedUrl;
      }
      if (trimmedSelectedFeedUrl) {
        requestBody.selected_feed_url = trimmedSelectedFeedUrl;
      }

      const response = await fetchJson<unknown>('/api/feeds/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });

      if (isAddFeedSelectionResponse(response)) {
        const subscriptions = response.subscriptions;
        if (subscriptions.length === 0) {
          setAddFeedError(
            'No discoverable feeds found for this URL. Please try another URL.',
          );
          setDiscoveredFeeds([]);
          setSelectedDiscoveredFeedUrl('');
          return false;
        }

        setDiscoveredFeeds(subscriptions);
        setSelectedDiscoveredFeedUrl(subscriptions[0]?.url ?? '');
        // The Add feed panel explains the choice next to the options.
        setAddFeedError(null);
        return false;
      }

      setNewFeedUrl('');
      setNewFeedTagIds([]);
      setDiscoveredFeeds([]);
      setSelectedDiscoveredFeedUrl('');
      await invalidateReaderData();
      return true;
    } catch (e) {
      setAddFeedError(e instanceof Error ? e.message : 'Failed to add feed');
      return false;
    } finally {
      setAddFeedLoading(false);
    }
  }

  async function addTag(e: React.FormEvent): Promise<boolean> {
    e.preventDefault();

    const trimmedTitle = newTagTitle.trim();
    if (!trimmedTitle) return false;

    setAddTagLoading(true);
    setAddTagError(null);

    try {
      await fetchJson<unknown>('/api/tags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: trimmedTitle }),
      });

      setNewTagTitle('');
      await invalidateReaderData();
      return true;
    } catch (e) {
      setAddTagError(e instanceof Error ? e.message : 'Failed to add tag');
      return false;
    } finally {
      setAddTagLoading(false);
    }
  }

  async function deleteTag(tagId: number): Promise<boolean> {
    setIsLoading(true);
    setError(null);

    try {
      await fetchJson<{ ok: boolean }>(`/api/tags/${tagId}`, {
        method: 'DELETE',
      });

      setSelectedTagIds((prev) => prev.filter((id) => id !== tagId));
      await invalidateReaderData();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete tag');
      return false;
    } finally {
      setIsLoading(false);
    }
  }

  async function deleteFeed(feedId: number): Promise<boolean> {
    setIsLoading(true);
    setError(null);

    try {
      await fetchJson<{ ok: boolean }>(`/api/feeds/${feedId}`, {
        method: 'DELETE',
      });

      await invalidateReaderData();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete feed');
      return false;
    } finally {
      setIsLoading(false);
    }
  }

  async function updateTag(e: React.FormEvent): Promise<boolean> {
    e.preventDefault();

    if (!editItemId) return false;

    const trimmedTitle = editTitle.trim();
    if (!trimmedTitle) return false;

    setEditLoading(true);
    setEditError(null);

    try {
      await fetchJson<{ ok: boolean }>(`/api/tags/${editItemId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: trimmedTitle }),
      });

      await invalidateReaderData();
      return true;
    } catch (e) {
      setEditError(e instanceof Error ? e.message : 'Failed to update tag');
      return false;
    } finally {
      setEditLoading(false);
    }
  }

  async function updateFeed(e: React.FormEvent): Promise<boolean> {
    e.preventDefault();

    if (!editItemId) return false;

    const trimmedTitle = editTitle.trim();
    const trimmedUrl = editFeedUrl.trim();

    if (!trimmedTitle || !trimmedUrl) return false;

    setEditLoading(true);
    setEditError(null);

    try {
      const requestBody = {
        title: trimmedTitle,
        feed_url: trimmedUrl,
        tag_ids: editTagIds,
      };

      await fetchJson<{ ok: boolean }>(`/api/feeds/${editItemId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });

      await invalidateReaderData();
      return true;
    } catch (e) {
      setEditError(e instanceof Error ? e.message : 'Failed to update feed');
      return false;
    } finally {
      setEditLoading(false);
    }
  }

  return {
    newFeedUrl,
    setNewFeedUrl,
    newFeedTagIds,
    setNewFeedTagIds,
    addFeedLoading,
    addFeedError,
    discoveredFeeds,
    selectedDiscoveredFeedUrl,
    setSelectedDiscoveredFeedUrl,
    newTagTitle,
    setNewTagTitle,
    addTagLoading,
    addTagError,
    editType,
    editItemId,
    editTitle,
    setEditTitle,
    editFeedUrl,
    setEditFeedUrl,
    editTagIds,
    setEditTagIds,
    editLoading,
    editError,
    resetAddModalForm,
    openAddModal,
    closeAddModal,
    handleSetNewFeedUrl,
    resetEditModalForm,
    openEditModal,
    closeEditModal,
    addFeed,
    addTag,
    deleteTag,
    deleteFeed,
    updateTag,
    updateFeed,
  };
}

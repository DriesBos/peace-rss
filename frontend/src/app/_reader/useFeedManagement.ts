'use client';

import { useCallback, useState } from 'react';
import { navCopy } from '@/content/nav';
import { readerCopy } from '@/content/reader';
import { toast } from 'sonner';
import { fetchJson } from '@/app/_lib/fetchJson';
import type { DiscoveredFeed, Feed, Tag } from '@/app/_lib/types';
import { stripTrackingParams } from '@/lib/cleanUrl';
import { isProtectedCategoryTitle } from '@/lib/protectedCategories';

type Modal = 'none' | 'menu' | 'add' | 'edit';

type AddFeedSelectionResponse = {
  requires_selection: true;
  subscriptions: DiscoveredFeed[];
  /** Nothing found and the site's page refused us (bot wall). */
  site_blocked?: boolean;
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

/** Something Komorebi can follow on a page without a feed (lib/webFeed). */
export type WebFeedOption = {
  kind: 'list' | 'script' | 'watch';
  rule: unknown;
  label: string;
  count: number;
  preview: Array<{ title: string; link: string; image: string | null; publishedAt: string | null }>;
  /** Items dated in the last year, or null when unknown. */
  posts_last_year: number | null;
  year_capped: boolean;
  last_post_at: string | null;
};

export type WebFeedDetection = {
  pageUrl: string;
  pageTitle: string;
  options: WebFeedOption[];
  pages: Array<{ label: string; url: string }>;
  scripted: boolean;
};

/** Web feed steps of the Add feed panel. */
export type WebFeedFlow = {
  /** The typed page first, then each section page the user opened. */
  detections: WebFeedDetection[];
  /** The picked option as "page:option" (indexes into detections), or ''. */
  selected: string;
  select: (key: string) => void;
  loading: boolean;
  error: string | null;
  /** Read a page: the typed address, or add one of the site's pages. */
  start: (url?: string) => Promise<void>;
  /** Back from the web feed step to the feed list. */
  cancel: () => void;
  subscribe: () => Promise<boolean>;
};

function hostLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Default feed name: "sogenhanda.com · Projects", or the page title for Watch. */
function webFeedTitle(detection: WebFeedDetection, option: WebFeedOption): string {
  const host = hostLabel(detection.pageUrl);
  if (option.kind === 'watch') return detection.pageTitle || host;
  return `${host} · ${option.label}`;
}

/** The feed just subscribed to, shown on the Add feed success step. */
export type AddedFeed = {
  id: number;
  /** The address picked in the feed list, to unmark it on Undo. */
  pickedUrl?: string;
  title: string;
  url: string;
  last_post_at: string | null;
  posts_per_week: number | null;
};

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
  const [addedFeed, setAddedFeed] = useState<AddedFeed | null>(null);
  const [addedFeedSaving, setAddedFeedSaving] = useState(false);
  /** The address was looked up: the feed list shows, even when empty. */
  const [feedsSearched, setFeedsSearched] = useState(false);
  /** The looked-up site blocks feed readers: no web feed offered. */
  const [siteBlocked, setSiteBlocked] = useState(false);
  const [webDetections, setWebDetections] = useState<WebFeedDetection[]>([]);
  const [webSelected, setWebSelected] = useState('');
  const [webLoading, setWebLoading] = useState(false);
  const [webError, setWebError] = useState<string | null>(null);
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
    setSiteBlocked(false);
    setSelectedDiscoveredFeedUrl('');
    setAddedFeed(null);
    setFeedsSearched(false);
    setWebDetections([]);
    setWebSelected('');
    setWebError(null);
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
    setSiteBlocked(false);
    setSelectedDiscoveredFeedUrl('');
    setAddFeedError(null);
    setFeedsSearched(false);
  }, []);

  /** Leave the failure step: back to the list or the URL. */
  const dismissAddFeedError = useCallback(() => {
    setAddFeedError(null);
  }, []);

  /** Leave the feed list: back to the URL, which is kept. */
  const cancelFeedChoice = useCallback(() => {
    setDiscoveredFeeds([]);
    setSiteBlocked(false);
    setSelectedDiscoveredFeedUrl('');
    setAddFeedError(null);
    setFeedsSearched(false);
    setWebDetections([]);
    setWebSelected('');
    setWebError(null);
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
          toast.error(readerCopy.errors.tagManaged);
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

    // Pasted links often carry utm_*/fbclid; show and send the clean URL.
    const trimmedUrl = stripTrackingParams(newFeedUrl);
    if (trimmedUrl !== newFeedUrl) setNewFeedUrl(trimmedUrl);
    const trimmedSelectedFeedUrl = selectedDiscoveredFeedUrl.trim();
    if (!trimmedUrl && !trimmedSelectedFeedUrl) {
      setAddFeedError(navCopy.addFeed.errors.enterUrl);
      return false;
    }

    setAddFeedLoading(true);
    setAddFeedError(null);

    try {
      // Tags are put on afterwards, on the success step.
      const requestBody: {
        feed_url?: string;
        selected_feed_url?: string;
      } = {};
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
        // Always a list, even of one, so its activity is seen before
        // subscribing. Empty: the list step offers a web feed instead.
        const subscriptions = response.subscriptions;
        setDiscoveredFeeds(subscriptions);
        setSiteBlocked(Boolean(response.site_blocked));
        // Pick for the user only an exact match for what was typed: the
        // typed page's own feed, or the only feed found. Otherwise nothing
        // is picked and Subscribe stays off until they choose.
        const notFollowing = subscriptions.filter((feed) => !feed.following);
        const exact =
          notFollowing.find((feed) => feed.matches_path) ??
          (subscriptions.length === 1 && !subscriptions.some((f) => f.matches_path === false)
            ? notFollowing[0]
            : undefined);
        setSelectedDiscoveredFeedUrl(exact?.url ?? '');
        setFeedsSearched(true);
        setAddFeedError(null);
        return false;
      }

      const created = (response ?? {}) as {
        feed_id?: unknown;
        id?: unknown;
        title?: unknown;
        feed_url?: unknown;
        last_post_at?: unknown;
        posts_per_week?: unknown;
      };
      const createdId = Number(created.feed_id ?? created.id);
      const subscribedUrl = trimmedSelectedFeedUrl || trimmedUrl;
      setAddedFeed({
        id: createdId,
        pickedUrl: trimmedSelectedFeedUrl,
        title: typeof created.title === 'string' ? created.title : '',
        url: typeof created.feed_url === 'string' ? created.feed_url : subscribedUrl,
        last_post_at: typeof created.last_post_at === 'string' ? created.last_post_at : null,
        posts_per_week:
          typeof created.posts_per_week === 'number' ? created.posts_per_week : null,
      });
      setNewFeedTagIds([]);
      // The list stays behind the success step for "Add another".
      markFollowing(trimmedSelectedFeedUrl, true);
      setSelectedDiscoveredFeedUrl('');
      await invalidateReaderData();
      return true;
    } catch (e) {
      setAddFeedError(e instanceof Error ? e.message : navCopy.addFeed.errors.addFeed);
      return false;
    } finally {
      setAddFeedLoading(false);
    }
  }

  /** Reads a page and lists what can be followed on it. */
  async function startWebFeed(url?: string): Promise<void> {
    const target = (url ?? stripTrackingParams(newFeedUrl)).trim();
    if (!target) return;
    // A section page (Works, Essays…) is added below the first page's options.
    const adding = Boolean(url) && webDetections.length > 0;
    if (adding && webDetections.some((d) => d.pageUrl === target)) return;
    setWebLoading(true);
    setWebError(null);
    try {
      const detection = await fetchJson<WebFeedDetection>('/api/web-feeds/detect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: target }),
      });
      if (adding) {
        setWebDetections((current) => [...current, detection]);
      } else {
        setWebDetections([detection]);
        // The best option is picked; the user can swap.
        setWebSelected(detection.options.length > 0 ? '0:0' : '');
      }
    } catch (e) {
      setWebError(e instanceof Error ? e.message : navCopy.addFeed.errors.readPage);
    } finally {
      setWebLoading(false);
    }
  }

  async function subscribeWebFeed(): Promise<boolean> {
    const [pageIndex, optionIndex] = webSelected.split(':').map(Number);
    const detection = webDetections[pageIndex ?? -1];
    const option = detection?.options[optionIndex ?? -1];
    if (!detection || !option) return false;
    setWebLoading(true);
    setWebError(null);
    try {
      const title = webFeedTitle(detection, option);
      const created = await fetchJson<{
        feed_id?: number;
        last_post_at?: string | null;
        posts_per_week?: number | null;
      }>('/api/web-feeds', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ page_url: detection.pageUrl, rule: option.rule, title }),
      });
      setAddedFeed({
        id: Number(created.feed_id),
        title,
        url: detection.pageUrl,
        last_post_at: created.last_post_at ?? null,
        posts_per_week: created.posts_per_week ?? null,
      });
      setNewFeedTagIds([]);
      setAddFeedError(null);
      setWebDetections([]);
      setWebSelected('');
      await invalidateReaderData();
      return true;
    } catch (e) {
      setWebError(e instanceof Error ? e.message : navCopy.addFeed.errors.makeWebFeed);
      return false;
    } finally {
      setWebLoading(false);
    }
  }

  /** Mark a listed feed as followed (after subscribing) or not (after Undo). */
  function markFollowing(url: string, following: boolean) {
    if (!url) return;
    setDiscoveredFeeds((current) =>
      current.map((feed) => (feed.url === url ? { ...feed, following } : feed)),
    );
  }

  const webFeed: WebFeedFlow = {
    detections: webDetections,
    selected: webSelected,
    select: setWebSelected,
    loading: webLoading,
    error: webError,
    start: startWebFeed,
    cancel: () => {
      setWebDetections([]);
      setWebSelected('');
      setWebError(null);
    },
    subscribe: subscribeWebFeed,
  };

  /** Success step "Undo": unsubscribe again and go back to the list. */
  async function undoAddedFeed(): Promise<boolean> {
    if (!addedFeed || !Number.isInteger(addedFeed.id)) return false;
    setAddedFeedSaving(true);
    try {
      await fetchJson<{ ok: boolean }>(`/api/feeds/${addedFeed.id}`, { method: 'DELETE' });
      markFollowing(addedFeed.pickedUrl ?? '', false);
      setNewFeedTagIds([]);
      setAddedFeed(null);
      await invalidateReaderData();
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : navCopy.addFeed.errors.undo);
      return false;
    } finally {
      setAddedFeedSaving(false);
    }
  }

  /** Success step "Done": put the picked tags on the new feed. */
  async function finishAddedFeed(): Promise<boolean> {
    if (!addedFeed) return true;
    if (newFeedTagIds.length === 0 || !Number.isInteger(addedFeed.id)) return true;
    setAddedFeedSaving(true);
    setAddFeedError(null);
    try {
      await fetchJson<{ ok: boolean }>(`/api/feeds/${addedFeed.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tag_ids: newFeedTagIds }),
      });
      await invalidateReaderData();
      return true;
    } catch (e) {
      toast.error(
        e instanceof Error
          ? navCopy.addFeed.errors.tagsNotSavedBecause(e.message)
          : navCopy.addFeed.errors.tagsNotSaved,
      );
      return true;
    } finally {
      setAddedFeedSaving(false);
    }
  }

  /** Success step "Add another from <site>": save the tags, back to the list. */
  async function addAnotherFeed(): Promise<void> {
    await finishAddedFeed();
    setAddedFeed(null);
    setNewFeedTagIds([]);
  }

  async function addTag(e?: { preventDefault(): void }): Promise<boolean> {
    e?.preventDefault();

    // "#" is how tags are shown, not part of the name.
    const trimmedTitle = newTagTitle.trim().replace(/^#+\s*/, '');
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
      setAddTagError(e instanceof Error ? e.message : readerCopy.errors.createTag);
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
      setError(e instanceof Error ? e.message : readerCopy.errors.deleteTag);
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
      setError(e instanceof Error ? e.message : readerCopy.errors.deleteFeed);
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
      setEditError(e instanceof Error ? e.message : readerCopy.errors.updateTag);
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
      setEditError(e instanceof Error ? e.message : readerCopy.errors.updateFeed);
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
    feedsSearched,
    siteBlocked,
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
    cancelFeedChoice,
    dismissAddFeedError,
    addedFeed,
    addedFeedSaving,
    finishAddedFeed,
    undoAddedFeed,
    addAnotherFeed,
    webFeed,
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

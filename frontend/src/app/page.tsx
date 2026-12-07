'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { gsap } from 'gsap';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { EntryList } from '@/components/EntryList/EntryList';
import { EntryPanel } from '@/components/EntryPanel/EntryPanel';
import type { ArticlePhase } from '@/components/ArticleView/ArticleView';
import { NavMenu } from '@/components/Nav/NavMenu';
import { NavMiniPlayer } from '@/components/Nav/NavMiniPlayer';
import { FilterBar } from '@/components/Nav/FilterBar';
import { useKeydown } from '@/hooks/useKeydown';
import { fetchJson } from '@/app/_lib/fetchJson';
import type {
  DiscoveredFeed,
  Entry,
  Feed,
  ReaderPreferences,
  Tag,
} from '@/app/_lib/types';
import { useReaderData } from '@/hooks/useReaderData';
import { useReaderGestures } from '@/hooks/useReaderGestures';
import { useHideOnScroll } from '@/hooks/useHideOnScroll';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { fetchReaderPreferences } from '@/lib/readerApi';
import { cn } from '@/lib/cn';
import { DEFAULT_ENTRIES_PAGE_SIZE } from '@/lib/entriesQuery';
import { NOTIFICATION_COPY } from '@/lib/notificationCopy';
import {
  isProtectedCategoryTitle,
} from '@/lib/protectedCategories';
import { readerQueryKeys } from '@/lib/readerQueryKeys';
import {
  getStoredListLayout,
  persistListLayout,
  type ListLayout,
} from '@/lib/listLayout';

type ActiveModal = 'none' | 'menu' | 'add' | 'edit';

const DEFAULT_READER_PREFERENCES: ReaderPreferences = {
  id: 0,
  entries_per_page: DEFAULT_ENTRIES_PAGE_SIZE,
  keyboard_shortcuts: true,
  show_reading_time: true,
  entry_swipe: true,
};

const getBrowserWindow = (): Window | null => {
  if (typeof window === 'undefined') return null;
  return window;
};

/** The open article lives in the URL as ?entry=<id>. */
const ENTRY_PARAM = 'entry';

const readEntryParam = (): number | null => {
  const win = getBrowserWindow();
  if (!win) return null;
  const id = Number(new URL(win.location.href).searchParams.get(ENTRY_PARAM));
  return Number.isInteger(id) && id > 0 ? id : null;
};

/** Sets or drops ?entry= without a navigation (Next keeps its own state). */
const writeEntryParam = (entryId: number | null, mode: 'push' | 'replace') => {
  const win = getBrowserWindow();
  if (!win) return;
  const url = new URL(win.location.href);
  if (entryId === null) url.searchParams.delete(ENTRY_PARAM);
  else url.searchParams.set(ENTRY_PARAM, String(entryId));
  const href = `${url.pathname}${url.search}${url.hash}`.replace(/%2C/g, ',');
  if (mode === 'push') win.history.pushState(null, '', href);
  else win.history.replaceState(null, '', href);
};

const getBrowserNavigator = (): Navigator | null => {
  if (typeof navigator === 'undefined') return null;
  return navigator;
};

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

function normalizeReaderPreferences(
  data: ReaderPreferences | undefined,
): ReaderPreferences {
  return {
    ...DEFAULT_READER_PREFERENCES,
    ...(data ?? {}),
    entries_per_page:
      data && data.entries_per_page > 0
        ? data.entries_per_page
        : DEFAULT_ENTRIES_PAGE_SIZE,
  };
}

/** Pause in typing before the feed shows search results. */
const SEARCH_DEBOUNCE_MS = 700;

export default function Home() {
  const [selectedEntryId, setSelectedEntryId] = useState<number | null>(null);
  const [articlePhase, setArticlePhase] = useState<ArticlePhase>('closed');
  // A post opened from a link that isn't in the loaded list.
  const [linkedEntry, setLinkedEntry] = useState<Entry | null>(null);
  // An ?entry= in the URL at load, opened once the reader is ready.
  const [initialEntryParam] = useState(readEntryParam);
  const pendingLinkRef = useRef<number | null>(initialEntryParam);
  // True when this session pushed the current ?entry= history entry, so
  // closing can go back through history (the iOS back swipe does the same).
  const pushedEntryRef = useRef(false);
  // Tags toggled on in the menu; a post needs any one of them.
  const [selectedTagIds, setSelectedTagIds] = useState<number[]>([]);
  const [statusFilter, setStatusFilter] = useState<'unread' | 'all'>('unread');
  // Read from localStorage after mount; null until then so the first
  // entries request already uses the stored layout.
  const [listLayout, setListLayout] = useState<ListLayout | null>(null);
  // A stack opened from its label: one source's posts, kept in the URL
  // (?feed=<id>) so back and reload work.
  const urlParams = useSearchParams();
  const feedFilterId = useMemo(() => {
    const id = Number(urlParams.get('feed'));
    return Number.isInteger(id) && id > 0 ? id : null;
  }, [urlParams]);
  const [isStarredView, setIsStarredView] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSearchQuery, setActiveSearchQuery] = useState('');
  const [searchMode, setSearchMode] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isTogglingStar, setIsTogglingStar] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [isProvisioned, setIsProvisioned] = useState(false);
  const [provisionError, setProvisionError] = useState<string | null>(null);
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
  const fetchingOriginalEntryIdsRef = useRef<Set<number>>(new Set());
  const [fetchingOriginalEntryIds, setFetchingOriginalEntryIds] = useState<
    Set<number>
  >(new Set());
  const [originalFetchStatusById, setOriginalFetchStatusById] = useState<
    Record<number, 'success' | 'error'>
  >({});
  const [activeModal, setActiveModal] = useState<ActiveModal>('none');
  const [isOffline, setIsOffline] = useState(false);

  // Secondary pages (About, Updates…) send their burger here as ?menu=open.
  const openMenuFromUrl = urlParams.get('menu') === 'open';
  useEffect(() => {
    if (!openMenuFromUrl) return;
    setActiveModal('menu');
    const url = new URL(window.location.href);
    url.searchParams.delete('menu');
    window.history.replaceState(window.history.state, '', url);
  }, [openMenuFromUrl]);

  // Edit modal form state
  const [editType, setEditType] = useState<'feed' | 'tag' | null>(null);
  const [editItemId, setEditItemId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editFeedUrl, setEditFeedUrl] = useState('');
  const [editTagIds, setEditTagIds] = useState<number[]>([]);
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const queryClient = useQueryClient();
  const readerPreferencesQuery = useQuery({
    queryKey: readerQueryKeys.preferences,
    enabled: isProvisioned,
    queryFn: ({ signal }) => fetchReaderPreferences({ signal }),
  });
  const readerPreferences = useMemo(
    () => normalizeReaderPreferences(readerPreferencesQuery.data),
    [readerPreferencesQuery.data],
  );
  const readerDataEnabled =
    isProvisioned && !readerPreferencesQuery.isPending && listLayout !== null;

  useEffect(() => {
    setListLayout(getStoredListLayout());
  }, []);

  const handleListLayoutChange = useCallback((layout: ListLayout) => {
    setListLayout(layout);
    persistListLayout(layout);
  }, []);

  useEffect(() => {
    if (readerPreferencesQuery.error) {
      console.error('Failed to load reader preferences', readerPreferencesQuery.error);
    }
  }, [readerPreferencesQuery.error]);


  const view = useMemo(
    () => ({
      searchMode,
      searchQuery: activeSearchQuery,
      isStarredView,
      selectedTagIds,
      statusFilter,
      // A single source's list is always chronological.
      stacked: listLayout !== 'chronological' && feedFilterId === null,
      feedId: feedFilterId,
    }),
    [
      feedFilterId,
      searchMode,
      activeSearchQuery,
      isStarredView,
      selectedTagIds,
      statusFilter,
      listLayout,
    ],
  );

  const {
    feeds,
    tags,
    counts,
    fetchEntriesData,
    entries,
    total,
    isLoading,
    isRefreshingFeeds,
    error,
    setEntries,
    setIsLoading,
    setError,
    loadMore,
    refreshAll,
    invalidateReaderData,
  } = useReaderData({
    isProvisioned: readerDataEnabled,
    view,
    pageSize: readerPreferences.entries_per_page,
  });

  const entriesRef = useRef<Entry[]>([]);
  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);

  const openMenuModal = useCallback(() => {
    setActiveModal('menu');
  }, []);

  // Tags a person can put on a feed: their own, minus the managed
  // Instagram/Twitter ones. Automatic tags belong to posts, not feeds.
  const assignableTags = useMemo(
    () =>
      tags.filter(
        (tag) => tag.kind === 'manual' && !isProtectedCategoryTitle(tag.title),
      ),
    [tags],
  );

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
  }, [resetAddModalForm]);

  const closeAddModal = useCallback(() => {
    resetAddModalForm();
    setActiveModal('menu');
  }, [resetAddModalForm]);

  const handleSetNewFeedUrl = useCallback((value: string) => {
    setNewFeedUrl(value);
    setDiscoveredFeeds([]);
    setSelectedDiscoveredFeedUrl('');
    setAddFeedError(null);
  }, []);

  useEffect(() => {
    const win = getBrowserWindow();
    const nav = getBrowserNavigator();
    if (!win || !nav) return;
    const updateOnlineStatus = () => setIsOffline(!nav.onLine);
    updateOnlineStatus();
    win.addEventListener('online', updateOnlineStatus);
    win.addEventListener('offline', updateOnlineStatus);
    return () => {
      win.removeEventListener('online', updateOnlineStatus);
      win.removeEventListener('offline', updateOnlineStatus);
    };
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
    [resetEditModalForm],
  );

  const closeEditModal = useCallback(() => {
    resetEditModalForm();
    setActiveModal('menu');
  }, [resetEditModalForm]);

  const feedsById = useMemo(() => {
    const map = new Map<number, Feed>();
    for (const feed of feeds) map.set(feed.id, feed);
    return map;
  }, [feeds]);

  // Header: the person's own tags, then the automatic ones that
  // currently match at least one post.
  const headerTags = useMemo(
    () => tags.filter((tag) => tag.kind === 'manual' || tag.has_entries),
    [tags],
  );

  const selectedEntry = useMemo(() => {
    return (
      entries.find((e) => e.id === selectedEntryId) ??
      (linkedEntry && linkedEntry.id === selectedEntryId ? linkedEntry : null)
    );
  }, [entries, selectedEntryId, linkedEntry]);

  const selectedEntryRef = useRef<Entry | null>(null);
  // Stacks whose top post was read while the panel was open. When the
  // panel closes, each card swaps in place to its source's next unread post.
  const stacksToAdvanceRef = useRef<Set<number>>(new Set());
  useEffect(() => {
    selectedEntryRef.current = selectedEntry;
  }, [selectedEntry]);
  const linkedEntryIdRef = useRef<number | null>(null);
  useEffect(() => {
    linkedEntryIdRef.current = linkedEntry?.id ?? null;
  }, [linkedEntry]);

  const isUpdatingStatusRef = useRef(false);
  useEffect(() => {
    isUpdatingStatusRef.current = isUpdatingStatus;
  }, [isUpdatingStatus]);

  const selectedOriginalFetchStatus = useMemo(() => {
    if (!selectedEntry) return undefined;
    return originalFetchStatusById[selectedEntry.id];
  }, [selectedEntry, originalFetchStatusById]);

  const { selectedIndex, hasPrev, hasNext } = useMemo(() => {
    const index = entries.findIndex((e) => e.id === selectedEntryId);
    return {
      selectedIndex: index,
      hasPrev: index > 0,
      hasNext: index >= 0 && index < entries.length - 1,
    };
  }, [entries, selectedEntryId]);

  const syncSelection = useCallback((nextEntries: Entry[]) => {
    setSelectedEntryId((prev) =>
      prev &&
      (nextEntries.some((entry) => entry.id === prev) ||
        linkedEntryIdRef.current === prev)
        ? prev
        : null,
    );
  }, []);

  const refreshAllData = useCallback(async (): Promise<boolean> => {
    const data = await refreshAll();
    if (data?.entries) {
      syncSelection(data.entries);
    }
    return data !== null;
  }, [refreshAll, syncSelection]);

  const refreshAllDataWithToast = useCallback(async () => {
    const didSucceed = await refreshAllData();
    if (didSucceed) {
      toast(NOTIFICATION_COPY.app.feedRefreshed);
    } else {
      toast.error(NOTIFICATION_COPY.app.feedRefreshFailed);
    }
    return didSucceed;
  }, [refreshAllData]);

  const handleLoadMore = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      await loadMore();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load more');
    } finally {
      setIsLoading(false);
    }
  }, [loadMore, setError, setIsLoading]);

  const markEntryStatus = useCallback(
    async (entryIds: number[], status: 'read' | 'unread') => {
      await fetchJson<{ ok: true }>('/api/entries/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entry_ids: entryIds, status }),
      });
    },
    [],
  );

  const markEntryStatusKeepalive = useCallback(
    (entryIds: number[], status: 'read' | 'unread') => {
      return fetch('/api/entries/status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'cache-control': 'no-store',
        },
        body: JSON.stringify({ entry_ids: entryIds, status }),
        cache: 'no-store',
        credentials: 'same-origin',
        keepalive: true,
      });
    },
    [],
  );

  const markEntryReadOnOpen = useCallback(
    (entryId: number) => {
      const current = entriesRef.current.find((entry) => entry.id === entryId);
      if (!current || (current.status ?? 'unread') !== 'unread') return;

      if (
        view.stacked &&
        view.statusFilter === 'unread' &&
        !view.searchMode &&
        !view.isStarredView &&
        (current.stack_count ?? 0) > 0
      ) {
        stacksToAdvanceRef.current.add(current.feed_id);
      }

      void markEntryStatus([entryId], 'read')
        .then(() => {
          // Keep the post in the loaded list (as read) so the open
          // panel stays open; only the counts need re-reading.
          setEntries((prev) =>
            prev.map((entry) =>
              entry.id === entryId ? { ...entry, status: 'read' } : entry,
            ),
          );
          return Promise.all([
            queryClient.invalidateQueries({ queryKey: readerQueryKeys.tags }),
            queryClient.invalidateQueries({ queryKey: readerQueryKeys.feeds }),
          ]);
        })
        .catch((e) => {
          console.error('Failed to mark entry as read on open', e);
        });
    },
    [markEntryStatus, queryClient, setEntries, view],
  );

  const markSelectedEntryReadForExternalLink = useCallback(() => {
    const current = selectedEntryRef.current;
    if (!current || (current.status ?? 'unread') !== 'unread') return;

    void markEntryStatusKeepalive([current.id], 'read')
      .then((response) => {
        if (!response.ok) throw new Error(`Request failed (${response.status})`);
        return invalidateReaderData();
      })
      .catch((e) => {
        console.error('Failed to mark entry as read for external link', e);
      });
  }, [invalidateReaderData, markEntryStatusKeepalive]);

  const markCurrentScopeAsRead = useCallback(async () => {
    if (searchMode || isStarredView) {
      const unreadEntryIds = entriesRef.current
        .filter((entry) => (entry.status ?? 'unread') === 'unread')
        .map((entry) => entry.id);

      if (unreadEntryIds.length === 0) return;
      await markEntryStatus(unreadEntryIds, 'read');
      return;
    }

    // Everything unread in the current view: the selected tags, or
    // without tags the whole main list.
    await fetchJson<{ ok: true }>('/api/entries/mark-all-read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tag_ids: selectedTagIds }),
    });
  }, [isStarredView, markEntryStatus, searchMode, selectedTagIds]);

  const setEntryStatusById = useCallback(
    async (entryId: number, status: 'read' | 'unread'): Promise<boolean> => {
      if (isUpdatingStatusRef.current) return false;
      isUpdatingStatusRef.current = true;
      setIsUpdatingStatus(true);
      setError(null);
      try {
        await markEntryStatus([entryId], status);
        await invalidateReaderData();
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to update status');
        return false;
      } finally {
        isUpdatingStatusRef.current = false;
        setIsUpdatingStatus(false);
      }
    },
    [invalidateReaderData, markEntryStatus, setError],
  );

  const markCurrentPageAsRead = useCallback(async (): Promise<boolean> => {
    if (isUpdatingStatusRef.current) return false;

    isUpdatingStatusRef.current = true;
    setIsUpdatingStatus(true);
    setError(null);

    try {
      await markCurrentScopeAsRead();
      await invalidateReaderData();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to mark page as read');
      return false;
    } finally {
      isUpdatingStatusRef.current = false;
      setIsUpdatingStatus(false);
    }
  }, [invalidateReaderData, markCurrentScopeAsRead, setError]);

  async function toggleSelectedStar() {
    const current = selectedEntryRef.current;
    if (!current) return;
    if (isTogglingStar) return;

    setIsTogglingStar(true);
    setError(null);

    try {
      await fetchJson<{ ok: true }>(`/api/entries/${current.id}/star`, {
        method: 'POST',
      });
      await invalidateReaderData();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to toggle star');
    } finally {
      setIsTogglingStar(false);
    }
  }

  async function setSelectedStatus(status: 'read' | 'unread') {
    const current = selectedEntryRef.current;
    if (!current) return;
    await setEntryStatusById(current.id, status);
  }

  async function bootstrap() {
    try {
      const res = await fetchJson<{ ok: boolean; provisioned: boolean }>(
        '/api/bootstrap',
        { method: 'POST' },
      );
      if (res.ok && res.provisioned) {
        setIsProvisioned(true);
        setProvisionError(null);
      }
    } catch (e) {
      setProvisionError(e instanceof Error ? e.message : 'Provisioning failed');
      setIsProvisioned(false);
    }
  }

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



  const closeSearch = useCallback(() => {
    setIsSearchOpen(false);
    setSearchQuery('');
    setActiveSearchQuery('');
    setSearchMode(false);
  }, []);

  // Unread and All switch the status and keep the selected tags.
  const handleSelectUnread = useCallback(() => {
    closeSearch();
    setIsStarredView(false);
    setStatusFilter('unread');
  }, [closeSearch]);

  const handleSelectAll = useCallback(() => {
    closeSearch();
    setIsStarredView(false);
    setStatusFilter('all');
  }, [closeSearch]);

  const handleSelectStarred = useCallback(() => {
    // Starred view is exclusive from search/tag filters.
    closeSearch();
    setSelectedTagIds([]);
    setIsStarredView(true);
  }, [closeSearch]);

  // Tags are toggles: several can be on at once and widen the list
  // to posts that have any of them.
  const handleToggleTag = useCallback((tagId: number) => {
    setIsStarredView(false);
    setSelectedTagIds((prev) =>
      prev.includes(tagId)
        ? prev.filter((id) => id !== tagId)
        : [...prev, tagId],
    );
  }, []);

  const handleToggleEntryTag = useCallback(
    async (entryId: number, tagId: number, on: boolean) => {
      try {
        const result = await fetchJson<{ ok: boolean; tag_ids: number[] }>(
          `/api/entries/${entryId}/tags`,
          {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tag_id: tagId, on }),
          },
        );
        setEntries((prev) =>
          prev.map((entry) =>
            entry.id === entryId
              ? { ...entry, tag_ids: result.tag_ids }
              : entry,
          ),
        );
        await queryClient.invalidateQueries({ queryKey: readerQueryKeys.tags });
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Failed to update tags');
      }
    },
    [queryClient, setEntries],
  );

  // Wait for a pause in typing before the feed switches to results.
  useEffect(() => {
    if (!readerDataEnabled || !isSearchOpen) return;

    const trimmedQuery = searchQuery.trim();
    if (!trimmedQuery) {
      setActiveSearchQuery('');
      setSearchMode(false);
      return;
    }

    const win = getBrowserWindow();
    if (!win) return;
    const timeoutId = win.setTimeout(() => {
      setSearchMode(true);
      setIsStarredView(false);
      setSelectedEntryId(null);
      setActiveSearchQuery(trimmedQuery);
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      win.clearTimeout(timeoutId);
    };
  }, [isSearchOpen, readerDataEnabled, searchQuery]);

  const fetchOriginalArticle = useCallback(
    async (entryId?: number, options?: { force?: boolean }) => {
      const force = Boolean(options?.force);
      const targetEntry = entryId
        ? entriesRef.current.find((entry) => entry.id === entryId) ?? null
        : selectedEntryRef.current;

      if (!targetEntry || !isProvisioned) return;

      const fetchStatus = originalFetchStatusById[targetEntry.id];
      if (!force && fetchStatus === 'success') return;
      if (fetchingOriginalEntryIdsRef.current.has(targetEntry.id)) return;

      fetchingOriginalEntryIdsRef.current.add(targetEntry.id);
      setFetchingOriginalEntryIds(new Set(fetchingOriginalEntryIdsRef.current));
      setError(null);

      try {
        const result = await fetchJson<{
          ok: boolean;
          content: string;
          preview?: string;
          thumbnail_url?: string;
          reading_time?: number;
          tag_ids?: number[];
        }>(`/api/entries/${targetEntry.id}/fetch-content`, { method: 'POST' });

        if (result.ok && result.content) {
          // Update the entry in the entries array with the new content
          setEntries((prev) =>
            prev.map((e) =>
              e.id === targetEntry.id
                ? {
                    ...e,
                    content: result.content,
                    preview: result.preview,
                    thumbnail_url: result.thumbnail_url ?? e.thumbnail_url,
                    reading_time: result.reading_time ?? e.reading_time,
                    tag_ids: result.tag_ids ?? e.tag_ids,
                  }
                : e,
            ),
          );
          setOriginalFetchStatusById((prev) => ({
            ...prev,
            [targetEntry.id]: 'success',
          }));
        } else {
          setOriginalFetchStatusById((prev) => ({
            ...prev,
            [targetEntry.id]: 'error',
          }));
        }
      } catch {
        // Fetching the original runs on every open; a failure keeps the
        // feed's content, so mark it for the retry button but stay quiet.
        setOriginalFetchStatusById((prev) => ({
          ...prev,
          [targetEntry.id]: 'error',
        }));
      } finally {
        fetchingOriginalEntryIdsRef.current.delete(targetEntry.id);
        setFetchingOriginalEntryIds(
          new Set(fetchingOriginalEntryIdsRef.current),
        );
      }
    },
    [
      isProvisioned,
      originalFetchStatusById,
      setError,
      setEntries,
    ],
  );

  useEffect(() => {
    if (!isProvisioned || selectedEntryId === null) return;

    void fetchOriginalArticle(selectedEntryId);
    // Only auto-fetch when the selected entry changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isProvisioned, selectedEntryId]);

  const selectEntry = useCallback(
    (entryId: number) => {
      setSelectedEntryId(entryId);
      if (!isProvisioned) return;
      markEntryReadOnOpen(entryId);
    },
    [isProvisioned, markEntryReadOnOpen],
  );

  // Opening an article adds ?entry=<id> to history, so back (button, swipe,
  // Escape) returns to the feed. Prev/next swap the id in place.
  const handleEntrySelect = useCallback(
    (entryId: number) => {
      const current = readEntryParam();
      if (current === null) {
        writeEntryParam(entryId, 'push');
        pushedEntryRef.current = true;
      } else if (current !== entryId) {
        writeEntryParam(entryId, 'replace');
      }
      selectEntry(entryId);
    },
    [selectEntry],
  );

  const closeEntry = useCallback(() => {
    setSelectedEntryId(null);
    if (pushedEntryRef.current) {
      pushedEntryRef.current = false;
      getBrowserWindow()?.history.back();
      return;
    }
    if (readEntryParam() !== null) writeEntryParam(null, 'replace');
  }, []);

  /** The article closed for another reason (a filter changed): drop ?entry=. */
  const dropEntryParam = useCallback(() => {
    if (pendingLinkRef.current !== null) return;
    pushedEntryRef.current = false;
    if (readEntryParam() !== null) writeEntryParam(null, 'replace');
  }, []);

  // Open the post an ?entry= link names: from the loaded list when it's
  // there, otherwise fetched on its own (prev/next then stay off).
  const openLinkedEntry = useCallback(
    (entryId: number) => {
      if (entriesRef.current.some((entry) => entry.id === entryId)) {
        selectEntry(entryId);
        return;
      }
      setSelectedEntryId(entryId);
      void fetchJson<Entry>(`/api/entries/${entryId}`)
        .then((entry) => {
          setLinkedEntry(entry);
          if ((entry.status ?? 'unread') === 'unread') {
            void markEntryStatus([entry.id], 'read').catch((e) => {
              console.error('Failed to mark entry as read on open', e);
            });
          }
        })
        .catch((e) => {
          console.error('Failed to open the linked post', e);
          setSelectedEntryId((current) =>
            current === entryId ? null : current,
          );
          pushedEntryRef.current = false;
          writeEntryParam(null, 'replace');
        });
    },
    [selectEntry, markEntryStatus],
  );

  // The mini player opens the episode's post, loaded or not, like a link.
  const openPlayerEntry = useCallback(
    (entryId: number) => {
      const current = readEntryParam();
      if (current === null) {
        writeEntryParam(entryId, 'push');
        pushedEntryRef.current = true;
      } else if (current !== entryId) {
        writeEntryParam(entryId, 'replace');
      }
      openLinkedEntry(entryId);
    },
    [openLinkedEntry],
  );

  // Back and forward through ?entry= history.
  useEffect(() => {
    const win = getBrowserWindow();
    if (!win) return;
    const onPopState = () => {
      const entryId = readEntryParam();
      pushedEntryRef.current = entryId !== null;
      if (entryId === null) {
        setSelectedEntryId(null);
        return;
      }
      if (entryId !== selectedEntryRef.current?.id) openLinkedEntry(entryId);
    };
    win.addEventListener('popstate', onPopState);
    return () => win.removeEventListener('popstate', onPopState);
  }, [openLinkedEntry]);

  const navigateToPrev = useCallback(() => {
    if (hasPrev && selectedIndex > 0) {
      handleEntrySelect(entries[selectedIndex - 1].id);
    }
  }, [hasPrev, selectedIndex, entries, handleEntrySelect]);

  const navigateToNext = useCallback(() => {
    if (hasNext && selectedIndex < entries.length - 1) {
      handleEntrySelect(entries[selectedIndex + 1].id);
    }
  }, [hasNext, selectedIndex, entries, handleEntrySelect]);

  const canSwipe =
    readerPreferences.entry_swipe &&
    selectedEntryId !== null &&
    activeModal === 'none';
  const { appRef, pullState, pullOffset, indicatorHeight, indicatorLabel } =
    useReaderGestures({
      isProvisioned,
      isLoading,
      canSwipe,
      hasNext,
      hasPrev,
      onNavigateNext: navigateToNext,
      onNavigatePrev: navigateToPrev,
      onRefresh: async () => {
        await refreshAllDataWithToast();
      },
    });

  // Bootstrap on mount
  useEffect(() => {
    void bootstrap();
  }, []);

  // Query keys reload entries; selection only needs clearing.
  useEffect(() => {
    if (!readerDataEnabled) return;
    setSelectedEntryId(null);
    dropEntryParam();
  }, [
    dropEntryParam,
    activeSearchQuery,
    selectedTagIds,
    statusFilter,
    isStarredView,
    searchMode,
    readerDataEnabled,
    readerPreferences.entries_per_page,
    feedFilterId,
    listLayout,
  ]);

  // An ?entry= link at load: open it once the first entries are in.
  useEffect(() => {
    const entryId = pendingLinkRef.current;
    if (entryId === null || !readerDataEnabled || isLoading) return;
    pendingLinkRef.current = null;
    openLinkedEntry(entryId);
  }, [readerDataEnabled, isLoading, openLinkedEntry]);

  // Back on the list: move each read stack on to its next unread post,
  // keeping the card where it is. A fully read stack stays, dimmed.
  useEffect(() => {
    if (selectedEntryId !== null) return;
    const feedIds = [...stacksToAdvanceRef.current];
    if (feedIds.length === 0) return;
    stacksToAdvanceRef.current.clear();
    let cancelled = false;
    void Promise.all(
      feedIds.map((feedId) =>
        fetchEntriesData({
          limit: 1,
          offset: 0,
          status: 'unread',
          feedId,
          stacked: true,
        })
          .then((res) => ({ feedId, next: res.entries[0] ?? null }))
          .catch((e) => {
            console.error('Failed to load the next post in a stack', e);
            return { feedId, next: null };
          }),
      ),
    ).then((results) => {
      if (cancelled) return;
      const nextByFeed = new Map(
        results
          .filter((r) => r.next)
          .map((r) => [r.feedId, r.next as Entry]),
      );
      if (nextByFeed.size === 0) return;
      setEntries((prev) =>
        prev.map((entry) => {
          const next = nextByFeed.get(entry.feed_id);
          return next && entry.status === 'read' && entry.stack_count
            ? next
            : entry;
        }),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [selectedEntryId, fetchEntriesData, setEntries]);

  const isEditableTarget = useCallback((target: EventTarget | null) => {
    if (!(target instanceof HTMLElement)) return false;
    if (target.isContentEditable) return true;
    const tagName = target.tagName;
    if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') {
      return true;
    }
    if (target.getAttribute('role') === 'textbox') return true;
    return false;
  }, []);

  const router = useRouter();
  const searchParams = useSearchParams();

  const openStack = useCallback(
    (feedId: number) => {
      const params = new URLSearchParams(searchParams.toString());
      params.delete(ENTRY_PARAM);
      params.set('feed', String(feedId));
      const qs = params.toString().replace(/%2C/g, ',');
      router.push(`/?${qs}`);
      getBrowserWindow()?.scrollTo({ top: 0 });
    },
    [router, searchParams],
  );

  const closeStack = useCallback(() => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete(ENTRY_PARAM);
    params.delete('feed');
    const qs = params.toString().replace(/%2C/g, ',');
    router.push(qs ? `/?${qs}` : '/');
  }, [router, searchParams]);

  // Collapsing the nav drops any half-filled Add or Edit form.
  const closeNav = useCallback(() => {
    resetAddModalForm();
    resetEditModalForm();
    setActiveModal('none');
  }, [resetAddModalForm, resetEditModalForm]);

  // Footer tag tap: back to the feed with only that tag on.
  const filterByTag = useCallback(
    (tagId: number) => {
      closeSearch();
      setIsStarredView(false);
      setSelectedTagIds([tagId]);
      setSelectedEntryId(null);
      dropEntryParam();
      if (feedFilterId !== null) closeStack();
      getBrowserWindow()?.scrollTo({ top: 0 });
    },
    [closeSearch, closeStack, dropEntryParam, feedFilterId],
  );

  useEffect(() => {
    const win = getBrowserWindow();
    if (!win) return;

    const onOpenAdd = () => openAddModal();
    win.addEventListener('peace-rss:open-add-modal', onOpenAdd);
    return () => {
      win.removeEventListener('peace-rss:open-add-modal', onOpenAdd);
    };
  }, [openAddModal]);

  // The selected tags live in the URL (?tags=games,review) so a
  // combination can be bookmarked and survives a reload.
  const didReadTagsFromUrlRef = useRef(false);
  useEffect(() => {
    if (didReadTagsFromUrlRef.current || tags.length === 0) return;
    didReadTagsFromUrlRef.current = true;
    const slugs = (searchParams.get('tags') ?? '')
      .split(',')
      .map((slug) => slug.trim())
      .filter(Boolean);
    if (slugs.length === 0) return;
    const ids = slugs
      .map((slug) => tags.find((tag) => tag.slug === slug)?.id)
      .filter((id): id is number => typeof id === 'number');
    if (ids.length > 0) setSelectedTagIds(ids);
  }, [searchParams, tags]);

  useEffect(() => {
    if (!didReadTagsFromUrlRef.current) return;
    const slugs = selectedTagIds
      .map((id) => tags.find((tag) => tag.id === id)?.slug)
      .filter((slug): slug is string => Boolean(slug));
    const next = slugs.join(',');
    if ((searchParams.get('tags') ?? '') === next) return;

    const params = new URLSearchParams(searchParams.toString());
    // A tag change closes the article (see the query-keys effect).
    params.delete(ENTRY_PARAM);
    if (next) params.set('tags', next);
    else params.delete('tags');
    const qs = params.toString().replace(/%2C/g, ',');
    router.replace(qs ? `/?${qs}` : '/', { scroll: false });
  }, [router, searchParams, selectedTagIds, tags]);

  useEffect(() => {
    if (searchParams.get('openAdd') !== '1') return;
    openAddModal();

    const remaining = new URLSearchParams(searchParams.toString());
    remaining.delete('openAdd');
    const qs = remaining.toString();
    router.replace(qs ? `/?${qs}` : '/', { scroll: false });
  }, [openAddModal, router, searchParams]);

  // Keyboard shortcuts for navigation
  useKeydown(
    (e) => {
      // Don't trigger shortcuts if user is typing in an input
      if (
        isEditableTarget(e.target) ||
        isEditableTarget(document.activeElement)
      ) {
        return;
      }

      // r or R = refresh all feeds
      if (e.key === 'r' || e.key === 'R') {
        // Preserve browser hard/soft reload shortcuts (Cmd/Ctrl + R).
        if (e.metaKey || e.ctrlKey) return;
        e.preventDefault();
        void refreshAllDataWithToast();
        return;
      }

      // m or M = mark/unmark entry (when entry is open)
      if (e.key === 'm' || e.key === 'M') {
        const current = selectedEntryRef.current;
        if (!current) return;
        e.preventDefault();
        const currentStatus = current.status ?? 'unread';
        const nextStatus = currentStatus === 'unread' ? 'read' : 'unread';
        void (async () => {
          const ok = await setEntryStatusById(current.id, nextStatus);
          if (!ok) return;
          toast(
            nextStatus === 'read'
              ? NOTIFICATION_COPY.app.articleMarked
              : NOTIFICATION_COPY.app.articleUnmarked,
          );
        })();
        return;
      }

      if (e.key === 'f' || e.key === 'F') {
        if (!selectedEntryRef.current) return;
        e.preventDefault();
        void toggleSelectedStar();
        return;
      }

      if (e.key === 'd' || e.key === 'D') {
        if (!selectedEntryRef.current) return;
        e.preventDefault();
        void fetchOriginalArticle(undefined, { force: true });
        return;
      }

      if (e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        void (async () => {
          const ok = await markCurrentPageAsRead();
          if (!ok) return;
          toast(NOTIFICATION_COPY.app.articleMarked);
        })();
        return;
      }

      // ArrowDown, n, or j = next entry
      if (e.key === 'ArrowDown' || e.key === 'n' || e.key === 'j') {
        e.preventDefault();
        if (hasNext) navigateToNext();
      }
      // ArrowUp, p, or k = previous entry
      else if (e.key === 'ArrowUp' || e.key === 'p' || e.key === 'k') {
        e.preventDefault();
        if (hasPrev) navigateToPrev();
      }
      // ArrowRight = next entry (when entry is open)
      else if (e.key === 'ArrowRight') {
        if (!selectedEntry) return;
        e.preventDefault();
        if (hasNext) navigateToNext();
      }
      // ArrowLeft = previous entry (when entry is open)
      else if (e.key === 'ArrowLeft') {
        if (!selectedEntry) return;
        e.preventDefault();
        if (hasPrev) navigateToPrev();
      }
    },
    {
      enabled: readerPreferences.keyboard_shortcuts,
      target: getBrowserWindow(),
    },
  );

  // After an article has faded out, fade the feed back in at its old spot
  // (both stay in the page flow; no full-screen fixed layer, see ArticleView).
  const reducedMotion = usePrefersReducedMotion();
  const prevArticlePhaseRef = useRef<ArticlePhase>(articlePhase);
  useLayoutEffect(() => {
    const previous = prevArticlePhaseRef.current;
    prevArticlePhaseRef.current = articlePhase;
    const feed = appRef.current;
    if (!feed || previous !== 'closing' || articlePhase !== 'closed') return;
    if (reducedMotion) return;
    const tween = gsap.fromTo(
      feed,
      { opacity: 0 },
      { opacity: 1, duration: 0.25, ease: 'power2.out', clearProps: 'opacity' },
    );
    return () => {
      tween.kill();
      gsap.set(feed, { clearProps: 'opacity' });
    };
  }, [articlePhase, appRef, reducedMotion]);

  const isAllMode = !searchMode && !isStarredView && statusFilter === 'all';
  const canLoadMore = total > entries.length;
  // The dock's back lobe hides while reading down, and comes back on scroll
  // up, at the top and at the article footer.
  const backHidden = useHideOnScroll(
    (selectedEntry !== null || feedFilterId !== null) && activeModal === 'none',
  );

  return (
    <>
      <>
        {/* Show provisioning error with retry button */}
        {provisionError && !isProvisioned ? (
          <div className="relative flex min-h-screen w-full flex-col gap-section pt-page-top will-change-transform [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div style={{ padding: '2rem', textAlign: 'center' }}>
              <div className="border-b border-fg-muted bg-surface px-3 py-[10px] text-[13px] whitespace-pre-wrap text-fg wrap-anywhere">{provisionError}</div>
              <button
                className={cn(
                  'cursor-pointer appearance-none rounded-sm border border-fg bg-fg px-4 py-2 text-[14px] text-app',
                  'transition-all duration-200 ease-[ease] hover:not-disabled:opacity-(--opacity-hover)',
                  'disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled)',
                )}
                onClick={() => void bootstrap()}
                style={{ marginTop: '1rem' }}
              >
                Retry
              </button>
            </div>
          </div>
        ) : !isProvisioned ? (
          <div className="relative flex min-h-screen w-full flex-col gap-section pt-page-top will-change-transform [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div style={{ padding: '2rem', textAlign: 'center' }}>
              Setting up your account...
            </div>
          </div>
        ) : (
          <>
          <div
            className={cn(
              'relative flex min-h-screen w-full flex-col gap-section pt-page-top will-change-transform [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
              // While an article is the page (including its fades), the
              // feed steps out of the flow but stays mounted and laid out
              // (rows keep their measured heights), so closing returns to
              // the same spot.
              articlePhase !== 'closed' &&
                'invisible absolute inset-x-0 top-0 h-0 min-h-0 overflow-hidden',
            )}
            inert={articlePhase !== 'closed'}
            ref={appRef}
            style={{
              transform: `translateY(${pullOffset}px)`,
              transition:
                pullState === 'pulling' ? 'none' : 'transform 0.2s ease',
            }}
          >
            <div
              className={cn(
                'group/pull pointer-events-none absolute inset-x-0 top-[env(safe-area-inset-top)] z-(--z-feed)',
                'flex h-0 items-end justify-center overflow-hidden transition-[height] duration-200 ease-[ease]',
              )}
              data-state={pullState}
              style={{ height: indicatorHeight }}
              aria-live="polite"
            >
              {indicatorLabel ? (
                <span className={cn(
                    'pt-1 pb-[6px] text-small/[1.45] tracking-[0.24em] text-fg-muted uppercase opacity-80',
                    'group-data-[state=fetching]/pull:animate-pull-pulse group-data-[state=fetching]/pull:opacity-100',
                    'group-data-[state=done]/pull:text-fg group-data-[state=done]/pull:opacity-100',
                  )}>
                  {indicatorLabel}
                </span>
              ) : null}
            </div>
            {isRefreshingFeeds && (
              <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+32px)] flex animate-pull-pulse justify-center text-small tracking-[0.18em] text-fg-muted uppercase" aria-live="polite">
                Refreshing feeds...
              </div>
            )}
            {isOffline ? (
              <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+8px)] z-(--z-feed) flex justify-center text-small text-fg-muted">
                Offline
              </div>
            ) : null}

            {error ? <div className="border-b border-fg-muted bg-surface px-3 py-[10px] text-[13px] whitespace-pre-wrap text-fg wrap-anywhere">{error}</div> : null}

            <FilterBar
              items={[
                // A stack opened from its label (?feed=<id>). Starred and
                // search ignore the source, so it only shows outside them.
                ...(feedFilterId !== null && !searchMode && !isStarredView
                  ? [
                      {
                        key: `feed-${feedFilterId}`,
                        label: feedsById.get(feedFilterId)?.title ?? 'Source',
                        onRemove: closeStack,
                      },
                    ]
                  : []),
                ...(isStarredView
                  ? [
                      {
                        key: 'starred',
                        label: 'Starred',
                        onRemove: () => setIsStarredView(false),
                      },
                    ]
                  : []),
                ...selectedTagIds.map((tagId) => ({
                  key: `tag-${tagId}`,
                  label: tags.find((tag) => tag.id === tagId)?.title ?? 'Tag',
                  onRemove: () => handleToggleTag(tagId),
                })),
              ]}
              onClearAll={() => {
                setIsStarredView(false);
                setSelectedTagIds([]);
                if (feedFilterId !== null) closeStack();
              }}
              forceCollapsed={activeModal !== 'none'}
            />

            <EntryList
              entries={entries}
              selectedEntryId={selectedEntryId}
              feedsById={feedsById}
              onEntrySelect={handleEntrySelect}
              canLoadMore={canLoadMore}
              isLoading={isLoading}
              onLoadMore={handleLoadMore}
              searchMode={searchMode}
              isAllEntriesView={isAllMode}
              isStarredView={isStarredView}
              onStackOpen={openStack}
              paused={articlePhase !== 'closed'}
            />


            <NavMenu
              mode={activeModal === 'none' ? 'closed' : activeModal}
              onOpen={openMenuModal}
              onClose={closeNav}
              back={
                backHidden
                  ? null
                  : selectedEntry
                  ? { label: 'Back to list', onBack: closeEntry }
                  : feedFilterId !== null
                    ? { label: 'Back to all stacks', onBack: closeStack }
                    : null
              }
              searchQuery={searchQuery}
              onSearchQueryChange={(value) => {
                setIsSearchOpen(true);
                setSearchQuery(value);
              }}
              onClearSearch={closeSearch}
              searchMode={searchMode}
              searchResults={searchMode ? entries : []}
              searchTotal={total}
              searchLoading={isLoading}
              onOpenSearchResult={handleEntrySelect}
              tagsPanel={{
                tags,
                feeds,
                tagCount: headerTags.length,
                selectedTagIds,
                view: isStarredView ? 'starred' : statusFilter,
                counts,
                isLoading,
                onSelectView: (next) => {
                  if (next === 'starred') handleSelectStarred();
                  else if (next === 'all') handleSelectAll();
                  else handleSelectUnread();
                },
                onToggleTag: handleToggleTag,
                onClearTags: () => {
                  setIsStarredView(false);
                  setSelectedTagIds([]);
                },
                onOpenFeed: openStack,
                onAddFeed: openAddModal,
                onEditTag: (tag) => openEditModal('tag', tag),
                onEditFeed: (feed) => openEditModal('feed', feed),
              }}
              settingsPanel={{
                listLayout: listLayout ?? 'stacked',
                onListLayoutChange: handleListLayoutChange,
                isLoading,
              }}
              addPanel={{
                tags: assignableTags,
                newTagTitle,
                setNewTagTitle,
                addTagLoading,
                addTagError,
                addTag,
                newFeedUrl,
                setNewFeedUrl: handleSetNewFeedUrl,
                newFeedTagIds,
                setNewFeedTagIds,
                discoveredFeeds,
                selectedDiscoveredFeedUrl,
                setSelectedDiscoveredFeedUrl,
                addFeedLoading,
                addFeedError,
                addFeed,
                isLoading,
              }}
              onCloseAdd={closeAddModal}
              editPanel={{
                editType,
                editItemId,
                tags: assignableTags,
                editTitle,
                editFeedUrl,
                editTagIds,
                editLoading,
                editError,
                onDeleteTag: deleteTag,
                onDeleteFeed: deleteFeed,
                onUpdateTag: updateTag,
                onUpdateFeed: updateFeed,
                onChangeTitle: setEditTitle,
                onChangeFeedUrl: setEditFeedUrl,
                onChangeTagIds: setEditTagIds,
              }}
              onCloseEdit={closeEditModal}
            />
            <NavMiniPlayer
              menuOpen={activeModal !== 'none'}
              onOpenEntry={openPlayerEntry}
            />
          </div>

          <EntryPanel
            entry={selectedEntry}
            feedsById={feedsById}
            tags={tags}
            assignableTags={assignableTags}
            onFilterByTag={filterByTag}
            onToggleTag={(tagId, on) => {
              if (!selectedEntry) return;
              void handleToggleEntryTag(selectedEntry.id, tagId, on);
            }}
            onToggleStar={() => void toggleSelectedStar()}
            onOpenExternalLink={markSelectedEntryReadForExternalLink}
            onFetchOriginal={() =>
              void fetchOriginalArticle(undefined, { force: true })
            }
            fetchingOriginal={
              selectedEntry
                ? fetchingOriginalEntryIds.has(selectedEntry.id)
                : false
            }
            originalFetchStatus={selectedOriginalFetchStatus}
            onSetStatus={(status) => void setSelectedStatus(status)}
            onNavigatePrev={navigateToPrev}
            onNavigateNext={navigateToNext}
            hasPrev={hasPrev}
            hasNext={hasNext}
            isTogglingStar={isTogglingStar}
            isUpdatingStatus={isUpdatingStatus}
            phase={articlePhase}
            onPhaseChange={setArticlePhase}
          />
          </>
        )}
      </>
    </>
  );
}

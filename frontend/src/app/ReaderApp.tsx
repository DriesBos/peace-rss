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
import { NAV_TOGGLE_ID, NavMenu } from '@/components/Nav/NavMenu';
import { NavMiniPlayer } from '@/components/Nav/NavMiniPlayer';
import { VideoLayer } from '@/components/VideoLayer/VideoLayer';
import { FilterBar } from '@/components/Nav/FilterBar';
import { useKeydown } from '@/hooks/useKeydown';
import { fetchJson } from '@/app/_lib/fetchJson';
import type { Entry, Feed, ReaderPreferences } from '@/app/_lib/types';
import { useReaderData } from '@/hooks/useReaderData';
import { useReaderGestures } from '@/hooks/useReaderGestures';
import { useHydrated } from '@/hooks/useHydrated';
import { useFeedManagement } from './_reader/useFeedManagement';
import { useHideOnScroll } from '@/hooks/useHideOnScroll';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { fetchReaderPreferences } from '@/lib/readerApi';
import { cn } from '@/lib/cn';
import { DEFAULT_ENTRIES_PAGE_SIZE } from '@/lib/entriesQuery';
import { readerCopy } from '@/content/reader';
import {
  isProtectedCategoryTitle,
} from '@/lib/protectedCategories';
import { readerQueryKeys } from '@/lib/readerQueryKeys';
import {
  DEVICE_CACHE_GC_MS,
  restoreDeviceCache,
  restoredFromDevice,
  startSavingDeviceCache,
} from '@/lib/deviceCache';
import { markListVisible } from '@/lib/perf';
import { IconBookmark } from '@/components/icons/IconBookmark';
import {
  feedCardSelector,
  markFeedScroll,
  restoreFeedScroll,
  type FeedScrollMark,
} from '@/lib/scrollAnchor';
import {
  DEFAULT_LIST_LAYOUT,
  getStoredListLayout,
  markStackedNudgeShown,
  persistListLayout,
  shouldNudgeStacked,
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

/** An article's HTML counts as fresh this long. */
const ENTRY_CONTENT_STALE_MS = 5 * 60_000;

/** Posts at the top of the list whose articles load ahead when idle. */
const WARM_ENTRY_COUNT = 6;

/** Back after this long in the background: the list is refreshed. */
const RESUME_REFRESH_MS = 5 * 60_000;

type ReaderAppProps = {
  /** Whose data this is: the copy kept on the device is tied to it. */
  userId: string;
  /** Server already found a synced account: skip waiting on bootstrap. */
  initialProvisioned: boolean;
  /** Miniflux preferences read on the server, when provisioned. */
  initialPreferences: ReaderPreferences | null;
};

export function ReaderApp({
  userId,
  initialProvisioned,
  initialPreferences,
}: ReaderAppProps) {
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
  // Read from localStorage once hydrated; null until then so the first
  // entries request already uses the stored layout.
  const hydrated = useHydrated();
  const [chosenListLayout, setListLayout] = useState<ListLayout | null>(null);
  const listLayout: ListLayout | null =
    chosenListLayout ?? (hydrated ? getStoredListLayout() : null);
  // A stack opened from its label: one source's posts, kept in the URL
  // (?feed=<id>) so back and reload work.
  const urlParams = useSearchParams();
  const feedFilterId = useMemo(() => {
    const id = Number(urlParams.get('feed'));
    return Number.isInteger(id) && id > 0 ? id : null;
  }, [urlParams]);
  const [isSavedView, setIsSavedView] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSearchQuery, setActiveSearchQuery] = useState('');
  const [searchMode, setSearchMode] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isTogglingSave, setIsTogglingSave] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [isProvisioned, setIsProvisioned] = useState(initialProvisioned);
  const [provisionError, setProvisionError] = useState<string | null>(null);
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
  const [prevOpenMenuFromUrl, setPrevOpenMenuFromUrl] = useState(false);
  if (openMenuFromUrl !== prevOpenMenuFromUrl) {
    setPrevOpenMenuFromUrl(openMenuFromUrl);
    if (openMenuFromUrl) setActiveModal('menu');
  }
  useEffect(() => {
    if (!openMenuFromUrl) return;
    const url = new URL(window.location.href);
    url.searchParams.delete('menu');
    window.history.replaceState(window.history.state, '', url);
  }, [openMenuFromUrl]);


  const queryClient = useQueryClient();

  // Show the copy of feeds, tags, list and articles kept on this device
  // (lib/deviceCache.ts) while the first requests are on their way, then
  // keep that copy up to date.
  useEffect(() => {
    let stopSaving: (() => void) | undefined;
    let cancelled = false;
    void restoreDeviceCache(queryClient, userId).then(() => {
      if (!cancelled) stopSaving = startSavingDeviceCache(queryClient, userId);
    });
    return () => {
      cancelled = true;
      stopSaving?.();
    };
  }, [queryClient, userId]);

  const readerPreferencesQuery = useQuery({
    queryKey: readerQueryKeys.preferences,
    enabled: isProvisioned,
    queryFn: ({ signal }) => fetchReaderPreferences({ signal }),
    initialData: initialPreferences ?? undefined,
  });
  const readerPreferences = useMemo(
    () => normalizeReaderPreferences(readerPreferencesQuery.data),
    [readerPreferencesQuery.data],
  );
  const readerDataEnabled =
    isProvisioned && !readerPreferencesQuery.isPending && listLayout !== null;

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
      isSavedView,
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
      isSavedView,
      selectedTagIds,
      statusFilter,
      listLayout,
    ],
  );

  const {
    feeds,
    feedsLoaded,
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

  // A new account (or one that removed every feed): the list shows a
  // welcome text and the menu guides to the first feed.
  const isEmptyAccount = feedsLoaded && feeds.length === 0;

  // One-time tip: once a single source floods the Chronological list,
  // suggest Stacked. Needs 5+ sources so a first feed doesn't trigger it.
  useEffect(() => {
    if (!feedsLoaded || listLayout === null) return;
    if (!shouldNudgeStacked(listLayout, feeds)) return;
    markStackedNudgeShown();
    toast(readerCopy.toasts.stackedNudge, {
      duration: 10000,
      action: {
        label: readerCopy.toasts.stackedNudgeAction,
        onClick: () => handleListLayoutChange('stacked'),
      },
    });
  }, [feeds, feedsLoaded, listLayout, handleListLayoutChange]);

  const entriesRef = useRef<Entry[]>([]);
  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);

  // Add/edit forms for feeds and tags (Organize panel).
  const {
    newFeedUrl,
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
  } = useFeedManagement({
    setActiveModal,
    invalidateReaderData,
    setIsLoading,
    setError,
    setSelectedTagIds,
  });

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

  const listedEntry = useMemo(
    () => entries.find((e) => e.id === selectedEntryId) ?? null,
    [entries, selectedEntryId],
  );
  // The open post as last seen in the list. A refresh in the background
  // (app reopened, connection back) can drop a post that was just read
  // from the list; the article stays open on this copy.
  const [heldEntry, setHeldEntry] = useState<Entry | null>(null);
  if (listedEntry && listedEntry !== heldEntry) setHeldEntry(listedEntry);
  const selectedEntry = useMemo(() => {
    if (listedEntry) return listedEntry;
    if (linkedEntry && linkedEntry.id === selectedEntryId) return linkedEntry;
    return heldEntry && heldEntry.id === selectedEntryId ? heldEntry : null;
  }, [listedEntry, selectedEntryId, linkedEntry, heldEntry]);

  // List pages carry no article HTML: load the open post's content on its
  // own, and warm the neighbours so next/previous open without a wait.
  const fetchEntryContent = useCallback(
    (id: number) => fetchJson<Entry>(`/api/entries/${id}`),
    [],
  );
  const needsEntryContent =
    selectedEntry !== null && selectedEntry.content === undefined;
  const entryContentQuery = useQuery({
    queryKey: readerQueryKeys.entry(selectedEntryId ?? 0),
    queryFn: () => fetchEntryContent(selectedEntryId as number),
    enabled: needsEntryContent,
    staleTime: ENTRY_CONTENT_STALE_MS,
    gcTime: DEVICE_CACHE_GC_MS,
  });
  // Load a post's article ahead of opening it. Kept for a day, and saved
  // on the device, so it also opens without a connection.
  const prefetchEntryContent = useCallback(
    (id: number) => {
      void queryClient.prefetchQuery({
        queryKey: readerQueryKeys.entry(id),
        queryFn: () => fetchEntryContent(id),
        staleTime: ENTRY_CONTENT_STALE_MS,
        gcTime: DEVICE_CACHE_GC_MS,
      });
    },
    [queryClient, fetchEntryContent],
  );
  const selectedEntryWithContent = useMemo(() => {
    if (!selectedEntry) return selectedEntry;
    const loaded = entryContentQuery.data;
    if (!loaded || loaded.id !== selectedEntry.id) return selectedEntry;
    // Language only comes with the single-post read; keep it once the
    // content is replaced by "fetch original".
    return {
      ...selectedEntry,
      content: selectedEntry.content ?? loaded.content ?? '',
      language: selectedEntry.language ?? loaded.language,
    };
  }, [selectedEntry, entryContentQuery.data]);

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

  useEffect(() => {
    if (selectedIndex < 0) return;
    for (const neighbour of [entries[selectedIndex - 1], entries[selectedIndex + 1]]) {
      if (!neighbour || neighbour.content !== undefined) continue;
      prefetchEntryContent(neighbour.id);
    }
  }, [entries, selectedIndex, prefetchEntryContent]);

  // A finger or cursor on a card: its article is on the way before the tap
  // lands.
  const handleEntryIntent = useCallback(
    (entryId: number) => {
      const entry = entriesRef.current.find((e) => e.id === entryId);
      if (!entry || entry.content !== undefined) return;
      prefetchEntryContent(entryId);
    },
    [prefetchEntryContent],
  );

  // The first posts of the list load their articles when the browser is
  // idle: these are the ones most likely opened next. Skipped when the
  // device asks to save data.
  const warmEntryIds = useMemo(
    () =>
      entries
        .slice(0, WARM_ENTRY_COUNT)
        .filter((entry) => entry.content === undefined)
        .map((entry) => entry.id)
        .join(','),
    [entries],
  );
  useEffect(() => {
    const win = getBrowserWindow();
    const nav = getBrowserNavigator();
    if (!win || !nav || warmEntryIds === '' || !nav.onLine) return;
    const connection = (nav as Navigator & { connection?: { saveData?: boolean } })
      .connection;
    if (connection?.saveData) return;
    const warm = () => {
      for (const id of warmEntryIds.split(',')) prefetchEntryContent(Number(id));
    };
    if (typeof win.requestIdleCallback === 'function') {
      const handle = win.requestIdleCallback(warm, { timeout: 3000 });
      return () => win.cancelIdleCallback(handle);
    }
    const timeoutId = win.setTimeout(warm, 1500);
    return () => win.clearTimeout(timeoutId);
  }, [warmEntryIds, prefetchEntryContent]);

  // Measure how long opening the app takes until posts (or the empty
  // list) are on screen, see lib/perf.ts.
  useEffect(() => {
    if (!readerDataEnabled) return;
    if (entries.length === 0 && isLoading) return;
    markListVisible(restoredFromDevice() ? 'device' : 'network');
  }, [readerDataEnabled, entries.length, isLoading]);

  // Back from the background after a while (the Home Screen app keeps
  // running for days): refresh the lists. Not while an article is open.
  const hiddenAtRef = useRef<number | null>(null);
  useEffect(() => {
    const doc = getBrowserWindow()?.document;
    if (!doc) return;
    const onVisibilityChange = () => {
      if (doc.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now();
        return;
      }
      const hiddenAt = hiddenAtRef.current;
      hiddenAtRef.current = null;
      if (hiddenAt === null || Date.now() - hiddenAt < RESUME_REFRESH_MS) return;
      if (!readerDataEnabled || articlePhase !== 'closed') return;
      void invalidateReaderData();
    };
    doc.addEventListener('visibilitychange', onVisibilityChange);
    return () => doc.removeEventListener('visibilitychange', onVisibilityChange);
  }, [readerDataEnabled, articlePhase, invalidateReaderData]);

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
      toast(readerCopy.toasts.feedRefreshed);
    } else {
      toast.error(readerCopy.toasts.feedRefreshFailed);
    }
    return didSucceed;
  }, [refreshAllData]);

  const handleLoadMore = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      await loadMore();
    } catch (e) {
      setError(e instanceof Error ? e.message : readerCopy.errors.loadMore);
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
        !view.isSavedView &&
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
    if (searchMode || isSavedView) {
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
  }, [isSavedView, markEntryStatus, searchMode, selectedTagIds]);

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
        setError(e instanceof Error ? e.message : readerCopy.errors.updateStatus);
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
      setError(e instanceof Error ? e.message : readerCopy.errors.markPageRead);
      return false;
    } finally {
      isUpdatingStatusRef.current = false;
      setIsUpdatingStatus(false);
    }
  }, [invalidateReaderData, markCurrentScopeAsRead, setError]);

  async function toggleSelectedSave() {
    const current = selectedEntryRef.current;
    if (!current) return;
    if (isTogglingSave) return;

    setIsTogglingSave(true);
    setError(null);

    // Flip it in place, no list refetch: a refetch can drop the open post
    // from the current view (e.g. a read post in Unread) and close it.
    const setSaved = (saved: boolean) => {
      const apply = (entry: Entry) => (entry.id === current.id ? { ...entry, starred: saved } : entry);
      setEntries((prev) => prev.map(apply));
      setLinkedEntry((prev) => (prev ? apply(prev) : prev));
    };
    const next = !current.starred;
    setSaved(next);

    try {
      await fetchJson<{ ok: true }>(`/api/entries/${current.id}/star`, {
        method: 'POST',
      });
      // Only the Saved count and the saved-posts cache; the list stays put.
      void queryClient.invalidateQueries({ queryKey: readerQueryKeys.tags });
      void queryClient.invalidateQueries({ queryKey: readerQueryKeys.starredEntriesRoot });
    } catch (e) {
      setSaved(!next);
      setError(e instanceof Error ? e.message : readerCopy.errors.toggleSave);
    } finally {
      setIsTogglingSave(false);
    }
  }

  async function setSelectedStatus(status: 'read' | 'unread') {
    const current = selectedEntryRef.current;
    if (!current) return;
    await setEntryStatusById(current.id, status);
  }

  const bootstrap = useCallback(async () => {
    try {
      const res = await fetchJson<{ ok: boolean; provisioned: boolean }>(
        '/api/bootstrap',
        { method: 'POST' },
      );
      if (res.ok && res.provisioned) {
        setIsProvisioned(true);
        setProvisionError(null);
        // Lists may have started before bootstrap (the server saw an
        // account). If bootstrap had to replace a stale Miniflux token,
        // those first requests failed: load them again.
        const failed = queryClient
          .getQueryCache()
          .findAll({ queryKey: readerQueryKeys.all })
          .some((query) => query.state.status === 'error');
        if (failed) {
          void queryClient.invalidateQueries({ queryKey: readerQueryKeys.all });
        }
      }
    } catch (e) {
      setProvisionError(e instanceof Error ? e.message : readerCopy.errors.provisioning);
      setIsProvisioned(false);
    }
  }, [queryClient]);




  const closeSearch = useCallback(() => {
    setIsSearchOpen(false);
    setSearchQuery('');
    setActiveSearchQuery('');
    setSearchMode(false);
  }, []);

  // Unread and All switch the status and keep the selected tags.
  const handleSelectUnread = useCallback(() => {
    closeSearch();
    setIsSavedView(false);
    setStatusFilter('unread');
  }, [closeSearch]);

  const handleSelectAll = useCallback(() => {
    closeSearch();
    setIsSavedView(false);
    setStatusFilter('all');
  }, [closeSearch]);

  const handleSelectSaved = useCallback(() => {
    // Saved view is exclusive from search/tag filters.
    closeSearch();
    setSelectedTagIds([]);
    setIsSavedView(true);
  }, [closeSearch]);

  // Tags are toggles: several can be on at once and widen the list
  // to posts that have any of them.
  const handleToggleTag = useCallback((tagId: number) => {
    setIsSavedView(false);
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
        toast.error(e instanceof Error ? e.message : readerCopy.errors.updateTags);
      }
    },
    [queryClient, setEntries],
  );

  // Clearing the search field leaves search mode right away.
  if (
    readerDataEnabled &&
    isSearchOpen &&
    !searchQuery.trim() &&
    (activeSearchQuery !== '' || searchMode)
  ) {
    setActiveSearchQuery('');
    setSearchMode(false);
  }

  // Wait for a pause in typing before the feed switches to results.
  useEffect(() => {
    if (!readerDataEnabled || !isSearchOpen) return;

    const trimmedQuery = searchQuery.trim();
    if (!trimmedQuery) return;

    const win = getBrowserWindow();
    if (!win) return;
    const timeoutId = win.setTimeout(() => {
      setSearchMode(true);
      setIsSavedView(false);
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
    const prev = entries[selectedIndex - 1];
    if (hasPrev && prev) handleEntrySelect(prev.id);
  }, [hasPrev, selectedIndex, entries, handleEntrySelect]);

  const navigateToNext = useCallback(() => {
    const next = entries[selectedIndex + 1];
    if (hasNext && next) handleEntrySelect(next.id);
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

  // Bootstrap on mount. For a returning reader (initialProvisioned) this
  // runs alongside the first list requests and only repairs a stale token.
  // Its state updates land after the request, not synchronously.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void bootstrap();
  }, [bootstrap]);

  // Query keys reload entries; selection only needs clearing. Paired with
  // dropping ?entry= from the address bar, so it stays an effect.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!readerDataEnabled) return;
    setSelectedEntryId(null);
    dropEntryParam();
  }, [
    dropEntryParam,
    activeSearchQuery,
    selectedTagIds,
    statusFilter,
    isSavedView,
    searchMode,
    readerDataEnabled,
    readerPreferences.entries_per_page,
    feedFilterId,
    listLayout,
  ]);
  /* eslint-enable react-hooks/set-state-in-effect */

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

  // Opening a stack remembers where the feed was (and its card), so closing
  // the stack comes back to it. Only from the feed itself: from an article
  // the window scroll is the article's.
  const stackReturnRef = useRef<{ mark: FeedScrollMark; inStack: boolean } | null>(null);
  const articlePhaseRef = useRef(articlePhase);
  useLayoutEffect(() => {
    articlePhaseRef.current = articlePhase;
  });

  const openStack = useCallback(
    (feedId: number) => {
      stackReturnRef.current =
        articlePhaseRef.current === 'closed'
          ? { mark: markFeedScroll(feedCardSelector(feedId)), inStack: false }
          : null;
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
    // No scroll here: the effect below puts the feed back where it was.
    router.push(qs ? `/?${qs}` : '/', { scroll: false });
  }, [router, searchParams]);

  /** Article footer "Unsubscribe": drop the open article's feed and close it. */
  const unsubscribeSelectedFeed = async (): Promise<boolean> => {
    const feedId = selectedEntry?.feed_id;
    if (feedId == null) return false;
    const title = feedsById.get(feedId)?.title ?? selectedEntry?.feed?.title;
    if (!(await deleteFeed(feedId))) return false;
    toast.success(readerCopy.toasts.unsubscribed(title));
    if (feedFilterId === feedId) {
      // In that feed's stack: leave the stack too, it has no posts now.
      setSelectedEntryId(null);
      pushedEntryRef.current = false;
      closeStack();
    } else {
      closeEntry();
    }
    return true;
  };

  // Back from a stack (×, back, or browser Back): once the feed's list is
  // there again, restore the spot it was left at.
  const prevFeedFilterIdRef = useRef(feedFilterId);
  useLayoutEffect(() => {
    const leftStack = prevFeedFilterIdRef.current !== null && feedFilterId === null;
    prevFeedFilterIdRef.current = feedFilterId;
    const pending = stackReturnRef.current;
    if (!pending) {
      // Nothing remembered (the stack was opened from an article, or by a
      // reload): the feed starts at the top.
      if (leftStack) getBrowserWindow()?.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      return;
    }
    if (feedFilterId !== null) {
      pending.inStack = true;
      return;
    }
    if (!pending.inStack) return;
    if (isLoading || entries.length === 0 || articlePhase !== 'closed') return;
    stackReturnRef.current = null;
    return restoreFeedScroll(pending.mark);
  }, [feedFilterId, isLoading, entries, articlePhase]);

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
      setIsSavedView(false);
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
  // combination can be bookmarked and survives a reload. These effects sync
  // with the address bar, which lives outside React.
  /* eslint-disable react-hooks/set-state-in-effect */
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
  /* eslint-enable react-hooks/set-state-in-effect */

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
      // Leave browser and system shortcuts alone (Cmd+A, Cmd+F, Ctrl+R ...).
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      // r or R = refresh all feeds
      if (e.key === 'r' || e.key === 'R') {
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
              ? readerCopy.toasts.articleMarked
              : readerCopy.toasts.articleUnmarked,
          );
        })();
        return;
      }

      if (e.key === 's' || e.key === 'S') {
        if (!selectedEntryRef.current) return;
        e.preventDefault();
        void toggleSelectedSave();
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
          toast(readerCopy.toasts.articleMarked);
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

  // A new filter is a new list: it reads from the top. Tags, Unread/All,
  // Saved, search and Stacked/Chronological. If an article is open, the
  // feed goes to the top once it's back (after the article's own restore).
  const filterKey = [
    searchMode,
    activeSearchQuery,
    isSavedView,
    selectedTagIds.join(','),
    statusFilter,
    listLayout,
  ].join('|');
  const lastFilterKeyRef = useRef(filterKey);
  const filterTopPendingRef = useRef(false);
  useLayoutEffect(() => {
    if (lastFilterKeyRef.current !== filterKey) {
      lastFilterKeyRef.current = filterKey;
      filterTopPendingRef.current = true;
      // The old place in the feed doesn't exist in the new list.
      stackReturnRef.current = null;
    }
    if (!filterTopPendingRef.current || articlePhase !== 'closed') return;
    filterTopPendingRef.current = false;
    getBrowserWindow()?.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [filterKey, articlePhase]);

  // The reader opens at the top (also on reload): the browser's own restore
  // would land before the list has loaded, somewhere random. Back and
  // forward between the feed and a stack or article are handled above.
  useLayoutEffect(() => {
    const win = getBrowserWindow();
    if (!win) return;
    const previous = win.history.scrollRestoration;
    win.history.scrollRestoration = 'manual';
    win.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    return () => {
      win.history.scrollRestoration = previous;
    };
  }, []);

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

  const isAllMode = !searchMode && !isSavedView && statusFilter === 'all';
  const canLoadMore = total > entries.length;
  // The dock's back lobe hides while reading down, and comes back on scroll
  // up, at the top and at the article footer.
  const backHidden = useHideOnScroll(
    (selectedEntry !== null || feedFilterId !== null) && activeModal === 'none',
  );

  return (
    <>
      {/* The menu is rendered at the end of <body>, after the whole list:
          this first stop lets keyboard users jump straight to it. */}
      <button
        type="button"
        onClick={() => document.getElementById(NAV_TOGGLE_ID)?.focus()}
        className="sr-only fixed top-2 left-2 z-(--z-nav) rounded-full bg-fg px-4 py-2 text-small text-app focus:not-sr-only"
      >
        {readerCopy.app.skipToMenu}
      </button>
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
                {readerCopy.app.retry}
              </button>
            </div>
          </div>
        ) : !isProvisioned ? (
          <div className="relative flex min-h-screen w-full flex-col gap-section pt-page-top will-change-transform [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div style={{ padding: '2rem', textAlign: 'center' }}>
              {readerCopy.app.settingUp}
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
                {readerCopy.app.refreshing}
              </div>
            )}
            {isOffline ? (
              <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+8px)] z-(--z-feed) flex justify-center text-small text-fg-muted">
                {readerCopy.app.offline}
              </div>
            ) : null}

            {error ? <div className="border-b border-fg-muted bg-surface px-3 py-[10px] text-[13px] whitespace-pre-wrap text-fg wrap-anywhere">{error}</div> : null}

            <FilterBar
              items={[
                // A stack opened from its label (?feed=<id>). Saved and
                // search ignore the source, so it only shows outside them.
                ...(feedFilterId !== null && !searchMode && !isSavedView
                  ? [
                      {
                        key: `feed-${feedFilterId}`,
                        label: feedsById.get(feedFilterId)?.title ?? readerCopy.app.filterSource,
                        onRemove: closeStack,
                      },
                    ]
                  : []),
                ...(isSavedView
                  ? [
                      {
                        key: 'saved',
                        label: readerCopy.app.filterSaved,
                        icon: <IconBookmark filled />,
                        onRemove: () => setIsSavedView(false),
                      },
                    ]
                  : []),
                ...selectedTagIds.map((tagId) => ({
                  key: `tag-${tagId}`,
                  label: tags.find((tag) => tag.id === tagId)?.title ?? readerCopy.app.filterTag,
                  onRemove: () => handleToggleTag(tagId),
                  isTag: true,
                })),
              ]}
              addableTags={headerTags.filter((tag) => !selectedTagIds.includes(tag.id))}
              onAddTag={handleToggleTag}
              onClearAll={() => {
                setIsSavedView(false);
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
              onEntryIntent={handleEntryIntent}
              canLoadMore={canLoadMore}
              isLoading={isLoading}
              onLoadMore={handleLoadMore}
              searchMode={searchMode}
              isAllEntriesView={isAllMode}
              isSavedView={isSavedView}
              onStackOpen={openStack}
              paused={articlePhase !== 'closed'}
              isEmptyAccount={isEmptyAccount}
              onOpenMenu={openMenuModal}
            />


            <NavMenu
              mode={activeModal === 'none' ? 'closed' : activeModal}
              onOpen={openMenuModal}
              onClose={closeNav}
              back={
                backHidden
                  ? null
                  : selectedEntry
                  ? { label: readerCopy.app.backToList, onBack: closeEntry }
                  : feedFilterId !== null
                    ? { label: readerCopy.app.backToStacks, onBack: closeStack }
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
                view: isSavedView ? 'starred' : statusFilter,
                counts,
                isLoading,
                onSelectView: (next) => {
                  if (next === 'starred') handleSelectSaved();
                  else if (next === 'all') handleSelectAll();
                  else handleSelectUnread();
                },
                onToggleTag: handleToggleTag,
                onClearTags: () => {
                  setIsSavedView(false);
                  setSelectedTagIds([]);
                },
                onOpenFeed: openStack,
                onAddFeed: openAddModal,
                onEditTag: (tag) => openEditModal('tag', tag),
                onEditFeed: (feed) => openEditModal('feed', feed),
                onDeleteFeed: deleteFeed,
                newTag: {
                  title: newTagTitle,
                  setTitle: setNewTagTitle,
                  loading: addTagLoading,
                  error: addTagError,
                  add: addTag,
                },
              }}
              startPanel={
                isEmptyAccount
                  ? { isLoading, onAddFeed: openAddModal }
                  : null
              }
              settingsPanel={{
                listLayout: listLayout ?? DEFAULT_LIST_LAYOUT,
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
                feedsSearched,
                siteBlocked,
                selectedDiscoveredFeedUrl,
                setSelectedDiscoveredFeedUrl,
                cancelFeedChoice,
                dismissAddFeedError,
                addedFeed,
                addedFeedSaving,
                finishAddedFeed,
                undoAddedFeed,
                onShowFeed: openStack,
                webFeed,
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
                newTag: {
                  title: newTagTitle,
                  setTitle: setNewTagTitle,
                  loading: addTagLoading,
                  error: addTagError,
                  add: addTag,
                },
              }}
              onCloseEdit={closeEditModal}
            />
            <NavMiniPlayer
              menuOpen={activeModal !== 'none'}
              onOpenEntry={openPlayerEntry}
            />
            <VideoLayer
              menuOpen={activeModal !== 'none'}
              onOpenEntry={openPlayerEntry}
            />
          </div>

          <EntryPanel
            entry={selectedEntryWithContent}
            feedsById={feedsById}
            tags={tags}
            assignableTags={assignableTags}
            onFilterByTag={filterByTag}
            onToggleTag={(tagId, on) => {
              if (!selectedEntry) return;
              void handleToggleEntryTag(selectedEntry.id, tagId, on);
            }}
            onToggleSave={() => void toggleSelectedSave()}
            onOpenExternalLink={markSelectedEntryReadForExternalLink}
            onFetchOriginal={() =>
              void fetchOriginalArticle(undefined, { force: true })
            }
            fetchingOriginal={
              selectedEntry
                ? fetchingOriginalEntryIds.has(selectedEntry.id) ||
                  (needsEntryContent && entryContentQuery.isPending)
                : false
            }
            originalFetchStatus={selectedOriginalFetchStatus}
            onSetStatus={(status) => void setSelectedStatus(status)}
            onNavigatePrev={navigateToPrev}
            onNavigateNext={navigateToNext}
            onUnsubscribe={unsubscribeSelectedFeed}
            hasPrev={hasPrev}
            hasNext={hasNext}
            isTogglingSave={isTogglingSave}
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

import {
  dehydrate,
  hydrate,
  type DehydratedState,
  type QueryClient,
} from '@tanstack/react-query';

/**
 * A copy of the reader's data on this device (IndexedDB), so the list is
 * there the moment the app opens and loaded articles open without a
 * connection. The server stays the source of truth: restored data shows
 * first and is refreshed right after.
 *
 * Kept: feeds, tags, the first page of the last few lists and the last
 * opened or warmed articles. Not kept: search results, preferences.
 * Cleared on sign-out; ignored for another account, when older than a week,
 * or when DEVICE_CACHE_VERSION changes.
 */

/** Bump when the shape of Entry, Feed or Tag changes in a breaking way. */
export const DEVICE_CACHE_VERSION = 1;

const DB_NAME = 'komorebi';
const STORE = 'device-cache';
const KEY = 'reader';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_LISTS = 3;
const MAX_ARTICLES = 40;
const SAVE_DELAY_MS = 2000;
/** Restored and warmed data stays in memory this long without a reader. */
export const DEVICE_CACHE_GC_MS = 24 * 60 * 60 * 1000;

type Stored = {
  version: number;
  userId: string;
  savedAt: number;
  /** JSON of a DehydratedState: a string always survives IndexedDB. */
  state: string;
};

type DehydratedQuery = DehydratedState['queries'][number];

let restored = false;
let stopped = false;

/** True once this page load has put a saved copy on screen. */
export function restoredFromDevice(): boolean {
  return restored;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available'));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB failed'));
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = run(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('IndexedDB failed'));
    });
  } finally {
    db.close();
  }
}

function kind(query: { queryKey: readonly unknown[] }): string | null {
  const [root, name] = query.queryKey;
  return root === 'reader' && typeof name === 'string' ? name : null;
}

function isSearchList(query: { queryKey: readonly unknown[] }): boolean {
  const params = query.queryKey[2] as { searchMode?: boolean } | undefined;
  return Boolean(params?.searchMode);
}

function newestFirst(a: DehydratedQuery, b: DehydratedQuery): number {
  return b.state.dataUpdatedAt - a.state.dataUpdatedAt;
}

/** A list keeps its first page only: one request refreshes it on open. */
function firstPageOnly(query: DehydratedQuery): DehydratedQuery {
  const data = query.state.data as
    | { pages?: unknown[]; pageParams?: unknown[] }
    | undefined;
  if (!data?.pages || !data.pageParams) return query;
  return {
    ...query,
    state: {
      ...query.state,
      data: {
        pages: data.pages.slice(0, 1),
        pageParams: data.pageParams.slice(0, 1),
      },
    },
  };
}

function snapshot(client: QueryClient): DehydratedState {
  const state = dehydrate(client, {
    shouldDehydrateQuery: (query) => {
      if (query.state.status !== 'success') return false;
      const name = kind(query);
      if (name === 'feeds' || name === 'tags' || name === 'entry') return true;
      return name === 'entries' && !isSearchList(query);
    },
  });
  const lists = state.queries
    .filter((query) => kind(query) === 'entries')
    .sort(newestFirst)
    .slice(0, MAX_LISTS)
    .map(firstPageOnly);
  const articles = state.queries
    .filter((query) => kind(query) === 'entry')
    .sort(newestFirst)
    .slice(0, MAX_ARTICLES);
  const rest = state.queries.filter((query) => {
    const name = kind(query);
    return name === 'feeds' || name === 'tags';
  });
  return { mutations: [], queries: [...rest, ...lists, ...articles] };
}

/**
 * Put the saved copy into the query cache. Safe to call while the first
 * requests are already running: newer server data always wins.
 */
export async function restoreDeviceCache(
  client: QueryClient,
  userId: string,
): Promise<boolean> {
  try {
    const stored = await withStore<Stored | undefined>('readonly', (store) =>
      store.get(KEY),
    );
    if (
      !stored ||
      stored.version !== DEVICE_CACHE_VERSION ||
      stored.userId !== userId ||
      Date.now() - stored.savedAt > MAX_AGE_MS
    ) {
      return false;
    }
    const state = JSON.parse(stored.state) as DehydratedState;
    if (state.queries.length === 0) return false;
    hydrate(client, state, {
      defaultOptions: { queries: { gcTime: DEVICE_CACHE_GC_MS } },
    });
    restored = true;
    return true;
  } catch (error) {
    console.warn('Could not read the saved copy of the reader', error);
    return false;
  }
}

async function save(client: QueryClient, userId: string) {
  if (stopped) return;
  try {
    const stored: Stored = {
      version: DEVICE_CACHE_VERSION,
      userId,
      savedAt: Date.now(),
      state: JSON.stringify(snapshot(client)),
    };
    await withStore('readwrite', (store) => store.put(stored, KEY));
  } catch (error) {
    console.warn('Could not save a copy of the reader', error);
  }
}

/**
 * Keep the saved copy up to date: shortly after the data changes, and at
 * once when the app goes to the background. Returns a stop function.
 */
export function startSavingDeviceCache(
  client: QueryClient,
  userId: string,
): () => void {
  stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    void save(client, userId);
  };
  const schedule = () => {
    if (timer !== null) return;
    timer = setTimeout(flush, SAVE_DELAY_MS);
  };
  const onHidden = () => {
    if (document.visibilityState === 'hidden') flush();
  };
  const unsubscribe = client.getQueryCache().subscribe((event) => {
    if (event.type === 'updated' || event.type === 'removed') schedule();
  });
  document.addEventListener('visibilitychange', onHidden);
  window.addEventListener('pagehide', flush);
  return () => {
    unsubscribe();
    document.removeEventListener('visibilitychange', onHidden);
    window.removeEventListener('pagehide', flush);
    if (timer !== null) clearTimeout(timer);
  };
}

/**
 * Sign-out: remove everything this account left on the device, the saved
 * data and the pages the service worker kept (public/sw.js).
 */
export async function clearDeviceData(): Promise<void> {
  stopped = true;
  restored = false;
  try {
    await withStore('readwrite', (store) => store.delete(KEY));
  } catch {
    // Nothing saved, or no IndexedDB.
  }
  try {
    if (typeof caches === 'undefined') return;
    const names = await caches.keys();
    await Promise.all(
      names
        .filter((name) => name.startsWith('komorebi-pages'))
        .map((name) => caches.delete(name)),
    );
  } catch {
    // No Cache Storage (private window).
  }
}

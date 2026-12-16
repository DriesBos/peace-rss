'use client';

import { useSyncExternalStore } from 'react';

/*
 * YouTube videos in articles, kept alive outside the article.
 *
 * The article only renders an empty 16:9 slot per video. The players
 * themselves live in one layer at app level (components/VideoLayer), laid
 * over their slot while it is on screen. When a playing video scrolls out of
 * view, or its article closes, the same iframe docks above the menu and keeps
 * playing (moving an iframe in the DOM would reload it, so it never moves:
 * only its position changes). Opening the article again puts it back in its
 * slot.
 *
 * YouTube's policies forbid playing a video in a hidden player or as sound
 * only, so the docked player stays a visible video.
 */

export type VideoItem = {
  /** Stable per video in a post: `${entryId}:${videoId}:${node key}`. */
  key: string;
  videoId: string;
  entryId: number;
  title: string;
  /** Start playing on load (the slot appears after a tap on the poster). */
  autoplay?: boolean;
  /** The article's slot, or null when the article isn't on the page. */
  slot: HTMLElement | null;
};

export type VideoPlayerState = {
  /** Kept in insertion order: React must never reorder the iframes. */
  items: VideoItem[];
  /** The video that last started playing, until it is paused in place or closed. */
  activeKey: string | null;
  /** Whether that video is playing right now. */
  playing: boolean;
};

const EMPTY: VideoPlayerState = { items: [], activeKey: null, playing: false };

let state: VideoPlayerState = EMPTY;
const listeners = new Set<() => void>();

function setState(next: VideoPlayerState) {
  state = next;
  listeners.forEach((listener) => listener());
}

/** Drops items that have no slot and aren't the active video. */
function prune(items: VideoItem[], activeKey: string | null) {
  return items.filter((item) => item.slot || item.key === activeKey);
}

export function registerVideoSlot(item: VideoItem) {
  const existing = state.items.find((other) => other.key === item.key);
  const items = existing
    ? state.items.map((other) => (other.key === item.key ? { ...other, ...item } : other))
    : [...state.items, item];
  setState({ ...state, items });
}

export function unregisterVideoSlot(key: string, slot: HTMLElement) {
  const items = state.items.map((item) =>
    item.key === key && item.slot === slot ? { ...item, slot: null } : item,
  );
  setState({ ...state, items: prune(items, state.activeKey) });
}

/** A player reported playing (true) or paused/ended (false). */
export function reportVideoPlaying(key: string, playing: boolean) {
  if (playing) {
    // A docked video that another one replaces goes away.
    setState({ items: prune(state.items, key), activeKey: key, playing: true });
    return;
  }
  if (state.activeKey !== key) return;
  setState({ ...state, playing: false });
}

/** Forgets the active video (closed, or paused while in its slot). */
export function clearActiveVideo() {
  if (!state.activeKey) return;
  setState({
    items: prune(state.items, null),
    activeKey: null,
    playing: false,
  });
}

/*
 * Where each video is, in seconds, from the player's own reports. Not part of
 * the store's state: it changes several times a second and nothing renders
 * from it. Used to hand a video over to YouTube at the same moment.
 */
const positions = new Map<string, number>();

export function reportVideoTime(key: string, seconds: number) {
  if (Number.isFinite(seconds) && seconds >= 0) positions.set(key, seconds);
}

export function getVideoTime(key: string): number {
  return positions.get(key) ?? 0;
}

/** youtube.com watch link, starting where the video in the app is now. */
export function youTubeWatchUrlAt(baseUrl: string, key: string): string {
  const seconds = Math.floor(getVideoTime(key));
  if (seconds < 1) return baseUrl;
  try {
    const url = new URL(baseUrl);
    url.searchParams.set('t', `${seconds}s`);
    return url.toString();
  } catch {
    return baseUrl;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useVideoPlayer(): VideoPlayerState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => EMPTY,
  );
}

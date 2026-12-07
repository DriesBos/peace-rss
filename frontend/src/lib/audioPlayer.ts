'use client';

import { useSyncExternalStore } from 'react';

/*
 * One audio element for the whole app, so an episode keeps playing while
 * the person browses (article card + mini player above the dock read and
 * drive the same store). Positions are remembered per file URL on this
 * device, so an episode resumes where it stopped.
 */

export const PLAYBACK_RATES = [1, 1.25, 1.5] as const;
export const SKIP_BACK_SECONDS = 15;
export const SKIP_FORWARD_SECONDS = 30;

const RATE_KEY = 'komorebi.audio.rate';
const POSITIONS_KEY = 'komorebi.audio.positions';
const MAX_SAVED_POSITIONS = 100;
/** Closer than this to the end counts as finished (position forgotten). */
const END_MARGIN_SECONDS = 10;

export type AudioTrack = {
  url: string;
  title: string;
  /** The post the file belongs to: the mini player opens it. */
  entryId: number;
  feedTitle?: string;
};

export type AudioPlayerState = {
  track: AudioTrack | null;
  playing: boolean;
  loading: boolean;
  error: boolean;
  currentTime: number;
  duration: number;
  rate: number;
  /** URL of the file whose article card is on screen (mini player hides). */
  cardOnScreenUrl: string | null;
};

const SERVER_STATE: AudioPlayerState = {
  track: null,
  playing: false,
  loading: false,
  error: false,
  currentTime: 0,
  duration: 0,
  rate: 1,
  cardOnScreenUrl: null,
};

let state: AudioPlayerState = SERVER_STATE;
let initialised = false;
const listeners = new Set<() => void>();

function setState(patch: Partial<AudioPlayerState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

function readRate(): number {
  try {
    const value = Number(window.localStorage.getItem(RATE_KEY));
    return (PLAYBACK_RATES as readonly number[]).includes(value) ? value : 1;
  } catch {
    return 1;
  }
}

function readPositions(): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(POSITIONS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writePosition(url: string, seconds: number | null) {
  try {
    const positions = readPositions();
    delete positions[url];
    if (seconds !== null && seconds > 1) positions[url] = Math.floor(seconds);
    // Oldest first in insertion order: keep the newest ones.
    const keys = Object.keys(positions);
    for (const key of keys.slice(0, Math.max(0, keys.length - MAX_SAVED_POSITIONS))) {
      delete positions[key];
    }
    window.localStorage.setItem(POSITIONS_KEY, JSON.stringify(positions));
  } catch {
    // Private mode or full storage: positions just aren't remembered.
  }
}

/** Seconds listened to earlier on this device, 0 when never started. */
export function getSavedPosition(url: string): number {
  if (typeof window === 'undefined') return 0;
  return readPositions()[url] ?? 0;
}

let audio: HTMLAudioElement | null = null;
let pendingSeek: number | null = null;
let lastSaved = 0;

function savePosition(force = false) {
  const el = audio;
  const track = state.track;
  if (!el || !track) return;
  const now = Date.now();
  if (!force && now - lastSaved < 5000) return;
  lastSaved = now;
  const finished =
    Number.isFinite(el.duration) && el.duration - el.currentTime < END_MARGIN_SECONDS;
  writePosition(track.url, finished ? null : el.currentTime);
}

function ensureInit() {
  if (initialised || typeof window === 'undefined') return;
  initialised = true;
  state = { ...state, rate: readRate() };
}

function getAudio(): HTMLAudioElement {
  ensureInit();
  if (audio) return audio;
  const el = new Audio();
  el.preload = 'metadata';
  el.addEventListener('play', () => setState({ playing: true, error: false }));
  el.addEventListener('pause', () => {
    setState({ playing: false });
    savePosition(true);
  });
  el.addEventListener('waiting', () => setState({ loading: true }));
  el.addEventListener('playing', () => setState({ loading: false }));
  el.addEventListener('canplay', () => setState({ loading: false }));
  el.addEventListener('loadedmetadata', () => {
    el.playbackRate = state.rate;
    if (pendingSeek !== null) {
      el.currentTime = Math.min(pendingSeek, el.duration || pendingSeek);
      pendingSeek = null;
    }
    setState({ duration: Number.isFinite(el.duration) ? el.duration : 0 });
  });
  el.addEventListener('durationchange', () =>
    setState({ duration: Number.isFinite(el.duration) ? el.duration : 0 }),
  );
  el.addEventListener('timeupdate', () => {
    setState({ currentTime: el.currentTime });
    savePosition();
  });
  el.addEventListener('ended', () => {
    const track = state.track;
    if (track) writePosition(track.url, null);
    setState({ playing: false, currentTime: 0 });
  });
  el.addEventListener('error', () => {
    if (!el.getAttribute('src')) return;
    setState({ playing: false, loading: false, error: true });
  });
  audio = el;
  return el;
}

function updateMediaSession(track: AudioTrack) {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.feedTitle ?? '',
    });
    navigator.mediaSession.setActionHandler('play', () => void resume());
    navigator.mediaSession.setActionHandler('pause', () => pause());
    navigator.mediaSession.setActionHandler('seekbackward', () =>
      skip(-SKIP_BACK_SECONDS),
    );
    navigator.mediaSession.setActionHandler('seekforward', () =>
      skip(SKIP_FORWARD_SECONDS),
    );
  } catch {
    // Older browsers without some actions.
  }
}

async function resume() {
  const el = getAudio();
  el.playbackRate = state.rate;
  try {
    await el.play();
  } catch {
    setState({ playing: false, loading: false });
  }
}

/** Starts (or resumes) a file. Another file that was playing stops. */
export function play(track: AudioTrack) {
  const el = getAudio();
  if (state.track?.url !== track.url) {
    savePosition(true);
    pendingSeek = getSavedPosition(track.url) || null;
    el.src = track.url;
    setState({
      track,
      currentTime: pendingSeek ?? 0,
      duration: 0,
      loading: true,
      error: false,
    });
    updateMediaSession(track);
  }
  void resume();
}

export function pause() {
  audio?.pause();
}

export function toggle(track: AudioTrack) {
  if (state.track?.url === track.url && state.playing) pause();
  else play(track);
}

export function seek(seconds: number) {
  const el = audio;
  if (!el || !state.track) return;
  const max = Number.isFinite(el.duration) ? el.duration : seconds;
  el.currentTime = Math.max(0, Math.min(seconds, max));
  setState({ currentTime: el.currentTime });
  savePosition(true);
}

export function skip(delta: number) {
  if (!audio) return;
  seek(audio.currentTime + delta);
}

export function setRate(rate: number) {
  ensureInit();
  if (audio) audio.playbackRate = rate;
  try {
    window.localStorage.setItem(RATE_KEY, String(rate));
  } catch {
    // ignore
  }
  setState({ rate });
}

/** Stops playback and removes the mini player. */
export function close() {
  const el = audio;
  if (el) {
    savePosition(true);
    el.pause();
    el.removeAttribute('src');
    el.load();
  }
  pendingSeek = null;
  setState({ track: null, playing: false, loading: false, error: false, currentTime: 0, duration: 0 });
}

export function setCardOnScreen(url: string, onScreen: boolean) {
  if (onScreen) {
    if (state.cardOnScreenUrl !== url) setState({ cardOnScreenUrl: url });
  } else if (state.cardOnScreenUrl === url) {
    setState({ cardOnScreenUrl: null });
  }
}

function subscribe(listener: () => void) {
  ensureInit();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAudioPlayer(): AudioPlayerState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => SERVER_STATE,
  );
}

/** 75 -> "1:15", 3725 -> "1:02:05". */
export function formatTime(seconds: number): string {
  const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** A title for one of several files: the file name, tidied. */
export function titleFromUrl(url: string): string {
  try {
    const name = decodeURIComponent(new URL(url).pathname.split('/').pop() ?? '');
    return name.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[-_+]+/g, ' ').trim();
  } catch {
    return '';
  }
}

const durations = new Map<string, Promise<number>>();

/**
 * Length of a file before it plays: a throwaway element loads only its
 * metadata (feeds don't say how long an episode is). 0 when unknown.
 */
export function probeDuration(url: string): Promise<number> {
  const cached = durations.get(url);
  if (cached) return cached;
  const probe = new Promise<number>((resolve) => {
    const el = new Audio();
    el.preload = 'metadata';
    const done = (value: number) => {
      el.removeAttribute('src');
      el.load();
      resolve(value);
    };
    el.addEventListener(
      'loadedmetadata',
      () => done(Number.isFinite(el.duration) ? el.duration : 0),
      { once: true },
    );
    el.addEventListener('error', () => done(0), { once: true });
    el.src = url;
  });
  durations.set(url, probe);
  return probe;
}

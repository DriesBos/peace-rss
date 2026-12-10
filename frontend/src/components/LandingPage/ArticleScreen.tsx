'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { landingCopy } from '@/content/landing';
import { IconPause } from '@/components/icons/IconPause';
import { IconPlay } from '@/components/icons/IconPlay';
import { PLAYBACK_RATES, SKIP_BACK_SECONDS, SKIP_FORWARD_SECONDS, formatTime } from '@/lib/audioPlayer';
import { mockDate } from './mockFeed';
import { MetaLine } from './Phone';

export type ArticleFormat = 'Read' | 'Listen' | 'Watch';

type PlayerCallbacks = {
  onPlayingChange?: (playing: boolean) => void;
  onInteract?: () => void;
};

const muted = 'text-[rgb(38_38_38/0.5)]';
const body = 'px-4 text-[16px]/[1.54] tracking-[0.02em]';

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return reduced;
}

/** True while the element is on screen. */
function useInView<T extends Element>() {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setInView(Boolean(entry?.isIntersecting)), {
      threshold: 0.25,
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, inView] as const;
}

/** The app's article page: title, meta line, then the story column. */
function Page({ title, source, children }: { title: string; source: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-6 px-2 pt-24 pb-24">
      <div className="flex flex-col gap-1">
        <h3 className="font-sans text-[20px]/[1.45] font-normal">{title}</h3>
        <MetaLine date={mockDate(2)} source={source} />
      </div>
      <div className="flex flex-col gap-6">{children}</div>
    </div>
  );
}

function ReadPage() {
  return (
    <Page title={landingCopy.demo.read.title} source={landingCopy.demo.read.source}>
      <p className={body}>{landingCopy.demo.read.paragraphs[0]}</p>
      <figure className="flex flex-col gap-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/landing/article/read-full.webp" alt="" width={748} height={1123} loading="lazy" className="h-auto w-full" />
        <figcaption className={`truncate text-[14px]/[1.25] ${muted}`}>{landingCopy.demo.read.caption}</figcaption>
      </figure>
      {landingCopy.demo.read.paragraphs.slice(1).map((text) => (
        <p key={text} className={body}>
          {text}
        </p>
      ))}
    </Page>
  );
}

const EPISODE_SECONDS = 48 * 60 + 12;
const card = 'bg-[rgb(38_38_38/0.06)]';
const selected = 'bg-[rgb(255_255_255/0.95)]';
const roundButton = 'relative flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full';

/** Shows the second block only while `open`: the space opens, then it fades in. */
function Expand({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <div
      className={`grid motion-safe:[transition:grid-template-rows_500ms_cubic-bezier(0.22,1,0.36,1)] ${
        open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
      }`}
    >
      <div
        className={`overflow-hidden ${
          open
            ? 'opacity-100 motion-safe:[transition:opacity_400ms_ease-out_200ms]'
            : 'opacity-0 motion-safe:[transition:opacity_200ms_ease-in]'
        }`}
      >
        {children}
      </div>
    </div>
  );
}

function PlayIcon({ playing }: { playing: boolean }) {
  return (
    <span className="relative inline-flex size-4 [&_svg]:absolute [&_svg]:inset-0 [&_svg]:size-full">
      {playing ? <IconPause /> : <IconPlay />}
    </span>
  );
}

/**
 * The app's audio card. Not started: play, title, length. Press play and it
 * opens to the started card: title, play/pause with progress, -15 / +30 and
 * the speeds. Silent: the time just runs.
 */
/** The Listen page's demo play starts this long after the page shows. */
const AUTOPLAY_MS = 1500;

function MockPlayer({ autoPlay, onPlayingChange, onInteract }: PlayerCallbacks & { autoPlay: boolean }) {
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  /** Whether the reader pressed play, rather than the page's own demo. */
  const [byReader, setByReader] = useState(false);
  const reduced = useReducedMotion();

  // The demo: shortly after the page shows, the player starts by itself.
  useEffect(() => {
    if (!autoPlay || reduced) return;
    const timer = window.setTimeout(() => {
      setStarted(true);
      setPlaying(true);
    }, AUTOPLAY_MS);
    return () => window.clearTimeout(timer);
  }, [autoPlay, reduced]);

  const listening = playing && byReader;
  useEffect(() => {
    onPlayingChange?.(listening);
    return () => onPlayingChange?.(false);
  }, [listening, onPlayingChange]);

  /** Any press on the player is the reader's. */
  const touch = () => {
    setByReader(true);
    onInteract?.();
  };
  const [time, setTime] = useState(0);
  const [rate, setRate] = useState<(typeof PLAYBACK_RATES)[number]>(1);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setTime((value) => Math.min(EPISODE_SECONDS, value + dt * rate));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, rate]);

  const toggle = () => {
    touch();
    setStarted(true);
    setPlaying((value) => !value);
  };
  const skip = (seconds: number) => {
    touch();
    setTime((value) => Math.min(EPISODE_SECONDS, Math.max(0, value + seconds)));
  };
  const progress = time / EPISODE_SECONDS;

  return (
    <div className={`nav-type mx-2 rounded-[28px] ${card} text-[hsl(0_0%_7%)]`}>
      {/* Not started: one row. */}
      <Expand open={!started}>
        <div className="flex items-center gap-1 p-2">
          <button type="button" tabIndex={-1} onClick={toggle} className={`${roundButton} ${selected}`}>
            <PlayIcon playing={false} />
          </button>
          <span className="min-w-0 flex-1 truncate px-2 text-[14px]">{landingCopy.demo.listen.episode}</span>
          <span className={`shrink-0 pr-3.5 text-[12px]/[1.25] tabular-nums ${muted}`}>48:12</span>
        </div>
      </Expand>

      {/* Started: title, play/pause + progress, then skips and speeds. */}
      <Expand open={started}>
        <div className="flex flex-col gap-2 p-2">
          <p className="flex h-10 items-center px-3.5 text-[14px]">
            <span className="truncate text-[14px]">{landingCopy.demo.listen.episode}</span>
          </p>
          <div className="flex items-center gap-1">
            <button type="button" tabIndex={-1} onClick={toggle} className={`${roundButton} ${selected}`}>
              <PlayIcon playing={playing} />
            </button>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5 px-2">
              <div className="relative flex h-4 items-center">
                <span className="h-[2px] w-full rounded-full bg-[rgb(17_17_17/0.15)]">
                  <span className="block h-full rounded-full bg-current" style={{ width: `${progress * 100}%` }} />
                </span>
                <span
                  className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-current"
                  style={{ left: `${progress * 100}%` }}
                />
              </div>
              <div className={`flex justify-between text-[12px]/[1.25] tabular-nums ${muted}`}>
                <span className="text-[12px]">{formatTime(time)}</span>
                <span className="text-[12px]">{formatTime(EPISODE_SECONDS)}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between gap-1">
            <div className="flex gap-1">
              <button
                type="button"
                tabIndex={-1}
                onClick={() => skip(-SKIP_BACK_SECONDS)}
                className={`${roundButton} ${card} text-[12px] tabular-nums active:scale-95 motion-safe:transition-transform`}
              >
                −{SKIP_BACK_SECONDS}
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={() => skip(SKIP_FORWARD_SECONDS)}
                className={`${roundButton} ${card} text-[12px] tabular-nums active:scale-95 motion-safe:transition-transform`}
              >
                +{SKIP_FORWARD_SECONDS}
              </button>
            </div>
            <div className="flex gap-1">
              {PLAYBACK_RATES.map((option) => (
                <button
                  key={option}
                  type="button"
                  tabIndex={-1}
                  onClick={() => {
                    touch();
                    setRate(option);
                  }}
                  className={`flex h-10 cursor-pointer items-center rounded-[20px] px-3.5 text-[14px] motion-safe:transition-colors ${
                    rate === option ? selected : ''
                  }`}
                >
                  {option}×
                </button>
              ))}
            </div>
          </div>
        </div>
      </Expand>
    </div>
  );
}

function ListenPage({ active, ...callbacks }: PlayerCallbacks & { active: boolean }) {
  return (
    <Page title={landingCopy.demo.listen.title} source={landingCopy.demo.listen.source}>
      <MockPlayer autoPlay={active} {...callbacks} />
      <div className={`${body} flex flex-col gap-4`}>
        {landingCopy.demo.listen.paragraphs.map((text) => (
          <p key={text} className="text-[16px]">
            <i>{text}</i>
          </p>
        ))}
      </div>
    </Page>
  );
}

/** The Watch clip on Mux (asset 01pBe501JBM8a9lOnTDGm9sFLJd1Ovs3vm13Q2101HqnqA): a static MP4, 12 s, black and white. */
const WATCH_PLAYBACK_ID = 'Vz6ibAAmhABMkXkT6DRBnM001BGGZU4xYruNiFPAgTsQ';
const WATCH_MP4 = `https://stream.mux.com/${WATCH_PLAYBACK_ID}/highest.mp4`;
const WATCH_POSTER = `https://image.mux.com/${WATCH_PLAYBACK_ID}/thumbnail.webp?time=0`;

function WatchPage({ active }: { active: boolean }) {
  const reduced = useReducedMotion();
  const [ref, inView] = useInView<HTMLVideoElement>();
  const [paused, setPaused] = useState(false);
  const shouldPlay = active && inView && !reduced && !paused;

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (shouldPlay) void video.play().catch(() => undefined);
    else video.pause();
  }, [ref, shouldPlay]);

  const showPlay = reduced || paused;
  return (
    <Page title={landingCopy.demo.watch.title} source={landingCopy.demo.watch.source}>
      <figure className="relative">
        <video
          ref={ref}
          muted
          loop
          playsInline
          preload="metadata"
          poster={WATCH_POSTER}
          width={374}
          height={280}
          className="block aspect-4/3 w-full bg-[#eee] object-cover"
        >
          <source src={WATCH_MP4} type="video/mp4" />
        </video>
        <button
          type="button"
          tabIndex={-1}
          onClick={() => setPaused((value) => !value)}
          className="absolute bottom-3 left-3 flex size-9 cursor-pointer items-center justify-center rounded-full bg-[rgb(255_255_255/0.78)] text-[hsl(0_0%_7%)] backdrop-blur-[12px]"
        >
          <span className="relative inline-flex size-3.5 [&_svg]:absolute [&_svg]:inset-0 [&_svg]:size-full">
            {showPlay ? <IconPlay /> : <IconPause />}
          </span>
        </button>
      </figure>
      {landingCopy.demo.watch.paragraphs.map((text) => (
        <p key={text} className={body}>
          {text}
        </p>
      ))}
    </Page>
  );
}

/** One page of the stack: shown when active, the top of the page in view. */
function Layer({ active, children }: { active: boolean; children: ReactNode }) {
  return (
    <div
      inert={!active}
      className={`absolute inset-0 overflow-clip motion-safe:transition-opacity motion-safe:duration-700 ${
        active ? 'opacity-100' : 'pointer-events-none opacity-0'
      }`}
    >
      {children}
    </div>
  );
}

/**
 * Phone 2: the app's article page as Read, Listen or Watch, crossfading.
 * The Listen player starts by itself shortly after its page shows.
 * `onPlayingChange` reports when the reader has it playing, `onInteract` any
 * press on it, so the caller can hold its cycle.
 */
export function ArticleScreen({ format, ...callbacks }: PlayerCallbacks & { format: ArticleFormat }) {
  return (
    <div className="relative h-full">
      <Layer active={format === 'Read'}>
        <ReadPage />
      </Layer>
      <Layer active={format === 'Listen'}>
        <ListenPage
          key={format === 'Listen' ? 'listening' : 'idle'}
          active={format === 'Listen'}
          {...callbacks}
        />
      </Layer>
      <Layer active={format === 'Watch'}>
        <WatchPage active={format === 'Watch'} />
      </Layer>
    </div>
  );
}

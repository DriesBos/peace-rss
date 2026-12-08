'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { readerCopy } from '@/content/reader';
import { cn } from '@/lib/cn';
import { iconButtonClass, pillClass } from '@/components/Nav/navUi';
import { IconWrapper } from '@/components/icons/IconWrapper/IconWrapper';
import { IconPlay } from '@/components/icons/IconPlay';
import { IconPause } from '@/components/icons/IconPause';
import { roundedPolygonPath } from '@/lib/nav/shapePath';
import { MarqueeText } from '@/components/MarqueeText/MarqueeText';
import {
  PLAYBACK_RATES,
  SKIP_BACK_SECONDS,
  SKIP_FORWARD_SECONDS,
  formatTime,
  getSavedPosition,
  probeDuration,
  seek,
  setCardOnScreen,
  setRate,
  skip,
  toggle,
  useAudioPlayer,
  type AudioTrack,
} from '@/lib/audioPlayer';

/*
 * Player card in the article, one per audio file of the post. Not started:
 * one row (play + title). Started (playing now, paused, or listened to
 * before on this device): title, play/pause + progress, then -15 / +30 and
 * the speeds. Same card fill and 40px modules as the article footer card.
 */

const selectedClass = 'bg-(--nav-selected)';
const hoverClass = 'hover:bg-(--card-fill)';
/**
 * −15 / +30 are one-press buttons, so they get a surface of their own (a
 * second layer of card fill) and a press, unlike the speed toggles.
 */
const skipClass =
  'bg-(--card-fill) text-[12px] tabular-nums hover:bg-(--nav-selected) active:scale-95 transition-[background-color,transform]';
/** Compact card: wait this long before a long title starts to scroll. */
const TITLE_SCROLL_DELAY_MS = 1500;
/** Space between rows, as in the menu (40px items on a 48px pitch). */
const ROW_GAP = 8;
/** Card padding: segment edges sit this far outside their buttons. */
const CARD_PAD = 8;

export function AudioCard({ track }: { track: AudioTrack }) {
  const player = useAudioPlayer();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const isCurrent = player.track?.url === track.url;
  const [savedPosition] = useState(() => getSavedPosition(track.url));
  const started = isCurrent || savedPosition > 0;

  // While this card is on screen and its file is the one loaded, the mini
  // player above the dock steps aside (never two players for one file).
  useEffect(() => {
    const node = rootRef.current;
    if (!node || !isCurrent) return;
    const observer = new IntersectionObserver(([entry]) =>
      setCardOnScreen(track.url, Boolean(entry?.isIntersecting)),
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
      setCardOnScreen(track.url, false);
    };
  }, [isCurrent, track.url]);

  // Started card: row 2 is two segments (skip | speeds) with an indent
  // between them, like the article footer card. The fill is one path.
  const row2Ref = useRef<HTMLDivElement | null>(null);
  const skipRef = useRef<HTMLDivElement | null>(null);
  const speedRef = useRef<HTMLDivElement | null>(null);
  const [shape, setShape] = useState<{ w: number; h: number; d: string } | null>(null);
  useLayoutEffect(() => {
    const root = rootRef.current;
    const row2 = row2Ref.current;
    const skipGroup = skipRef.current;
    const speedGroup = speedRef.current;
    if (!started || !root || !row2 || !skipGroup || !speedGroup) return;
    const update = () => {
      const w = root.clientWidth;
      const h = root.clientHeight;
      // Like the menu's stepped rows: rows sit 8px apart (48px pitch) and
      // the step edge runs midway, 4px from the items on either side.
      const y = row2.offsetTop - ROW_GAP / 2;
      const left = skipGroup.offsetLeft + skipGroup.offsetWidth + CARD_PAD;
      const right = speedGroup.offsetLeft - CARD_PAD;
      const d =
        right - left >= CARD_PAD
          ? roundedPolygonPath([
              [0, 0],
              [w, 0],
              [w, h],
              [right, h],
              [right, y],
              [left, y],
              [left, h],
              [0, h],
            ])
          : roundedPolygonPath([
              [0, 0],
              [w, 0],
              [w, h],
              [0, h],
            ]);
      setShape({ w, h, d });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(root);
    return () => observer.disconnect();
  }, [started, isCurrent, player.error]);

  // Total time before the file is loaded (not started, or started earlier).
  const [probedDuration, setProbedDuration] = useState(0);
  useEffect(() => {
    if (isCurrent) return;
    let cancelled = false;
    void probeDuration(track.url).then((seconds) => {
      if (!cancelled) setProbedDuration(seconds);
    });
    return () => {
      cancelled = true;
    };
  }, [isCurrent, track.url]);

  const playing = isCurrent && player.playing;
  const currentTime = isCurrent ? player.currentTime : savedPosition;
  const duration = isCurrent ? player.duration : 0;
  const totalTime = duration || probedDuration;
  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  const playButton = (
    <button
      type="button"
      className={cn(iconButtonClass, selectedClass)}
      onClick={() => toggle(track)}
      aria-label={playing ? readerCopy.audio.pause : started ? readerCopy.audio.resume : readerCopy.audio.play}
    >
      <IconWrapper>{playing ? <IconPause /> : <IconPlay />}</IconWrapper>
    </button>
  );

  if (!started) {
    return (
      <div ref={rootRef} className="nav-type flex items-center gap-1 rounded-[28px] bg-(--card-fill) p-2">
        {playButton}
        {/* Long titles scroll after a short pause once the article is open. */}
        <span className="min-w-0 flex-1 px-2 text-small text-fg">
          <MarqueeText text={track.title} delay={TITLE_SCROLL_DELAY_MS} className="text-small" />
        </span>
        {probedDuration > 0 ? (
          <span className="shrink-0 pr-3.5 text-[12px]/[1.25] text-fg-muted tabular-nums">
            {formatTime(probedDuration)}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <div ref={rootRef} className="nav-type relative text-fg" data-playing={playing || undefined}>
      {shape ? (
        <svg
          aria-hidden
          className="pointer-events-none absolute inset-0"
          width={shape.w}
          height={shape.h}
          viewBox={`0 0 ${shape.w} ${shape.h}`}
        >
          <path d={shape.d} fill="var(--card-fill)" />
        </svg>
      ) : null}
      <div className="relative flex flex-col gap-2 p-2">
      <p className="flex h-10 items-center px-3.5 text-small">
        <span className="truncate">{track.title}</span>
      </p>

      <div className="flex items-center gap-1">
        {playButton}
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 px-2">
          <div className="relative flex h-4 items-center rounded-full has-[input:focus-visible]:outline-1 has-[input:focus-visible]:outline-offset-4 has-[input:focus-visible]:outline-(--focus-color)">
            <span aria-hidden className="h-[2px] w-full rounded-full bg-[color-mix(in_srgb,currentColor_15%,transparent)]">
              <span className="block h-full rounded-full bg-current" style={{ width: `${progress * 100}%` }} />
            </span>
            {duration > 0 ? (
              <span
                aria-hidden
                className="pointer-events-none absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-current"
                style={{ left: `${progress * 100}%` }}
              />
            ) : null}
            <input
              type="range"
              min={0}
              max={duration || 1}
              step={1}
              value={Math.min(currentTime, duration || 1)}
              disabled={!isCurrent || duration <= 0}
              onChange={(event) => seek(Number(event.target.value))}
              aria-label={readerCopy.audio.position}
              aria-valuetext={`${formatTime(currentTime)} of ${formatTime(duration)}`}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
            />
          </div>
          <div className="flex justify-between text-[12px]/[1.25] text-fg-muted tabular-nums">
            <span>{formatTime(currentTime)}</span>
            <span>{totalTime > 0 ? formatTime(totalTime) : isCurrent && player.loading ? readerCopy.audio.loading : '–:––'}</span>
          </div>
        </div>
      </div>

      {isCurrent && player.error ? (
        <p className="px-3.5 pb-1 text-small text-fg-muted">{readerCopy.audio.failed}</p>
      ) : null}

      <div ref={row2Ref} className="flex items-center justify-between gap-1">
        <div ref={skipRef} className="flex gap-1">
        <button
          type="button"
          className={cn(iconButtonClass, skipClass)}
          onClick={() => skip(-SKIP_BACK_SECONDS)}
          disabled={!isCurrent}
          aria-label={readerCopy.audio.back(SKIP_BACK_SECONDS)}
        >
          −{SKIP_BACK_SECONDS}
        </button>
        <button
          type="button"
          className={cn(iconButtonClass, skipClass)}
          onClick={() => skip(SKIP_FORWARD_SECONDS)}
          disabled={!isCurrent}
          aria-label={readerCopy.audio.forward(SKIP_FORWARD_SECONDS)}
        >
          +{SKIP_FORWARD_SECONDS}
        </button>
        </div>
        <div ref={speedRef} role="group" aria-label="Speed" className="flex gap-1">
          {PLAYBACK_RATES.map((rate) => (
            <button
              key={rate}
              type="button"
              className={cn(pillClass, 'text-small', player.rate === rate ? selectedClass : hoverClass)}
              onClick={() => setRate(rate)}
              aria-pressed={player.rate === rate}
            >
              {rate}×
            </button>
          ))}
        </div>
      </div>
      </div>
    </div>
  );
}

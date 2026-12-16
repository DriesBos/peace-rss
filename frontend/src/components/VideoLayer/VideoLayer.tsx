'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { navCopy } from '@/content/nav';
import { cn } from '@/lib/cn';
import { iconButtonClass } from '@/components/Nav/navUi';
import { IconWrapper } from '@/components/icons/IconWrapper/IconWrapper';
import { IconClose } from '@/components/icons/IconClose';
import { IconArrowUpRight } from '@/components/icons/IconArrowUpRight';
import { MarqueeText } from '@/components/MarqueeText/MarqueeText';
import { useHydrated } from '@/hooks/useHydrated';
import { pause as pauseAudio, useAudioPlayer } from '@/lib/audioPlayer';
import { YOUTUBE_EMBED_ORIGIN, getYouTubeEmbedUrl } from '@/lib/youtube';
import {
  clearActiveVideo,
  reportVideoPlaying,
  reportVideoTime,
  useVideoPlayer,
  type VideoItem,
} from '@/lib/videoPlayer';

/*
 * The YouTube players of the open article (see lib/videoPlayer.ts).
 *
 * Inline: laid over the article's slot, absolutely positioned in the page so
 * the window scrolls it natively; a frame loop only follows layout shifts
 * and the article's fade.
 *
 * Docked: the video that is playing (or was paused while docked) once its
 * slot is out of view or its article closed. Glass card above the dock, on
 * top of the audio mini player when that shows; top-left under the dock on
 * landscape/desktop. 16:9 video, then title (opens the article), open
 * article and close. About 356px wide so the video stays near YouTube's
 * 200px minimum player height.
 */

/** Share of the slot that must be on screen to count as in view. */
const IN_VIEW_RATIO = 0.25;

/** YouTube player states (IFrame API). */
const YT_ENDED = 0;
const YT_PLAYING = 1;
const YT_PAUSED = 2;

const DOCK_POSITION_CLASS =
  'fixed right-[calc(env(safe-area-inset-right)+12px)] bottom-[max(calc(env(safe-area-inset-bottom)+72px+var(--nav-mini-height,0px)),calc(var(--keyboard-inset,0px)+64px))] nav-top:top-[calc(env(safe-area-inset-top)+var(--spacing-nav-inset)+60px+var(--nav-mini-height,0px))] nav-top:right-auto nav-top:bottom-auto nav-top:left-[max(env(safe-area-inset-left),var(--spacing-nav-inset))]';

function postToPlayer(iframe: HTMLIFrameElement | null, message: object) {
  iframe?.contentWindow?.postMessage(JSON.stringify(message), YOUTUBE_EMBED_ORIGIN);
}

export function VideoLayer({
  menuOpen,
  onOpenEntry,
}: {
  menuOpen: boolean;
  onOpenEntry: (entryId: number) => void;
}) {
  const hydrated = useHydrated();
  const { items, activeKey } = useVideoPlayer();
  if (!hydrated || items.length === 0) return null;

  // Rendered into <body> like the nav, outside any transformed parent.
  // No z-index on the root: inline players sit just above the article,
  // the docked one at nav level.
  return createPortal(
    <div className="absolute top-0 left-0 h-0 w-0" data-video-layer>
      {items.map((item) => (
        <VideoFrame
          key={item.key}
          item={item}
          active={item.key === activeKey}
          menuOpen={menuOpen}
          onOpenEntry={onOpenEntry}
        />
      ))}
    </div>,
    document.body,
  );
}

function VideoFrame({
  item,
  active,
  menuOpen,
  onOpenEntry,
}: {
  item: VideoItem;
  active: boolean;
  menuOpen: boolean;
  onOpenEntry: (entryId: number) => void;
}) {
  const { key, videoId, slot, title, entryId } = item;
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const playingRef = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [slotInView, setSlotInView] = useState(false);
  const [articleOpen, setArticleOpen] = useState(false);
  const audio = useAudioPlayer();

  // The src is fixed for the iframe's life: changing it would reload.
  const [src] = useState(() =>
    getYouTubeEmbedUrl(videoId, {
      autoplay: item.autoplay,
      jsApiOrigin: window.location.origin,
    }),
  );

  const docked = active && !(slot && slotInView && articleOpen);
  const dockedRef = useRef(docked);
  useLayoutEffect(() => {
    dockedRef.current = docked;
  });

  // Is the slot on screen?
  useEffect(() => {
    if (!slot) return;
    const observer = new IntersectionObserver(
      ([entry]) => setSlotInView(!!entry && entry.intersectionRatio >= IN_VIEW_RATIO),
      { threshold: [0, IN_VIEW_RATIO, 0.5, 1] },
    );
    observer.observe(slot);
    return () => observer.disconnect();
  }, [slot]);

  // Inline: follow the slot (layout shifts above it, resizes) and the
  // article's fade. Writes only when something changed.
  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    if (docked || !slot) {
      wrapper.style.cssText = '';
      return;
    }
    const shell = slot.closest<HTMLElement>('[data-phase]');
    let last = '';
    let lastOpen: boolean | null = null;
    let frame = 0;
    const tick = () => {
      const layer = wrapper.parentElement?.getBoundingClientRect();
      const rect = slot.getBoundingClientRect();
      const phase = shell?.dataset.phase ?? 'open';
      // The article's fade (only read while it runs).
      const opacity = shell && phase !== 'open' ? getComputedStyle(shell).opacity : '1';
      const hidden = rect.width === 0 || phase === 'closed';
      const next = layer
        ? `${rect.left - layer.left}|${rect.top - layer.top}|${rect.width}|${rect.height}|${opacity}|${hidden}`
        : '';
      if (layer && next !== last) {
        last = next;
        Object.assign(wrapper.style, {
          position: 'absolute',
          left: `${rect.left - layer.left}px`,
          top: `${rect.top - layer.top}px`,
          width: `${rect.width}px`,
          height: `${rect.height}px`,
          opacity,
          visibility: hidden ? 'hidden' : '',
        });
      }
      const open = phase === 'open';
      if (open !== lastOpen) {
        lastOpen = open;
        setArticleOpen(open);
      }
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [docked, slot]);

  // Talk to the player: ask it to send events, then track its state.
  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    let heard = false;
    let tries = 0;
    let timer = 0;
    const listen = () => {
      if (heard || tries++ > 40) return;
      postToPlayer(iframe, { event: 'listening', id: key, channel: 'widget' });
      timer = window.setTimeout(listen, 250);
    };
    const onLoad = () => {
      heard = false;
      tries = 0;
      listen();
    };
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== YOUTUBE_EMBED_ORIGIN) return;
      if (event.source !== iframe.contentWindow) return;
      heard = true;
      let data: { event?: string; info?: unknown };
      try {
        data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
      } catch {
        return;
      }
      const info = data.info as { currentTime?: unknown } | null | undefined;
      if (info && typeof info === 'object' && typeof info.currentTime === 'number') {
        // For "Open on YouTube": continue there at the same moment.
        reportVideoTime(key, info.currentTime);
      }
      let playerState: number | null = null;
      if (data.event === 'onStateChange' && typeof data.info === 'number') {
        playerState = data.info;
      } else if (
        (data.event === 'infoDelivery' || data.event === 'initialDelivery') &&
        data.info &&
        typeof (data.info as { playerState?: unknown }).playerState === 'number'
      ) {
        playerState = (data.info as { playerState: number }).playerState;
      }
      if (playerState === null) return;

      if (playerState === YT_PLAYING && !playingRef.current) {
        playingRef.current = true;
        setPlaying(true);
        reportVideoPlaying(key, true);
        // One thing plays at a time.
        pauseAudio();
      } else if (
        (playerState === YT_PAUSED || playerState === YT_ENDED) &&
        playingRef.current
      ) {
        playingRef.current = false;
        setPlaying(false);
        // Paused in its slot: done with it. Paused while docked: stays
        // docked so it can be resumed there.
        if (dockedRef.current) reportVideoPlaying(key, false);
        else clearActiveVideo();
      }
    };
    window.addEventListener('message', onMessage);
    iframe.addEventListener('load', onLoad);
    listen();
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      iframe.removeEventListener('load', onLoad);
    };
  }, [key]);

  // Another video, or an episode, started: this one pauses.
  useEffect(() => {
    if (!playingRef.current) return;
    if (!active || audio.playing) {
      postToPlayer(iframeRef.current, { event: 'command', func: 'pauseVideo', args: [], id: key, channel: 'widget' });
    }
  }, [active, audio.playing, key]);

  const close = () => {
    postToPlayer(iframeRef.current, { event: 'command', func: 'pauseVideo', args: [], id: key, channel: 'widget' });
    playingRef.current = false;
    setPlaying(false);
    clearActiveVideo();
  };

  const dockVisible = docked && !menuOpen;

  return (
    <div
      ref={wrapperRef}
      className={cn(
        docked
          ? [
              DOCK_POSITION_CLASS,
              'nav-type z-(--z-nav) flex w-[min(372px,calc(100vw-24px))] flex-col gap-1 rounded-[28px] border border-(--nav-hairline) p-[7px]',
              'bg-(--nav-glass) text-(--nav-fg) backdrop-blur-(--nav-blur)',
              'transition-opacity duration-200 ease-out motion-reduce:transition-none',
              dockVisible ? 'opacity-100' : 'pointer-events-none opacity-0',
            ]
          : 'z-[1]',
      )}
      role={docked ? 'region' : undefined}
      aria-label={docked ? navCopy.videoPlayer.label : undefined}
    >
      <div className={cn('w-full overflow-hidden', docked ? 'aspect-video rounded-[21px]' : 'h-full')}>
        <iframe
          ref={iframeRef}
          className="entry-youtube-iframe block size-full border-0"
          src={src}
          title={title || navCopy.videoPlayer.label}
          loading="lazy"
          // fullscreen + picture-in-picture: on iPhone, YouTube's full-screen
          // button opens iOS's own player, which has Picture in Picture.
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
      {docked ? (
        <div className="flex h-10 items-center gap-1">
          <button
            type="button"
            className="flex h-10 min-w-0 flex-1 cursor-pointer items-center px-1.5 text-left"
            onClick={() => onOpenEntry(entryId)}
            aria-label={navCopy.videoPlayer.titleOpenArticle(title)}
          >
            <MarqueeText text={title} active={playing && dockVisible} className="text-small" />
          </button>
          <button
            type="button"
            className={iconButtonClass}
            onClick={() => onOpenEntry(entryId)}
            // Same action as the title: one stop for keyboard and screen readers.
            tabIndex={-1}
            aria-hidden
            aria-label={navCopy.videoPlayer.openArticle}
          >
            <IconWrapper>
              <IconArrowUpRight />
            </IconWrapper>
          </button>
          <button
            type="button"
            className={iconButtonClass}
            onClick={close}
            aria-label={navCopy.videoPlayer.close}
          >
            <IconWrapper>
              <IconClose />
            </IconWrapper>
          </button>
        </div>
      ) : null}
    </div>
  );
}

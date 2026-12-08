'use client';

import { useEffect, useState } from 'react';
import { navCopy } from '@/content/nav';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn';
import { iconButtonClass } from '@/components/Nav/navUi';
import { IconWrapper } from '@/components/icons/IconWrapper/IconWrapper';
import { IconPlay } from '@/components/icons/IconPlay';
import { IconPause } from '@/components/icons/IconPause';
import { IconClose } from '@/components/icons/IconClose';
import { IconArrowUpRight } from '@/components/icons/IconArrowUpRight';
import { NAV_MORPH_DURATION } from '@/lib/nav/menuMorph';
import { MarqueeText } from '@/components/MarqueeText/MarqueeText';
import { close, toggle, useAudioPlayer } from '@/lib/audioPlayer';
import { useHydrated } from '@/hooks/useHydrated';

/*
 * Mini player above the dock, only while an episode is loaded (playing or
 * paused). 7 modules: play/pause, title over a progress bar (3 + gutters),
 * open article, close. Glass, radius 28, 8px padding, hairline, no shadow.
 *
 * Hidden while the menu is open (fades out at once, comes back after the
 * menu has closed) and while the playing file's own article card is on
 * screen. Portrait: 4px above the dock (56 high). Landscape/desktop
 * (nav-top): 4px below the dock in the top-left corner.
 */

const POSITION_CLASS =
  'fixed right-[calc(env(safe-area-inset-right)+12px)] bottom-[max(calc(env(safe-area-inset-bottom)+72px),calc(var(--keyboard-inset,0px)+68px))] nav-top:top-[calc(env(safe-area-inset-top)+var(--spacing-nav-inset)+60px)] nav-top:right-auto nav-top:bottom-auto nav-top:left-[max(env(safe-area-inset-left),var(--spacing-nav-inset))]';

export function NavMiniPlayer({
  menuOpen,
  onOpenEntry,
}: {
  menuOpen: boolean;
  onOpenEntry: (entryId: number) => void;
}) {
  const player = useAudioPlayer();
  // Rendered into <body>, like the nav: the page's pull-to-refresh
  // transform would otherwise make `position: fixed` page-relative.
  const hydrated = useHydrated();
  const portalTarget = hydrated ? document.body : null;
  const { track } = player;

  // After the menu closes, wait for its morph before coming back.
  const [prevMenuOpen, setPrevMenuOpen] = useState(menuOpen);
  const [waitForMenu, setWaitForMenu] = useState(false);
  if (prevMenuOpen !== menuOpen) {
    setPrevMenuOpen(menuOpen);
    setWaitForMenu(!menuOpen);
  }

  const visible =
    !!track && !menuOpen && player.cardOnScreenUrl !== track.url;

  const title = track?.title ?? '';

  // Toasts stack past the mini player while it shows (see Notifications):
  // its 56px plus the 4px gap to the dock.
  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--nav-mini-height', visible ? '60px' : '0px');
    return () => {
      root.removeProperty('--nav-mini-height');
    };
  }, [visible]);

  if (!track || !portalTarget) return null;

  const progress =
    player.duration > 0 ? Math.min(1, player.currentTime / player.duration) : 0;

  return createPortal(
    <div
      className={cn(
        POSITION_CLASS,
        'nav-type z-(--z-nav) flex h-14 w-[320px] items-center gap-1 rounded-[28px] border border-(--nav-hairline) p-[7px]',
        'bg-(--nav-glass) text-(--nav-fg) backdrop-blur-(--nav-blur)',
        'origin-bottom-right transition-[opacity,transform] ease-out nav-top:origin-top-left motion-reduce:transition-none',
        visible
          ? 'opacity-100 duration-200'
          : 'pointer-events-none translate-y-2 scale-[0.96] opacity-0 duration-100 nav-top:-translate-y-2',
      )}
      style={{
        transitionDelay: visible && waitForMenu ? `${NAV_MORPH_DURATION}s` : '0s',
      }}
      onTransitionEnd={() => {
        if (visible && waitForMenu) setWaitForMenu(false);
      }}
      inert={!visible}
      role="region"
      aria-label={navCopy.miniPlayer.label}
    >
      <button
        type="button"
        className={cn(iconButtonClass, 'bg-(--nav-selected)')}
        onClick={() => toggle(track)}
        aria-label={player.playing ? navCopy.miniPlayer.pause : navCopy.miniPlayer.play}
      >
        <IconWrapper>{player.playing ? <IconPause /> : <IconPlay />}</IconWrapper>
      </button>

      <button
        type="button"
        className="flex h-10 min-w-0 flex-1 cursor-pointer flex-col justify-center gap-1.5 px-1.5 text-left"
        onClick={() => onOpenEntry(track.entryId)}
        aria-label={navCopy.miniPlayer.titleOpenEpisode(title)}
      >
        <MarqueeText text={title} active={player.playing && visible} className="text-small" />
        <span aria-hidden className="block h-[2px] w-full rounded-full bg-[color-mix(in_srgb,var(--nav-fg)_15%,transparent)]">
          <span className="block h-full rounded-full bg-(--nav-fg)" style={{ width: `${progress * 100}%` }} />
        </span>
      </button>

      <button
        type="button"
        className={iconButtonClass}
        onClick={() => onOpenEntry(track.entryId)}
        // Same action as the title: one stop for keyboard and screen readers.
        tabIndex={-1}
        aria-hidden
        aria-label={navCopy.miniPlayer.openEpisode}
      >
        <IconWrapper>
          <IconArrowUpRight />
        </IconWrapper>
      </button>

      <button
        type="button"
        className={iconButtonClass}
        onClick={close}
        aria-label={navCopy.miniPlayer.close}
      >
        <IconWrapper>
          <IconClose />
        </IconWrapper>
      </button>
    </div>,
    portalTarget,
  );
}

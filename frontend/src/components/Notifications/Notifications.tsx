'use client';

import { useSyncExternalStore, type CSSProperties } from 'react';
import { Toaster } from 'sonner';
import { useNavTop } from '@/hooks/useNavPlacement';
import { IconCheck } from '@/components/icons/IconCheck';
import { IconToastError } from '@/components/icons/IconToastError';
import { IconToastInfo } from '@/components/icons/IconToastInfo';
import { IconToastLoading } from '@/components/icons/IconToastLoading';
import { IconToastWarning } from '@/components/icons/IconToastWarning';

/*
 * Where the toasts sit:
 * - phones (Sonner's mobile layout, up to 600px): top of the screen, clear of
 *   the notch/status bar and the bottom-right nav.
 * - landscape/desktop (nav-top): stacked under the menu in the top-left,
 *   aligned to its left edge.
 * - tablet portrait: stacked above the menu in the bottom-right, aligned to
 *   its right edge.
 * Next to the nav they follow its live height (--nav-height, written by
 * NavMenu every frame, plus --nav-mini-height while the mini player shows),
 * 4px away like the mini player, so a toast appears where the action was.
 */
const MOBILE_OFFSET = {
  top: 'calc(env(safe-area-inset-top) + 12px)',
  left: 'calc(env(safe-area-inset-left) + var(--spacing-gutter))',
  right: 'calc(env(safe-area-inset-right) + var(--spacing-gutter))',
};

/** Dock/menu plus the mini player, and the 4px gap to the first toast. */
const NAV_STACK = 'var(--nav-height, 56px) + var(--nav-mini-height, 0px) + 4px';

const TOP_OFFSET = {
  top: `calc(env(safe-area-inset-top) + var(--spacing-nav-inset) + ${NAV_STACK})`,
  left: 'max(env(safe-area-inset-left), var(--spacing-nav-inset))',
};

// Same bottom as the dock (lifted above the iOS keyboard); a tall open panel
// can't push the stack off the top of the screen.
const BOTTOM_OFFSET = {
  bottom: `min(calc(max(calc(env(safe-area-inset-bottom) + 12px), calc(var(--keyboard-inset, 0px) + 8px)) + ${NAV_STACK}), calc(100dvh - env(safe-area-inset-top) - 120px))`,
  right: 'calc(env(safe-area-inset-right) + 12px)',
};

/** Next to the nav, toasts are as wide as the open menu and the mini player. */
const NAV_WIDTH_STYLE = { '--width': '320px' } as CSSProperties;

// Above this, Sonner leaves its full-width mobile layout.
const BESIDE_NAV_QUERY = '(width > 600px)';

function subscribe(onChange: () => void) {
  const query = window.matchMedia(BESIDE_NAV_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function useBesideNav(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(BESIDE_NAV_QUERY).matches,
    () => false,
  );
}

// Sonner's own look is off (`unstyled`); toasts use the floating nav's glass
// tokens, so they follow the theme and menu style. Sonner still handles
// position, timing and swipe.
const CLASS_NAMES = {
  toast: [
    'nav-type flex w-(--width) items-center gap-2 p-4 text-body/[1.25]',
    'rounded-(--nav-radius-item) border border-(--nav-hairline) bg-(--nav-glass) text-(--nav-fg)',
    'backdrop-blur-(--nav-blur)',
    // Entrance: one accent pulse, so a toast is noticed (see app.css).
    'animate-toast-pulse motion-reduce:animate-none',
    // loading spinner bars use Sonner's --gray11
    '[--gray11:var(--nav-fg-muted)]',
  ].join(' '),
  content: 'flex min-w-0 flex-1 flex-col gap-0.5',
  title: 'font-medium',
  description: 'text-(--nav-fg-muted)',
  icon: 'flex size-4 shrink-0 items-center',
  actionButton: 'ml-auto h-6 shrink-0 cursor-pointer rounded-full bg-(--nav-fg) px-2.5 text-small text-(--nav-on-fg)',
  cancelButton: 'h-6 shrink-0 cursor-pointer rounded-full bg-(--nav-tab) px-2.5 text-small text-(--nav-fg)',
};

export default function Notifications() {
  const besideNav = useBesideNav();
  const navTop = useNavTop();
  return (
    <Toaster
      position={!besideNav ? 'top-center' : navTop ? 'top-left' : 'bottom-right'}
      offset={navTop ? TOP_OFFSET : BOTTOM_OFFSET}
      mobileOffset={MOBILE_OFFSET}
      style={besideNav ? NAV_WIDTH_STYLE : undefined}
      // Eases the jumps (mini player showing up); the menu morph itself
      // already moves the stack frame by frame.
      className="transition-[top,bottom] duration-200 ease-out motion-reduce:transition-none"
      // Always a plain vertical list, never Sonner's 3D stack.
      expand
      gap={8}
      visibleToasts={5}
      // A bit longer than Sonner's 4s, so there's time to look over.
      duration={6000}
      toastOptions={{ unstyled: true, classNames: CLASS_NAMES }}
      // Line icons in the nav's style instead of Sonner's filled circles.
      icons={{
        success: <IconCheck />,
        error: <IconToastError />,
        warning: <IconToastWarning />,
        info: <IconToastInfo />,
        loading: <IconToastLoading />,
      }}
    />
  );
}

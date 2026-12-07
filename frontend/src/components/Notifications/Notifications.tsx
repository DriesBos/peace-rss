'use client';

import { Toaster } from 'sonner';

// Top of the screen, clear of the notch/status bar and the bottom-right nav.
const OFFSET = {
  top: 'calc(env(safe-area-inset-top) + 12px)',
  left: 'calc(env(safe-area-inset-left) + var(--spacing-gutter))',
  right: 'calc(env(safe-area-inset-right) + var(--spacing-gutter))',
};

// Sonner's own look is off (`unstyled`); toasts use the floating nav's glass
// tokens, so they follow the theme and menu style. Sonner still handles
// position, timing and swipe.
const CLASS_NAMES = {
  toast: [
    'flex w-(--width) items-center gap-2 p-4 font-sans text-small',
    'rounded-(--nav-radius-item) border border-(--nav-hairline) bg-(--nav-glass) text-(--nav-fg)',
    'backdrop-blur-(--nav-blur)',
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
  return (
    <Toaster
      position="top-center"
      offset={OFFSET}
      mobileOffset={OFFSET}
      // Always a plain vertical list, never Sonner's 3D stack.
      expand
      gap={8}
      visibleToasts={5}
      toastOptions={{ unstyled: true, classNames: CLASS_NAMES }}
    />
  );
}

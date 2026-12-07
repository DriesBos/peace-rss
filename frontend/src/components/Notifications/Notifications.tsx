'use client';

import { Toaster } from 'sonner';
import './toasts.css';

// Top of the screen, clear of the notch/status bar and the bottom-right nav.
const OFFSET = {
  top: 'calc(env(safe-area-inset-top) + 12px)',
  left: 'calc(env(safe-area-inset-left) + var(--spacing-gutter))',
  right: 'calc(env(safe-area-inset-right) + var(--spacing-gutter))',
};

export default function Notifications() {
  return <Toaster position="top-center" offset={OFFSET} mobileOffset={OFFSET} />;
}

'use client';

import { Toaster } from 'sonner';

export default function Notifications() {
  return <Toaster position="top-center" offset={{ top: 'calc(env(safe-area-inset-top) + 12px)' }} />;
}

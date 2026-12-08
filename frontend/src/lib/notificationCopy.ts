import { readerCopy } from '@/content/reader';

/**
 * @deprecated Toast copy moved to src/content/reader.ts (`readerCopy.toasts`
 * and `readerCopy.toastDemo`). Kept so older imports still work; safe to
 * delete once nothing imports it.
 */
export const NOTIFICATION_COPY = {
  app: readerCopy.toasts,
  demo: readerCopy.toastDemo,
} as const;

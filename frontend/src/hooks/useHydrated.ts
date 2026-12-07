'use client';

import { useSyncExternalStore } from 'react';

const noopSubscribe = () => () => {};

/**
 * False during server render and hydration, true after. Use it for values
 * only the browser has (document.body, localStorage, window.location)
 * instead of setting state in a mount effect.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

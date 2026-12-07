'use client';

import { useSyncExternalStore } from 'react';

/**
 * Landscape screens from the tablet width up (laptops, iPads and most phones
 * in landscape): the floating nav sits in the top-left corner and opens
 * toward the bottom-right. Everywhere else it sits bottom-right and opens
 * up and to the left. Same query as the `nav-top:` Tailwind variant.
 */
export const NAV_TOP_QUERY = '(orientation: landscape) and (width >= 745px)';

function subscribe(onChange: () => void) {
  const query = window.matchMedia(NAV_TOP_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** True while the nav sits top-left (false on the server). */
export function useNavTop(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(NAV_TOP_QUERY).matches,
    () => false,
  );
}

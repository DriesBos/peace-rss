'use client';

import { useEffect } from 'react';

/**
 * Registers the service worker (public/sw.js) in production builds.
 * Under `pnpm dev` it removes one left by a production build on the same
 * address, so cached files never get in the way of hot reload.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    if (process.env.NODE_ENV !== 'production') {
      void navigator.serviceWorker
        .getRegistrations()
        .then((registrations) =>
          Promise.all(registrations.map((registration) => registration.unregister())),
        )
        .then(async (results) => {
          if (!results.some(Boolean) || typeof caches === 'undefined') return;
          const names = await caches.keys();
          await Promise.all(
            names
              .filter((name) => name.startsWith('komorebi-'))
              .map((name) => caches.delete(name)),
          );
        })
        .catch(() => {});
      return;
    }

    const register = () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((error) => {
        console.warn('Service worker registration failed', error);
      });
    };
    // After load, so it never competes with the first paint.
    if (document.readyState === 'complete') {
      register();
      return;
    }
    window.addEventListener('load', register, { once: true });
    return () => window.removeEventListener('load', register);
  }, []);

  return null;
}

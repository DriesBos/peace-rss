'use client';

import { useEffect } from 'react';

/** The landing's light ground, also used for the browser's top and bottom bars. */
export const LANDING_GROUND = '#cdd1d5';

/** Browser chrome (theme-color) matches the light ground while a landing page shows. */
export function useLandingThemeColor() {
  useEffect(() => {
    const metas = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
    const saved = metas.map((meta) => meta.content);
    metas.forEach((meta) => {
      meta.content = LANDING_GROUND;
    });
    return () => metas.forEach((meta, i) => (meta.content = saved[i] ?? meta.content));
  }, []);
}

'use client';

import { useEffect, useRef, useState } from 'react';
import {
  LOGO_MORPH_DEFAULTS,
  createLogoMorph,
  logoMorphClock,
  measureLogo,
  placeSpots,
  type LogoMorphSettings,
} from '@/lib/logoMorph/logoMorph';

/**
 * The landing logo with its intro: round spots already sit on the letters
 * when the page opens, then swell, merge and flow into the letter forms
 * (lib/logoMorph). At the end the plain heading text takes over; it is
 * invisible until then. Reduced motion, no WebGL or a resize mid-intro show
 * the text at once. Change `playKey` to play it again.
 */
export function SunSpotsLogo({
  text,
  className,
  settings = LOGO_MORPH_DEFAULTS,
  playKey = 0,
}: {
  text: string;
  className?: string;
  settings?: LogoMorphSettings;
  playKey?: number;
}) {
  const h1 = useRef<HTMLHeadingElement>(null);
  const marker = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    let raf = 0;
    let cancelled = false;
    let morph: ReturnType<typeof createLogoMorph> = null;
    const finish = () => {
      if (cancelled) return;
      cancelAnimationFrame(raf);
      setPlaying(false);
    };
    const start = () => {
      if (cancelled) return;
      const el = h1.current;
      const mark = marker.current;
      const cv = canvas.current;
      if (!el || !mark || !cv || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return finish();
      const layout = measureLogo(el, mark);
      if (!layout) return finish();
      const rgb = getComputedStyle(el).getPropertyValue('--logo-ink') || '35 35 35';
      const [r = 35, g = 35, b = 35] = rgb.trim().split(/\s+/).map(Number);
      morph = createLogoMorph(cv, layout, [r / 255, g / 255, b / 255]);
      if (!morph) return finish();
      cv.style.left = `${-layout.pad}px`;
      cv.style.top = `${-layout.pad}px`;
      cv.style.width = `${layout.width}px`;
      cv.style.height = `${layout.height}px`;
      const spots = placeSpots(layout, settings);
      const real = Math.max(0.05, settings.playFor);
      let begin = 0;
      const tick = (now: number) => {
        if (!begin) begin = now;
        const t = (now - begin) / 1000;
        morph?.draw(logoMorphClock(settings, t), spots, settings);
        if (t >= real) return finish();
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    const el = h1.current;
    const cs = el ? getComputedStyle(el) : null;
    document.fonts.load(`${cs?.fontSize ?? '200px'} ${cs?.fontFamily ?? ''}`).then(start, start);
    window.addEventListener('resize', finish);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', finish);
      morph?.dispose();
    };
  }, [settings, playKey, text]);

  // A replay hides the text again before the effect above starts drawing.
  const [lastKey, setLastKey] = useState(playKey);
  if (lastKey !== playKey) {
    setLastKey(playKey);
    setPlaying(true);
  }

  return (
    <>
      <noscript>
        <style>{'[data-sun-logo]{color:inherit!important}'}</style>
      </noscript>
      <h1
        ref={h1}
        data-sun-logo
        className={`relative [--logo-ink:35_35_35] ${className ?? ''}`}
        style={playing ? { color: 'transparent' } : undefined}
      >
        {text}
        <span ref={marker} aria-hidden className="inline-block h-0 w-0 align-baseline" />
        {playing && <canvas ref={canvas} aria-hidden className="pointer-events-none absolute top-0 left-0 max-w-none" />}
      </h1>
    </>
  );
}

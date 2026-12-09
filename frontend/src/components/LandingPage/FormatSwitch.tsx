'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { navMorphEase } from '@/lib/nav/menuMorph';
import { GlassShape } from './GlassShape';

/** Button height, and so the glass band's height. */
const ROW = 40;
/** How far the glass swells out around the active option. */
const SWELL = 4;
/** Smoothness of the neck where the swell meets the band (smooth max, px). */
const NECK = 10;
/** The leading edge moves first; the trailing edge follows a beat later. */
const LEAD_MS = 520;
const TRAIL_MS = 570;
const TRAIL_DELAY_MS = 20;

type Span = { a0: number; a1: number };
type Layout = { left: number; right: number; spans: Span[] };

const smoothMax = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + (h * h * k) / 4;
};

/** Half height of a stadium of radius r over [x0, x1] at x, or -1 outside it. */
function stadium(x: number, x0: number, x1: number, r: number) {
  if (x < x0 || x > x1) return -1;
  const dx = x < x0 + r ? x0 + r - x : x > x1 - r ? x - (x1 - r) : 0;
  return Math.sqrt(Math.max(r * r - dx * dx, 0));
}

/**
 * The outline: a band of the row's height, and around the active option a
 * taller stadium (`swell` px more on every side) melted into it.
 */
function swellPath(layout: Layout, span: Span, swell: number, cy: number) {
  const r = ROW / 2;
  const R = r + swell;
  const L = Math.min(layout.left, span.a0);
  const Rt = Math.max(layout.right, span.a1);
  const xs = new Set<number>();
  for (let x = L; x < Rt; x += 2) xs.add(x);
  xs.add(Rt);
  // Dense samples round the four ends, so the caps stay round.
  for (const [x0, x1, rad] of [
    [layout.left, layout.right, r],
    [span.a0, span.a1, R],
  ] as const) {
    for (let i = 0; i <= 12; i++) {
      const c = rad * (1 - Math.cos((i / 12) * (Math.PI / 2)));
      xs.add(x0 + c);
      xs.add(x1 - c);
    }
  }
  const sorted = [...xs].filter((x) => x >= L && x <= Rt).sort((a, b) => a - b);
  const half = (x: number) => {
    const a = stadium(x, layout.left, layout.right, r);
    const b = stadium(x, span.a0, span.a1, R);
    if (a < 0) return Math.max(b, 0);
    if (b < 0) return a;
    return smoothMax(a, b, NECK);
  };
  const f = (n: number) => Math.round(n * 100) / 100;
  const top = sorted.map((x) => `${f(x)} ${f(cy - half(x))}`);
  const bottom = sorted.reverse().map((x) => `${f(x)} ${f(cy + half(x))}`);
  return `M ${top.join(' L ')} L ${bottom.join(' L ')} Z`;
}

/**
 * Options in a glass band the height of a button. Around the active one the
 * glass swells out into extra padding; picking another moves the swell over
 * with the nav's spring: the front edge leads, the back follows, and the
 * swell thins very slightly while it's stretched.
 */
export function FormatSwitch<T extends string>({
  options,
  value,
  label,
  onChange,
}: {
  options: readonly T[];
  value: T;
  label: string;
  onChange: (value: T) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [span, setSpan] = useState<Span | null>(null);
  const current = useRef<Span | null>(null);
  const frame = useRef(0);

  // Measure the band and each option's swell span (wrapper coordinates).
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const measure = () => {
      const buttons = [...wrap.querySelectorAll<HTMLElement>('[data-option]')];
      const row = buttons[0]?.parentElement;
      if (!row || buttons.length === 0) return;
      setLayout({
        left: row.offsetLeft,
        right: row.offsetLeft + row.offsetWidth,
        spans: buttons.map((button) => ({
          a0: row.offsetLeft + button.offsetLeft - SWELL,
          a1: row.offsetLeft + button.offsetLeft + button.offsetWidth + SWELL,
        })),
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, []);

  const target = layout?.spans[options.indexOf(value)];

  // Move the swell to the active option.
  useLayoutEffect(() => {
    if (!target) return;
    const from = current.current;
    cancelAnimationFrame(frame.current);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!from || reduced || (from.a0 === target.a0 && from.a1 === target.a1)) {
      current.current = target;
      setSpan(target);
      return;
    }
    const right = target.a0 > from.a0;
    const start = performance.now();
    const edge = (from: number, to: number, t: number, ms: number, delay: number) =>
      from + (to - from) * navMorphEase(Math.min(Math.max((t - delay) / ms, 0), 1));
    const tick = (now: number) => {
      const t = now - start;
      const a0 = edge(from.a0, target.a0, t, right ? TRAIL_MS : LEAD_MS, right ? TRAIL_DELAY_MS : 0);
      const a1 = edge(from.a1, target.a1, t, right ? LEAD_MS : TRAIL_MS, right ? 0 : TRAIL_DELAY_MS);
      current.current = { a0, a1 };
      setSpan(current.current);
      if (t < TRAIL_MS + TRAIL_DELAY_MS) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
  }, [target?.a0, target?.a1]); // eslint-disable-line react-hooks/exhaustive-deps

  // Stretched beyond its resting width, the swell gives up some height.
  const rest = target ? target.a1 - target.a0 : 0;
  const stretch = span && rest ? Math.min(Math.max((span.a1 - span.a0 - rest) / rest, 0), 1) : 0;
  const swell = SWELL * (1 - 0.2 * stretch);
  const cy = SWELL + ROW / 2;
  const d = layout && span ? swellPath(layout, span, swell, cy) : '';
  const pillHeight = ROW - 2 * (SWELL - swell);

  return (
    <div ref={wrapRef} className="relative inline-flex p-1">
      {d ? (
        <GlassShape d={d} />
      ) : (
        <span aria-hidden="true" className="absolute inset-1 rounded-full border border-[rgb(255_255_255/0.6)] bg-[rgb(255_255_255/0.62)]" />
      )}
      {span ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 rounded-full bg-[#1f2124]"
          style={{
            transform: `translate(${span.a0 + SWELL}px, ${cy - pillHeight / 2}px)`,
            width: span.a1 - span.a0 - 2 * SWELL,
            height: pillHeight,
          }}
        />
      ) : null}
      <div role="group" aria-label={label} className="relative flex gap-1">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            data-option
            aria-pressed={value === option}
            onClick={() => onChange(option)}
            className={`relative flex h-10 cursor-pointer items-center rounded-[20px] px-4 text-[14px] motion-safe:transition-colors motion-safe:duration-(--duration-base) ${
              value === option ? 'text-[#fff]' : 'text-[#1f2124]'
            }`}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}

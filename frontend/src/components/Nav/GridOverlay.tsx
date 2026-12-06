'use client';

import { useEffect, useState } from 'react';

/**
 * QA overlay for the nav grid: 40px modules, 4px gutters, 8px padding,
 * 40px rows 8px apart. Development only: toggle in Settings › Grid, or
 * `?grid=1` / `?grid=0` (remembered on this device).
 */
const STORAGE_KEY = 'nav-grid';
const PAD = 8;
const MODULE = 40;
const GUTTER = 4;
const ROW_GAP = 8;

const CHANGE_EVENT = 'nav-grid-change';

/** The overlay only exists in development builds. */
export const NAV_GRID_AVAILABLE = process.env.NODE_ENV === 'development';

export function setNavGrid(on: boolean) {
  if (on) window.localStorage.setItem(STORAGE_KEY, '1');
  else window.localStorage.removeItem(STORAGE_KEY);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function useNavGrid(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!NAV_GRID_AVAILABLE) return;
    const param = new URLSearchParams(window.location.search).get('grid');
    if (param === '1') window.localStorage.setItem(STORAGE_KEY, '1');
    if (param === '0') window.localStorage.removeItem(STORAGE_KEY);
    const read = () => setOn(window.localStorage.getItem(STORAGE_KEY) === '1');
    read();
    window.addEventListener(CHANGE_EVENT, read);
    return () => window.removeEventListener(CHANGE_EVENT, read);
  }, []);
  return on;
}

export function GridOverlay({
  width,
  height,
  align = 'left',
}: {
  width: number;
  height: number;
  /** Which edge the modules count from (the menu is right-aligned). */
  align?: 'left' | 'right';
}) {
  const on = useNavGrid();
  if (!on || width <= 0 || height <= 0) return null;

  const inner = width - PAD * 2;
  const count = Math.floor((inner + GUTTER) / (MODULE + GUTTER));
  const columns = Array.from({ length: count }, (_, index) => {
    const offset = index * (MODULE + GUTTER);
    return align === 'left' ? PAD + offset : width - PAD - MODULE - offset;
  });
  const rows: number[] = [];
  for (let y = PAD; y + MODULE <= height - PAD + 0.5; y += MODULE + ROW_GAP) {
    rows.push(y);
  }

  return (
    <svg
      aria-hidden
      className="pointer-events-none absolute top-0 left-0 z-10 overflow-visible"
      width={width}
      height={height}
    >
      {/* Padding: dashed line 8px in from the edge */}
      <rect
        x={PAD - 0.5}
        y={PAD - 0.5}
        width={width - PAD * 2 + 1}
        height={height - PAD * 2 + 1}
        fill="none"
        stroke="rgb(0 150 255 / 0.9)"
        strokeWidth={1}
        strokeDasharray="4 3"
      />
      {/* Module edges: thin solid lines */}
      {columns.map((x) => (
        <g key={`c${x}`} stroke="rgb(255 0 128 / 0.45)" strokeWidth={1}>
          <line x1={x + 0.5} y1={0} x2={x + 0.5} y2={height} />
          <line x1={x + MODULE - 0.5} y1={0} x2={x + MODULE - 0.5} y2={height} />
        </g>
      ))}
      {/* Item rows: dotted lines */}
      {rows.map((y) => (
        <g key={`r${y}`} stroke="rgb(255 0 128 / 0.55)" strokeWidth={1} strokeDasharray="1 3">
          <line x1={0} y1={y + 0.5} x2={width} y2={y + 0.5} />
          <line x1={0} y1={y + MODULE - 0.5} x2={width} y2={y + MODULE - 0.5} />
        </g>
      ))}
      <text x={width - 4} y={height + 12} textAnchor="end" fontSize={10} fill="rgb(255 0 128)">
        {Math.round(width)}×{Math.round(height)} · {count} modules
      </text>
    </svg>
  );
}

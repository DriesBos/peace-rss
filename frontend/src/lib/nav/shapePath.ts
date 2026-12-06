/**
 * Shapes for the floating nav and the in-flow cards (filter bar, article
 * footer). Everything sits on a 40px module with 4px gutters, so shapes are
 * built from plain rectangles and every corner gets rounded: outer corners
 * with `convex`, inner (notch) corners with `concave`. Each radius is clamped
 * to half of its two edges, so short steps stay smooth.
 */

export type Point = readonly [number, number];
export type StepRow = { w: number; h: number };

/** Outer corner radius: pill radius 20 + 8px padding. */
export const NAV_RADIUS = 28;
/** Distance between a glass edge and the items on it. */
export const NAV_PADDING = 8;
export const NAV_NOTCH = 20;

/** One closed SVG path through `points` (clockwise, y down) with rounded corners. */
export function roundedPolygonPath(
  input: readonly Point[],
  convex = NAV_RADIUS,
  concave = NAV_NOTCH,
): string {
  const points = simplify(input);
  const n = points.length;
  if (n < 3) return '';

  const parts: string[] = [];
  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n];
    const cur = points[i];
    const next = points[(i + 1) % n];
    const inLen = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
    const outLen = Math.hypot(next[0] - cur[0], next[1] - cur[1]);
    const din: Point = [(cur[0] - prev[0]) / inLen, (cur[1] - prev[1]) / inLen];
    const dout: Point = [(next[0] - cur[0]) / outLen, (next[1] - cur[1]) / outLen];
    const cross = din[0] * dout[1] - din[1] * dout[0];
    const isConvex = cross > 0;
    const r = Math.max(
      0,
      Math.min(isConvex ? convex : concave, inLen / 2, outLen / 2),
    );
    const a: Point = [cur[0] - din[0] * r, cur[1] - din[1] * r];
    const b: Point = [cur[0] + dout[0] * r, cur[1] + dout[1] * r];
    parts.push(`${i === 0 ? 'M' : 'L'} ${fmt(a[0])} ${fmt(a[1])}`);
    if (r > 0) {
      parts.push(
        `A ${fmt(r)} ${fmt(r)} 0 0 ${isConvex ? 1 : 0} ${fmt(b[0])} ${fmt(b[1])}`,
      );
    }
  }
  parts.push('Z');
  return parts.join(' ');
}

/**
 * Rows stacked top to bottom. `align: 'right'` keeps every row against the
 * right edge (the nav menu); `'left'` against the left edge (footer cards).
 */
export function stepRowsPath(
  rows: readonly StepRow[],
  align: 'left' | 'right' = 'right',
  convex = NAV_RADIUS,
  concave = NAV_NOTCH,
): { d: string; width: number; height: number } {
  const list = rows.filter((row) => row.w > 0 && row.h > 0);
  if (list.length === 0) return { d: '', width: 0, height: 0 };
  const width = Math.max(...list.map((row) => row.w));
  const height = list.reduce((sum, row) => sum + row.h, 0);

  // Build the right-aligned outline, then mirror it for left alignment.
  const pts: Point[] = [
    [width - list[0].w, 0],
    [width, 0],
    [width, height],
  ];
  let bottom = height;
  for (let i = list.length - 1; i >= 0; i--) {
    const x = width - list[i].w;
    const top = bottom - list[i].h;
    pts.push([x, bottom], [x, top]);
    bottom = top;
  }

  const outline =
    align === 'right'
      ? pts
      : pts.map(([x, y]) => [width - x, y] as Point).reverse();
  return { d: roundedPolygonPath(outline, convex, concave), width, height };
}

function simplify(input: readonly Point[]): Point[] {
  const out: Point[] = [];
  for (const p of input) {
    const last = out[out.length - 1];
    if (last && last[0] === p[0] && last[1] === p[1]) continue;
    out.push(p);
  }
  if (out.length > 1) {
    const first = out[0];
    const last = out[out.length - 1];
    if (first[0] === last[0] && first[1] === last[1]) out.pop();
  }
  // Drop points on a straight line between their neighbours.
  let changed = true;
  while (changed && out.length > 3) {
    changed = false;
    for (let i = 0; i < out.length; i++) {
      const a = out[(i - 1 + out.length) % out.length];
      const b = out[i];
      const c = out[(i + 1) % out.length];
      const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      if (cross === 0) {
        out.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  return out;
}

function fmt(value: number) {
  return Number(value.toFixed(2)).toString();
}

/** Dock on articles: 2-module back pill, metaball neck, burger circle (180 x 48). */
/**
 * Collapsed dock with a back button (188 x 56, 8px padding): 2-module back
 * pill (0-100) and burger circle (132-188) joined by a metaball neck with a
 * 20px waist. Neck arcs: r 34.78, tangent to both r 28 ends.
 */
export const DOCK_BACK_PATH =
  'M 28 0 L 72 0 A 28 28 0 0 1 91.62 8.03 A 34.78 34.78 0 0 0 140.38 8.03 A 28 28 0 0 1 160 0 A 28 28 0 0 1 160 56 A 28 28 0 0 1 140.38 47.97 A 34.78 34.78 0 0 0 91.62 47.97 A 28 28 0 0 1 72 56 L 28 56 A 28 28 0 0 1 28 0 Z';

/** Diagonal neck from the theme circle (bottom left) up to the tab row corner. 56 x 57. */
export const DIAGONAL_NECK_PATH =
  'M 26.24 0.15 L 26.24 4.15 C 26.24 17.41 36.98 28.15 50.24 28.15 L 55.16 28.15 C 53.54 28.5 51.78 28.81 49.99 29.13 C 48.06 29.48 46.1 29.85 44.23 30.31 C 40.45 31.23 37.15 32.49 35.23 34.58 C 33.32 36.67 32.35 40.06 31.77 43.89 C 31.47 45.8 31.28 47.79 31.1 49.74 C 30.92 51.69 30.75 53.61 30.52 55.35 L 30.4 56.3 L 29.95 55.89 C 30.14 54.67 30.24 53.43 30.24 52.15 C 30.24 38.9 19.49 28.15 6.24 28.15 C 4.24 28.15 2.31 28.4 0.46 28.86 L 0 28.44 L 0.94 28.23 C 2.66 27.85 4.56 27.52 6.48 27.17 C 8.41 26.82 10.37 26.46 12.25 26 C 16.02 25.09 19.32 23.83 21.24 21.74 C 23.15 19.64 24.12 16.25 24.71 12.41 C 25 10.51 25.19 8.52 25.37 6.57 C 25.55 4.62 25.72 2.7 25.95 0.95 L 26.08 0 L 26.24 0.15 Z';

/** Shift an absolute-command path (M, L, C, A, Z) by dx, dy. */
export function translatePath(d: string, dx: number, dy: number): string {
  const tokens = d.match(/[MLCAZ]|-?\d*\.?\d+(?:e-?\d+)?/gi) ?? [];
  const out: string[] = [];
  let command = '';
  let args: number[] = [];
  const arity: Record<string, number> = { M: 2, L: 2, C: 6, A: 7, Z: 0 };
  const flush = () => {
    if (args.length === 0) return;
    const shifted = args.map((value, index) => {
      if (command === 'A') {
        if (index === 5) return value + dx;
        if (index === 6) return value + dy;
        return value;
      }
      return index % 2 === 0 ? value + dx : value + dy;
    });
    out.push(command, ...shifted.map((value) => String(round(value))));
    args = [];
  };
  for (const token of tokens) {
    if (/^[MLCAZ]$/i.test(token)) {
      command = token.toUpperCase();
      if (command === 'Z') out.push('Z');
      continue;
    }
    args.push(Number(token));
    if (args.length === arity[command]) flush();
  }
  return out.join(' ');
}

function round(value: number) {
  return Math.round(value * 100) / 100;
}

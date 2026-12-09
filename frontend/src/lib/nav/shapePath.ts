/**
 * Shapes for the floating nav and the in-flow cards (filter bar, article
 * footer). Everything sits on a 40px module with 4px gutters, so shapes are
 * built from plain rectangles and every corner gets rounded: outer corners
 * with `convex`, inner (notch) corners with `concave`. Each radius is clamped
 * to half of its two edges, so short steps stay smooth.
 */

export type Point = readonly [number, number];
/**
 * A point with its own corner radius. An edge next to such a corner is
 * shared between its two corners in proportion to their radii (instead of
 * half each), so a big radius can use more of a short edge.
 */
export type CornerPoint = readonly [number, number, number?];
export type StepRow = { w: number; h: number };

/** Outer corner radius: pill radius 20 + 8px padding. */
export const NAV_RADIUS = 28;
/** Distance between a glass edge and the items on it. */
export const NAV_PADDING = 8;
export const NAV_NOTCH = 20;

/**
 * One closed SVG path through `points` (clockwise, y down) with rounded
 * corners, at any angle: each corner is an arc of its radius tangent to both
 * edges.
 */
/** Array item that must exist (indices here are always in range). */
function at<T>(list: readonly T[], index: number): T {
  const item = list[index];
  if (item === undefined) throw new Error(`shapePath: no item at ${index}`);
  return item;
}

export function roundedPolygonPath(
  input: readonly CornerPoint[],
  convex = NAV_RADIUS,
  concave = NAV_NOTCH,
): string {
  const points = simplify(input);
  const n = points.length;
  if (n < 3) return '';

  const corners = points.map((cur, i) => {
    const prev = at(points, (i - 1 + n) % n);
    const next = at(points, (i + 1) % n);
    const inLen = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
    const outLen = Math.hypot(next[0] - cur[0], next[1] - cur[1]);
    const din: Point = [(cur[0] - prev[0]) / inLen, (cur[1] - prev[1]) / inLen];
    const dout: Point = [(next[0] - cur[0]) / outLen, (next[1] - cur[1]) / outLen];
    const cross = din[0] * dout[1] - din[1] * dout[0];
    const dot = din[0] * dout[0] + din[1] * dout[1];
    const isConvex = cross > 0;
    // Tangent length per unit of radius: 1 for a right angle.
    const k = Math.tan(Math.atan2(Math.abs(cross), dot) / 2);
    const custom = cur[2] !== undefined;
    const radius = cur[2] ?? (isConvex ? convex : concave);
    return { cur, din, dout, inLen, outLen, isConvex, k, custom, want: radius * k };
  });

  // How much of an edge one of its corners may use.
  const share = (i: number, j: number, length: number) => {
    const a = at(corners, i);
    const b = at(corners, j);
    if (!a.custom && !b.custom) return length / 2;
    const sum = a.want + b.want;
    return sum > length ? (length * a.want) / sum : a.want;
  };

  const parts: string[] = [];
  corners.forEach((corner, i) => {
    const { cur, din, dout, isConvex, k } = corner;
    const t = Math.max(
      0,
      Math.min(
        corner.want,
        share(i, (i - 1 + n) % n, corner.inLen),
        share(i, (i + 1) % n, corner.outLen),
      ),
    );
    const a: Point = [cur[0] - din[0] * t, cur[1] - din[1] * t];
    const b: Point = [cur[0] + dout[0] * t, cur[1] + dout[1] * t];
    parts.push(`${i === 0 ? 'M' : 'L'} ${fmt(a[0])} ${fmt(a[1])}`);
    if (t > 0 && k > 0) {
      const r = t / k;
      parts.push(
        `A ${fmt(r)} ${fmt(r)} 0 0 ${isConvex ? 1 : 0} ${fmt(b[0])} ${fmt(b[1])}`,
      );
    }
  });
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
    [width - at(list, 0).w, 0],
    [width, 0],
    [width, height],
  ];
  let bottom = height;
  for (let i = list.length - 1; i >= 0; i--) {
    const row = at(list, i);
    const x = width - row.w;
    const top = bottom - row.h;
    pts.push([x, bottom], [x, top]);
    bottom = top;
  }

  const outline =
    align === 'right'
      ? pts
      : pts.map(([x, y]) => [width - x, y] as Point).reverse();
  return { d: roundedPolygonPath(outline, convex, concave), width, height };
}

function simplify(input: readonly CornerPoint[]): CornerPoint[] {
  const same = (a: CornerPoint, b: CornerPoint) =>
    Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;
  const out: CornerPoint[] = [];
  for (const p of input) {
    const last = out[out.length - 1];
    if (last && same(last, p)) {
      // Merged points keep a corner radius either of them asked for.
      if (last[2] === undefined && p[2] !== undefined) out[out.length - 1] = p;
      continue;
    }
    out.push(p);
  }
  if (out.length > 1) {
    const first = at(out, 0);
    const last = at(out, out.length - 1);
    if (same(first, last)) {
      out.pop();
      if (first[2] === undefined && last[2] !== undefined) out[0] = last;
    }
  }
  // Drop points on a straight line between their neighbours.
  let changed = true;
  while (changed && out.length > 3) {
    changed = false;
    for (let i = 0; i < out.length; i++) {
      const a = at(out, (i - 1 + out.length) % out.length);
      const b = at(out, i);
      const c = at(out, (i + 1) % out.length);
      const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      if (Math.abs(cross) < 1e-9) {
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

/** Shift an absolute-command path (M, L, C, A, Z) by dx, dy. */
export function translatePath(d: string, dx: number, dy: number): string {
  return mapPath(d, (x) => x + dx, (y) => y + dy);
}

/**
 * Turn a path 180° inside a `width` x `height` box: its bottom-right corner
 * becomes the top-left. Arcs keep their sweep (a rotation keeps the
 * direction of travel), so rounded corners stay rounded the same way.
 */
export function rotatePath180(d: string, width: number, height: number): string {
  return mapPath(d, (x) => width - x, (y) => height - y);
}

/** Map every point of an absolute-command path (M, L, C, A, Z). */
function mapPath(d: string, mapX: (x: number) => number, mapY: (y: number) => number): string {
  const tokens = d.match(/[MLCAZ]|-?\d*\.?\d+(?:e-?\d+)?/gi) ?? [];
  const out: string[] = [];
  let command = '';
  let args: number[] = [];
  const arity: Record<string, number> = { M: 2, L: 2, C: 6, A: 7, Z: 0 };
  const flush = () => {
    if (args.length === 0) return;
    const shifted = args.map((value, index) => {
      if (command === 'A') {
        if (index === 5) return mapX(value);
        if (index === 6) return mapY(value);
        return value;
      }
      return index % 2 === 0 ? mapX(value) : mapY(value);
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

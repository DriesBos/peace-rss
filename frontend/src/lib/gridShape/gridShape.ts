/**
 * Tsunagi Grid Tool geometry: filled grid cells in, one SVG path out.
 *
 * The outline of the filled cells is traced (holes included, shape on the
 * right-hand side of travel, y down), then softened:
 *   - Corners: outer corners round from square (0) to circle (1).
 *   - Inner corners: the indent where the outline turns inward.
 *   - Connections: two cells that touch at one corner only get a connector.
 *     Spread is how far along each cell's edge the connector attaches,
 *     Radius how curved it is (0 = straight line). Names follow
 *     https://varun.ca/metaballs.
 *
 * The outline is first built as lines and arcs with a gap ("jump") at every
 * connection, then each jump trims the outline back by the spread on both
 * sides and closes it with one cubic curve that leaves along the outline's
 * own direction, so connectors stay smooth for any corner radius.
 */

export type GridShapeSettings = {
  cols: number;
  rows: number;
  /** Cell size in px. */
  cell: number;
  /** Space between cells in px. */
  gap: number;
  /** Neighbouring cells fuse across the gap. Off: every cell stays alone. */
  merge: boolean;
  /** Outer corner radius, 0 to 1 of half a cell. */
  corners: number;
  /** Inner (indent) corner radius, 0 to 1 of half a cell. */
  innerCorners: number;
  /** Connector attach distance, 0 (no connectors) to 1 (up to the next corner). */
  spread: number;
  /** Connector curve, 0 (straight) to 1 (round). */
  radius: number;
};

export type Vec = readonly [number, number];

export const cellKey = (col: number, row: number) => `${col},${row}`;

export function parseCellKey(key: string): [number, number] {
  const [col, row] = key.split(',');
  return [Number(col), Number(row)];
}

type Line = { kind: 'line'; from: Vec; to: Vec; length: number; removed?: boolean };
/** `a1 > a0` runs clockwise on screen (y down), `a1 < a0` counter-clockwise. */
type Arc = {
  kind: 'arc';
  center: Vec;
  r: number;
  a0: number;
  a1: number;
  length: number;
  removed?: boolean;
};
type Jump = { kind: 'jump'; length: 0; removed?: boolean };
type Prim = Line | Arc | Jump;

type Edge = {
  /** End vertex on the grid (column line, row line). */
  ex: number;
  ey: number;
  dx: number;
  dy: number;
  from: Vec;
  to: Vec;
  used: boolean;
};

const EPS = 1e-6;

const add = (a: Vec, b: Vec, scale = 1): Vec => [a[0] + b[0] * scale, a[1] + b[1] * scale];
const dist = (a: Vec, b: Vec) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const angleOf = (v: Vec) => Math.atan2(v[1], v[0]);
const onCircle = (center: Vec, r: number, angle: number): Vec => [
  center[0] + Math.cos(angle) * r,
  center[1] + Math.sin(angle) * r,
];

function line(from: Vec, to: Vec): Line {
  return { kind: 'line', from, to, length: dist(from, to) };
}

function arc(center: Vec, r: number, a0: number, sweep: number): Arc {
  return { kind: 'arc', center, r, a0, a1: a0 + sweep, length: r * Math.abs(sweep) };
}

function primStart(prim: Line | Arc): Vec {
  return prim.kind === 'line' ? prim.from : onCircle(prim.center, prim.r, prim.a0);
}

function primEnd(prim: Line | Arc): Vec {
  return prim.kind === 'line' ? prim.to : onCircle(prim.center, prim.r, prim.a1);
}

/** Direction of travel at the start or end of a line or arc. */
function primTangent(prim: Line | Arc, at: 'start' | 'end'): Vec {
  if (prim.kind === 'line') {
    const length = prim.length || 1;
    return [(prim.to[0] - prim.from[0]) / length, (prim.to[1] - prim.from[1]) / length];
  }
  const angle = at === 'start' ? prim.a0 : prim.a1;
  const sign = prim.a1 >= prim.a0 ? 1 : -1;
  return [-Math.sin(angle) * sign, Math.cos(angle) * sign];
}

/** Item that must exist (indices here are always in range). */
function at<T>(list: readonly T[], index: number): T {
  const item = list[((index % list.length) + list.length) % list.length];
  if (item === undefined) throw new Error(`gridShape: no item at ${index}`);
  return item;
}

type Traced = {
  /** Closed outlines as lines, arcs and jumps, before connectors are cut in. */
  loops: Prim[][];
  /** The same outlines as plain corner points (no rounding, no connectors). */
  polygons: Vec[][];
};

function trace(cells: ReadonlySet<string>, settings: GridShapeSettings): Traced {
  const { cols, rows, cell, gap, merge } = settings;
  const pitch = cell + gap;
  const half = cell / 2;
  const rc = clamp01(settings.corners) * half;
  const ri = clamp01(settings.innerCorners) * half;
  const join = merge && settings.spread > 0;

  const filled = (c: number, r: number) =>
    c >= 0 && r >= 0 && c < cols && r < rows && cells.has(cellKey(c, r));
  const linked = (c: number, r: number) => merge && filled(c, r);

  const edges: Edge[] = [];
  const fromVertex = new Map<string, Edge[]>();
  const addEdge = (vx: number, vy: number, ex: number, ey: number, from: Vec, to: Vec) => {
    const edge: Edge = { ex, ey, dx: ex - vx, dy: ey - vy, from, to, used: false };
    edges.push(edge);
    const key = cellKey(vx, vy);
    const list = fromVertex.get(key);
    if (list) list.push(edge);
    else fromVertex.set(key, [edge]);
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!filled(c, r)) continue;
      const x0 = c * pitch;
      const y0 = r * pitch;
      const x1 = x0 + cell;
      const y1 = y0 + cell;
      if (!linked(c, r - 1)) addEdge(c, r, c + 1, r, [x0, y0], [x1, y0]);
      if (!linked(c + 1, r)) addEdge(c + 1, r, c + 1, r + 1, [x1, y0], [x1, y1]);
      if (!linked(c, r + 1)) addEdge(c + 1, r + 1, c, r + 1, [x1, y1], [x0, y1]);
      if (!linked(c - 1, r)) addEdge(c, r + 1, c, r, [x0, y1], [x0, y0]);
    }
  }

  /** Two cells touching at this vertex by their corners only. */
  const isSaddle = (x: number, y: number) => {
    const nw = filled(x - 1, y - 1);
    const ne = filled(x, y - 1);
    const sw = filled(x - 1, y);
    const se = filled(x, y);
    return (nw && se && !ne && !sw) || (ne && sw && !nw && !se);
  };

  const loops: Prim[][] = [];
  const polygons: Vec[][] = [];

  for (const start of edges) {
    if (start.used) continue;
    const loop: Edge[] = [];
    let current: Edge | undefined = start;
    while (current && !current.used) {
      current.used = true;
      loop.push(current);
      const outs: Edge[] = fromVertex.get(cellKey(current.ex, current.ey)) ?? [];
      const crossing = join && isSaddle(current.ex, current.ey);
      // Crossing to the other cell is a left turn; staying on this cell a right turn.
      const wantX: number = crossing ? current.dy : -current.dy;
      const wantY: number = crossing ? -current.dx : current.dx;
      current = outs.find((edge) => edge.dx === wantX && edge.dy === wantY) ?? outs[0];
    }
    if (loop.length < 4) continue;

    type Corner = { entry: Vec; exit: Vec; pieces: Prim[] };
    const corners: Corner[] = [];
    const polygon: Vec[] = [];

    loop.forEach((a, index) => {
      const b = at(loop, index + 1);
      const u: Vec = [a.dx, a.dy];
      const w: Vec = [b.dx, b.dy];
      const cross = u[0] * w[1] - u[1] * w[0];
      if (cross === 0) return;

      if (cross > 0) {
        // Outer corner of one cell.
        const p = a.to;
        polygon.push(p);
        if (rc < EPS) {
          corners.push({ entry: p, exit: p, pieces: [] });
          return;
        }
        const center = add(add(p, u, -rc), w, rc);
        corners.push({
          entry: add(p, u, -rc),
          exit: add(p, w, rc),
          pieces: [arc(center, rc, angleOf([-w[0], -w[1]]), Math.PI / 2)],
        });
        return;
      }

      if (join && isSaddle(a.ex, a.ey)) {
        // Connection: half of this cell's corner, a jump, half of the other cell's corner.
        const right: Vec = [-u[1], u[0]];
        const pa = a.to;
        const pb = b.from;
        polygon.push(pa, pb);
        if (rc < EPS) {
          corners.push({ entry: pa, exit: pb, pieces: [{ kind: 'jump', length: 0 }] });
          return;
        }
        const centerA = add(add(pa, u, -rc), right, rc);
        const centerB = add(add(pb, u, rc), w, rc);
        corners.push({
          entry: add(pa, u, -rc),
          exit: add(pb, w, rc),
          pieces: [
            arc(centerA, rc, angleOf([-right[0], -right[1]]), Math.PI / 4),
            { kind: 'jump', length: 0 },
            arc(centerB, rc, angleOf([-u[0], -u[1]]) - Math.PI / 4, Math.PI / 4),
          ],
        });
        return;
      }

      // Inner corner between merged cells.
      const p: Vec = u[1] === 0 ? [b.from[0], a.to[1]] : [a.to[0], b.from[1]];
      polygon.push(p);
      if (ri < EPS) {
        corners.push({ entry: p, exit: p, pieces: [] });
        return;
      }
      const center = add(add(p, u, -ri), w, ri);
      corners.push({
        entry: add(p, u, -ri),
        exit: add(p, w, ri),
        pieces: [arc(center, ri, angleOf([-w[0], -w[1]]), -Math.PI / 2)],
      });
    });

    if (corners.length < 2) continue;
    const prims: Prim[] = [];
    corners.forEach((corner, index) => {
      prims.push(...corner.pieces);
      const next = at(corners, index + 1);
      if (dist(corner.exit, next.entry) > EPS) prims.push(line(corner.exit, next.entry));
    });
    loops.push(prims);
    polygons.push(polygon);
  }

  return { loops, polygons };
}

/** Cut `amount` off the outline, walking away from the jump at `jumpIndex`. */
function trim(prims: Prim[], jumpIndex: number, direction: -1 | 1, amount: number) {
  let left = amount;
  for (let step = 1; step < prims.length && left > EPS; step++) {
    const prim = at(prims, jumpIndex + step * direction);
    if (prim.kind === 'jump') return;
    if (prim.removed) continue;
    if (prim.length <= left + EPS) {
      left -= prim.length;
      prim.removed = true;
      continue;
    }
    if (prim.kind === 'line') {
      const t = left / prim.length;
      if (direction === -1) {
        prim.to = [prim.to[0] + (prim.from[0] - prim.to[0]) * t, prim.to[1] + (prim.from[1] - prim.to[1]) * t];
      } else {
        prim.from = [prim.from[0] + (prim.to[0] - prim.from[0]) * t, prim.from[1] + (prim.to[1] - prim.from[1]) * t];
      }
    } else {
      const sign = prim.a1 >= prim.a0 ? 1 : -1;
      const angle = (left / prim.r) * sign;
      if (direction === -1) prim.a1 -= angle;
      else prim.a0 += angle;
    }
    prim.length -= left;
    left = 0;
  }
}

function cutConnectors(prims: Prim[], settings: GridShapeSettings) {
  const jumps: number[] = [];
  prims.forEach((prim, index) => {
    if (prim.kind === 'jump') jumps.push(index);
  });
  if (jumps.length === 0) return;

  const half = settings.cell / 2;
  const rc = clamp01(settings.corners) * half;
  // From a corner's tip to the next corner's tip along one cell edge.
  const full = settings.cell - 2 * rc + (rc * Math.PI) / 2;
  const want = clamp01(settings.spread) * full;

  // Outline length between this jump and the next one; two connectors that
  // share a stretch each get at most half of it.
  const stretchAfter = jumps.map((jump, order) => {
    const next = at(jumps, order + 1);
    const end = next > jump ? next : next + prims.length;
    let length = 0;
    for (let index = jump + 1; index < end; index++) length += at(prims, index).length;
    return length;
  });

  const plans = jumps.map((jump, order) => ({
    jump,
    back: Math.min(want, at(stretchAfter, order - 1) / 2 - 0.01),
    forward: Math.min(want, at(stretchAfter, order) / 2 - 0.01),
  }));
  for (const plan of plans) {
    if (plan.back > 0) trim(prims, plan.jump, -1, plan.back);
    if (plan.forward > 0) trim(prims, plan.jump, 1, plan.forward);
  }
}

function fmt(value: number) {
  return Number(value.toFixed(2)).toString();
}

const point = (v: Vec) => `${fmt(v[0])} ${fmt(v[1])}`;

function loopPath(prims: Prim[], settings: GridShapeSettings): string {
  const live = prims.filter((prim) => !prim.removed);
  const first = live.findIndex((prim) => prim.kind !== 'jump');
  if (first < 0) return '';
  const solid = (index: number): Line | Arc => {
    const prim = at(live, index);
    if (prim.kind === 'jump') throw new Error('gridShape: two jumps in a row');
    return prim;
  };

  const parts: string[] = [`M ${point(primStart(solid(first)))}`];
  for (let step = 0; step < live.length; step++) {
    const index = first + step;
    const prim = at(live, index);
    if (prim.kind === 'line') {
      parts.push(`L ${point(prim.to)}`);
    } else if (prim.kind === 'arc') {
      const clockwise = prim.a1 >= prim.a0 ? 1 : 0;
      parts.push(`A ${fmt(prim.r)} ${fmt(prim.r)} 0 0 ${clockwise} ${point(primEnd(prim))}`);
    } else {
      const before = solid(index - 1);
      const after = solid(index + 1);
      const from = primEnd(before);
      const to = primStart(after);
      // 0.4 of the chord is close to a circular arc for a right angle.
      const handle = clamp01(settings.radius) * 0.4 * dist(from, to);
      const c1 = add(from, primTangent(before, 'end'), handle);
      const c2 = add(to, primTangent(after, 'start'), -handle);
      parts.push(`C ${point(c1)} ${point(c2)} ${point(to)}`);
    }
  }
  parts.push('Z');
  return parts.join(' ');
}

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

/** One SVG path (`d`) for all filled cells. Origin is the grid's top-left corner. */
export function gridShapePath(cells: ReadonlySet<string>, settings: GridShapeSettings): string {
  const { loops } = trace(cells, settings);
  return loops
    .map((prims) => {
      cutConnectors(prims, settings);
      return loopPath(prims, settings);
    })
    .filter(Boolean)
    .join(' ');
}

/**
 * The outlines as plain corner points, clockwise with y down: the input
 * `roundedPolygonPath` in lib/nav/shapePath.ts takes. Connectors are left out.
 */
export function gridShapePolygons(
  cells: ReadonlySet<string>,
  settings: GridShapeSettings,
): Vec[][] {
  return trace(cells, { ...settings, spread: 0 }).polygons;
}

/** Size of the whole grid in px. */
export function gridSize(settings: GridShapeSettings): { width: number; height: number } {
  const pitch = settings.cell + settings.gap;
  return {
    width: Math.max(0, settings.cols * pitch - settings.gap),
    height: Math.max(0, settings.rows * pitch - settings.gap),
  };
}

/** Box around the filled cells in px, or null when nothing is filled. */
export function shapeBounds(
  cells: ReadonlySet<string>,
  settings: GridShapeSettings,
): { x: number; y: number; width: number; height: number } | null {
  let minCol = Infinity;
  let minRow = Infinity;
  let maxCol = -Infinity;
  let maxRow = -Infinity;
  for (const key of cells) {
    const [col, row] = parseCellKey(key);
    if (col >= settings.cols || row >= settings.rows) continue;
    minCol = Math.min(minCol, col);
    minRow = Math.min(minRow, row);
    maxCol = Math.max(maxCol, col);
    maxRow = Math.max(maxRow, row);
  }
  if (minCol === Infinity) return null;
  const pitch = settings.cell + settings.gap;
  return {
    x: minCol * pitch,
    y: minRow * pitch,
    width: (maxCol - minCol) * pitch + settings.cell,
    height: (maxRow - minRow) * pitch + settings.cell,
  };
}

/** Row letter counted up from the bottom row: A, B … Z, AA … */
export function rowLabel(row: number, rows: number): string {
  let index = rows - 1 - row;
  let label = '';
  do {
    label = String.fromCharCode(65 + (index % 26)) + label;
    index = Math.floor(index / 26) - 1;
  } while (index >= 0);
  return label;
}

/** "B4" style name: row letter from the bottom, column number from the left. */
export function cellName(col: number, row: number, rows: number): string {
  return `${rowLabel(row, rows)}${col + 1}`;
}

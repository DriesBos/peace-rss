/**
 * Morph parameters for the floating nav: one outline for every collapsed
 * form and the open menu.
 *
 * The outline is three bands stacked bottom-up and right-aligned:
 *   top     Search (plus the panel when a tab or search results are open)
 *   tabs    the tab row, indented one module from the left
 *   bottom  a left lobe (theme in the open menu, back button in the dock)
 *           and a right lobe (the close/burger button), with two cuts
 *           between them: one up from the bottom edge (the gap between theme
 *           and close) and one down from the band's top edge (the dock's
 *           waist)
 * Every size is a plain number, so GSAP can tween between the forms:
 *   circle      the bottom band alone, 56 wide: the burger
 *   back dock   the bottom band alone, 188 wide: back lobe, waist, burger
 *   open        all three bands, the waist cut gone
 * roundedPolygonPath drops the duplicate and collinear points that collapsed
 * bands and cuts leave behind.
 */

import { NAV_RADIUS, NAV_NOTCH, roundedPolygonPath, type CornerPoint } from './shapePath';

/**
 * Duration (s) of every nav morph: menu, dock, panels, footer card and
 * filter bar. 0.6s at 0.66× speed.
 */
export const NAV_MORPH_DURATION = 0.6 / 0.66;

/**
 * Ease of every nav shape morph: as quick off the mark as expo.out, then a
 * very small spring: it passes the target by about 1.3% halfway and settles.
 * Pass it to GSAP as `ease`.
 */
export const navMorphEase = (t: number): number => {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const raw = (x: number) => 1 - Math.exp(-7 * x) * Math.cos(4 * x);
  // raw(1) is within 0.001 of 1; spread that over the move so it ends on 1.
  return raw(t) + t * (1 - raw(1));
};

export const MORPH_PAD = 8;
export const MORPH_ITEM = 40;
/** A lone item with its padding: the dock circle and the close button. */
export const MORPH_ROW = MORPH_ITEM + MORPH_PAD * 2; // 56
export const MORPH_WIDTH = 320; // 7 modules + padding
/** Tab row: 6 modules of items plus padding on both sides. */
export const MORPH_TAB_WIDTH = 260 + MORPH_PAD * 2; // 276
/**
 * Theme segment on the bottom left (top right when the menu sits top-left):
 * one module plus padding, the size of the close button. The bottom band
 * lines up with the tab row, so the segment hangs straight down from it with
 * its icon under the row's first item (Organize).
 */
export const MORPH_THEME_WIDTH = MORPH_ROW; // 56
/** Search row band height without a panel. */
export const MORPH_TOP_BASE = MORPH_PAD + MORPH_ITEM + MORPH_PAD; // 56

/** Collapsed dock with a back button: back lobe, waist, burger circle. */
export const DOCK_WIDTH = 188;
/** The back lobe: a 2-module pill plus padding. */
export const DOCK_BACK_WIDTH = 100;
/** Height of the dock's waist between the two lobes. */
export const DOCK_WAIST = 20;

export type MorphParams = {
  topW: number;
  topH: number;
  tabW: number;
  tabH: number;
  botW: number;
  botH: number;
  /** Left lobe: from the band's left edge to where the cuts open. */
  themeW: number;
  /** Right lobe: from where the cuts open to the right edge. */
  closeW: number;
  /** Depth of the cut up from the bottom edge. */
  gapH: number;
  /** Depth of the cut down from the bottom band's top edge. */
  waistH: number;
  /** Horizontal run of each cut's sides: 0 is straight down. */
  slant: number;
  /** Radius of the cuts' inner corners. */
  notchR: number;
  /**
   * Thinnest the neck between the two cuts may get. Left out, it is the
   * dock's waist; a growing back lobe sets it lower while its neck is thin.
   */
  neckMin?: number;
};

/**
 * The dock's metaball neck as two V cuts: lobes of radius 28 (centres 88
 * apart) joined by arcs of radius R tangent to both, leaving a DOCK_WAIST
 * waist. Each V's sides are the arcs' common tangents, so the rounded cut
 * draws exactly those arcs.
 */
const dockNeck = (() => {
  const r = MORPH_ROW / 2;
  const half = (DOCK_WIDTH - DOCK_BACK_WIDTH) / 2; // half the centre distance
  const lift = r - (MORPH_ROW - DOCK_WAIST) / 2; // centre to waist edge
  const R = (half * half + lift * lift - r * r) / (2 * (r - lift));
  const reach = r + R; // lobe centre to neck-arc centre
  const ny = lift + R; // vertical part of that, in the band
  // Where the neck arc touches the left lobe (y from the band's top edge).
  const tx = DOCK_BACK_WIDTH - r + (r * half) / reach;
  const ty = r - (r * ny) / reach;
  // The common tangent there meets the top edge at x0 and the middle at depth.
  const x0 = tx - (ty * ny) / half;
  const mid = DOCK_BACK_WIDTH - r + half;
  const depth = ty + ((mid - tx) * half) / ny;
  return { themeW: x0, closeW: DOCK_WIDTH - (2 * mid - x0), depth, slant: mid - x0, R };
})();

/** The burger circle alone. */
const circleParams = (): MorphParams => ({
  topW: MORPH_ROW,
  topH: 0,
  tabW: MORPH_ROW,
  tabH: 0,
  botW: MORPH_ROW,
  botH: MORPH_ROW,
  themeW: 0,
  closeW: MORPH_ROW,
  gapH: 0,
  waistH: 0,
  slant: 0,
  notchR: NAV_NOTCH,
});

/** The cut shape of the back dock (its size follows the lobes). */
export const dockCutParams = (): Pick<MorphParams, 'gapH' | 'waistH' | 'slant' | 'notchR'> => ({
  gapH: dockNeck.depth,
  waistH: dockNeck.depth,
  slant: dockNeck.slant,
  notchR: dockNeck.R,
});

/**
 * A back lobe growing out of the circle: its neck starts thinner than the
 * dock's (deeper cuts) and thickens to the dock's waist once the lobe has
 * mostly arrived, like a drop that is still being pulled out.
 */
const NECK_THIN = 12;
export const NECK_LAG = { delay: 0.22, duration: 0.78 } as const;
export const thinNeckParams = (): Pick<MorphParams, 'gapH' | 'waistH' | 'slant' | 'notchR' | 'neckMin'> => {
  // Each cut's visible depth grows by half of what the waist loses; the
  // apex depth grows by the same amount.
  const extra = (DOCK_WAIST - NECK_THIN) / 2;
  return {
    ...dockCutParams(),
    gapH: dockNeck.depth + extra,
    waistH: dockNeck.depth + extra,
    neckMin: NECK_THIN - 0.5,
  };
};

/** Collapsed: the burger circle, or the back dock when there's a back button. */
export const closedParams = (withBack = false): MorphParams =>
  withBack
    ? {
        ...circleParams(),
        topW: DOCK_WIDTH,
        tabW: DOCK_WIDTH,
        botW: DOCK_WIDTH,
        themeW: dockNeck.themeW,
        closeW: dockNeck.closeW,
        ...dockCutParams(),
      }
    : circleParams();

/** Open menu; panelHeight is the panel content height (0 for none). */
export const openParams = (panelHeight: number): MorphParams => ({
  topW: MORPH_WIDTH,
  topH: MORPH_TOP_BASE + (panelHeight > 0 ? panelHeight + MORPH_PAD : 0),
  tabW: MORPH_TAB_WIDTH,
  tabH: MORPH_ITEM,
  botW: MORPH_TAB_WIDTH,
  botH: MORPH_PAD + MORPH_ROW,
  themeW: MORPH_THEME_WIDTH,
  closeW: MORPH_ROW,
  gapH: MORPH_ROW,
  waistH: 0,
  slant: 0,
  notchR: NAV_NOTCH,
});

/** Total outline height for the given parameters. */
export const morphHeight = (p: MorphParams): number => p.topH + p.tabH + p.botH;

/** Bands and cuts smaller than this are not drawn. */
const SLIVER = 2;
/** Width steps between bands smaller than this are drawn as no step. */
const STEP = 6;
/** A tab-row indent narrower than this starts to slant into a groove. */
const GROOVE = 24;
/** The dock's waist is the thinnest the bottom band ever gets. */
const NECK = DOCK_WAIST - 0.5;

const snap = (value: number) => Math.round(value * 100) / 100;

type Cut = { x0: number; x1: number; run: number; depth: number };

/**
 * A cut into a horizontal edge between x0 and x1: `depth` deep with sides
 * `slant` wide. When the sides meet before the full depth, it is a V.
 *
 * A floor too short for its two `notchR` corners is drawn as a V too: the
 * sides run on to where they meet, and that one corner is rounded with
 * `notchR` (as in the back dock's neck). Otherwise both corners would be
 * clamped to almost nothing on a floor of a pixel or two, leaving straight
 * sides at the full depth. The switch is seamless: on a floor exactly two
 * corners long, both corners and the V's corner are the same arc.
 */
function cutShape(
  x0: number,
  x1: number,
  depth: number,
  slant: number,
  notchR: number,
): Cut | null {
  const width = x1 - x0;
  if (width < SLIVER || depth < SLIVER) return null;
  let run = Math.max(0, slant);
  let d = depth;
  if (2 * run > width) {
    d = (depth * width) / (2 * run);
    run = width / 2;
  } else if (run > 0) {
    // Each floor corner turns by the sides' angle and needs this much floor.
    const corner = notchR * Math.tan(Math.atan2(depth, run) / 2);
    if (width - 2 * run < 2 * corner) {
      d = (depth * width) / (2 * run);
      run = width / 2;
    }
  }
  // A narrow cut is never deeper than it is wide: no thin cracks.
  d = Math.min(d, width);
  return d < SLIVER ? null : { x0, x1, run, depth: d };
}

/** How deep a cut looks once its inner corner is rounded. */
function visibleDepth(cut: Cut | null, notchR: number): number {
  if (!cut) return 0;
  const floor = cut.x1 - cut.x0 - 2 * cut.run;
  if (cut.run <= 0 || floor > SLIVER) return cut.depth;
  // A V: the apex arc stays above the apex.
  const angle = Math.atan2(cut.depth, cut.run);
  const leg = Math.hypot(cut.run, cut.depth);
  const want = NAV_RADIUS * Math.tan(angle / 2) + notchR * Math.tan(angle);
  const r = notchR * Math.min(1, leg / want);
  return Math.max(0, cut.depth - r * (1 / Math.cos(angle) - 1));
}

/** The cut's points along an edge at `edgeY`, left to right; `dir` 1 cuts down. */
function cutPoints(cut: Cut | null, edgeY: number, dir: 1 | -1, notchR: number): CornerPoint[] {
  if (!cut) return [];
  const y = snap(edgeY + dir * cut.depth);
  return [
    [snap(cut.x0), edgeY, NAV_RADIUS],
    [snap(cut.x0 + cut.run), y, notchR],
    [snap(cut.x1 - cut.run), y, notchR],
    [snap(cut.x1), edgeY, NAV_RADIUS],
  ];
}

/**
 * The tab row's left edge, from the bottom band up to the top band. When the
 * row is indented from both by only a little (while the menu closes), its
 * sides slant into a shallow rounded groove instead of a thin, sharp one.
 */
function tabEdgePoints(
  botLeft: number,
  tabLeft: number,
  topLeft: number,
  tabTop: number,
  tabBottom: number,
): CornerPoint[] {
  const inset = Math.min(tabLeft - botLeft, tabLeft - topLeft);
  const tabH = tabBottom - tabTop;
  const run = inset > 0 ? (tabH / 2) * Math.max(0, 1 - inset / GROOVE) : 0;
  if (run <= 0) {
    return [
      [botLeft, tabBottom],
      [tabLeft, tabBottom],
      [tabLeft, tabTop],
      [topLeft, tabTop],
    ];
  }
  return [
    [botLeft, tabBottom, NAV_RADIUS],
    [tabLeft, snap(tabBottom - run), NAV_NOTCH],
    [tabLeft, snap(tabTop + run), NAV_NOTCH],
    [topLeft, tabTop, NAV_RADIUS],
  ];
}

/**
 * Outline path in a MORPH_WIDTH x morphHeight(p) box, moved by
 * (`offsetX`, `offsetY`) (e.g. down, to sit at the bottom of a taller box).
 */
export function morphPath(input: MorphParams, offsetY = 0, offsetX = 0): string {
  const p = Object.fromEntries(
    Object.entries(input).map(([key, value]) => [key, snap(value)]),
  ) as MorphParams;
  // Bands and steps of a pixel or two (the tail of an ease) would show as
  // tiny sharp-cornered slivers: drop them.
  const topH = p.topH < SLIVER ? 0 : p.topH;
  const tabH = p.tabH < SLIVER ? 0 : p.tabH;
  const themeW = p.themeW < SLIVER ? 0 : p.themeW;
  const W = MORPH_WIDTH;
  // The spring carries sizes a little past their targets: keep them inside
  // the frame (it clips) and above zero.
  const frameW = W + Math.min(0, offsetX); // a dock's frame is narrower
  for (const key of ['topW', 'tabW', 'botW'] as const) p[key] = Math.max(0, Math.min(frameW, p[key]));
  for (const key of ['botH', 'closeW', 'gapH', 'waistH', 'slant'] as const) p[key] = Math.max(0, p[key]);
  const h = snap(topH + tabH + p.botH);
  const tabTop = topH;
  const tabBottom = snap(topH + tabH);
  const botLeft = W - p.botW;
  const near = (a: number, b: number) => Math.abs(a - b) < STEP;
  // A step only a few pixels wide would show as a thin groove: no step.
  let tabW = near(p.tabW, p.botW) ? p.botW : p.tabW;
  let topW = near(p.topW, tabW) ? tabW : p.topW;
  if (topH === 0) topW = tabW;
  if (tabH === 0) tabW = topH === 0 ? p.botW : topW;

  // Where the cuts open, between the two lobes.
  const cutLeft = Math.min(botLeft + themeW, W - p.closeW);
  const cutRight = W - p.closeW;
  const gapCut = cutShape(cutLeft, cutRight, p.gapH, p.slant, p.notchR);
  const gap = cutPoints(gapCut, h, -1, p.notchR).reverse();
  // The waist cut sits on the part of the bottom band's top edge that no
  // band above covers, and never leaves less than the dock's waist below
  // the gap (while one fills in and the other deepens).
  const alone = topH === 0 && tabH === 0;
  const waistRight = alone ? cutRight : Math.min(cutRight, W - tabW);
  const room = p.botH - (p.neckMin ?? NECK) - visibleDepth(gapCut, p.notchR);
  let waistH = p.waistH;
  if (visibleDepth(cutShape(cutLeft, waistRight, waistH, p.slant, p.notchR), p.notchR) > room) {
    let lo = 0;
    let hi = waistH;
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) / 2;
      const fits =
        visibleDepth(cutShape(cutLeft, waistRight, mid, p.slant, p.notchR), p.notchR) <= room;
      if (fits) lo = mid;
      else hi = mid;
    }
    waistH = lo;
  }
  const waist = cutPoints(cutShape(cutLeft, waistRight, waistH, p.slant, p.notchR), tabBottom, 1, p.notchR);

  const points: CornerPoint[] = alone
    ? [[botLeft, 0], ...waist, [W, 0], [W, h], ...gap, [botLeft, h]]
    : [
        [W - topW, 0],
        [W, 0],
        [W, h],
        ...gap,
        [botLeft, h],
        ...(waist.length
          ? [
              [botLeft, tabBottom] as CornerPoint,
              ...waist,
              [W - tabW, tabBottom] as CornerPoint,
              [W - tabW, tabTop] as CornerPoint,
              [W - topW, tabTop] as CornerPoint,
            ]
          : tabEdgePoints(botLeft, W - tabW, W - topW, tabTop, tabBottom)),
      ];
  return roundedPolygonPath(
    offsetX || offsetY
      ? points.map(([x, y, r]) => [x + offsetX, y + offsetY, r] as CornerPoint)
      : points,
  );
}

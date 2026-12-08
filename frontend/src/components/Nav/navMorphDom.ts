// Shared constants and DOM helpers for the nav morph (NavMenu, NavDock).

import { gsap } from 'gsap';
import {
  closedParams,
  DOCK_WIDTH,
  MORPH_WIDTH,
  morphHeight,
  NAV_MORPH_DURATION,
  morphPath,
  openParams,
  type MorphParams,
} from '@/lib/nav/menuMorph';

// Grid (40px modules, 4px gutter, 8px padding) lives in lib/nav/menuMorph.ts.
export const THEME_TOAST_DEBOUNCE_MS = 350;
export const CIRCLE_PATH = 'M 28 0 A 28 28 0 1 1 28 56 A 28 28 0 1 1 28 0 Z';
/** Panel content fades (s): the old list out, then the new one in. */
export const CONTENT_FADE_OUT = 0.15;
export const CONTENT_FADE_IN = 0.25;
export const CONTENT_FADE_IN_DELAY = NAV_MORPH_DURATION * 0.3;
/** Menu items: fade in once the glass covers them, out fast (s). */
export const ITEM_FADE_IN = 0.2;
export const ITEM_FADE_OUT = 0.1;
/** The back arrow fades in once its lobe has settled. */
export const BACK_FADE_IN = 0.15;
/** Closing: the content fades out first; the glass starts moving this much later. */
export const CLOSE_LEAD = 0.08;
/** Closing: spread of the fade-outs, from the leftmost item to the rightmost. */
export const CLOSE_STAGGER = 0.08;
// With the iOS keyboard open (--keyboard-inset, see useKeyboardInset) the dock
// lifts to sit 8px above it instead of hiding behind it.
// Landscape/desktop (nav-top, see useNavPlacement): top-left instead, twice
// the gutter from the edges (max() so a landscape notch doesn't add to it).
export const DOCK_POSITION_CLASS =
  'nav-type fixed right-[calc(env(safe-area-inset-right)+12px)] bottom-[max(calc(env(safe-area-inset-bottom)+12px),calc(var(--keyboard-inset,0px)+8px))] nav-top:top-[calc(env(safe-area-inset-top)+var(--spacing-nav-inset))] nav-top:right-auto nav-top:bottom-auto nav-top:left-[max(env(safe-area-inset-left),var(--spacing-nav-inset))] z-(--z-nav) transition-[bottom] duration-200 ease-out motion-reduce:transition-none';
/** Pins a layer to the nav's bottom-right, or its top-left on nav-top. */
export const ANCHOR_CLASS =
  'right-0 bottom-0 nav-top:top-0 nav-top:right-auto nav-top:bottom-auto nav-top:left-0';
/** The back dock's outline: the morph's collapsed form with a back button. */
export const DOCK_BACK_PATH = morphPath(closedParams(true), 0, DOCK_WIDTH - MORPH_WIDTH);

export const BURGER_LINE =
  'absolute top-1/2 left-0 -mt-[0.5px] h-px w-full origin-center bg-current';

export const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export const snapPx = (value: number) => Math.round(value * 100) / 100;

// Last value written per node, so a frame only touches what changed.
export const written = new WeakMap<Element, Map<string, string>>();
export function changed(node: Element, key: string, value: string): boolean {
  let values = written.get(node);
  if (!values) {
    values = new Map();
    written.set(node, values);
  }
  if (values.get(key) === value) return false;
  values.set(key, value);
  return true;
}

export type StyleKey = 'height' | 'clipPath' | 'transform' | 'opacity' | 'pointerEvents';
export function setStyle(node: HTMLElement | null, key: StyleKey, value: string) {
  if (node && changed(node, key, value)) node.style[key] = value;
}

let publishedNavHeight = '';
/**
 * The outline's current height as `--nav-height` on <html>, every frame, so
 * the toasts (see Notifications) stack right next to the dock or open menu.
 */
export function publishNavHeight(height: number) {
  const value = `${Math.round(height)}px`;
  if (value === publishedNavHeight) return;
  publishedNavHeight = value;
  document.documentElement.style.setProperty('--nav-height', value);
}

export function setAttr(node: Element | null, name: string, value: string) {
  if (node && changed(node, `@${name}`, value)) node.setAttribute(name, value);
}

// --- Content reveal ------------------------------------------------------
// Item boxes in the open menu: x from the left of the 320px frame, y up from
// its bottom (the content column is bottom-aligned with the glass).
export type Box = { x0: number; x1: number; y0: number; y1: number };
/** Theme: under the tab row's first module (Organize), in the close button's row. */
export const THEME_BOX: Box = { x0: 52, x1: 92, y0: 8, y1: 48 };
export const TAGS_BOX: Box = { x0: 52, x1: 180, y0: 64, y1: 104 };
export const INFO_BOX: Box = { x0: 184, x1: 268, y0: 64, y1: 104 };
export const COG_BOX: Box = { x0: 272, x1: 312, y0: 64, y1: 104 };
/** The panel, tested just above the tab row (its own clip follows the glass up). */
export const PANEL_BOX: Box = { x0: 8, x1: 312, y0: 120, y1: 120 };
/** The search row without a panel; it moves up by the panel's visible height. */
export const SEARCH_BOX: Box = { x0: 8, x1: 312, y0: 112, y1: 152 };
/**
 * Top-left menu (nav-top): the same outline turned 180°, so these boxes are
 * the items' places on screen turned 180° too (x from the right edge of the
 * 320px frame, y down from the top).
 */
export const TOP_SEARCH_BOX: Box = { x0: 52, x1: 312, y0: 64, y1: 104 };
export const TOP_TAGS_BOX: Box = { x0: 140, x1: 312, y0: 112, y1: 152 };
export const TOP_INFO_BOX: Box = { x0: 52, x1: 136, y0: 112, y1: 152 };
export const TOP_COG_BOX: Box = { x0: 8, x1: 48, y0: 112, y1: 152 };
/** The panel, tested just below the tab row. */
export const TOP_PANEL_BOX: Box = { x0: 8, x1: 312, y0: 160, y1: 160 };
/** Tab row (8 + 40) and bottom row (16 + 40) in the content column. */
export const LOWER_ROWS_HEIGHT = 104;
/**
 * Open menu with the tab and bottom rows folded away: just the top band
 * (search and panel), its bottom padding taking the tab row's place.
 */
export const foldedParams = (panelHeight: number): MorphParams => ({
  ...openParams(panelHeight),
  tabW: MORPH_WIDTH,
  tabH: 0,
  botW: MORPH_WIDTH,
  botH: 0,
  themeW: 0,
  closeW: MORPH_WIDTH,
  gapH: 0,
});
/** Height of the content column without a panel: same as the open outline. */
export const COLUMN_BASE = morphHeight(openParams(0));
/** How far the glass must reach past an item before it shows. */
export const COVER_MARGIN = 4;
export const DOCK_REST = closedParams(true);

/** Is (x, y) inside the outline? y up from the bottom; corners count as square. */
export function insideOutline(p: MorphParams, x: number, y: number): boolean {
  if (x > MORPH_WIDTH || y < 0 || y >= morphHeight(p)) return false;
  if (y < p.botH) {
    const left = MORPH_WIDTH - p.botW;
    const right = MORPH_WIDTH - p.closeW;
    // The gap cut between the theme (or back) lobe and the close button.
    const cutLeft = Math.min(left + p.themeW, right);
    if (y < p.gapH && x > cutLeft && x < right) return false;
    return x >= left;
  }
  if (y < p.botH + p.tabH) return x >= MORPH_WIDTH - p.tabW;
  return x >= MORPH_WIDTH - p.topW;
}

/** The glass covers the box, its edges and middle, with a margin around it. */
export function covers(p: MorphParams, box: Box): boolean {
  const m = COVER_MARGIN;
  const xs = [box.x0 - m, (box.x0 + box.x1) / 2, box.x1 + m];
  const ys = [box.y0 - m, (box.y0 + box.y1) / 2, box.y1 + m];
  return xs.every((x) => ys.every((y) => insideOutline(p, x, y)));
}

/** Closing: the leftmost items fade first, as the glass uncovers them first. */
export const closeDelay = (box: Box) =>
  CLOSE_STAGGER * clamp01((box.x0 - TAGS_BOX.x0) / (COG_BOX.x0 - TAGS_BOX.x0));

/** The outline is (within 2px) the resting back dock. */
export function dockSettled(p: MorphParams): boolean {
  const near = (a: number, b: number) => Math.abs(a - b) < 2;
  return (
    near(p.botW, DOCK_REST.botW) &&
    near(p.botH, DOCK_REST.botH) &&
    near(p.themeW, DOCK_REST.themeW) &&
    near(p.waistH, DOCK_REST.waistH) &&
    p.topH < 2 &&
    p.tabH < 2
  );
}

// Whether each node was last told to show; a node seen for the first time
// is set at once, so freshly mounted items start at the current frame.
export const shown = new WeakMap<HTMLElement, boolean>();
export function reveal(
  node: HTMLElement | null,
  show: boolean,
  animate: boolean,
  delay = 0,
  fadeIn = ITEM_FADE_IN,
) {
  if (!node) return;
  const was = shown.get(node);
  if (was === show) return;
  shown.set(node, show);
  node.style.pointerEvents = show ? '' : 'none';
  gsap.killTweensOf(node, 'opacity');
  if (was === undefined || !animate) {
    gsap.set(node, { opacity: show ? 1 : 0 });
    return;
  }
  gsap.to(node, {
    opacity: show ? 1 : 0,
    duration: show ? fadeIn : ITEM_FADE_OUT,
    delay: show ? 0 : delay,
    ease: 'power1.out',
  });
}


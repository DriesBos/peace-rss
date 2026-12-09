// Outward content reveal for every container with a morphing background
// (filter bar, article footer, menu panels, NavReveal). An item shows only
// once the growing glass fully covers it and hides before the glass leaves
// it, so content follows the shape outward. Closing, the items farthest from
// the origin fade first. The menu's own buttons use the same rule with fixed
// boxes (covers() in navMorphDom.ts).

import { useLayoutEffect, type RefObject } from 'react';
import { gsap } from 'gsap';
import {
  CLOSE_STAGGER,
  COVER_MARGIN,
  ITEM_FADE_IN,
  ITEM_FADE_OUT,
  clamp01,
} from './navMorphDom';

/** Box in client pixels (getBoundingClientRect). */
export type CoverBox = { left: number; top: number; right: number; bottom: number };
/** Is this item's box fully under the glass right now? */
export type CoverTest = (box: CoverBox) => boolean;

/**
 * The items to reveal inside `group`: every `[data-reveal]` element when
 * there are any, else the group's children, stepping through wrappers that
 * hold a single element (a panel's lone flex column) and into
 * `[data-reveal-children]` rows.
 */
export function revealItems(group: Element | null): HTMLElement[] {
  if (!group) return [];
  const marked = group.querySelectorAll<HTMLElement>('[data-reveal]');
  if (marked.length > 0) return Array.from(marked);
  let node: Element = group;
  while (node.children.length === 1 && node.firstElementChild) {
    node = node.firstElementChild;
  }
  // A `[data-reveal-children]` row (a cloud's action buttons) counts as its
  // buttons, so a full-width row in a rounded corner never stays hidden.
  return Array.from(node.children)
    .flatMap((child) =>
      child.hasAttribute('data-reveal-children') ? Array.from(child.children) : [child],
    )
    .filter((child): child is HTMLElement => child instanceof HTMLElement);
}

/** Tests nine points (corners, edge middles, centre) with a margin. */
function coveredBy(box: CoverBox, inside: (x: number, y: number) => boolean): boolean {
  const m = COVER_MARGIN;
  const xs = [box.left - m, (box.left + box.right) / 2, box.right + m];
  const ys = [box.top - m, (box.top + box.bottom) / 2, box.bottom + m];
  return xs.every((x) => ys.every((y) => inside(x, y)));
}

/** Cover test against a drawn outline: the <path> filling the glass. */
export function pathCover(path: SVGPathElement | null): CoverTest {
  return (box) => {
    const svg = path?.ownerSVGElement;
    if (!path || !svg) return true;
    const origin = svg.getBoundingClientRect();
    const point = new DOMPoint();
    return coveredBy(box, (x, y) => {
      point.x = x - origin.left;
      point.y = y - origin.top;
      return path.isPointInFill(point);
    });
  };
}

/** Cover test against a rectangle (a slot that opens, a growing height). */
export function rectCover(area: CoverBox): CoverTest {
  return (box) =>
    coveredBy(
      box,
      (x, y) => x >= area.left && x <= area.right && y >= area.top && y <= area.bottom,
    );
}

// Whether each item was last told to show. An item seen for the first time
// is set at once, so freshly mounted items start at the current frame.
const shown = new WeakMap<HTMLElement, boolean>();

/** Fades one item in or out; shown items drop their inline opacity. */
export function fadeItem(node: HTMLElement, show: boolean, animate: boolean, delay = 0) {
  const was = shown.get(node);
  if (was === show) return;
  shown.set(node, show);
  node.style.pointerEvents = show ? '' : 'none';
  gsap.killTweensOf(node, 'opacity');
  if (was === undefined || !animate) {
    if (show) gsap.set(node, { clearProps: 'opacity' });
    else gsap.set(node, { opacity: 0 });
    return;
  }
  if (show) {
    gsap.to(node, {
      opacity: 1,
      duration: ITEM_FADE_IN,
      ease: 'power1.out',
      clearProps: 'opacity',
    });
  } else {
    gsap.to(node, { opacity: 0, duration: ITEM_FADE_OUT, delay, ease: 'power1.out' });
  }
}

export type RevealOptions = {
  /** Target state: open shows covered items, closed hides everything. */
  open: boolean;
  /** False with reduced motion: items switch at once. */
  animate: boolean;
  /** Is the item under the glass? */
  covered: CoverTest;
  /** Where the glass grows from (client px); closing fades the farthest first. */
  origin: { x: number; y: number };
  /** Open: never hide an item again once shown (panels that resize). */
  latch?: boolean;
  /** Item boxes when the caller has them cached; measured otherwise. */
  boxes?: CoverBox[];
};

/** One frame of the reveal: call it whenever the glass moves. */
export function revealCovered(items: HTMLElement[], options: RevealOptions) {
  const { open, animate, covered, origin, latch = false } = options;
  if (items.length === 0) return;
  const boxes: CoverBox[] = items.map(
    (item, index) => options.boxes?.[index] ?? item.getBoundingClientRect(),
  );
  if (open) {
    items.forEach((item, index) => {
      if (latch && shown.get(item)) return;
      fadeItem(item, covered(boxes[index] ?? item.getBoundingClientRect()), animate);
    });
    return;
  }
  // Closing: farthest corner from the origin decides the order.
  const reach = boxes.map((box) =>
    Math.hypot(
      Math.max(Math.abs(box.left - origin.x), Math.abs(box.right - origin.x)),
      Math.max(Math.abs(box.top - origin.y), Math.abs(box.bottom - origin.y)),
    ),
  );
  const near = Math.min(...reach);
  const far = Math.max(...reach);
  items.forEach((item, index) => {
    const t = far > near ? clamp01(((reach[index] ?? far) - near) / (far - near)) : 1;
    fadeItem(item, false, animate, CLOSE_STAGGER * (1 - t));
  });
}

/**
 * React-driven containers (re-rendered every frame by useTweenedNumber):
 * runs the reveal after each render, once the new outline is in the DOM.
 */
export function useCoverReveal(
  groupRef: RefObject<HTMLElement | null>,
  options: () => Omit<RevealOptions, 'boxes'> | null,
) {
  useLayoutEffect(() => {
    const resolved = options();
    if (!resolved) return;
    revealCovered(revealItems(groupRef.current), resolved);
  });
}

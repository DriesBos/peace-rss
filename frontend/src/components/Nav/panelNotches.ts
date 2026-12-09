// Notch dividers: instead of a hairline, a group break in a panel cuts a
// small rounded bite into both sides of the panel card, joined by a 1px
// line (NotchDivider in navUi.tsx). The bites are a CSS mask on the card,
// so the glass behind shows through them in every theme and menu style.
// The card's background is one layer, so the mask is positioned from each
// divider's place in the (scrolling) content; draw() moves the content with
// `--panel-shift`, and the mask follows it through the same variable.

/** Height of a bite at its tip (= the glass padding around the card). */
export const NOTCH_HEIGHT = 8;
/** How far a bite reaches in from the card's edge. */
export const NOTCH_DEPTH = 16;
/** Radius of the card's corners where it turns into a bite. */
export const NOTCH_FILLET = 8;

const BOX_H = NOTCH_HEIGHT + NOTCH_FILLET * 2;

/** The area a left bite removes, in a NOTCH_DEPTH × BOX_H box. */
function bitePath(): string {
  const r = NOTCH_FILLET;
  const h = NOTCH_HEIGHT;
  const tip = NOTCH_DEPTH - h / 2;
  return [
    'M0 0',
    `A${r} ${r} 0 0 0 ${r} ${r}`,
    `L${tip} ${r}`,
    `A${h / 2} ${h / 2} 0 0 1 ${tip} ${r + h}`,
    `L${r} ${r + h}`,
    `A${r} ${r} 0 0 0 0 ${r * 2 + h}`,
    'Z',
  ].join('');
}

function biteImage(side: 'left' | 'right'): string {
  const flip = side === 'right' ? ` transform="matrix(-1 0 0 1 ${NOTCH_DEPTH} 0)"` : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${NOTCH_DEPTH}" height="${BOX_H}" viewBox="0 0 ${NOTCH_DEPTH} ${BOX_H}"><path d="${bitePath()}"${flip}/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

const LEFT = biteImage('left');
const RIGHT = biteImage('right');
const FULL = 'linear-gradient(#000, #000)';

/**
 * Cut a bite for every `[data-notch]` in `content` into `card`, or clear the
 * mask when there are none. `shift` is the layer that holds the content (the
 * dividers' offsets are measured up to it), `scroller` the list that scrolls.
 */
export function updatePanelNotches(
  card: HTMLElement | null,
  shift: HTMLElement | null,
  scroller: HTMLElement | null,
) {
  if (!card) return;
  const dividers = scroller
    ? Array.from(scroller.querySelectorAll<HTMLElement>('[data-notch]'))
    : [];
  const style = card.style;
  if (!shift || dividers.length === 0) {
    style.removeProperty('mask-image');
    style.removeProperty('mask-position');
    style.removeProperty('mask-size');
    style.removeProperty('mask-repeat');
    style.removeProperty('mask-composite');
    return;
  }
  const images: string[] = [];
  const positions: string[] = [];
  const sizes: string[] = [];
  for (const divider of dividers) {
    // Offsets ignore transforms, so the morph's moves never skew this.
    let top = 0;
    let node: HTMLElement | null = divider;
    while (node && node !== shift) {
      top += node.offsetTop;
      node = node.offsetParent as HTMLElement | null;
    }
    // Every list it scrolls inside (the panel, or a panel's own inner
    // list like Organize's middle zone) moves it up.
    let scroll = 0;
    for (let el = divider.parentElement; el && el !== shift; el = el.parentElement) {
      scroll += el.scrollTop;
    }
    // Scrolled out of an inner list: no bite in the fixed rows around it.
    const inner = divider.parentElement?.closest<HTMLElement>('[data-panel-scroll]');
    if (inner) {
      const box = divider.getBoundingClientRect();
      const view = inner.getBoundingClientRect();
      if (box.top < view.top || box.bottom > view.bottom) continue;
    }
    const center = top - scroll + divider.offsetHeight / 2;
    const y = `calc(var(--panel-shift, 0px) + ${Math.round(center - BOX_H / 2)}px)`;
    images.push(LEFT, RIGHT);
    positions.push(`0 ${y}`, `100% ${y}`);
    sizes.push(`${NOTCH_DEPTH}px ${BOX_H}px`, `${NOTCH_DEPTH}px ${BOX_H}px`);
  }
  // Bites never overlap each other, so XOR-ing each onto the full card
  // below them takes them out of it.
  images.push(FULL);
  positions.push('0 0');
  sizes.push('100% 100%');
  style.setProperty('mask-image', images.join(', '));
  style.setProperty('mask-position', positions.join(', '));
  style.setProperty('mask-size', sizes.join(', '));
  style.setProperty('mask-repeat', 'no-repeat');
  style.setProperty('mask-composite', 'exclude');
}

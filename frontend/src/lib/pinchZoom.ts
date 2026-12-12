// True when the page is pinch-zoomed in (visual viewport scaled above 1).
// Used to pause swipe-to-navigate so panning a zoomed image doesn't change articles.
export function isPinchZoomed(): boolean {
  if (typeof window === 'undefined') return false;
  const scale = window.visualViewport?.scale;
  return typeof scale === 'number' && scale > 1.01;
}

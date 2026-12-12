/**
 * iPhone, iPod, and iPad (which reports itself as a touch Mac). iOS won't
 * autoplay a newly created YouTube iframe with sound, even right after a tap,
 * so there articles show YouTube's own player instead of our poster.
 */
export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

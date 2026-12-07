/** Widths the list asks for; all are in Next's default `imageSizes`. */
const THUMB_WIDTHS = [128, 256, 384] as const;

function optimizedUrl(url: string, width: number): string {
  return `/_next/image?url=${encodeURIComponent(url)}&w=${width}&q=75`;
}

/**
 * A feed thumbnail resized by the image optimizer (see next.config.ts), as
 * `src` + `srcSet`. Returns null for anything that isn't a plain http(s)
 * URL, so the caller keeps the original.
 */
export function optimizedThumbnail(
  url: string,
): { src: string; srcSet: string } | null {
  if (!/^https?:\/\//i.test(url)) return null;
  return {
    src: optimizedUrl(url, 256),
    srcSet: THUMB_WIDTHS.map((w) => `${optimizedUrl(url, w)} ${w}w`).join(', '),
  };
}

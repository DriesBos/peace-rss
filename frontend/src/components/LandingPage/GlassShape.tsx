/**
 * Landing glass in any outline: the backdrop blur clipped to the path, with a
 * soft white fill and hairline drawn by an SVG on top. Sits behind the
 * content: give the parent `relative` and the content `relative`.
 */
export function GlassShape({ d }: { d: string }) {
  if (!d) return null;
  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 backdrop-blur-[24px]"
        style={{ clipPath: `path('${d}')` }}
      />
      <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full overflow-visible">
        <path d={d} fill="rgb(255 255 255 / 0.62)" stroke="rgb(255 255 255 / 0.6)" strokeWidth={1} />
      </svg>
    </>
  );
}

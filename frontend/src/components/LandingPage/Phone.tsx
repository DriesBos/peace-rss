import type { ReactNode } from 'react';
import { landingCopy } from '@/content/landing';

/** The app is drawn at a 390px phone width, then zoomed down into the 280px screen. */
export const PHONE_ZOOM = 280 / 390;

/**
 * A phone frame (300×620, 10px bezel) with the app's own type and sizes
 * inside, zoomed to fit. Children lay out in a 390×836 app viewport.
 * Controls inside take tabIndex={-1}: the phone is hidden from assistive tech.
 */
export function Phone({ children }: { children?: ReactNode }) {
  // A demo of the app, decorative to assistive tech: the text column says what it shows.
  return (
    <div
      aria-hidden="true"
      className="h-[620px] w-[300px] shrink-0 rounded-[52px] bg-[#0d0d0d] p-[10px]"
    >
      <div className="relative size-full overflow-clip rounded-[42px] bg-[#fff] text-[hsl(0_0%_15%)]">
        <div className="relative h-[836px] w-[390px]" style={{ zoom: PHONE_ZOOM }}>
          {children}
        </div>
      </div>
    </div>
  );
}

/** The app's article/list meta line: date, then "From" and the source. */
export function MetaLine({ date, source }: { date: string; source: string }) {
  return (
    <p className="truncate pl-2 text-[14px]/[1.25] text-[rgb(38_38_38/0.5)]">
      <span className="text-[14px]" suppressHydrationWarning>
        {date}
      </span>
      <span className="text-[14px]">{'  '}{landingCopy.demo.from} </span>
      <i className="text-[14px] underline underline-offset-2">{source}</i>
    </p>
  );
}

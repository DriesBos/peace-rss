'use client';

import { MOCK_POSTS, mockDate, sourceName, type MockSourceId } from './mockFeed';
import { landingCopy } from '@/content/landing';
import { MetaLine } from './Phone';

/**
 * The reader's list, chronological and without stacks: title, meta line,
 * a short excerpt and a 4:3 thumbnail, as in the app. Posts of a source that's switched
 * off fade out, then their space closes; switched on, the space opens
 * and then they fade in.
 */
export function FeedScreen({
  enabled,
  numbered = false,
}: {
  enabled: Record<MockSourceId, boolean>;
  /** Dev review page only: a number outside the phone, left of each post. */
  numbered?: boolean;
}) {
  const empty = !Object.values(enabled).some(Boolean);
  return (
    <div className={`relative h-full px-2 pt-24 pb-16 ${numbered ? '' : 'overflow-clip'}`}>
      <p
        className={`pointer-events-none absolute inset-x-0 top-[45%] text-center text-[16px] text-[rgb(38_38_38/0.5)] motion-safe:transition-opacity motion-safe:duration-500 ${
          empty ? 'opacity-100 motion-safe:delay-300' : 'opacity-0'
        }`}
      >
        {landingCopy.demo.feedEmpty}
        <br />
        {landingCopy.demo.feedEmptyHint}
      </p>
      <ul className="flex flex-col">
        {MOCK_POSTS.map((post, index) => {
          const on = enabled[post.source];
          return (
            // Coming in, the gap opens first and then the card fades in;
            // going out, the card fades first and then the gap closes.
            <li
              key={post.title}
              className={`relative grid ${
                on
                  ? 'grid-rows-[1fr] motion-safe:[transition:grid-template-rows_450ms_cubic-bezier(0.22,1,0.36,1)]'
                  : 'grid-rows-[0fr] motion-safe:[transition:grid-template-rows_450ms_cubic-bezier(0.22,1,0.36,1)_300ms]'
              }`}
            >
              {numbered ? (
                <span className="absolute top-1 -left-24 w-12 text-right text-[20px] tabular-nums text-[#0d0d0d]">{index + 1}</span>
              ) : null}
              <div
                className={`overflow-hidden ${
                  on
                    ? 'translate-y-0 opacity-100 motion-safe:[transition:opacity_500ms_ease-out_400ms,translate_600ms_cubic-bezier(0.22,1,0.36,1)_400ms]'
                    : 'translate-y-1 opacity-0 motion-safe:[transition:opacity_300ms_ease-in,translate_300ms_ease-in]'
                }`}
              >
                <article className="flex items-start gap-1 pb-6">
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex flex-col gap-1">
                      <h3 className="line-clamp-2 font-sans text-[20px]/[1.45] font-normal">{post.title}</h3>
                      <MetaLine date={mockDate(post.hoursAgo)} source={sourceName(post.source)} />
                    </div>
                    <p className="line-clamp-3 text-[14px]/[1.25] text-[rgb(38_38_38/0.5)]">{post.excerpt}</p>
                  </div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={post.image}
                    alt=""
                    width={108}
                    height={81}
                    loading="lazy"
                    className="aspect-4/3 w-[108px] shrink-0 rounded-[4px] object-cover"
                  />
                </article>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

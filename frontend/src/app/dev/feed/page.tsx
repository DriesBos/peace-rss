import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { FeedScreen } from '@/components/LandingPage/FeedScreen';
import { MOCK_SOURCES, type MockSourceId } from '@/components/LandingPage/mockFeed';
import { WatchCandidates } from './WatchCandidates';

export const metadata: Metadata = {
  title: 'Landing feed posts',
  robots: { index: false, follow: false },
};

const ALL_ON = Object.fromEntries(MOCK_SOURCES.map((source) => [source.id, true])) as Record<MockSourceId, boolean>;

/** Dev only: the landing's feature 1 phone, uncropped, with every source on, to review all posts at once. */
export default function DevFeedPage() {
  if (process.env.NODE_ENV === 'production') notFound();

  return (
    <main className="flex min-h-dvh flex-col items-center gap-24 bg-[#c9cdd2] py-16">
      <div className="w-[410px] rounded-[52px] bg-[#0d0d0d] p-[10px]">
        <div className="rounded-[42px] bg-[#fff] text-[hsl(0_0%_15%)]">
          <FeedScreen enabled={ALL_ON} numbered />
        </div>
      </div>
      <WatchCandidates />
    </main>
  );
}

'use client';

import { useMemo, useState } from 'react';
import { EntryPanel } from '@/components/EntryPanel/EntryPanel';
import type { ArticlePhase } from '@/components/ArticleView/ArticleView';
import type { Entry, Feed } from '@/app/_lib/types';
import { MOCK_ARTICLE_HTML } from './mockArticle';

const MOCK_FEED: Feed = { id: -1, title: 'Komorebi test feed' };

const MOCK_ENTRY: Entry = {
  id: -1,
  title: 'A test article with every kind of markup',
  url: 'https://example.com/test-article',
  content: MOCK_ARTICLE_HTML,
  author: 'Test Author',
  feed_id: MOCK_FEED.id,
  feed_title: MOCK_FEED.title,
  published_at: '2026-12-12T09:00:00Z',
  reading_time: 7,
  language: 'en',
  status: 'read',
  starred: false,
  tag_ids: [],
};

const FEEDS = new Map<number, Feed>([[MOCK_FEED.id, MOCK_FEED]]);
const noop = () => {};

/** The real article view (EntryPanel) with the mock post; nothing is saved. */
export function DevArticle() {
  const [phase, setPhase] = useState<ArticlePhase>('closed');
  const [saved, setSaved] = useState(false);
  const [status, setStatus] = useState<'read' | 'unread'>('read');
  const entry = useMemo(
    () => ({ ...MOCK_ENTRY, starred: saved, status }),
    [saved, status],
  );

  return (
    <div className="relative flex min-h-screen w-full flex-col">
      <EntryPanel
        entry={entry}
        feedsById={FEEDS}
        tags={[]}
        assignableTags={[]}
        onToggleTag={noop}
        onFilterByTag={noop}
        onToggleSave={() => setSaved((value) => !value)}
        onOpenExternalLink={noop}
        onFetchOriginal={noop}
        fetchingOriginal={false}
        onSetStatus={setStatus}
        onUnsubscribe={async () => false}
        onNavigatePrev={noop}
        onNavigateNext={noop}
        hasPrev={false}
        hasNext={false}
        isTogglingSave={false}
        isUpdatingStatus={false}
        phase={phase}
        onPhaseChange={setPhase}
      />
    </div>
  );
}

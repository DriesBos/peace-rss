'use client';

import { useState } from 'react';
import { navCopy } from '@/content/nav';
import type { Entry } from '@/app/_lib/types';
import { Note } from './navUi';

export function SearchResults({
  searchMode,
  results,
  total,
  loading,
  onOpen,
}: {
  searchMode: boolean;
  results: Entry[];
  total: number;
  loading: boolean;
  onOpen: (entryId: number) => void;
}) {
  // Each new query is a fresh request with no data yet. Keep showing the last
  // settled results until the new ones arrive, so the list resizes from its
  // current height instead of collapsing to a one-line note in between.
  const settled = searchMode && !loading;
  const [shown, setShown] = useState<{ results: Entry[]; total: number } | null>(null);
  if (settled && (shown?.results !== results || shown.total !== total)) {
    setShown({ results, total });
  } else if (!searchMode && shown !== null) {
    setShown(null);
  }
  const current = settled ? { results, total } : shown;
  if (!current) return <Note>{navCopy.search.searching}</Note>;
  if (current.results.length === 0) return <Note>{navCopy.search.noResults}</Note>;
  return (
    <>
      <p className="px-2.5 pt-2 pb-1 text-small text-(--nav-fg-muted)">
        {current.total} {current.total === 1 ? 'result' : 'results'}
      </p>
      {current.results.slice(0, 30).map((entry) => (
        <button
          key={entry.id}
          type="button"
          onClick={() => onOpen(entry.id)}
          className="flex min-h-10 w-full shrink-0 cursor-pointer items-center gap-2 rounded-(--nav-radius-item) px-2.5 py-2 text-left text-body/[1.25] text-(--nav-fg)"
        >
          <span className="line-clamp-2 flex-1">{entry.title || '(untitled)'}</span>
        </button>
      ))}
    </>
  );
}


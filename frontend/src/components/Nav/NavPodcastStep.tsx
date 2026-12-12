'use client';

import { useEffect, useRef, useState } from 'react';
import { navCopy } from '@/content/nav';
import { fetchJson } from '@/app/_lib/fetchJson';
import { cn } from '@/lib/cn';
import { NavField, Note, PanelHeader, PrimaryButton } from './navUi';

type PodcastResult = { title: string; author: string; image: string | null; feedUrl: string };

const MAX_SHOWN = 5;
const DEBOUNCE_MS = 400;

function looksLikeLink(value: string): boolean {
  const v = value.trim();
  return /^https?:\/\//i.test(v) || /^[^\s/]+\.[a-z]{2,}(\/\S*)?$/i.test(v);
}

function isSpotify(value: string): boolean {
  return /(^|[/.])spotify\.(com|link)\b/i.test(value.trim());
}

/**
 * Add feed > Podcast: type a show's name to search Apple's directory, or
 * paste a link (Apple Podcasts, the show's site or its RSS feed). Picking a
 * result runs the normal add flow with that show's RSS feed.
 */
export function NavPodcastStep({
  value,
  onChange,
  busy,
  loading,
  onSubmit,
  onBack,
}: {
  value: string;
  onChange: (value: string) => void;
  busy: boolean;
  loading: boolean;
  onSubmit: (event: React.FormEvent) => Promise<void>;
  onBack: () => void;
}) {
  const copy = navCopy.addFeed.sources.podcast;
  const formRef = useRef<HTMLFormElement | null>(null);
  const [results, setResults] = useState<PodcastResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pickedRef = useRef<string | null>(null);

  const term = value.trim();
  const isLink = looksLikeLink(term);
  const spotify = isSpotify(term);
  const isName = !isLink && !spotify && term.length >= 2;

  // A name: search after a short pause; a newer keystroke cancels the call.
  useEffect(() => {
    if (!isName) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSearching(true);
      setError(null);
      fetchJson<{ results: PodcastResult[] }>(`/api/podcasts/search?q=${encodeURIComponent(term)}`, {
        signal: controller.signal,
      })
        .then((data) => setResults(data.results))
        .catch((err: unknown) => {
          if (controller.signal.aborted) return;
          setResults(null);
          setError(err instanceof Error ? err.message : copy.noResults);
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [isName, term, copy.noResults]);

  // A picked show: its feed URL is in the field now, so submit as usual.
  useEffect(() => {
    if (pickedRef.current && value === pickedRef.current) {
      pickedRef.current = null;
      formRef.current?.requestSubmit();
    }
  }, [value]);

  const pick = (feedUrl: string) => {
    pickedRef.current = feedUrl;
    onChange(feedUrl);
  };

  const shown = isName ? (results ?? []).slice(0, MAX_SHOWN) : [];

  return (
    <div className="flex flex-col gap-2 pb-1">
      <PanelHeader title={copy.title} onBack={onBack} />
      <form ref={formRef} onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-2">
        <NavField
          id="nav-add-feed-url"
          label={copy.fieldLabel}
          value={value}
          onChange={onChange}
          placeholder={copy.placeholder}
          disabled={busy}
          autoFocus
        />
        {spotify ? <Note tone="error">{copy.spotify}</Note> : null}
        {isName && error ? <Note tone="error">{error}</Note> : null}
        {isName && !error && searching && shown.length === 0 ? <Note>{copy.searching}</Note> : null}
        {isName && !error && !searching && results && results.length === 0 ? (
          <Note>{copy.noResults}</Note>
        ) : null}
        {shown.length > 0 ? (
          <ul aria-label={copy.resultsLabel} className="flex flex-col">
            {shown.map((show) => (
              <li key={show.feedUrl}>
                <button
                  type="button"
                  disabled={busy}
                  aria-label={copy.pick(show.title)}
                  onClick={() => pick(show.feedUrl)}
                  className={cn(
                    'flex w-full cursor-pointer items-center gap-2.5 rounded-(--nav-radius-item) py-1.5 pr-3 pl-2.5 text-left',
                    'disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled)',
                  )}
                >
                  {show.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={show.image} alt="" className="size-9 shrink-0 rounded-[6px] object-cover" />
                  ) : (
                    <span className="size-9 shrink-0 rounded-[6px] bg-(--nav-fg)/10" />
                  )}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-body/[1.25] text-(--nav-fg)">{show.title}</span>
                    <span className="truncate text-small text-(--nav-fg-muted)">{show.author}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {isLink && !spotify ? (
          <div className="flex items-center justify-end gap-2 pt-1">
            <PrimaryButton type="submit" disabled={busy || !term}>
              {loading ? navCopy.addFeed.searching : navCopy.addFeed.continue}
            </PrimaryButton>
          </div>
        ) : null}
      </form>
    </div>
  );
}

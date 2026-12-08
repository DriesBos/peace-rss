'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/cn';
import { IconCheck } from '@/components/icons/IconCheck';
import { NOTIFICATION_COPY } from '@/lib/notificationCopy';
import type { DiscoveredFeed, Tag } from '@/app/_lib/types';
import type { AddedFeed, WebFeedFlow, WebFeedOption } from '@/app/_reader/useFeedManagement';
import { describeFrequency, describeLastPost } from '@/lib/feedStats';
import {
  Chip,
  NavField,
  Note,
  PanelHeader,
  PrimaryButton,
  QuietButton,
} from './navUi';

export type NavAddFeedPanelProps = {
  onBack: () => void;
  /** Tags that can be put on a feed. */
  tags: Tag[];
  newTagTitle: string;
  setNewTagTitle: (value: string) => void;
  addTagLoading: boolean;
  addTagError: string | null;
  addTag: (e: React.FormEvent) => Promise<boolean>;
  newFeedUrl: string;
  setNewFeedUrl: (value: string) => void;
  newFeedTagIds: number[];
  setNewFeedTagIds: (value: number[]) => void;
  discoveredFeeds: DiscoveredFeed[];
  selectedDiscoveredFeedUrl: string;
  setSelectedDiscoveredFeedUrl: (value: string) => void;
  /** Leave the "Choose a feed" step: back to the URL, which is kept. */
  cancelFeedChoice: () => void;
  /** Leave the failure step: back to the choice or the URL. */
  dismissAddFeedError: () => void;
  /** Set once subscribed: the success step, where tags go on. */
  addedFeed: AddedFeed | null;
  addedFeedSaving: boolean;
  finishAddedFeed: () => Promise<boolean>;
  /** Unsubscribe the feed just added and go back to the address step. */
  undoAddedFeed: () => Promise<boolean>;
  /** Making a feed from a page that has none (web feeds). */
  webFeed: WebFeedFlow;
  addFeedLoading: boolean;
  addFeedError: string | null;
  addFeed: (e: React.FormEvent) => Promise<boolean>;
  isLoading: boolean;
};

/**
 * Pushed panel in the Organize tab, in steps:
 * 1. Address: only the URL or handle, then Continue.
 * 2. Choose a feed (several, or a near match) or Not added (why, and what
 *    works), each with Back to the step before.
 * 2c. No feed at all: Make a web feed (pick lists on the page, the site's
 *     data, or changes to the page).
 * 3. Feed added: optional tags, then Done.
 */
export function NavAddFeedPanel({
  onBack,
  tags,
  newTagTitle,
  setNewTagTitle,
  addTagLoading,
  addTagError,
  addTag,
  newFeedUrl,
  setNewFeedUrl,
  newFeedTagIds,
  setNewFeedTagIds,
  discoveredFeeds,
  selectedDiscoveredFeedUrl,
  setSelectedDiscoveredFeedUrl,
  cancelFeedChoice,
  dismissAddFeedError,
  addedFeed,
  addedFeedSaving,
  finishAddedFeed,
  undoAddedFeed,
  webFeed,
  addFeedLoading,
  addFeedError,
  addFeed,
  isLoading,
}: NavAddFeedPanelProps) {
  const [isNamingTag, setIsNamingTag] = useState(false);
  const isChoosing = discoveredFeeds.length > 0;
  const busy = addFeedLoading || isLoading;
  const isSingleSuggestion = discoveredFeeds.length === 1;
  const hasNoTags = tags.length === 0;
  const selectedFeed = discoveredFeeds.find((feed) => feed.url === selectedDiscoveredFeedUrl);

  // Steps replace each other in one panel: move focus to the new step so a
  // screen reader starts at its heading. Step 1 focuses its own field.
  const step = addedFeed
    ? 'added'
    : webFeed.detections.length > 0
      ? 'web-feed'
      : addFeedError && !busy
        ? 'failed'
        : isChoosing
          ? 'choose'
          : 'address';
  const stepRef = useRef<HTMLDivElement | null>(null);
  const previousStep = useRef(step);
  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    if (step === 'address') return;
    stepRef.current?.focus({ preventScroll: true });
  }, [step]);

  const submitFeed = async (event: React.FormEvent) => {
    await addFeed(event);
  };

  const submitTag = async (event: React.FormEvent) => {
    event.stopPropagation();
    const ok = await addTag(event);
    if (ok) {
      toast.success(NOTIFICATION_COPY.app.tagAdded);
      setIsNamingTag(false);
    }
  };

  const done = async () => {
    await finishAddedFeed();
    onBack();
  };

  // Step 3: subscribed. Tags are optional; Done saves any that are on.
  if (addedFeed) {
    const name = addedFeed.title || hostOf(addedFeed.url) || 'this feed';
    return (
      <div ref={stepRef} tabIndex={-1} className="flex flex-col gap-2 pb-1 outline-none">
        <PanelHeader title="Feed added" onBack={done} />
        <div className="flex flex-col gap-0.5 px-3.5 pb-1" aria-live="polite">
          <span className="text-body/[1.25] text-(--nav-fg)">
            Subscribed to {name}
          </span>
          <span className="text-small text-(--nav-fg-muted)">
            {feedActivity(addedFeed) ?? 'New posts will show up in your list.'}
          </span>
        </div>

        <span className="pt-1 pl-3.5 text-small text-(--nav-fg-muted)">
          Add tags (optional)
        </span>
        {hasNoTags ? (
          <span className="-mt-1 pl-3.5 text-small text-(--nav-fg-muted)">
            Group feeds under a tag, like News or Design, to filter your list later.
          </span>
        ) : null}
        <div className="flex flex-wrap gap-1.5 px-1 text-(--nav-fg)">
          {tags.map((tag) => {
            const isOn = newFeedTagIds.includes(tag.id);
            return (
              <Chip
                key={tag.id}
                label={tag.title}
                on={isOn}
                disabled={addedFeedSaving}
                onClick={() =>
                  setNewFeedTagIds(
                    isOn
                      ? newFeedTagIds.filter((id) => id !== tag.id)
                      : [...newFeedTagIds, tag.id],
                  )
                }
              />
            );
          })}
          {!isNamingTag ? (
            <Chip
              label="+ New tag"
              onClick={() => setIsNamingTag(true)}
              disabled={addedFeedSaving}
              // First tag: same guide pulse as "Add your first source".
              className={cn(
                hasNoTags &&
                  'animate-guide-pulse [--guide-pulse-base:transparent] motion-reduce:animate-none',
              )}
            />
          ) : null}
        </div>

        {isNamingTag ? (
          <form onSubmit={submitTag} className="flex flex-col gap-2 pt-2">
            <NavField
              id="nav-new-tag"
              label="New tag"
              value={newTagTitle}
              onChange={setNewTagTitle}
              placeholder="Tag name"
              disabled={addTagLoading}
              autoFocus
            />
            {addTagError ? <Note tone="error">{addTagError}</Note> : null}
            <div className="flex items-center justify-end gap-2">
              <QuietButton onClick={() => setIsNamingTag(false)}>Cancel</QuietButton>
              <PrimaryButton type="submit" disabled={addTagLoading || !newTagTitle.trim()}>
                {addTagLoading ? 'Adding…' : 'Add tag'}
              </PrimaryButton>
            </div>
          </form>
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-1">
          <QuietButton onClick={() => void undoAddedFeed()} disabled={addedFeedSaving}>
            Undo
          </QuietButton>
          <PrimaryButton type="button" onClick={done} disabled={addedFeedSaving}>
            {addedFeedSaving ? 'Saving…' : 'Done'}
          </PrimaryButton>
        </div>
      </div>
    );
  }

  // Step 2c: what can be followed on a page without a feed.
  if (webFeed.detections.length > 0) {
    return <WebFeedStep webFeed={webFeed} />;
  }

  // Step 2b without a feed anywhere: offer to make one from the page.
  if (addFeedError && !busy && webFeed.canMake) {
    return (
      <div ref={stepRef} tabIndex={-1} className="flex flex-col gap-2 pb-1 outline-none">
        <PanelHeader title="No feed here" onBack={dismissAddFeedError} />
        <div className="flex flex-col gap-1 px-3.5 pb-1" aria-live="polite">
          <span className="text-body/[1.25] text-(--nav-fg)">
            {hostOf(newFeedUrl) || 'This site'} has no feed Komorebi can read.
          </span>
          <span className="text-small text-(--nav-fg-muted)">
            Komorebi can make one from the page itself: a new post for each new item in a
            list, or each time the page changes.
          </span>
        </div>
        {webFeed.error ? <Note tone="error">{webFeed.error}</Note> : null}
        <div className="flex items-center justify-end gap-2 pt-1">
          <QuietButton onClick={dismissAddFeedError} disabled={webFeed.loading}>
            Try another address
          </QuietButton>
          <PrimaryButton
            type="button"
            onClick={() => void webFeed.start()}
            disabled={webFeed.loading}
          >
            {webFeed.loading ? 'Reading page…' : 'Make a web feed'}
          </PrimaryButton>
        </div>
      </div>
    );
  }

  // Step 2b: it didn't work. Say why and what does work.
  if (addFeedError && !busy) {
    return (
      <div ref={stepRef} tabIndex={-1} className="flex flex-col gap-2 pb-1 outline-none">
        <PanelHeader title="Not added" onBack={dismissAddFeedError} />
        <div className="flex flex-col gap-1 px-3.5 pb-1" role="alert">
          <span className="text-body/[1.25] text-(--nav-error)">{addFeedError}</span>
          {newFeedUrl ? (
            <span className="text-small break-all text-(--nav-fg-muted)">{newFeedUrl}</span>
          ) : null}
        </div>
        <AddressHints />
        <div className="flex items-center justify-end gap-2 pt-1">
          <PrimaryButton type="button" onClick={dismissAddFeedError}>
            {isChoosing ? 'Pick another feed' : 'Try another address'}
          </PrimaryButton>
        </div>
      </div>
    );
  }

  // Step 2a: the site has several feeds, or only one that doesn't match the
  // pasted address.
  if (isChoosing) {
    const host = hostOf(newFeedUrl);
    return (
      <div ref={stepRef} tabIndex={-1} className="flex flex-col gap-2 pb-1 outline-none">
        <PanelHeader title="Choose a feed" onBack={cancelFeedChoice} />
        <form onSubmit={submitFeed} className="flex flex-col gap-2">
          <div className="flex flex-col gap-0.5 px-3.5 pb-1" aria-live="polite">
            <span id="nav-add-feed-choices" className="text-body/[1.25] text-(--nav-fg)">
              {isSingleSuggestion
                ? 'Is this the right feed?'
                : `${host || 'This site'} has ${discoveredFeeds.length} feeds`}
            </span>
            <span className="text-small text-(--nav-fg-muted)">
              {isSingleSuggestion
                ? 'Nothing matched that exact address. This is the closest feed on the site.'
                : 'Pick the one you want to follow.'}
            </span>
          </div>
          <div
            className="flex flex-col gap-1"
            role="radiogroup"
            aria-labelledby="nav-add-feed-choices"
            onKeyDown={(event) => {
              // Arrow keys move the pick, as in any radio group.
              const delta =
                event.key === 'ArrowDown' || event.key === 'ArrowRight'
                  ? 1
                  : event.key === 'ArrowUp' || event.key === 'ArrowLeft'
                    ? -1
                    : 0;
              if (!delta || discoveredFeeds.length === 0) return;
              event.preventDefault();
              const index = discoveredFeeds.findIndex(
                (feed) => feed.url === selectedDiscoveredFeedUrl,
              );
              const next =
                discoveredFeeds[
                  (index + delta + discoveredFeeds.length) % discoveredFeeds.length
                ];
              if (!next) return;
              setSelectedDiscoveredFeedUrl(next.url);
              event.currentTarget
                .querySelector<HTMLButtonElement>(`[data-feed-url="${CSS.escape(next.url)}"]`)
                ?.focus();
            }}
          >
            {discoveredFeeds.map((feed) => (
              <FeedChoice
                key={feed.url}
                feed={feed}
                host={host}
                selected={selectedDiscoveredFeedUrl === feed.url}
                disabled={busy}
                onSelect={() => setSelectedDiscoveredFeedUrl(feed.url)}
              />
            ))}
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <PrimaryButton type="submit" disabled={busy || !selectedDiscoveredFeedUrl}>
              {addFeedLoading ? (
                'Loading…'
              ) : (
                <span className="max-w-56 truncate">
                  {selectedFeed?.title ? `Subscribe to ${selectedFeed.title}` : 'Subscribe'}
                </span>
              )}
            </PrimaryButton>
          </div>
        </form>
      </div>
    );
  }

  // Step 1: just the address.
  return (
    <div className="flex flex-col gap-2 pb-1">
      <PanelHeader title="Add feed" onBack={onBack} />
      <form onSubmit={submitFeed} className="flex flex-col gap-2">
        <NavField
          id="nav-add-feed-url"
          label="Website, feed or YouTube channel"
          value={newFeedUrl}
          onChange={setNewFeedUrl}
          placeholder="example.com"
          disabled={busy}
          inputMode="url"
          autoFocus
        />
        <AddressHints />
        <div className="flex items-center justify-end gap-2 pt-1">
          <PrimaryButton type="submit" disabled={busy || !newFeedUrl.trim()}>
            {addFeedLoading ? 'Searching…' : 'Continue'}
          </PrimaryButton>
        </div>
      </form>
    </div>
  );
}

/** "About 3 posts a week · Last post 2 days ago", or null when unknown. */
function feedActivity(feed: {
  last_post_at?: string | null;
  posts_per_week?: number | null;
}): string | null {
  const parts = [
    describeFrequency(feed.posts_per_week ?? null),
    describeLastPost(feed.last_post_at ?? null),
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

/** What can go in the field: shown on the address and failure steps. */
function AddressHints() {
  return (
    <ul className="flex flex-col gap-0.5 px-3.5 text-small text-(--nav-fg-muted)">
      <li>A site or blog: theguardian.com</li>
      <li>A feed link, often ending in /feed or .xml</li>
      <li>A YouTube channel or @handle</li>
      <li>A Medium profile or Substack newsletter</li>
    </ul>
  );
}

/** "sogenhanda.com" from what was typed, for the step's heading. */
function hostOf(input: string): string {
  try {
    return new URL(input.trim()).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/**
 * One feed to pick: its title, the format, and the full address on its own
 * line (wrapping, never cut off) so near-identical feeds can be told apart.
 * On the site that was typed, only the path is shown.
 */
function FeedChoice({
  feed,
  host,
  selected,
  disabled,
  onSelect,
}: {
  feed: DiscoveredFeed;
  host: string;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  const activity = feedActivity(feed);
  let address = feed.url;
  try {
    const url = new URL(feed.url);
    const sameSite = host && url.hostname.replace(/^www\./, '') === host;
    address = sameSite
      ? `${url.pathname}${url.search}` || '/'
      : `${url.hostname}${url.pathname}${url.search}`;
  } catch {
    // Not a URL: show it as it is.
  }
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      data-feed-url={feed.url}
      // One tab stop for the group: the picked feed.
      tabIndex={selected ? 0 : -1}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        'flex w-full cursor-pointer flex-col gap-0.5 rounded-(--nav-radius-item) border border-transparent px-3.5 py-2.5 text-left',
        'disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled)',
        selected && 'bg-(--nav-selected)',
      )}
    >
      <span className="flex w-full items-baseline gap-2">
        <span
          className={cn(
            'min-w-0 flex-1 truncate text-body/[1.25]',
            selected ? 'text-(--nav-fg)' : 'text-(--nav-fg-muted)',
          )}
        >
          {feed.title || 'Untitled feed'}
        </span>
        <span className="shrink-0 text-small text-(--nav-fg-muted)">
          {feed.type.toUpperCase()}
        </span>
      </span>
      <span className="text-small break-all text-(--nav-fg-muted)">{address}</span>
      {activity ? (
        <span className="text-small text-(--nav-fg-muted)">{activity}</span>
      ) : null}
    </button>
  );
}

/**
 * Step 2c: what Komorebi found on a page without a feed. Each option becomes
 * its own feed; several can be picked at once. Section pages of the site
 * (Works, Essays…) add their options below, so Works and Essays can be
 * followed in one go.
 */
function WebFeedStep({ webFeed }: { webFeed: WebFeedFlow }) {
  const [first] = webFeed.detections;
  if (!first) return null;
  const host = hostOf(first.pageUrl);
  const hasOptions = webFeed.detections.some((d) => d.options.length > 0);
  const scripted = webFeed.detections.every((d) => d.scripted);
  const count = webFeed.selected.length;
  const loaded = new Set(webFeed.detections.map((d) => d.pageUrl));
  const pages = first.pages.filter((page) => !loaded.has(page.url));

  return (
    <div className="flex flex-col gap-2 pb-1">
      <PanelHeader title="Make a web feed" onBack={webFeed.cancel} />
      <div className="flex flex-col gap-0.5 px-3.5 pb-1" aria-live="polite">
        <span id="nav-web-feed-options" className="text-body/[1.25] text-(--nav-fg)">
          {hasOptions
            ? `What to follow on ${host || 'this site'}`
            : scripted
              ? 'This site is built with JavaScript'
              : 'Nothing to follow on this page'}
        </span>
        <span className="text-small text-(--nav-fg-muted)">
          {hasOptions
            ? 'Each one becomes its own feed. Pick more than one to follow them all.'
            : scripted
              ? "Its pages stay empty until a browser runs the site's code, so Komorebi can't read them. Try another page of the site, or ask the site for an RSS feed."
              : "Komorebi didn't find a list of posts or enough text here. Try another page of the site."}
        </span>
      </div>

      {webFeed.detections.map((detection, pageIndex) => (
        <div
          key={detection.pageUrl}
          className="flex flex-col gap-1"
          role="group"
          aria-label={pageIndex === 0 ? undefined : pageName(detection)}
          aria-labelledby={pageIndex === 0 ? 'nav-web-feed-options' : undefined}
        >
          {pageIndex > 0 ? (
            <span className="pt-1 pl-3.5 text-small text-(--nav-fg-muted)">
              {pageName(detection)}
              {detection.options.length === 0
                ? detection.scripted
                  ? ': built with JavaScript, nothing Komorebi can read'
                  : ': nothing to follow here'
                : ''}
            </span>
          ) : null}
          {detection.options.map((option, optionIndex) => {
            const key = `${pageIndex}:${optionIndex}`;
            return (
              <WebFeedChoice
                key={key}
                option={option}
                checked={webFeed.selected.includes(key)}
                disabled={webFeed.loading}
                onToggle={() => webFeed.toggle(key)}
              />
            );
          })}
        </div>
      ))}

      {pages.length > 0 ? (
        <>
          <span className="pt-1 pl-3.5 text-small text-(--nav-fg-muted)">
            Also on {host || 'this site'}
          </span>
          <div className="flex flex-wrap gap-1.5 px-1 text-(--nav-fg)">
            {pages.map((page) => (
              <Chip
                key={page.url}
                label={`+ ${page.label}`}
                ariaLabel={`Show what to follow on ${page.label}`}
                disabled={webFeed.loading}
                onClick={() => void webFeed.start(page.url)}
              />
            ))}
          </div>
        </>
      ) : null}

      {webFeed.error ? <Note tone="error">{webFeed.error}</Note> : null}

      {hasOptions ? (
        <div className="flex items-center justify-end gap-2 pt-1">
          <PrimaryButton
            type="button"
            onClick={() => void webFeed.subscribe()}
            disabled={webFeed.loading || count === 0}
          >
            {webFeed.loading ? 'Loading…' : count > 1 ? `Follow ${count}` : 'Follow'}
          </PrimaryButton>
        </div>
      ) : webFeed.loading ? (
        <Note>Reading page…</Note>
      ) : null}
    </div>
  );
}

/** "Essays" for a section page: its title after the site name, else its path. */
function pageName(detection: { pageTitle: string; pageUrl: string }): string {
  const parts = detection.pageTitle.split(/\s[|·–—-]\s/).map((p) => p.trim()).filter(Boolean);
  if (parts.length > 1) return parts[parts.length - 1]!;
  try {
    return new URL(detection.pageUrl).pathname || detection.pageTitle;
  } catch {
    return detection.pageTitle;
  }
}

/** One thing to follow: its name, what it gives, and the first few items. */
function WebFeedChoice({
  option,
  checked,
  disabled,
  onToggle,
}: {
  option: WebFeedOption;
  checked: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  const detail =
    option.kind === 'watch'
      ? 'A new post each time the page’s text changes'
      : `${option.count} ${option.count === 1 ? 'item' : 'items'} now · a new post for each new one${
          option.kind === 'script' ? ' · from the site’s data' : ''
        }`;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      disabled={disabled}
      onClick={onToggle}
      className={cn(
        'flex w-full cursor-pointer flex-col gap-0.5 rounded-(--nav-radius-item) border border-transparent px-3.5 py-2.5 text-left',
        'disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled)',
        checked && 'bg-(--nav-selected)',
      )}
    >
      <span className="flex w-full items-baseline gap-2">
        <span
          className={cn(
            'min-w-0 flex-1 truncate text-body/[1.25]',
            checked ? 'text-(--nav-fg)' : 'text-(--nav-fg-muted)',
          )}
        >
          {option.label}
        </span>
        {checked ? (
          <span className="flex size-4 shrink-0 items-center self-center text-(--nav-fg)" aria-hidden>
            <IconCheck />
          </span>
        ) : null}
      </span>
      <span className="text-small text-(--nav-fg-muted)">{detail}</span>
      {option.preview.length > 0 ? (
        <span className="flex flex-col text-small text-(--nav-fg-muted)">
          {option.preview.map((item) => (
            <span key={item.link} className="truncate">
              – {item.title}
            </span>
          ))}
        </span>
      ) : null}
    </button>
  );
}

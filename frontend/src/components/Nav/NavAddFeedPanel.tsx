'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { IconCheck } from '@/components/icons/IconCheck';
import { navCopy } from '@/content/nav';
import type { DiscoveredFeed, Tag } from '@/app/_lib/types';
import type { AddedFeed, WebFeedFlow, WebFeedOption } from '@/app/_reader/useFeedManagement';
import { daysSincePost, postingRate } from '@/lib/feedStats';
import {
  Chip,
  NavField,
  Note,
  PanelHeader,
  PrimaryButton,
  QuietButton,
} from './navUi';
import { NewTagForm, TagAddButton, TagCloud, TagCloudSection, TagName } from './TagCloud';

export type NavAddFeedPanelProps = {
  onBack: () => void;
  /** Tags that can be put on a feed. */
  tags: Tag[];
  newTagTitle: string;
  setNewTagTitle: (value: string) => void;
  addTagLoading: boolean;
  addTagError: string | null;
  addTag: (e?: { preventDefault(): void }) => Promise<boolean>;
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

  const done = async () => {
    await finishAddedFeed();
    onBack();
  };

  // Step 3: subscribed. Tags are optional; Done saves any that are on.
  if (addedFeed) {
    const name = addedFeed.title || hostOf(addedFeed.url) || navCopy.addFeed.added.thisFeed;
    return (
      <div ref={stepRef} tabIndex={-1} className="flex flex-col gap-2 pb-1 outline-none">
        <PanelHeader title={navCopy.addFeed.added.title} onBack={done} />
        <div className="flex flex-col gap-0.5 px-3.5 pb-1" aria-live="polite">
          <span className="text-body/[1.25] text-(--nav-fg)">
            {navCopy.addFeed.added.subscribedTo(name)}
          </span>
          {(() => {
            const stats = feedActivity(addedFeed);
            return (stats.length ? stats : [navCopy.addFeed.added.newPostsShow]).map((line) => (
              <span key={line} className="text-small text-(--nav-fg-muted)">
                {line}
              </span>
            ));
          })()}
        </div>

        {/*
          Tags as their own tinted section, like the filter bar: pick any
          number, add a new one, or clear. While a new tag is being named,
          Undo/Done hide so the only actions on screen are the tag's.
        */}
        <TagCloudSection
          heading={navCopy.addFeed.added.addTags}
          onClear={
            newFeedTagIds.length > 0 && !isNamingTag ? () => setNewFeedTagIds([]) : undefined
          }
          clearDisabled={addedFeedSaving}
          hint={hasNoTags ? navCopy.addFeed.added.noTagsHint : undefined}
        >
          {isNamingTag ? (
            <NewTagForm
              id="nav-new-tag"
              flow={{
                title: newTagTitle,
                setTitle: setNewTagTitle,
                loading: addTagLoading,
                error: addTagError,
                add: addTag,
              }}
              onClose={() => setIsNamingTag(false)}
            />
          ) : (
            <TagCloud bare className="text-(--nav-fg)">
              {tags.map((tag) => {
                const isOn = newFeedTagIds.includes(tag.id);
                return (
                  <Chip
                    key={tag.id}
                    label={<TagName title={tag.title} />}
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
              <TagAddButton
                label={navCopy.tagCloud.newTag}
                onClick={() => setIsNamingTag(true)}
                disabled={addedFeedSaving}
                // First tag: same guide pulse as "Add your first source".
                className={cn(
                  hasNoTags &&
                    'animate-guide-pulse [--guide-pulse-base:transparent] motion-reduce:animate-none',
                )}
              />
            </TagCloud>
          )}
        </TagCloudSection>

        {!isNamingTag ? (
          <div className="flex items-center justify-end gap-2 pt-1">
            <QuietButton onClick={() => void undoAddedFeed()} disabled={addedFeedSaving}>
              {navCopy.addFeed.added.undo}
            </QuietButton>
            <PrimaryButton type="button" onClick={done} disabled={addedFeedSaving}>
              {addedFeedSaving ? navCopy.addFeed.added.saving : navCopy.addFeed.added.done}
            </PrimaryButton>
          </div>
        ) : null}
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
        <PanelHeader title={navCopy.addFeed.noFeed.title} onBack={dismissAddFeedError} />
        <div className="flex flex-col gap-1 px-3.5 pb-1" aria-live="polite">
          <span className="text-body/[1.25] text-(--nav-fg)">
            {navCopy.addFeed.noFeed.heading(hostOf(newFeedUrl) || navCopy.addFeed.ThisSite)}
          </span>
          <span className="text-small text-(--nav-fg-muted)">
            {navCopy.addFeed.noFeed.body}
          </span>
        </div>
        {webFeed.error ? <Note tone="error">{webFeed.error}</Note> : null}
        <div className="flex items-center justify-end gap-2 pt-1">
          <QuietButton onClick={dismissAddFeedError} disabled={webFeed.loading}>
            {navCopy.addFeed.noFeed.tryAnother}
          </QuietButton>
          <PrimaryButton
            type="button"
            onClick={() => void webFeed.start()}
            disabled={webFeed.loading}
          >
            {webFeed.loading ? navCopy.addFeed.noFeed.readingPage : navCopy.addFeed.noFeed.make}
          </PrimaryButton>
        </div>
      </div>
    );
  }

  // Step 2b: it didn't work. Say why and what does work.
  if (addFeedError && !busy) {
    return (
      <div ref={stepRef} tabIndex={-1} className="flex flex-col gap-2 pb-1 outline-none">
        <PanelHeader title={navCopy.addFeed.notAdded.title} onBack={dismissAddFeedError} />
        <div className="flex flex-col gap-1 px-3.5 pb-1" role="alert">
          <span className="text-body/[1.25] text-(--nav-error)">{addFeedError}</span>
          {newFeedUrl ? (
            <span className="text-small break-all text-(--nav-fg-muted)">{newFeedUrl}</span>
          ) : null}
        </div>
        <AddressHints />
        <div className="flex items-center justify-end gap-2 pt-1">
          <PrimaryButton type="button" onClick={dismissAddFeedError}>
            {isChoosing ? navCopy.addFeed.notAdded.pickAnother : navCopy.addFeed.notAdded.tryAnother}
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
        <PanelHeader title={navCopy.addFeed.choose.title} onBack={cancelFeedChoice} />
        <form onSubmit={submitFeed} className="flex flex-col gap-2">
          <div className="flex flex-col gap-0.5 px-3.5 pb-1" aria-live="polite">
            <span id="nav-add-feed-choices" className="text-body/[1.25] text-(--nav-fg)">
              {isSingleSuggestion
                ? navCopy.addFeed.choose.single
                : navCopy.addFeed.choose.many(host || navCopy.addFeed.ThisSite, discoveredFeeds.length)}
            </span>
            <span className="text-small text-(--nav-fg-muted)">
              {isSingleSuggestion
                ? navCopy.addFeed.choose.singleBody
                : navCopy.addFeed.choose.manyBody}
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
                navCopy.addFeed.choose.loading
              ) : (
                <span className="max-w-56 truncate">
                  {selectedFeed?.title ? navCopy.addFeed.choose.subscribeTo(selectedFeed.title) : navCopy.addFeed.choose.subscribe}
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
      <PanelHeader title={navCopy.addFeed.title} onBack={onBack} />
      <form onSubmit={submitFeed} className="flex flex-col gap-2">
        <NavField
          id="nav-add-feed-url"
          label={navCopy.addFeed.fieldLabel}
          value={newFeedUrl}
          onChange={setNewFeedUrl}
          placeholder={navCopy.addFeed.placeholder}
          disabled={busy}
          inputMode="url"
          autoFocus
        />
        <AddressHints />
        <div className="flex items-center justify-end gap-2 pt-1">
          <PrimaryButton type="submit" disabled={busy || !newFeedUrl.trim()}>
            {addFeedLoading ? navCopy.addFeed.searching : navCopy.addFeed.continue}
          </PrimaryButton>
        </div>
      </form>
    </div>
  );
}

/**
 * The feed's stats as separate data points: "~3 posts a week" and
 * "Last post 2 days ago". Empty when unknown.
 */
function feedActivity(feed: {
  last_post_at?: string | null;
  posts_per_week?: number | null;
}): string[] {
  const copy = navCopy.addFeed.added;
  const rate = postingRate(feed.posts_per_week ?? null);
  const lastPostAt = feed.last_post_at ?? null;
  const days = daysSincePost(lastPostAt);
  return [
    rate ? copy.postingRate(rate.count, rate.per) : null,
    days !== null && lastPostAt
      ? copy.lastPost(
          days,
          new Date(lastPostAt).toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          }),
        )
      : null,
  ].filter((part): part is string => part !== null);
}

/** What can go in the field: shown on the address and failure steps. */
function AddressHints() {
  return (
    <ul className="flex flex-col gap-0.5 px-3.5 text-small text-(--nav-fg-muted)">
      {navCopy.addFeed.hints.map((hint) => (
        <li key={hint}>{hint}</li>
      ))}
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
  const activity = feedActivity(feed).join(' · ');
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
          {feed.title || navCopy.addFeed.choose.untitled}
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
      <PanelHeader title={navCopy.addFeed.webFeed.title} onBack={webFeed.cancel} />
      <div className="flex flex-col gap-0.5 px-3.5 pb-1" aria-live="polite">
        <span id="nav-web-feed-options" className="text-body/[1.25] text-(--nav-fg)">
          {hasOptions
            ? navCopy.addFeed.webFeed.whatToFollow(host || navCopy.addFeed.thisSite)
            : scripted
              ? navCopy.addFeed.webFeed.scripted
              : navCopy.addFeed.webFeed.nothing}
        </span>
        <span className="text-small text-(--nav-fg-muted)">
          {hasOptions
            ? navCopy.addFeed.webFeed.whatToFollowBody
            : scripted
              ? navCopy.addFeed.webFeed.scriptedBody
              : navCopy.addFeed.webFeed.nothingBody}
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
                  ? navCopy.addFeed.webFeed.pageScripted
                  : navCopy.addFeed.webFeed.pageNothing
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
            {navCopy.addFeed.webFeed.alsoOn(host || navCopy.addFeed.thisSite)}
          </span>
          <div className="flex flex-wrap gap-1.5 px-1 text-(--nav-fg)">
            {pages.map((page) => (
              <Chip
                key={page.url}
                label={`+ ${page.label}`}
                ariaLabel={navCopy.addFeed.webFeed.showPage(page.label)}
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
            {webFeed.loading
              ? navCopy.addFeed.webFeed.loading
              : count > 1
                ? navCopy.addFeed.webFeed.followCount(count)
                : navCopy.addFeed.webFeed.follow}
          </PrimaryButton>
        </div>
      ) : webFeed.loading ? (
        <Note>{navCopy.addFeed.webFeed.readingPage}</Note>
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
      ? navCopy.addFeed.webFeed.watchDetail
      : `${navCopy.addFeed.webFeed.listDetail(option.count)}${
          option.kind === 'script' ? navCopy.addFeed.webFeed.fromSiteData : ''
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

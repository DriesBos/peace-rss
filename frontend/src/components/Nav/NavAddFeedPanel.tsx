'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { readSort, sortBy } from '@/lib/nav/organizeSort';
import { cn } from '@/lib/cn';
import { IconCheck } from '@/components/icons/IconCheck';
import { navCopy } from '@/content/nav';
import type { DiscoveredFeed, Tag } from '@/app/_lib/types';
import type { AddedFeed, WebFeedFlow, WebFeedOption } from '@/app/_reader/useFeedManagement';
import { daysSincePost, postingRate } from '@/lib/feedStats';
import {
  SecondaryButton,
  NavField,
  NavLinkRow,
  Note,
  PanelHeader,
  NotchDivider,
  PanelActions,
  PrimaryButton,
  ActionButton,
} from './navUi';
import { NewsletterAddressRow } from './NavNewslettersPanel';
import { NavPodcastStep } from './NavPodcastStep';
import { NewTagForm, TagCloud, TagCloudSection, TagName } from './TagCloud';

/** The web feed row's value in the choice group (never a feed URL). */
const WEB_FEED_CHOICE = 'web-feed';

/** Feeds shown before "More". */
const FIRST_FEEDS = 5;

export type NavAddFeedPanelProps = {
  onBack: () => void;
  /** Tags that can be put on a feed. */
  tags: Tag[];
  newTagTitle: string;
  setNewTagTitle: (value: string) => void;
  addTagLoading: boolean;
  addTagError: string | null;
  addTag: (e?: { preventDefault(): void }) => Promise<number | null>;
  newFeedUrl: string;
  setNewFeedUrl: (value: string) => void;
  newFeedTagIds: number[];
  setNewFeedTagIds: (value: number[]) => void;
  discoveredFeeds: DiscoveredFeed[];
  /** The address was looked up: the feed list shows, even when empty. */
  feedsSearched: boolean;
  /** Nothing found and the site blocks feed readers: no web feed offered. */
  siteBlocked: boolean;
  selectedDiscoveredFeedUrl: string;
  setSelectedDiscoveredFeedUrl: (value: string) => void;
  /** Leave the feed list: back to the URL, which is kept. */
  cancelFeedChoice: () => void;
  /** Leave the failure step: back to the choice or the URL. */
  dismissAddFeedError: () => void;
  /** Set once subscribed: the success step, where tags go on. */
  addedFeed: AddedFeed | null;
  addedFeedSaving: boolean;
  finishAddedFeed: () => Promise<boolean>;
  /** Unsubscribe the feed just added and go back to the list. */
  undoAddedFeed: () => Promise<boolean>;
  /** Success step "Show posts": close the menu and list only this feed. */
  onShowFeed?: (feedId: number) => void;
  /** Making a feed from a page whose feeds aren't what the user wants. */
  webFeed: WebFeedFlow;
  addFeedLoading: boolean;
  addFeedError: string | null;
  addFeed: (e: React.FormEvent) => Promise<boolean>;
  isLoading: boolean;
};

/**
 * Pushed panel in the Organize tab, in steps:
 * 1. Address: only the URL or handle, then Continue.
 * 2. Choose a feed: every real RSS feed of the page and the site, each with
 *    its posts in the last year and latest post, always shown before
 *    subscribing (one feed at a time). Zone 1 is what was typed (its feed or
 *    none, plus a web feed row), zone 2 the site's other feeds; nothing is
 *    picked unless a feed matches exactly.
 * 2b. Not added: why, and what works.
 * 2c. Web feed (only when asked for): pick one list on the page, the site's
 *     data, or changes to the page.
 * 3. Feed added: optional tags, then Undo, Show posts or Done.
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
  feedsSearched,
  siteBlocked,
  selectedDiscoveredFeedUrl,
  setSelectedDiscoveredFeedUrl,
  cancelFeedChoice,
  dismissAddFeedError,
  addedFeed,
  addedFeedSaving,
  finishAddedFeed,
  undoAddedFeed,
  onShowFeed,
  webFeed,
  addFeedLoading,
  addFeedError,
  addFeed,
  isLoading,
}: NavAddFeedPanelProps) {
  const [isNamingTag, setIsNamingTag] = useState(false);
  // A tag created here is meant for this feed: it comes in selected and
  // flashes once so it's clear it's on.
  const [createdTagId, setCreatedTagId] = useState<number | null>(null);
  // Same order as Organize (A–Z or Newest). The menu only renders on the
  // client, so reading storage here can't cause a hydration mismatch.
  const [sort] = useState(readSort);
  const sortedTags = useMemo(() => sortBy(tags, sort), [tags, sort]);
  const [showAllFeeds, setShowAllFeeds] = useState(false);
  /** The "Web feed for this page" row is picked (instead of a feed). */
  const [webFeedPicked, setWebFeedPicked] = useState(false);
  /** The source row picked under the field; null shows the field and the list. */
  const [source, setSource] = useState<SourceKind | null>(null);
  const isChoosing = feedsSearched;
  const busy = addFeedLoading || isLoading;
  const hasNoTags = tags.length === 0;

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

  // A source tab's field is the only thing to do there, so it opens ready to
  // type. Render the tab and focus inside the tap itself: iOS only raises
  // the keyboard for focus that happens during the user's gesture.
  const openSource = (kind: SourceKind) => {
    flushSync(() => setSource(kind));
    document
      .querySelector<HTMLInputElement>(`#${SOURCE_FIELD_ID}`)
      ?.focus({ preventScroll: true });
  };

  const submitFeed = async (event: React.FormEvent) => {
    await addFeed(event);
  };

  const done = async () => {
    await finishAddedFeed();
    onBack();
  };

  const showPosts = async () => {
    const feedId = addedFeed?.id;
    await finishAddedFeed();
    if (onShowFeed && feedId != null && Number.isInteger(feedId)) onShowFeed(feedId);
    else onBack();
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
          number or add a new one. While a new tag is being named,
          Undo/Done hide so the only actions on screen are the tag's.
        */}
        <TagCloudSection
          heading={navCopy.addFeed.added.addTags}
          onNewTag={isNamingTag ? undefined : () => setIsNamingTag(true)}
          newTagDisabled={addedFeedSaving}
          // First tag: same guide pulse as "Add your first feed".
          newTagClassName={cn(
            hasNoTags &&
              'animate-guide-pulse [--guide-pulse-base:transparent] motion-reduce:animate-none',
          )}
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
              onCreated={(tagId) => {
                if (!newFeedTagIds.includes(tagId)) setNewFeedTagIds([...newFeedTagIds, tagId]);
                setCreatedTagId(tagId);
              }}
            />
          ) : tags.length > 0 ? (
            <TagCloud bare className="text-(--nav-fg)">
              {sortedTags.map((tag) => {
                const isOn = newFeedTagIds.includes(tag.id);
                return (
                  <SecondaryButton
                    key={tag.id}
                    label={<TagName title={tag.title} />}
                    on={isOn}
                    disabled={addedFeedSaving}
                    className={cn(
                      tag.id === createdTagId &&
                        isOn &&
                        'animate-tag-pulse motion-reduce:animate-none',
                    )}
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
            </TagCloud>
          ) : null}
        </TagCloudSection>

        {!isNamingTag ? <NotchDivider /> : null}
        {!isNamingTag ? (
          <PanelActions
            secondary={
              <>
                <ActionButton onClick={() => void undoAddedFeed()} disabled={addedFeedSaving}>
                  {navCopy.addFeed.added.undo}
                </ActionButton>
                {onShowFeed ? (
                  <ActionButton onClick={() => void showPosts()} disabled={addedFeedSaving}>
                    {navCopy.addFeed.added.showPosts}
                  </ActionButton>
                ) : null}
              </>
            }
            primary={
              <PrimaryButton type="button" onClick={done} disabled={addedFeedSaving}>
                {addedFeedSaving ? navCopy.addFeed.added.saving : navCopy.addFeed.added.done}
              </PrimaryButton>
            }
          />
        ) : null}
      </div>
    );
  }

  // Step 2c: what can be followed on a page without a feed.
  if (webFeed.detections.length > 0) {
    return <WebFeedStep webFeed={webFeed} />;
  }

  // Step 2b: it didn't work. Say why and what does work.
  if (addFeedError && !busy) {
    return (
      <div ref={stepRef} tabIndex={-1} className="flex flex-col gap-2 pb-1 outline-none">
        <PanelHeader
          title={navCopy.addFeed.notAdded.title}
          onBack={dismissAddFeedError}
          help={{
            label: navCopy.addFeed.helpLabel,
            text: [navCopy.addFeed.helpText, ...navCopy.addFeed.hints].join('\n'),
          }}
        />
        <div className="flex flex-col gap-1 px-3.5 pb-1" role="alert">
          <span className="text-body/[1.25] text-(--nav-error)">{addFeedError}</span>
          {newFeedUrl ? (
            <span className="text-small break-all text-(--nav-fg-muted)">{newFeedUrl}</span>
          ) : null}
        </div>
        <div className="flex items-center justify-end gap-2 pt-1">
          <PrimaryButton type="button" onClick={dismissAddFeedError}>
            {isChoosing ? navCopy.addFeed.notAdded.pickAnother : navCopy.addFeed.notAdded.tryAnother}
          </PrimaryButton>
        </div>
      </div>
    );
  }

  // Step 2: the real feeds of the page and the site, with their activity.
  // A typed section (lwlies.com/reviews) gets its own block first: its feed,
  // or "none, make a web feed"; the site's other feeds follow.
  if (isChoosing) {
    const host = hostOf(newFeedUrl);
    const site = host || navCopy.addFeed.thisSite;
    // The server only marks matches_path for a page path; a resolved link
    // (YouTube, Medium, Apple Podcasts) gets no path section.
    const section = discoveredFeeds.some((feed) => feed.matches_path !== undefined)
      ? sectionOf(newFeedUrl)
      : '';
    const pathFeeds = section ? discoveredFeeds.filter((feed) => feed.matches_path) : [];
    const otherFeeds = section
      ? discoveredFeeds.filter((feed) => !feed.matches_path)
      : discoveredFeeds;
    const hasFeeds = discoveredFeeds.length > 0;
    // A bot wall: no feeds found and a web feed can't read the page either.
    if (siteBlocked && !hasFeeds) {
      return (
        <div ref={stepRef} tabIndex={-1} className="flex flex-col gap-2 pb-1 outline-none">
          <PanelHeader title={navCopy.addFeed.choose.title} onBack={cancelFeedChoice} />
          <div className="flex flex-col gap-0.5 px-3.5 pb-1" role="status">
            <span className="text-body/[1.25] text-(--nav-fg)">
              {navCopy.addFeed.choose.blocked(site)}
            </span>
            <span className="text-small text-(--nav-fg-muted)">
              {navCopy.addFeed.choose.blockedBody}
            </span>
          </div>
        </div>
      );
    }
    const shownOther = showAllFeeds ? otherFeeds : otherFeeds.slice(0, FIRST_FEEDS);
    // The web feed row is one more choice, so one button does everything.
    const webPicked = webFeedPicked && !selectedDiscoveredFeedUrl;
    const pickable = [
      ...pathFeeds.filter((feed) => !feed.following).map((feed) => feed.url),
      ...(section ? [WEB_FEED_CHOICE] : []),
      ...shownOther.filter((feed) => !feed.following).map((feed) => feed.url),
      ...(section ? [] : [WEB_FEED_CHOICE]),
    ];
    const currentPick = webPicked ? WEB_FEED_CHOICE : selectedDiscoveredFeedUrl;
    const pick = (value: string) => {
      if (value === WEB_FEED_CHOICE) {
        setWebFeedPicked(true);
        setSelectedDiscoveredFeedUrl('');
      } else {
        setWebFeedPicked(false);
        setSelectedDiscoveredFeedUrl(value);
      }
    };
    const choiceProps = {
      host,
      selectedUrl: selectedDiscoveredFeedUrl,
      disabled: busy,
      onSelect: pick,
    };
    const webChoice = (
      <WebFeedRow
        selected={webPicked}
        disabled={busy || webFeed.loading}
        onSelect={() => pick(WEB_FEED_CHOICE)}
      />
    );
    const showMore = !showAllFeeds && otherFeeds.length > FIRST_FEEDS ? (
      <div className="flex px-1">
        <ActionButton onClick={() => setShowAllFeeds(true)}>
          {navCopy.addFeed.choose.more(otherFeeds.length - FIRST_FEEDS)}
        </ActionButton>
      </div>
    ) : null;
    const submit = (event: React.FormEvent) => {
      if (webPicked) {
        event.preventDefault();
        void webFeed.start();
        return;
      }
      void submitFeed(event);
    };
    return (
      <div ref={stepRef} tabIndex={-1} className="flex flex-col gap-2 pb-1 outline-none">
        <PanelHeader
          title={navCopy.addFeed.choose.title}
          onBack={() => {
            setWebFeedPicked(false);
            cancelFeedChoice();
          }}
        />
        <form onSubmit={submit} className="flex flex-col gap-2">
          <div
            className="flex flex-col gap-2"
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
              if (!delta || pickable.length === 0) return;
              event.preventDefault();
              const index = pickable.indexOf(currentPick);
              const next = pickable[(index + delta + pickable.length) % pickable.length];
              if (!next) return;
              pick(next);
              event.currentTarget
                .querySelector<HTMLButtonElement>(`[data-feed-url="${CSS.escape(next)}"]`)
                ?.focus();
            }}
          >
            {/* Zone 1: what was typed. Its feed, or none, and a web feed of it. */}
            <div className="flex flex-col gap-1">
              <div className="flex flex-col gap-0.5 px-3.5 pb-1" aria-live="polite">
                <span id="nav-add-feed-choices" className="text-body/[1.25] text-(--nav-fg)">
                  {section
                    ? pathFeeds.length > 0
                      ? navCopy.addFeed.choose.sectionFound(section)
                      : navCopy.addFeed.choose.sectionNone
                    : hasFeeds
                      ? navCopy.addFeed.choose.heading(site, discoveredFeeds.length)
                      : navCopy.addFeed.choose.none}
                </span>
                {/* No feed: the heading alone; the web feed row says the rest. */}
                {(section ? pathFeeds.length > 0 : hasFeeds) ? (
                  <span className="text-small text-(--nav-fg-muted)">
                    {navCopy.addFeed.choose.body}
                  </span>
                ) : null}
              </div>
              {section
                ? pathFeeds.map((feed) => <FeedChoice key={feed.url} feed={feed} {...choiceProps} />)
                : shownOther.map((feed) => (
                    <FeedChoice key={feed.url} feed={feed} {...choiceProps} />
                  ))}
              {section ? null : showMore}
              {section ? webChoice : null}
            </div>

            {/* Zone 2: the site's other feeds, as alternatives. */}
            {section && otherFeeds.length > 0 ? (
              <>
                <NotchDivider />
                <div className="flex flex-col gap-1">
                  <span className="pb-1 pl-3.5 text-small text-(--nav-fg-muted)">
                    {navCopy.addFeed.choose.otherFeeds(site)}
                  </span>
                  {shownOther.map((feed) => (
                    <FeedChoice key={feed.url} feed={feed} {...choiceProps} />
                  ))}
                  {showMore}
                </div>
              </>
            ) : null}
            {section ? null : webChoice}
          </div>

          {webFeed.error ? <Note tone="error">{webFeed.error}</Note> : null}

          <NotchDivider />
          <div className="flex items-center justify-end gap-2 p-1">
            <PrimaryButton
              type="submit"
              disabled={busy || webFeed.loading || (!selectedDiscoveredFeedUrl && !webPicked)}
            >
              {addFeedLoading
                ? navCopy.addFeed.choose.loading
                : webFeed.loading
                  ? navCopy.addFeed.choose.readingPage
                  : webPicked
                    ? navCopy.addFeed.choose.continue
                    : navCopy.addFeed.choose.subscribe}
            </PrimaryButton>
          </div>
        </form>
      </div>
    );
  }

  // Newsletter: nothing to paste, the user copies their address out.
  if (source === 'newsletter') {
    return (
      <div className="flex flex-col gap-2 pb-1">
        <PanelHeader
          title={navCopy.addFeed.sources.newsletter.title}
          onBack={() => setSource(null)}
          help={{ label: navCopy.newsletters.stepHelpLabel, text: navCopy.newsletters.stepHelp }}
        />
        <NewsletterAddressRow />
        <Note>{navCopy.newsletters.howItWorks}</Note>
      </div>
    );
  }

  // Podcast: search Apple's directory by name, or paste a link.
  if (source === 'podcast') {
    return (
      <NavPodcastStep
        value={newFeedUrl}
        onChange={setNewFeedUrl}
        busy={busy}
        loading={addFeedLoading}
        onSubmit={submitFeed}
        onBack={() => setSource(null)}
      />
    );
  }

  // A source picked from the list: the same search, with its own label and hint.
  if (source) {
    const copy = navCopy.addFeed.sources[source];
    return (
      <div className="flex flex-col gap-2 pb-1">
        <PanelHeader title={copy.title} onBack={() => setSource(null)} />
        <form onSubmit={submitFeed} className="flex flex-col gap-2">
          <NavField
            id={SOURCE_FIELD_ID}
            label={copy.fieldLabel}
            value={newFeedUrl}
            onChange={setNewFeedUrl}
            placeholder={copy.placeholder}
            disabled={busy}
            inputMode="url"
            autoFocus
          />
          <Note>{copy.hint}</Note>
          <div className="flex items-center justify-end gap-2 pt-1">
            <PrimaryButton type="submit" disabled={busy || !newFeedUrl.trim()}>
              {addFeedLoading ? navCopy.addFeed.searching : navCopy.addFeed.continue}
            </PrimaryButton>
          </div>
        </form>
      </div>
    );
  }

  // Step 1: one field for any link, then the source types to pick from.
  return (
    <div className="flex flex-col gap-2 pb-1">
      <PanelHeader title={navCopy.addFeed.title} onBack={onBack} />
      <form onSubmit={submitFeed} className="flex flex-col gap-2">
        <NavField
          id={SOURCE_FIELD_ID}
          label={navCopy.addFeed.linkLabel}
          value={newFeedUrl}
          onChange={setNewFeedUrl}
          placeholder={navCopy.addFeed.linkPlaceholder}
          disabled={busy}
          inputMode="url"
          autoFocus
        />
        <div className="flex items-center justify-end gap-2 pt-1">
          <PrimaryButton type="submit" disabled={busy || !newFeedUrl.trim()}>
            {addFeedLoading ? navCopy.addFeed.searching : navCopy.addFeed.continue}
          </PrimaryButton>
        </div>
      </form>
      <NotchDivider />
      <div className="flex flex-col">
        <p className="px-2.5 pb-1 text-small text-(--nav-fg-muted)">{navCopy.addFeed.orChoose}</p>
        {SOURCE_KINDS.map((kind) => (
          <NavLinkRow
            key={kind}
            label={navCopy.addFeed.sources[kind].title}
            onClick={() => openSource(kind)}
            disabled={busy}
          />
        ))}
      </div>
    </div>
  );
}

type SourceKind = keyof typeof navCopy.addFeed.sources;
/** The address field's id in step 1, the source tabs and the podcast step. */
const SOURCE_FIELD_ID = 'nav-add-feed-url';
const SOURCE_KINDS = Object.keys(navCopy.addFeed.sources) as SourceKind[];

/**
 * The feed's stats as separate data points: "~3 posts a week" and
 * "Last post 2 days ago" (the success step). Empty when unknown.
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
    days !== null && lastPostAt ? copy.lastPost(days, shortDate(lastPostAt)) : null,
  ].filter((part): part is string => part !== null);
}

/** "14 Dec ’26": short enough to keep the activity line on one line. */
function shortDate(iso: string): string {
  const date = new Date(iso);
  const dayMonth = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return `${dayMonth} ’${String(date.getFullYear()).slice(-2)}`;
}

/**
 * Before subscribing: "12 posts last year · Last: 7 Dec ’26", so a
 * quiet or dead feed shows as one. `fallback` is said when nothing is known.
 */
function choiceActivity(
  item: { posts_last_year?: number | null; year_capped?: boolean; last_post_at?: string | null },
  fallback: string,
): string {
  const copy = navCopy.addFeed.activity;
  const count = item.posts_last_year ?? null;
  const latest = item.last_post_at ?? null;
  if (count !== null && latest) {
    return `${copy.postsLastYear(count, Boolean(item.year_capped))} · ${copy.latest(shortDate(latest))}`;
  }
  if (latest) return copy.Latest(shortDate(latest));
  if (count !== null) return copy.postsLastYear(count, Boolean(item.year_capped));
  return fallback;
}


/** "/reviews" when a section of a site was typed, '' for the site itself. */
function sectionOf(input: string): string {
  try {
    const path = new URL(input.trim()).pathname.replace(/\/+$/, '');
    return path && path !== '/' ? path : '';
  } catch {
    return '';
  }
}

/**
 * The part of the site a feed covers, from its address: '' for the whole
 * site (/feed.rss, /rss/, /atom.xml), else its folder (/category/film).
 */
function feedScope(url: string): string {
  try {
    const parts = new URL(url).pathname.split('/').filter(Boolean);
    const last = parts[parts.length - 1];
    if (last && /feed|rss|atom|xml|json/i.test(last)) parts.pop();
    return parts.length ? `/${parts.join('/')}` : '';
  } catch {
    return '/';
  }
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
 * The web feed as one more choice: follow a list on the page, or changes to
 * it. Picking it turns the button into Continue (the "what to follow" step).
 */
function WebFeedRow({
  selected,
  disabled,
  onSelect,
}: {
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      data-feed-url={WEB_FEED_CHOICE}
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
            'min-w-0 flex-1 text-body/[1.25]',
            selected ? 'text-(--nav-fg)' : 'text-(--nav-fg-muted)',
          )}
        >
          {navCopy.addFeed.choose.webFeedChoice}
        </span>
        <span className="shrink-0 text-small text-(--nav-fg-muted)">
          {navCopy.addFeed.choose.webFeedTag}
        </span>
      </span>
    </button>
  );
}

/**
 * One feed to pick: its title, the format, and the full address on its own
 * line (wrapping, never cut off) so near-identical feeds can be told apart.
 * On the site that was typed, only the path is shown.
 */
function FeedChoice({
  feed,
  host,
  selectedUrl,
  disabled: busy,
  onSelect: pick,
}: {
  feed: DiscoveredFeed;
  host: string;
  selectedUrl: string;
  disabled: boolean;
  onSelect: (url: string) => void;
}) {
  const selected = !feed.following && selectedUrl === feed.url;
  const disabled = busy || Boolean(feed.following);
  const onSelect = () => pick(feed.url);
  const activity = choiceActivity(
    feed,
    feed.blocked ? navCopy.addFeed.activity.blocked : navCopy.addFeed.activity.unknown,
  );
  const scope = feedScope(feed.url);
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
          {feed.following ? navCopy.addFeed.choose.following : feed.type.toUpperCase()}
        </span>
      </span>
      <span className="text-small break-all text-(--nav-fg-muted)">
        {address}
        {scope === '' && !feed.matches_path ? ` · ${navCopy.addFeed.choose.wholeSite}` : ''}
      </span>
      <span className="text-small text-(--nav-fg-muted)">{activity}</span>
    </button>
  );
}

/**
 * Step 2c: what Komorebi found on the page. One option is followed at a
 * time; section pages of the site (Works, Essays…) add their options below
 * to choose from. Each shows its activity before following.
 */
function WebFeedStep({ webFeed }: { webFeed: WebFeedFlow }) {
  const [first] = webFeed.detections;
  if (!first) return null;
  const host = hostOf(first.pageUrl);
  const hasOptions = webFeed.detections.some((d) => d.options.length > 0);
  const scripted = webFeed.detections.every((d) => d.scripted);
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
          role="radiogroup"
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
                checked={webFeed.selected === key}
                disabled={webFeed.loading}
                onToggle={() => webFeed.select(key)}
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
          <div className="flex flex-wrap gap-1 px-1 text-(--nav-fg)">
            {pages.map((page) => (
              <SecondaryButton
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

      {hasOptions ? <NotchDivider /> : null}
      {hasOptions ? (
        <div className="flex items-center justify-end gap-2 p-1">
          <PrimaryButton
            type="button"
            onClick={() => void webFeed.subscribe()}
            disabled={webFeed.loading || !webFeed.selected}
          >
            {webFeed.loading ? navCopy.addFeed.webFeed.loading : navCopy.addFeed.webFeed.subscribe}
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
      : option.kind === 'script'
        ? navCopy.addFeed.webFeed.fromSiteData
        : null;
  return (
    <button
      type="button"
      role="radio"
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
      {option.kind !== 'watch' ? (
        <span className="text-small text-(--nav-fg-muted)">
          {option.posts_last_year === null && option.last_post_at
            ? `${navCopy.addFeed.webFeed.itemsOnPage(option.count)} · ${navCopy.addFeed.activity.latest(shortDate(option.last_post_at))}`
            : choiceActivity(option, navCopy.addFeed.webFeed.itemsOnPage(option.count))}
        </span>
      ) : null}
      {detail ? <span className="text-small text-(--nav-fg-muted)">{detail}</span> : null}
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

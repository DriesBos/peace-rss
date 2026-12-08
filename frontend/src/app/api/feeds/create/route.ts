import 'server-only';

import { NextRequest, NextResponse } from 'next/server';
import { requireMinifluxToken } from '@/lib/minifluxAuth';
import { PublicApiError, apiErrorStatus } from '@/lib/apiErrors';
import { MinifluxApiError, mfFetchUser } from '@/lib/miniflux';
import {
  hasSlugPath,
  isLikelyInputPathMatch,
  parseHttpUrl,
  resolveMediumFeedUrlFromInput,
  resolveYouTubeFeedUrlFromInput,
  tryDiscoverFeedsForUrl,
} from '@/lib/feedDiscovery';
import { stripTrackingParams } from '@/lib/cleanUrl';
import { checkFeedUrl } from '@/lib/feedVerify';
import { statsFromDates, type FeedStats } from '@/lib/feedStats';
import { ensureAccount } from '@/lib/reader/account';
import { setFeedTags } from '@/lib/reader/queries';
import { syncUser } from '@/lib/reader/sync';

export const runtime = 'nodejs';

type CreateFeedRequest = {
  feed_url?: string;
  category_id?: number;
  selected_feed_url?: string;
  /** Tags to put on the new feed (our own tags, see lib/reader). */
  tag_ids?: number[];
};

type CreateFeedResponse = {
  id: number;
  user_id: number;
  feed_url: string;
  site_url: string;
  title: string;
  checked_at: string;
  next_check_at: string;
  etag_header: string;
  last_modified_header: string;
  parsing_error_message: string;
  parsing_error_count: number;
  scraper_rules: string;
  rewrite_rules: string;
  crawler: boolean;
  blocklist_rules: string;
  keeplist_rules: string;
  user_agent: string;
  cookie: string;
  username: string;
  password: string;
  disabled: boolean;
  ignore_http_cache: boolean;
  fetch_via_proxy: boolean;
  category: {
    id: number;
    title: string;
  };
  hide_globally: boolean;
};

export async function POST(request: NextRequest) {
  // "sogenhanda.com", for error messages that name the site.
  let siteName = '';
  /** A typed address (not a picked feed): a web feed can be offered. */
  let typedAddress = false;
  let selectionDebug:
    | {
        strategy:
          | 'medium_url_rewrite'
          | 'input_slug_or_path_match'
          | 'input_discovery_first_result'
          | 'base_discovery_fallback'
          | 'base_url_direct_fallback'
          | 'youtube_input_resolved'
          | 'input_direct_fallback';
        inputUrl: string;
        resolvedUrl: string;
        inputHasSlugPath: boolean;
        baseUrl: string | null;
        inputDiscoveryCount: number | null;
        baseDiscoveryCount: number | null;
      }
    | null = null;

  try {
    const authResult = await requireMinifluxToken();
    if (!authResult.ok) return authResult.response;
    const { token, userId } = authResult;

    // 3. Parse request body
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { error: 'Invalid request body' },
        { status: 400 }
      );
    }

    const { feed_url, category_id, selected_feed_url, tag_ids } =
      body as CreateFeedRequest;
    const tagIds = Array.isArray(tag_ids)
      ? tag_ids.filter((id) => Number.isInteger(id) && id > 0)
      : [];
    const trimmedUrl =
      typeof feed_url === 'string' ? stripTrackingParams(feed_url) : '';
    const trimmedSelectedFeedUrl =
      typeof selected_feed_url === 'string'
        ? stripTrackingParams(selected_feed_url)
        : '';

    if (!trimmedUrl && !trimmedSelectedFeedUrl) {
      return NextResponse.json(
        { error: 'feed_url or selected_feed_url is required' },
        { status: 400 }
      );
    }

    let feedUrlToCreate = trimmedSelectedFeedUrl || trimmedUrl;
    siteName = siteNameOf(trimmedSelectedFeedUrl || trimmedUrl);
    typedAddress = Boolean(trimmedUrl) && !trimmedSelectedFeedUrl;
    console.log('Creating feed with input:', {
      hasUrl: Boolean(trimmedUrl),
      category_id,
    });

    // 4. Resolve the input URL to a feed URL
    if (!trimmedSelectedFeedUrl) {
      const resolvedYouTubeFeedUrl = await resolveYouTubeFeedUrlFromInput(trimmedUrl);
      if (resolvedYouTubeFeedUrl) {
        feedUrlToCreate = resolvedYouTubeFeedUrl;
        selectionDebug = {
          strategy: 'youtube_input_resolved',
          inputUrl: trimmedUrl,
          resolvedUrl: feedUrlToCreate,
          inputHasSlugPath: false,
          baseUrl: null,
          inputDiscoveryCount: null,
          baseDiscoveryCount: null,
        };
        console.log(
          'Resolved YouTube input to feed URL:',
          selectionDebug,
        );
      } else {
        // Standard URL path: prefer slug-aware discovery, then fallback to base URL
        const parsedInputUrl = parseHttpUrl(trimmedUrl);
        const resolvedMediumFeedUrl = resolveMediumFeedUrlFromInput(trimmedUrl);
        if (resolvedMediumFeedUrl) {
          feedUrlToCreate = resolvedMediumFeedUrl;
          selectionDebug = {
            strategy: 'medium_url_rewrite',
            inputUrl: trimmedUrl,
            resolvedUrl: feedUrlToCreate,
            inputHasSlugPath: Boolean(parsedInputUrl && hasSlugPath(parsedInputUrl)),
            baseUrl: parsedInputUrl ? `${parsedInputUrl.origin}/` : null,
            inputDiscoveryCount: null,
            baseDiscoveryCount: null,
          };
          console.log(
            'Resolved Medium input to canonical feed URL:',
            selectionDebug,
          );
        } else {
          const inputHasSlugPath = parsedInputUrl ? hasSlugPath(parsedInputUrl) : false;
          const baseUrl = parsedInputUrl ? `${parsedInputUrl.origin}/` : '';
          let strategy:
            | 'input_slug_or_path_match'
            | 'input_discovery_first_result'
            | 'base_discovery_fallback'
            | 'base_url_direct_fallback'
            | 'input_direct_fallback' = 'input_direct_fallback';
          let inputDiscoveryCount: number | null = null;
          let baseDiscoveryCount: number | null = null;

          const discoveredFromInput = await tryDiscoverFeedsForUrl(
            token,
            trimmedUrl,
            'input URL'
          );
          inputDiscoveryCount = discoveredFromInput ? discoveredFromInput.length : null;

          let shouldFallbackToBase = false;
          if (discoveredFromInput && discoveredFromInput.length > 0) {
            if (discoveredFromInput.length > 1) {
              return NextResponse.json({
                requires_selection: true,
                subscriptions: discoveredFromInput,
                source: 'input_url',
                notice:
                  'Multiple feeds were discovered for this URL. Choose one to continue.',
              });
            }

            const singleDiscovered = discoveredFromInput[0];
            if (
              parsedInputUrl &&
              inputHasSlugPath &&
              singleDiscovered &&
              !isLikelyInputPathMatch(parsedInputUrl, singleDiscovered.url)
            ) {
              return NextResponse.json({
                requires_selection: true,
                subscriptions: discoveredFromInput,
                source: 'input_url',
                notice:
                  'No feed matched this exact URL path. Review the suggested feed and submit again to confirm.',
              });
            }

            // length is exactly 1 here, so singleDiscovered is set.
            feedUrlToCreate = singleDiscovered?.url ?? trimmedUrl;
            strategy = inputHasSlugPath
              ? 'input_slug_or_path_match'
              : 'input_discovery_first_result';
            console.log(
              `Discovered ${discoveredFromInput.length} feed(s) for input URL, using:`,
              feedUrlToCreate
            );
          } else {
            shouldFallbackToBase = Boolean(baseUrl && inputHasSlugPath);
            if (!shouldFallbackToBase) {
              console.log('No feeds discovered for input URL, will try direct URL');
            }
          }

          if (shouldFallbackToBase && baseUrl) {
            const discoveredFromBase = await tryDiscoverFeedsForUrl(
              token,
              baseUrl,
              'base URL'
            );
            baseDiscoveryCount = discoveredFromBase ? discoveredFromBase.length : null;
            if (discoveredFromBase && discoveredFromBase.length > 0) {
              // Don't silently downgrade a path-specific URL to a site-wide feed.
              // Require an explicit user choice, even when only one fallback feed exists.
              return NextResponse.json({
                requires_selection: true,
                subscriptions: discoveredFromBase,
                source: 'base_url',
                notice:
                  'No feed matched this exact URL path. Review the suggested site-level feed and submit again to confirm.',
              });
            } else {
              feedUrlToCreate = baseUrl;
              strategy = 'base_url_direct_fallback';
              console.log('No base URL feeds discovered, falling back to base URL');
            }
          }

          selectionDebug = {
            strategy,
            inputUrl: trimmedUrl,
            resolvedUrl: feedUrlToCreate,
            inputHasSlugPath,
            baseUrl: baseUrl || null,
            inputDiscoveryCount,
            baseDiscoveryCount,
          };
          console.log('Feed selection debug:', selectionDebug);
        }
      }
    }

    // Nothing was discovered, so Miniflux would be asked to subscribe to the
    // page itself. If we can load it and it's a web page, say "no feed"
    // instead of passing on Miniflux's fetch error (which can read as "the
    // site is down" when it only blocks Miniflux).
    if (
      selectionDebug?.strategy === 'input_direct_fallback' ||
      selectionDebug?.strategy === 'base_url_direct_fallback'
    ) {
      if ((await checkFeedUrl(feedUrlToCreate)) === 'not_feed') {
        throw new PublicApiError('no feed: the address is a web page', 422);
      }
    }

    // 5. Create feed using the discovered or resolved URL
    const requestBody: {
      feed_url: string;
      category_id?: number;
      blocklist_rules?: string;
    } = {
      feed_url: feedUrlToCreate,
    };

    if (category_id && typeof category_id === 'number') {
      requestBody.category_id = category_id;
    }

    const createdFeed = await mfFetchUser<CreateFeedResponse>(
      token,
      '/v1/feeds',
      {
        method: 'POST',
        body: JSON.stringify(requestBody),
      }
    );

    const newFeedId =
      (createdFeed as { feed_id?: number }).feed_id ?? createdFeed.id;

    // 7. Mirror the new feed and its first entries, then tag it.
    try {
      const ctx = { userId, token };
      await ensureAccount(userId, token);
      await syncUser(ctx);
      if (Number.isInteger(newFeedId) && tagIds.length > 0) {
        await setFeedTags(userId, newFeedId, tagIds);
      }
    } catch (mirrorErr) {
      // The feed exists in Miniflux; the background sync will catch up.
      console.error('Failed to mirror new feed:', mirrorErr);
    }

    // Miniflux answers only { feed_id }: add the title for the success step.
    let title = '';
    let createdFeedUrl = feedUrlToCreate;
    if (Number.isInteger(newFeedId)) {
      try {
        const feed = await mfFetchUser<{ title?: string; feed_url?: string }>(
          token,
          `/v1/feeds/${newFeedId}`,
        );
        title = feed.title ?? '';
        createdFeedUrl = feed.feed_url ?? createdFeedUrl;
      } catch {
        // Title is cosmetic.
      }
    }

    // How active it is, for the success step (the first fetch just ran).
    let stats: FeedStats = { last_post_at: null, posts_per_week: null };
    if (Number.isInteger(newFeedId)) {
      try {
        const recent = await mfFetchUser<{ entries?: Array<{ published_at?: string }> }>(
          token,
          `/v1/feeds/${newFeedId}/entries?order=published_at&direction=desc&limit=30`,
        );
        stats = statsFromDates((recent.entries ?? []).map((entry) => entry.published_at));
      } catch {
        // Cosmetic too.
      }
    }

    return NextResponse.json({
      ...createdFeed,
      feed_id: newFeedId,
      title,
      feed_url: createdFeedUrl,
      ...stats,
    });
  } catch (err) {
    console.error('Failed to create feed:', err);

    const privateMessage =
      err instanceof MinifluxApiError
        ? err.body
        : err instanceof Error
          ? err.message
          : 'Unknown error';

    const status = apiErrorStatus(err);

    // Miniflux's wording and casing vary by version ("Unable to detect feed
    // format", "feed format not detected"), so match loosely.
    const reason = privateMessage.toLowerCase();
    const site = siteName || 'this site';
    let errorMessage = `Couldn't add a feed from ${site}. Try again, or paste the feed's own address.`;
    // No feed Komorebi can read: the Add feed panel offers to make a web feed
    // instead. Also when Miniflux couldn't fetch the site: our own page reader
    // (lib/webFeed) may still get through, and says so itself if it can't.
    let canMakeWebFeed = typedAddress;

    if (reason.includes('already exists')) {
      errorMessage = "You're already subscribed to this feed.";
      canMakeWebFeed = false;
    } else if (
      reason.includes('feed format') ||
      reason.includes('not detected') ||
      reason.includes('unable to parse') ||
      reason.includes('no feed')
    ) {
      errorMessage = `Couldn't find any feeds on ${site}. The site may not publish one.`;
    } else if (
      reason.includes('unreachable') ||
      reason.includes('timeout') ||
      reason.includes('timed out') ||
      reason.includes('forbidden') ||
      reason.includes('403') ||
      reason.includes('unable to fetch') ||
      reason.includes('no such host')
    ) {
      errorMessage = `${capitalize(site)} didn't respond or blocked the request. Try again later, or paste the feed's own address.`;
    }

    return NextResponse.json(
      canMakeWebFeed ? { error: errorMessage, can_make_web_feed: true } : { error: errorMessage },
      { status },
    );
  }
}

function siteNameOf(input: string): string {
  try {
    return new URL(input).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

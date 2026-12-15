import 'server-only';
import { apiCopy } from '@/content/api';

import { NextRequest, NextResponse } from 'next/server';
import { requireMinifluxToken } from '@/lib/minifluxAuth';
import { apiErrorStatus } from '@/lib/apiErrors';
import { MinifluxApiError, mfFetchUser } from '@/lib/miniflux';
import { discoverFeedChoices } from '@/lib/feedDiscovery';
import { fetchPage, PageFetchError } from '@/lib/webFeed/fetchPage';
import { stripTrackingParams } from '@/lib/cleanUrl';
import { scraperRulesForUrl } from '@/lib/siteScraperRules';
import { EMPTY_FEED_STATS, statsFromDates, type FeedStats } from '@/lib/feedStats';
import { ensureAccount } from '@/lib/reader/account';
import { listFeeds, setFeedTags } from '@/lib/reader/queries';
import { syncUser } from '@/lib/reader/sync';
import { nameYouTubeFeedAfterChannel } from '@/lib/youtubeFeedTitle';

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
  try {
    const authResult = await requireMinifluxToken();
    if (!authResult.ok) return authResult.response;
    const { token, userId } = authResult;

    // 3. Parse request body
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { error: apiCopy.generic.invalidBody },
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
        { error: apiCopy.addFeed.urlRequired },
        { status: 400 }
      );
    }

    const feedUrlToCreate = trimmedSelectedFeedUrl || trimmedUrl;
    siteName = siteNameOf(trimmedSelectedFeedUrl || trimmedUrl);
    console.log('Creating feed with input:', {
      hasUrl: Boolean(trimmedUrl),
      category_id,
    });

    // 4. A typed address is never subscribed blind: list its real feeds
    // (and the site's) with their activity, and let the user pick one.
    if (!trimmedSelectedFeedUrl) {
      const followed = (await listFeeds(userId).catch(() => [])).map((feed) => feed.feed_url);
      const subscriptions = await discoverFeedChoices(token, trimmedUrl, followed);
      // Nothing found: say so plainly when the site turns feed readers away,
      // since a web feed of it can't work either.
      const site_blocked = subscriptions.length === 0 && (await siteBlocksReaders(trimmedUrl));
      return NextResponse.json({ requires_selection: true, subscriptions, site_blocked });
    }

    // 5. Create feed using the discovered or resolved URL
    const requestBody: {
      feed_url: string;
      category_id?: number;
      blocklist_rules?: string;
      scraper_rules?: string;
    } = {
      feed_url: feedUrlToCreate,
    };

    // Sites whose full text Miniflux extracts wrongly get a fixed rule.
    const scraperRules = scraperRulesForUrl(feedUrlToCreate);
    if (scraperRules) requestBody.scraper_rules = scraperRules;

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

    // 6. YouTube feeds are named after their channel, not "Videos".
    await nameYouTubeFeedAfterChannel(token, newFeedId, feedUrlToCreate);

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
    let stats: FeedStats = EMPTY_FEED_STATS;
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
    const site = siteName || apiCopy.addFeed.thisSite;
    let errorMessage = apiCopy.addFeed.failed(site);
    if (reason.includes('already exists')) {
      errorMessage = apiCopy.addFeed.alreadySubscribed;
    } else if (
      reason.includes('feed format') ||
      reason.includes('not detected') ||
      reason.includes('unable to parse') ||
      reason.includes('no feed')
    ) {
      errorMessage = apiCopy.addFeed.noFeeds(site);
    } else if (
      reason.includes('unreachable') ||
      reason.includes('timeout') ||
      reason.includes('timed out') ||
      reason.includes('forbidden') ||
      reason.includes('403') ||
      reason.includes('unable to fetch') ||
      reason.includes('no such host')
    ) {
      errorMessage = apiCopy.addFeed.unreachable(capitalize(site));
    }

    return NextResponse.json({ error: errorMessage }, { status });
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

/** The page answers our fetch with a bot wall (401/403/429). */
async function siteBlocksReaders(url: string): Promise<boolean> {
  try {
    // Same fetch and cache as web feeds, so a later web feed reuses it.
    await fetchPage(url, 30 * 60 * 1000);
    return false;
  } catch (err) {
    return (
      err instanceof PageFetchError &&
      err.reason === 'http' &&
      [401, 403, 429].includes(err.status ?? 0)
    );
  }
}

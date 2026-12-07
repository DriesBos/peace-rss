import 'server-only';

import { NextRequest, NextResponse } from 'next/server';
import { requireMinifluxToken } from '@/lib/minifluxAuth';
import { apiErrorStatus } from '@/lib/apiErrors';
import { MinifluxApiError, mfFetchUser } from '@/lib/miniflux';
import {
  hasSlugPath,
  isLikelyInputPathMatch,
  parseHttpUrl,
  resolveMediumFeedUrlFromInput,
  resolveYouTubeFeedUrlFromInput,
  tryDiscoverFeedsForUrl,
} from '@/lib/feedDiscovery';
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
    const trimmedUrl = typeof feed_url === 'string' ? feed_url.trim() : '';
    const trimmedSelectedFeedUrl =
      typeof selected_feed_url === 'string' ? selected_feed_url.trim() : '';

    if (!trimmedUrl && !trimmedSelectedFeedUrl) {
      return NextResponse.json(
        { error: 'feed_url or selected_feed_url is required' },
        { status: 400 }
      );
    }

    let feedUrlToCreate = trimmedSelectedFeedUrl || trimmedUrl;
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

    // 7. Mirror the new feed and its first entries, then tag it.
    try {
      const ctx = { userId, token };
      await ensureAccount(userId, token);
      await syncUser(ctx);
      const newFeedId =
        (createdFeed as { feed_id?: number }).feed_id ?? createdFeed.id;
      if (Number.isInteger(newFeedId)) {
        await setFeedTags(userId, newFeedId, tagIds);
      }
    } catch (mirrorErr) {
      // The feed exists in Miniflux; the background sync will catch up.
      console.error('Failed to mirror new feed:', mirrorErr);
    }

    return NextResponse.json(createdFeed);
  } catch (err) {
    console.error('Failed to create feed:', err);

    const privateMessage =
      err instanceof MinifluxApiError
        ? err.body
        : err instanceof Error
          ? err.message
          : 'Unknown error';

    // Provide more helpful error messages
    let errorMessage = 'Failed to create feed';
    const status = apiErrorStatus(err);

    if (privateMessage.includes('unable to detect feed format')) {
      errorMessage =
        'Unable to find or parse a feed at this URL. Please check that:\n' +
        '• The URL is accessible\n' +
        '• The URL includes http:// or https://\n' +
        '• The page contains an RSS/Atom feed or links to one';
    }

    return NextResponse.json({ error: errorMessage }, { status });
  }
}

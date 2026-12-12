import 'server-only';
import { apiCopy } from '@/content/api';

import { NextRequest, NextResponse } from 'next/server';
import { requireMinifluxToken } from '@/lib/minifluxAuth';
import { apiErrorResponse } from '@/lib/apiErrors';
import { mfFetchUser } from '@/lib/miniflux';
import {
  isProtectedCategoryTitle,
  normalizeCategoryTitle,
  protectedCategoryTitleForKind,
  type ProtectedCategoryKind,
} from '@/lib/protectedCategories';
import { ensureAccount } from '@/lib/reader/account';
import {
  addFeedTags,
  deleteFeedRow,
  setFeedTags,
} from '@/lib/reader/queries';
import { syncFeeds } from '@/lib/reader/sync';
import { deleteWebFeedForFeed } from '@/lib/webFeed/service';
import { blockNewsletterSenderForFeed } from '@/lib/newsletterEmail/service';

export const runtime = 'nodejs';

type RouteContext = {
  params: Promise<{ id: string }>;
};

type MinifluxCategory = {
  id: number;
  user_id: number;
  title: string;
};

type MinifluxFeed = {
  id: number;
  feed_url: string;
  category?: { id: number; title: string };
  hide_globally?: boolean;
};

type UpdateFeedRequest = {
  title?: string;
  feed_url?: string;
  category_id?: number | null;
  blocklist_rules?: string;
  rewrite_rules?: string;
  /** Replaces the feed's tags (our own tags, see lib/reader). */
  tag_ids?: number[];
};

export async function PUT(
  request: NextRequest,
  context: RouteContext
): Promise<NextResponse> {
  try {
    const authResult = await requireMinifluxToken();
    if (!authResult.ok) return authResult.response;
    const { token, userId } = authResult;

    // 3. Get feed ID from params
    const { id } = await context.params;
    const feedId = parseInt(id, 10);

    if (isNaN(feedId)) {
      return NextResponse.json({ error: apiCopy.feeds.invalidId }, { status: 400 });
    }

    // 4. Parse request body
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { error: apiCopy.generic.invalidBody },
        { status: 400 }
      );
    }

    const {
      title,
      feed_url,
      category_id,
      blocklist_rules,
      rewrite_rules,
      tag_ids,
    } = body as UpdateFeedRequest;

    let forcedKind: ProtectedCategoryKind | null = null;
    const existingFeed = await mfFetchUser<MinifluxFeed>(token, `/v1/feeds/${feedId}`);
    const existingCategoryKind = existingFeed.category?.title
      ? normalizeCategoryTitle(existingFeed.category.title)
      : null;
    if (existingCategoryKind && isProtectedCategoryTitle(existingCategoryKind)) {
      forcedKind = existingCategoryKind as ProtectedCategoryKind;
    }

    // Build update payload
    const updatePayload: Record<string, unknown> = {};
    if (title !== undefined) updatePayload.title = title;
    if (feed_url !== undefined) updatePayload.feed_url = feed_url;
    if (blocklist_rules !== undefined) {
      updatePayload.blocklist_rules = blocklist_rules;
    }
    if (rewrite_rules !== undefined) {
      updatePayload.rewrite_rules = rewrite_rules;
    }

    if (forcedKind) {
      const categories = await mfFetchUser<MinifluxCategory[]>(
        token,
        '/v1/categories',
      );
      const existing = categories.find(
        (cat) => normalizeCategoryTitle(cat.title) === forcedKind,
      );
      const protectedCategoryId = existing
        ? existing.id
        : (
            await mfFetchUser<MinifluxCategory>(token, '/v1/categories', {
              method: 'POST',
              body: JSON.stringify({ title: protectedCategoryTitleForKind(forcedKind) }),
            })
          ).id;

      updatePayload.hide_globally = true;
      updatePayload.category_id = protectedCategoryId;
    } else if (category_id !== undefined && category_id !== null) {
      if (!Number.isInteger(category_id) || category_id <= 0) {
        return NextResponse.json(
          { error: apiCopy.feeds.invalidCategoryId },
          { status: 400 },
        );
      }
      // Disallow moving feeds into protected categories.
      const categories = await mfFetchUser<MinifluxCategory[]>(
        token,
        '/v1/categories',
      );
      const target = categories.find((cat) => cat.id === category_id);
      if (target && isProtectedCategoryTitle(target.title)) {
        return NextResponse.json(
          { error: apiCopy.feeds.categoryManaged(target.title.trim()) },
          { status: 400 },
        );
      }
      updatePayload.category_id = category_id;
    }

    // 5. Update feed using Miniflux API
    if (Object.keys(updatePayload).length > 0) {
      await mfFetchUser(token, `/v1/feeds/${feedId}`, {
        method: 'PUT',
        body: JSON.stringify(updatePayload),
      });
    }

    // 6. Update our copy and the feed's tags
    await ensureAccount(userId, token);
    await syncFeeds({ userId, token });
    if (Array.isArray(tag_ids)) {
      const tagIds = tag_ids.filter((id) => Number.isInteger(id) && id > 0);
      if (forcedKind) {
        await addFeedTags(userId, feedId, tagIds);
      } else {
        await setFeedTags(userId, feedId, tagIds);
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiErrorResponse(err, 'Failed to update feed');
  }
}

export async function DELETE(
  request: Request,
  context: RouteContext
): Promise<NextResponse> {
  try {
    const authResult = await requireMinifluxToken();
    if (!authResult.ok) return authResult.response;
    const { token, userId } = authResult;

    // 3. Get feed ID from params
    const { id } = await context.params;
    const feedId = parseInt(id, 10);

    if (isNaN(feedId)) {
      return NextResponse.json({ error: apiCopy.feeds.invalidId }, { status: 400 });
    }

    // A web feed (our /feeds/web/<token>) goes with its Miniflux feed; a
    // newsletter sender (/feeds/newsletter/<token>) is blocked.
    let feedUrl = '';
    try {
      feedUrl =
        (await mfFetchUser<{ feed_url?: string }>(token, `/v1/feeds/${feedId}`)).feed_url ?? '';
    } catch {
      // Deleting still goes ahead.
    }

    // 4. Delete feed using Miniflux API
    await mfFetchUser(token, `/v1/feeds/${feedId}`, {
      method: 'DELETE',
    });
    if (feedUrl) {
      await deleteWebFeedForFeed(userId, feedUrl).catch((err) =>
        console.error('[web-feed] cleanup failed', err),
      );
      await blockNewsletterSenderForFeed(userId, feedUrl).catch((err) =>
        console.error('[newsletter-email] cleanup failed', err),
      );
    }
    await ensureAccount(userId, token);
    await deleteFeedRow(userId, feedId);

    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiErrorResponse(err, 'Failed to delete feed');
  }
}

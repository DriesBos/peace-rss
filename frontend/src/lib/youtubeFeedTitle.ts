import 'server-only';

import { fetchFeedTitle } from '@/lib/feedVerify';
import { mfFetchUser } from '@/lib/miniflux';
import { isYouTubeFeedUrl } from '@/lib/youtube';

/**
 * Miniflux names a YouTube playlist feed after the playlist ("Videos"), so
 * every channel added looks the same. Renames a just-added YouTube feed to
 * its channel's name. Returns the new title, or null when nothing changed.
 * Cosmetic: never throws.
 */
export async function nameYouTubeFeedAfterChannel(
  token: string,
  feedId: number,
  feedUrl: string,
): Promise<string | null> {
  if (!Number.isInteger(feedId) || !isYouTubeFeedUrl(feedUrl)) return null;
  try {
    const channel = (await fetchFeedTitle(feedUrl)).slice(0, 200);
    if (!channel) return null;
    await mfFetchUser(token, `/v1/feeds/${feedId}`, {
      method: 'PUT',
      body: JSON.stringify({ title: channel }),
    });
    return channel;
  } catch (err) {
    console.error('Naming YouTube feed after its channel failed:', err);
    return null;
  }
}

export type Category = {
  id: number;
  user_id: number;
  title: string;
  hide_globally?: boolean;
  feed_count?: number;
  total_unread?: number;
};

/**
 * Tags replace categories. A feed has tags, a post inherits them and can
 * have its own. `auto` tags (video, audio, newsletter) are set by
 * detection when a post arrives.
 */
export type Tag = {
  id: number;
  title: string;
  slug: string;
  kind: 'manual' | 'auto';
  position: number;
  feed_count: number;
  total_unread: number;
  has_entries: boolean;
};

export type ReaderCounts = {
  unread: number;
  all: number;
  starred: number;
};

export type TagsResponse = {
  tags: Tag[];
  counts: ReaderCounts;
};

export type DiscoveredFeed = {
  url: string;
  title: string;
  type: string;
  /** How active the feed is, when the server could read it. */
  last_post_at?: string | null;
  posts_per_week?: number | null;
  /** Posts dated in the last 365 days; `year_capped` = the feed only keeps its newest. */
  posts_last_year?: number | null;
  year_capped?: boolean;
  /** Already followed: shown, but can't be picked. */
  following?: boolean;
  /** The site refused our check (bot wall): subscribing may fail too. */
  blocked?: boolean;
  /** A section was typed (lwlies.com/reviews): this feed is for it. */
  matches_path?: boolean;
};

export type Feed = {
  id: number;
  title: string;
  feed_url?: string;
  site_url?: string;
  blocklist_rules?: string;
  rewrite_rules?: string;
  unread_count?: number;
  category?: { id: number; title: string };
  hide_globally?: boolean;
  tag_ids?: number[];
  /** Newest post we hold, for the "inactive" mark in Organize. */
  last_post_at?: string | null;
  created_at?: string;
};

export type Entry = {
  id: number;
  title: string;
  url: string;
  content?: string;
  preview?: string;
  thumbnail_url?: string;
  reading_time?: number;
  /** Post language from the feed ("en", "nl"); only on a single open post. */
  language?: string;
  author?: string;
  feed_id: number;
  feed?: { id: number; title: string };
  feed_title?: string;
  published_at?: string;
  status?: 'read' | 'unread';
  starred?: boolean;
  /** Feed tags + own tags, minus the ones removed from this post. */
  tag_ids?: number[];
  /** Stacked layout only: posts in this feed's stack, this one included. */
  stack_count?: number;
  /** Audio files attached to the post (podcast episodes). */
  audio?: AudioFile[];
  /** Video or audio post: shown as a mark in the list. */
  media?: 'video' | 'audio';
  /** Its length in minutes, when known. */
  media_minutes?: number;
};

/** An audio enclosure. Feeds give no title of its own. */
export type AudioFile = {
  url: string;
  mime_type?: string;
};

export type EntriesResponse = {
  total: number;
  entries: Entry[];
};

export type ReaderPreferences = {
  id: number;
  entries_per_page: number;
  keyboard_shortcuts: boolean;
  show_reading_time: boolean;
  entry_swipe: boolean;
};

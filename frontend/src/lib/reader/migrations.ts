import 'server-only';

export type Migration = { version: number; sql: string };

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    sql: `
      CREATE TABLE reader.accounts (
        user_id text PRIMARY KEY,
        token_enc text NOT NULL,
        backfilled_at timestamptz,
        last_sync_at timestamptz,
        last_changed_cursor bigint NOT NULL DEFAULT 0,
        last_cleanup_at timestamptz,
        last_error text,
        created_at timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE reader.feeds (
        id bigint PRIMARY KEY,
        user_id text NOT NULL REFERENCES reader.accounts(user_id) ON DELETE CASCADE,
        title text NOT NULL DEFAULT '',
        site_url text NOT NULL DEFAULT '',
        feed_url text NOT NULL DEFAULT '',
        category_id bigint,
        category_title text,
        hide_globally boolean NOT NULL DEFAULT false,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX feeds_user_idx ON reader.feeds (user_id);

      CREATE TABLE reader.entries (
        id bigint PRIMARY KEY,
        user_id text NOT NULL REFERENCES reader.accounts(user_id) ON DELETE CASCADE,
        feed_id bigint NOT NULL REFERENCES reader.feeds(id) ON DELETE CASCADE,
        title text NOT NULL DEFAULT '',
        url text NOT NULL DEFAULT '',
        author text NOT NULL DEFAULT '',
        content text NOT NULL DEFAULT '',
        content_text text NOT NULL DEFAULT '',
        published_at timestamptz NOT NULL DEFAULT now(),
        status text NOT NULL DEFAULT 'unread',
        starred boolean NOT NULL DEFAULT false,
        reading_time integer NOT NULL DEFAULT 0,
        enclosures jsonb NOT NULL DEFAULT '[]'::jsonb,
        thumbnail_url text,
        preview text,
        created_at timestamptz NOT NULL DEFAULT now(),
        search tsvector GENERATED ALWAYS AS (
          to_tsvector('simple', title || ' ' || content_text)
        ) STORED
      );
      CREATE INDEX entries_user_published_idx
        ON reader.entries (user_id, published_at DESC, id DESC);
      CREATE INDEX entries_user_unread_idx
        ON reader.entries (user_id, feed_id) WHERE status = 'unread';
      CREATE INDEX entries_user_starred_idx
        ON reader.entries (user_id) WHERE starred;
      CREATE INDEX entries_feed_idx ON reader.entries (feed_id);
      CREATE INDEX entries_search_idx ON reader.entries USING gin (search);

      CREATE TABLE reader.tags (
        id bigserial PRIMARY KEY,
        user_id text NOT NULL REFERENCES reader.accounts(user_id) ON DELETE CASCADE,
        title text NOT NULL,
        slug text NOT NULL,
        kind text NOT NULL DEFAULT 'manual',
        position integer NOT NULL DEFAULT 0,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (user_id, slug)
      );

      CREATE TABLE reader.feed_tags (
        feed_id bigint NOT NULL REFERENCES reader.feeds(id) ON DELETE CASCADE,
        tag_id bigint NOT NULL REFERENCES reader.tags(id) ON DELETE CASCADE,
        PRIMARY KEY (feed_id, tag_id)
      );
      CREATE INDEX feed_tags_tag_idx ON reader.feed_tags (tag_id);

      CREATE TABLE reader.entry_tags (
        entry_id bigint NOT NULL REFERENCES reader.entries(id) ON DELETE CASCADE,
        tag_id bigint NOT NULL REFERENCES reader.tags(id) ON DELETE CASCADE,
        source text NOT NULL DEFAULT 'manual',
        removed boolean NOT NULL DEFAULT false,
        PRIMARY KEY (entry_id, tag_id)
      );
      CREATE INDEX entry_tags_tag_idx ON reader.entry_tags (tag_id);
    `,
  },
  {
    // Thumbnails were only taken from enclosures typed image/*, so feeds
    // whose image enclosures Miniflux stores as application/octet-stream
    // (The Guardian) had none in the list. Rewinding the change cursor makes
    // the next background sync re-mirror every entry with the fixed rule.
    version: 2,
    sql: `UPDATE reader.accounts SET last_changed_cursor = 0;`,
  },
  {
    // Some feeds put inline HTML in titles (The Atlantic: "<em>SNL</em> …").
    // New syncs store cleaned titles (lib/cleanTitle); this strips tags from
    // rows already mirrored so search matches the visible text. Entities
    // are decoded when rows are read.
    version: 3,
    sql: `UPDATE reader.entries
          SET title = btrim(regexp_replace(
            regexp_replace(title, '</?[a-zA-Z][^<>]*>', '', 'g'),
            '\\s+', ' ', 'g'))
          WHERE title ~ '</?[a-zA-Z][^<>]*>';`,
  },
  {
    // The article sets lang (hyphenation, screen readers) from the post's
    // language. Rewinding the change cursor re-mirrors every entry so rows
    // stored before this column get it filled.
    version: 4,
    sql: `ALTER TABLE reader.entries
            ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT '';
          UPDATE reader.accounts SET last_changed_cursor = 0;`,
  },
  {
    // New automatic tag: Newsletter, for every post from one of our own
    // newsletter feeds (/feeds/newsletter/<token>). Creates the tag for
    // existing accounts and tags posts already mirrored; new posts get it
    // in upsertEntries. Same URL rule as NEWSLETTER_FEED_URL_RE.
    version: 5,
    sql: `INSERT INTO reader.tags (user_id, title, slug, kind, position)
          SELECT user_id, 'Newsletter', 'newsletter', 'auto', 1004
          FROM reader.accounts
          ON CONFLICT (user_id, slug) DO NOTHING;
          INSERT INTO reader.entry_tags (entry_id, tag_id, source)
          SELECT e.id, t.id, 'auto'
          FROM reader.entries e
          JOIN reader.feeds f ON f.id = e.feed_id
          JOIN reader.tags t
            ON t.user_id = e.user_id AND t.slug = 'newsletter' AND t.kind = 'auto'
          WHERE f.feed_url ~ '/feeds/newsletter/[A-Za-z0-9_-]{16,64}/?$'
          ON CONFLICT (entry_id, tag_id) DO NOTHING;`,
  },
  {
    // Images and Long-form automatic tags were dropped (Dries, Dec 12).
    // Deleting the tags also removes them from posts (entry_tags cascade).
    version: 6,
    sql: `DELETE FROM reader.tags
          WHERE kind = 'auto' AND slug IN ('images', 'long-form');`,
  },
  {
    // The Audio tag now uses the player's rule: audio/* enclosures OR a URL
    // ending in an audio extension. Tags posts already mirrored that the
    // old mime-only check missed. Same rule as AUDIO_URL_RE in detect.ts.
    version: 7,
    sql: `INSERT INTO reader.entry_tags (entry_id, tag_id, source)
          SELECT e.id, t.id, 'auto'
          FROM reader.entries e
          JOIN reader.tags t
            ON t.user_id = e.user_id AND t.slug = 'audio' AND t.kind = 'auto'
          WHERE EXISTS (
            SELECT 1 FROM jsonb_array_elements(e.enclosures) x
            WHERE x->>'mime_type' ILIKE 'audio/%'
               OR x->>'url' ~* '\\.(mp3|m4a|aac|ogg|oga|opus|wav)([?#]|$)')
          ON CONFLICT (entry_id, tag_id) DO NOTHING;`,
  },
  {
    // Real video lengths (lib/reader/videoLength). Miniflux's reading_time
    // is a word count for most videos, so lengths live in their own
    // columns, filled after each background sync, old posts included.
    version: 8,
    sql: `ALTER TABLE reader.entries
            ADD COLUMN IF NOT EXISTS media_seconds integer,
            ADD COLUMN IF NOT EXISTS media_checked_at timestamptz,
            ADD COLUMN IF NOT EXISTS media_attempts smallint NOT NULL DEFAULT 0;`,
  },
];

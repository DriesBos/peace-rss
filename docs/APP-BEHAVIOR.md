# App Behavior

## Marked (Read) Entries

- Articles are marked (set to `read`) when the user marks them.
- Articles are marked (set to `read`) when the user opens them in the reader.
- Opening an external link from the selected entry marks that entry as `read`.
- Marking everything as read applies to the current view: the selected tags, or without tags the whole main list.

## Entry Loading

- Lists are read from our own `reader` tables (see Tags And The Reader Database). Feeds with `hide_globally=true` stay out of `Unread` and `All` until a tag is selected.
- List layout (Menu > Settings (cog) > List, a two-option toggle in the row, stored per device in `localStorage`): `Stacked` (default) or `Chronological`. Stacked shows one card per source: its newest post that matches the current view, with a `stack (N)` label in the meta line when the source has more than one. N counts unread posts in `Unread` and all posts in `All`. Clicking the card opens that newest post. Clicking the `stack (N)` label opens that source's own list (newest first, `?feed=<id>` in the URL, an × goes back). In `Unread`, after reading a stack's top post the card swaps in place to the source's next unread post when the reader closes; a fully read stack stays, dimmed. Search and `Saved` are always chronological. The API side is `GET /api/entries?stack=feed`, which pages over sources.
- Video and audio posts (automatic `video` / `audio` tags) get a mark in the list's meta line: a line play icon or headphones, plus the length (`52 min` under an hour, `1h05` from an hour). Podcast length is Miniflux `reading_time` (from `itunes:duration`). Video length is looked up by the app (YouTube Data API with `YOUTUBE_API_KEY`, else the watch page; Vimeo oEmbed) into `media_seconds`, never Miniflux's `reading_time`, which is a guess from the description. Unknown length shows the icon alone. When a post's author equals the feed title (YouTube channels) the name shows once.
- Opening a post shows it as the page itself (not a panel over the list), so the window scrolls it and on iOS it runs under the status bar like the list does. The list stays mounted but hidden, and closing the post returns to the same spot in it. The open post lives in the URL as `?entry=<id>`: opening adds a history entry, prev/next replace it, and back (the back button, the browser or the iOS back swipe) returns to the list. Escape closes only the menu or a modal, never the post. A link or reload with `?entry=<id>` opens that post, fetched on its own (`GET /api/entries/<id>`) when it isn't in the loaded list; prev/next are then off.
- Original article fetching is manual. The reader shows Miniflux entry content by default, and `Fetch source` updates the entry through Miniflux when requested.
- `Unsubscribe` in the article footer deletes the article's feed (same `DELETE /api/feeds/<id>` as Organize > Edit feed) after a browser confirm that names the feed, then closes the article, and also leaves the stack when it was open on that feed.

## Opening Fast And Offline

- The reader keeps a copy of its data in the browser (IndexedDB, `frontend/src/lib/deviceCache.ts`): feeds, tags, the first page of the last 3 lists and the last 40 articles. On open that copy shows at once and the normal requests refresh it. Search results and preferences are not kept.
- The copy belongs to one account. It is ignored for another account, after 7 days, or when `DEVICE_CACHE_VERSION` changes (bump it when the shape of entries, feeds or tags changes), and removed on sign-out.
- Articles load ahead: when a finger or cursor lands on a card, for the previous and next post of an open article, and for the first 6 posts of a list when the browser is idle (not with Data Saver on). They stay for a day.
- A service worker (`frontend/public/sw.js`, registered by `components/ServiceWorker` in production builds only) serves `/_next/static/*` from its cache and pages network-first: when the server doesn't answer within 3 seconds, or there is no connection, the last saved copy of the page shows. API routes, sign-in links and images are not touched. Deploys need no change to it; bump `VERSION` in the file only when its rules change.
- Back from the background after 5 minutes or more, the lists refresh, unless an article is open. An open article stays open when a refresh drops its post from the list.
- Marking read, saving and refreshing still need a connection.
- Measuring: `lib/perf.ts` sends Web Vitals (LCP, CLS, INP, FCP, TTFB) and `time_to_list` (ms from page start until posts show, with `source` = `device` or `network` and `display_mode`) to Google Analytics on the live site, and logs them to the console under `pnpm dev`.

## Article View

- The article shows title, then date, then author and feed (no reading time). No lead/hero image: the post's own content follows as-is (like Miniflux), so images never show twice. Only when the content has no image or video of its own (`extractThumbnailFromHtml` finds nothing) does the entry's list thumbnail (`thumbnail_url`, often an enclosure, e.g. The Guardian) show as the first image of `.entry-content`.
- `lang` (post language from Miniflux, mirrored in `reader.entries.language`) and `dir="auto"` sit on the title and `.entry-content`, so hyphenation and right-to-left text follow the post. Without a language the page's `lang="en"` applies.
- `styles/entry-content.css` restores list markers (reset.css removes them app-wide) and styles blockquote, figcaption, aside, sup/sub, dl and hr.

## Tags And The Reader Database

- Miniflux only fetches feeds. The app copies feeds and posts into its own Postgres schema `reader` (created and migrated on start, `READER_DATABASE_URL`) and reads lists, counts and search from there.
- Sync runs inside the Next.js server every `READER_SYNC_INTERVAL_SECONDS` (default 60), on refresh (`POST /api/sync`) and after adding feeds. `GET /api/sync` compares mirror and Miniflux counts.
- Read and save changes (Save = Miniflux "starred") go to Miniflux first, then to the mirror.
- Tags replace categories in the UI. On first sync every Miniflux category becomes a tag on its feeds.
- Feeds carry tags; a post has its feed's tags plus its own. Tags can be switched on or off per post in the entry panel.
- Auto tags are set per post when it is synced: `Video`, `Audio` (an `audio/*` enclosure or one whose URL ends in an audio extension, the same rule as the audio player, or an `<audio>` tag) and `Newsletter` (every post from one of our own newsletter feeds, `/feeds/newsletter/<token>`). `Images` and `Long-form` were dropped (migration v6). An auto tag removed by hand stays removed.
- The menu's Organize tab shows `All`, `Unread`, `Saved` and all tags. Tags are toggles: several can be on at once and the list shows posts that have any of them (OR). The selection lives in the URL as `?tags=slug,slug`.
- Naming: **Organize** is the menu tab where feeds, tags and views are set up; **Filters** is the home bar showing what narrows the list right now; **Tags** always means the tags on a thing (the article footer's Tags button). Keep each word to its one job.
- Posts older than `READER_RETENTION_DAYS` (default 180) are dropped from the mirror unless saved or tagged by hand.

## Hidden Global Feeds

- Feeds and categories marked `hide_globally=true` in Miniflux are excluded from the global `Unread` and `All` views.

## Feed Discovery

- A typed address is never subscribed directly. `/api/feeds/create { feed_url }` answers `{ requires_selection: true, subscriptions }` (`discoverFeedChoices` in `lib/feedDiscovery.ts`): Miniflux discovery (`POST /v1/discover`) on the typed page and on the site root, merged.
- Miniflux guesses common paths (`/rss/`, `/feed.xml`…) and keeps any that load, so every candidate is fetched once (`lib/feedVerify.ts`): web pages are dropped, duplicates merged, and each feed gets `posts_last_year`, `year_capped` (all listed posts are from the last year and there are 10+, so the feed only keeps its newest) and `last_post_at`.
- Order: feeds matching the typed path first, feeds without posts in the last year last. Feeds the user follows come back with `following: true` and can't be picked.
- The panel always shows this list (5 rows, then "More"), even for one feed, then subscribes the picked one with `{ selected_feed_url }`. One feed per subscribe. No feeds: the list step offers "Create a web feed" (docs/WEB-FEEDS.md).
- Add feed opens with one "Link" field (any link, same detection) and an "Or choose" list under it: Website or blog, YouTube channel, Podcast, Substack or Medium, Newsletter. Website, YouTube and Substack or Medium open the same search with their own label, placeholder and hint. Podcast searches Apple's free directory by name (`GET /api/podcasts/search`, `lib/applePodcasts.ts`: cached 1 hour, at most 18 calls a minute server-wide since Apple allows ~20 per IP) and a picked show runs the normal add flow with its RSS feed; a pasted link goes through the normal search. Apple Podcasts links (`podcasts.apple.com/…/id123`) resolve to the show's own RSS feed in any field, via `itunes.apple.com/lookup`. Spotify links get a note: Spotify has no public feeds. Newsletter shows the user's private address with a copy button (docs/NEWSLETTERS.md); Settings > Newsletters shows it too, with "New address". Rows live in `navCopy.addFeed.sources`, so a new source type (e.g. Bluesky) is one entry plus its step.
- For `medium.com` URLs, the backend first rewrites page/profile URLs to canonical feed URLs (for example, `https://mres.medium.com/` → `https://mres.medium.com/feed`, `https://medium.com/@name` → `https://medium.com/feed/@name`).

## Protected Categories

- Legacy: `Instagram` and `Twitter` categories (from the removed social feeds feature) are still protected: they cannot be edited or deleted, and feeds cannot be manually moved into them. This protection is scheduled for removal.
- The Add/Edit UI mirrors these rules.

## Layout Variants

- The UI uses `data-layout` attributes to style layouts:
  - `EntryList` uses `data-layout` for category-specific list layouts (`youtube`).
  - `EntryItem` uses `data-layout` for entry-specific rendering/styling.

## Audio (podcasts)

- Podcast feeds are plain RSS: Miniflux stores each episode's audio file as an enclosure, the mirror keeps it in `reader.entries.enclosures`, and entries come back with `audio` (audio enclosures only, also files ending in .mp3/.m4a/.aac/.ogg/.opus/.wav).
- The article shows an audio card per file under the title (`components/AudioCard`). Not started: one row (play + title). Started (playing, paused, or listened to before on this device): title, play/pause + progress, −15 s / +30 s and speeds 1×/1.25×/1.5×. Feeds give files no title: one file uses the post title, several use their file names.
- One shared audio element (`lib/audioPlayer.ts`) keeps playing across the app. Speed and per-file positions are saved in localStorage (this device only); a file within 10 s of its end counts as finished.
- While a file is loaded, a mini player sits 4 px above the dock (`components/Nav/NavMiniPlayer.tsx`): play/pause, title over progress (scrolls right to left while playing and too long; ellipsis when paused or with reduced motion), open-article arrow, close. It hides while the menu is open (back after the morph) and while that file's own article card is on screen.

## Video (YouTube)

- Article embeds show a poster first; the tap starts YouTube's player (`playsinline=1`, so iPhone plays inline).
- Players live in one app-level layer (`components/VideoLayer`, state in `lib/videoPlayer.ts`), laid over an empty slot in the article. The iframe never moves in the DOM (that would reload it).
- A playing video whose slot scrolls out of view, or whose article closes, docks above the dock (above the audio mini player when that shows) and keeps playing. Title/arrow reopen the article, × stops it. Paused in its slot = done; paused while docked = stays docked.
- Video and audio never play together. Play state comes over YouTube's postMessage API (`enablejsapi` + `origin`), no script load, so the CSP needs no change.
- YouTube's policies forbid hidden or sound-only playback, so there is no audio-only mode.
- Picture in Picture (iPhone): the page can't start it (the video is inside YouTube's cross-origin iframe). In Safari, YouTube's full-screen button opens iOS's native player, which has the PiP button and auto-PiP on swipe home; the iframe allows `fullscreen; picture-in-picture`. In the Home Screen app, iOS 26 blocks PiP (WebKit bug 303885), and auto-PiP from inline playback isn't possible on the web.
- "Open on YouTube" under the video carries the current time (`t=`, from the player's `infoDelivery.currentTime`, kept in `lib/videoPlayer.ts`) once the video has started, so it continues in the YouTube app (Premium: background play and PiP there).

## Donations

One-time donations through Stripe, on `/support`, in Menu > Info > Donate and the landing Donate modal. Same flow as Kyō no Kyōto (Dec 23 2026).

- Three currencies: yen, euro, dollars (`lib/support.ts`). The form picks one from the browser's time zone (`Asia/Tokyo` → yen, `Europe/*` → euro, anything else → dollars; the VPS has no geolocation header) and shows a ¥ € $ switch. A tapped currency is remembered per device (`komorebi:support-currency`) and wins over detection. First paint is euro.
- Round amounts per currency, no exchange rates: ¥1,000/1,500/3,000 (¥100–100,000), €5/10/20 and $5/10/20 (1–1,000), plus Other. Checked again on the server.
- Apple Pay / Google Pay in place: the Express Checkout Element with a deferred PaymentIntent (`POST /api/support` `method: 'wallet'`, `allowed_payment_method_types: card`) created only when the visitor confirms in the wallet sheet.
- "Donate €10 →" under it (always shown, also without a wallet): `method: 'checkout'` creates a Stripe hosted Checkout Session (`submit_type: donate`) and the browser goes there. Stripe shows the methods turned on in the Dashboard. Success returns to `/support?redirect_status=succeeded` (thank-you), cancel to the page the visitor came from. Return URLs use `BETTER_AUTH_URL`'s origin.
- A wallet payment that needed a redirect returns to `/support?redirect_status=…`, which shows the thank-you (or "still processing").
- Payments carry `metadata[project]=komorebi-reader` and the statement suffix `KOMOREBI`, so they stay apart from other apps on the same Stripe account.
- There are no webhooks: a tip unlocks nothing, so the Stripe Dashboard is the record.
- Code: `lib/stripeServer.ts` (two REST calls, no SDK, API version pinned to match Stripe.js, idempotency key with one retry), `lib/stripeJs.ts`, `lib/support.ts`, `components/Support/SupportForm.tsx`, `app/api/support/route.ts`, `app/support/page.tsx`.

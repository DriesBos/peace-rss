/**
 * The Tips page (/tips): one section per feature. Update it in the same change
 * as any shortcut, gesture or listed feature (see AGENTS.md). Listed on
 * /dev/copy (dev only).
 */
export type TipSection = { title: string; tips: string[] };

export const tipsCopy: TipSection[] = [
  {
    title: 'Podcasts & audio',
    tips: [
      'Add feed > Podcast: type the show’s name and pick it, or paste its Apple Podcasts link, website or RSS feed (press "+" to open Add feed).',
      'Episodes play in the article: back 15s, forward 30s, speed 1x, 1.25x or 1.5x.',
      'While you browse, a mini player above the menu keeps playing and links back to the episode.',
    ],
  },
  {
    title: 'Sites without a feed',
    tips: [
      'Add feed lists every RSS feed of the page and its site, each with its posts in the last year and latest post. Feeds you already follow are marked.',
      'Not the feed you want (say, only Reviews)? Pick "Create web feed" at the top, tap Continue, and follow a list on the page (like Blog or Works) or changes to the page.',
      'Some big news sites (like The New York Times) block feed readers on their pages. Komorebi knows their official feeds and lists those instead.',
      'Use the + chips to see more pages of the same site.',
      'After subscribing, "Add another from …" takes you back to the site\'s list, and "Show posts" lists only the new feed.',
      'Posts from a feed you added in the last day carry a "New" pill in your accent colour.',
      'Web feeds are checked every few hours, so new items can arrive later.',
      'You can follow up to 100 web feeds. At the limit, delete one in Organize to add another.',
      'A red "!" in Organize marks a feed with no new posts for over a year. Tap it to open the site or delete the feed.',
    ],
  },
  {
    title: 'Newsletters',
    tips: [
      'Your private address is in Add feed > Newsletter, and in Settings > Newsletters.',
      'Sign up to a newsletter with it. Each sender becomes a feed, with its last 50 emails. Tag it in Organize to group it with your other feeds.',
      'Confirmation emails arrive as posts: open one and tap the link to confirm.',
      'Delete a sender’s feed to stop its emails, and unsubscribe at the newsletter too.',
      'Getting spam? Make a new address in Settings > Newsletters. Your feeds and tags stay; only mail to the old address stops.',
    ],
  },
  {
    title: 'Video & YouTube',
    tips: [
      'Paste a YouTube channel link or @handle into Add feed.',
      'New videos appear in your list and play in the article.',
      'Scroll on while a video plays: it moves to a small player above the menu and keeps playing, even when you close the article.',
      'Picture in Picture in Safari on iPhone: tap full screen in the video, then the Picture in Picture button (or swipe home while it plays full screen). Not available in the Home Screen app yet.',
      'Open on YouTube continues the video in the YouTube app where you left off.',
    ],
  },
  {
    title: 'AI agents (MCP)',
    tips: [
      'Connect Claude Code, Cursor, Codex or another MCP client in Settings > MCP.',
      'Ask it to find, add and tag feeds, e.g. "Find 10 type design blogs and tag the ones I pick Type." or "Which of my feeds are quiet or broken?"',
      'Agents can add, edit and tag feeds, many at once (also sites without RSS, as web feeds), point out quiet or broken feeds, find and save posts, and export a backup. They can’t delete anything, read full posts or change your settings.',
      'Regenerate the token to disconnect your agents.',
    ],
  },
  {
    title: 'Chronological or Stacked',
    tips: [
      'Chronological shows every post, newest first.',
      'Stacked (Settings > Feed) shows one card per source, newest post on top, so busy sites don’t bury quiet ones.',
      'Tap "stack (N)" to see all posts from that source.',
      'Done with a source? Tap "Unsubscribe" at the bottom of one of its articles.',
    ],
  },
  {
    title: 'Slow or no connection',
    tips: [
      'Komorebi keeps your list and the articles you opened on this device, so it opens at once and also without a connection.',
      'The first posts of the list are loaded ahead, ready to read offline.',
      'Marking, saving and refreshing need a connection.',
      'Signing out removes everything kept on the device.',
    ],
  },
  {
    title: 'Gestures',
    tips: [
      'Pull down on the list — refresh feeds',
      'Swipe left or right on an open article — next/previous article (paused while zoomed in)',
      'Back (button, browser or swipe) — close the article',
    ],
  },
  {
    title: 'Keyboard shortcuts',
    tips: [
      '"r" — refresh feeds',
      '"+" — add a feed',
      '"a" — mark everything in the current view as read',
      '"j / n / ↓" — next article',
      '"k / p / ↑" — previous article',
      '"← →" — previous/next article (while reading)',
      '"m" — toggle the open article read/unread',
      '"s" — save or unsave the open article',
      '"d" — fetch the full text of the open article',
      '"esc" — go back one step: clear search, leave a panel or field, close the menu or filter list. On pages, return to the reader.',
    ],
  },
];

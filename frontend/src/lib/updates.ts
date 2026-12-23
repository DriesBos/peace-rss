/**
 * Update log shown on /updates. Newest first. Several entries can share a
 * date: give each its own feature-focused title and points.
 */
export type UpdateEntry = {
  /** dd.mm.yyyy */
  date: string;
  title: string;
  items: string[];
};

export const UPDATES: UpdateEntry[] = [
  {
    date: '23.12.2026',
    title: 'Donate in yen, euro or dollars',
    items: [
      'Donate picks your currency for you: yen, euro or dollars, with a ¥ € $ switch',
      'Pay by card, Apple Pay, Google Pay and more on Stripe’s own page, with the new Donate button',
    ],
  },
  {
    date: '22.12.2026',
    title: 'Opens faster, also without a connection',
    items: [
      'Your list is there the moment you open Komorebi, and updates right after',
      'Articles load before you tap them, so they open without a wait',
      'On a bad connection or none at all, the app still opens with the posts it loaded last',
      'Back after a while? The list refreshes by itself',
    ],
  },
  {
    date: '15.12.2026',
    title: 'More for your AI agent',
    items: [
      'Your AI agent can now follow a site without RSS as a web feed, just like Add feed does',
      'It shows you what it can follow on the page first, and only follows what you pick',
      'Agents can add and tag many feeds in one go, and point out feeds that went quiet or broke',
    ],
  },
  {
    date: '14.12.2026',
    title: 'A calmer menu',
    items: [
      'Tags and filters are smaller chips, so a cloud of tags reads at a glance',
      'Every panel uses the same three kinds of buttons, in the same places',
      'Delete asks for a second tap instead of a pop-up',
      'Adding a Bloomberg link now shows all its official feeds',
    ],
  },
  {
    date: '13.12.2026',
    title: 'Spot the feed you just added',
    items: [
      'Posts from a feed you added in the last day carry a small "New" pill in your accent colour',
      'After adding a feed, "Show posts" takes you straight to its posts',
    ],
  },
  {
    date: '12.12.2026',
    title: 'Simpler automatic tags',
    items: [
      'Posts from your newsletters get a Newsletter tag on their own',
      'The Audio tag now finds every podcast episode the player can play',
      'The Images and Long-form tags are gone, and articles no longer show a reading time',
    ],
  },
  {
    date: '12.12.2026',
    title: 'Articles look like Komorebi, whatever the site',
    items: [
      "A site's own colours, fonts and floating boxes no longer come along, so every post follows your theme",
      'Tap a footnote number to read the note right there, without jumping to the end',
      'Vimeo, Spotify, SoundCloud, Bandcamp and other players now show in the article',
      'Emoji and small icons stay in the line of text',
      'On wider screens the text column follows your type size, about 70 characters a line',
    ],
  },
  {
    date: '12.12.2026',
    title: 'A clearer Add feed',
    items: [
      'Paste any link as before, or pick what you want to follow: Website or blog, YouTube channel, Podcast, Substack or Medium, Newsletter',
      'Each choice tells you what to paste',
      'Find a podcast by typing its name, or paste its Apple Podcasts link',
    ],
  },
  {
    date: '12.12.2026',
    title: 'Newsletters in your reader',
    items: [
      'Get your own private email address in Add feed > Newsletter',
      'Sign up to newsletters with it: each sender shows up as a feed, with its last 50 emails',
      'Make a new address any time in Settings > Newsletters; the old one stops working',
    ],
  },
  {
    date: '12.12.2026',
    title: 'A Dusk theme, and new theme names',
    items: [
      'A new Dusk theme: black type on a soft mid-grey',
      'Themes are now called Auto, Day, Dusk, Evening and Night, and the theme button cycles through them in that order',
    ],
  },
  {
    date: '12.12.2026',
    title: 'Red photos in Night',
    items: [
      'In the Night theme, photos, thumbnails and videos turn red and black and a little darker, to match the text',
    ],
  },
  {
    date: '10.12.2026',
    title: 'No more double images in articles',
    items: [
      'Articles show the post as the site wrote it, so an image no longer appears twice',
      'Posts whose image only comes with the feed (like The Guardian) still show it at the top',
    ],
  },
  {
    date: '10.12.2026',
    title: 'Easier to read articles',
    items: [
      'Lists show their bullets and numbers again',
      'Quotes, image captions, footnotes and side notes are styled so they stand apart from the text',
      'Each article shows its reading time under the date',
      'Posts in other languages hyphenate in their own language and right-to-left posts read the right way',
    ],
  },
  {
    date: '10.12.2026',
    title: 'Videos keep playing while you read',
    items: [
      'YouTube videos play inside the article on iPhone instead of jumping to full screen',
      'Scroll on while a video plays and it moves to a small player above the menu',
      'It keeps playing when you close the article; tap its title to go back, or × to stop',
    ],
  },
  {
    date: '10.12.2026',
    title: 'Star is now Save',
    items: [
      'Starred posts are now called Saved, with a bookmark icon in the article footer',
      'The bookmark fills in once a post is saved; tap it again to unsave',
      'Find them under Organize > Saved',
      'Press "s" to save or unsave the open post',
    ],
  },
  {
    date: '09.12.2026',
    title: 'Tidier menu panels',
    items: [
      'In Organize the views and buttons stay put while only your feeds and tags scroll',
      'Filtering by tags? "Clear" next to Feeds shows every feed again',
      'Panel buttons are a little larger and easier to tap',
      'A small "?" next to MCP and Donate explains what they do',
    ],
  },
  {
    date: '09.12.2026',
    title: 'Clearer Add feed',
    items: [
      'Add feed now always shows the site’s RSS feeds before you subscribe, also when you paste a section like /reviews',
      'Each feed shows how many posts it had in the last year and when it last posted, so quiet feeds are easy to spot',
      'Only real feeds are listed: addresses that only look like feeds are gone',
      'Not the feed you want? "Create a web feed" sits right under the list',
      'Subscribe one feed at a time, then "Add another from …" for more from the same site',
    ],
  },
  {
    date: '08.12.2026',
    title: 'Tags in their own cloud',
    items: [
      'Tags now sit together in one tinted cloud, with Add tag inside it: in the article footer, the filter bar, and Add feed / Edit feed',
      'Every tag shows a # in front, so tags are easy to spot',
      'Add another tag to your filters right from the filter bar',
      'Edit feed can now make a new tag on the spot',
    ],
  },
  {
    date: '08.12.2026',
    title: 'Chronological list by default',
    items: [
      'New lists now show every post, newest first, so the sources you add appear right away',
      'Stacked (one card per source) is still one tap away under Menu > Settings > Feed',
      'Once one source fills your list, a one-time tip offers to try Stacked',
    ],
  },
  {
    date: '08.12.2026',
    title: 'Follow sites without a feed',
    items: [
      'Sites that don’t publish RSS can now be followed too: Add feed offers "Make a web feed" when it finds no feed',
      'Pick what to follow: a list on the page (new works, new posts) or changes to the page, and add more pages of the same site in one go',
      'Works on many portfolio sites that are built with JavaScript as well',
    ],
  },
  {
    date: '08.12.2026',
    title: 'Detect quiet feeds',
    items: [
      'A small red "!" in Organize marks feeds with no new posts for over a month',
      'Tap it to open the site or delete the feed',
    ],
  },
  {
    date: '07.12.2026',
    title: 'Accent colour option added',
    items: [
      'Choose the accent colour under Menu > Settings > Accent: Blue, Purple, Pink, Orange, Yellow or Green, the macOS accent colours',
      'Light and dark themes each get a matching shade; Night stays red',
      'Green is the default',
    ],
  },
  {
    date: '07.12.2026',
    title: 'Improved blank state',
    items: [
      'New accounts open on "Nothing to read yet." with a short explanation instead of an empty list',
      'The menu pulses softly and opens on Get started: add your first source, import a backup or connect your AI agent',
      'Search and Organize appear once you follow your first feed',
      'With feeds but nothing new, the list now says "All caught up."',
    ],
  },
  {
    date: '07.12.2026',
    title: 'Podcasts and audio player',
    items: [
      'Better podcast support: posts with an audio file now get a player in the article',
      'See where you are, the total time, skip back and forward, and change the speed',
      'A mini player above the menu keeps playing while you browse, with a shortcut back to the episode',
    ],
  },
  {
    date: '07.12.2026',
    title: 'MCP for AI agents',
    items: [
      'Let your AI agent (Claude Code, Cursor, Codex) find feeds, add them and tag them for you',
      'Copy the server URL and your token under Menu > Settings > MCP',
      'Agents can add and tag feeds but never delete anything',
    ],
  },
  {
    date: '06.12.2026',
    title: 'New menu',
    items: [
      'One floating menu in the bottom-right corner that morphs open and closed',
      'Organize, Info and Settings all live in that one menu',
      'Search your posts straight from the menu',
      'Active filters gather in a Filters bar at the top of the list',
      'Each theme has its own icon; tap to cycle System, Light, Dark and Night',
      'Articles open as pages with a back button in the menu',
    ],
  },
  {
    date: '05.12.2026',
    title: 'Stacked list',
    items: [
      'New stacked list: one card per source with its newest post, so busy feeds no longer bury quieter ones',
      'Tap "stack (N)" to see all posts from that source',
      'Switch between Stacked and Chronological under Menu > Theme',
    ],
  },
  {
    date: '05.12.2026',
    title: 'Authentication overhaul',
    items: [
      'Moved to a new sign-in system that runs on our own server',
      'Stay signed in for 90 days, renewed every time you use the app',
    ],
  },
  {
    date: '05.12.2026',
    title: 'Magic link signup',
    items: [
      'Sign up and sign in with a link sent to your email, no password needed',
      'In the home-screen app, paste the link into the sign-in field',
    ],
  },
  {
    date: '21.03.2026',
    title: 'Theming and minor fixes',
    items: [
      'Added komorebi effect as an option',
      'Improved menu and page animation effect',
      'Increased touch surface of buttons',
    ],
  },
  {
    date: '20.03.2026',
    title: 'Caching fixes and new options',
    items: [
      'Resolved issues with caching.',
      'Added type family "Newspaper"',
      'Added font sizing option',
      '"Dark" theme shows wider content on mobile, using screen border as padding',
    ],
  },
  {
    date: '01.02.2026',
    title: 'Application launch',
    items: ['Application launch.'],
  },
];

/** Entries grouped by date, keeping the log's order. */
export function updatesByDate(): { date: string; entries: UpdateEntry[] }[] {
  const groups: { date: string; entries: UpdateEntry[] }[] = [];
  for (const entry of UPDATES) {
    const last = groups[groups.length - 1];
    if (last && last.date === entry.date) last.entries.push(entry);
    else groups.push({ date: entry.date, entries: [entry] });
  }
  return groups;
}

/** "Today" when the newest entry is from today (local time), else "dd.mm". */
export function lastUpdateLabel(now: Date = new Date()): string {
  const latest = UPDATES[0]?.date;
  if (!latest) return '';
  const [dd, mm, yyyy] = latest.split('.').map(Number);
  if (
    dd === now.getDate() &&
    mm === now.getMonth() + 1 &&
    yyyy === now.getFullYear()
  ) {
    return 'Today';
  }
  return latest.slice(0, 5);
}

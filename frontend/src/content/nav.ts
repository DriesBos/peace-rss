/**
 * Copy for the menu panels: Add feed (every step), Edit, Organize, Settings
 * (backup, MCP) and Support. Every string here is listed on /dev/copy (dev
 * only) for QA. Text with a value in it is a function.
 */
export const navCopy = {
  /** The tag cloud (TagCloud.tsx): footer, filter bar, Add/Edit feed. */
  tagCloud: {
    label: 'Tags',
    chooseLabel: 'Choose tags',
    heading: 'Tags',
    addTag: 'Add tag',
    newTag: 'New tag',
    clear: 'Clear',
    done: 'Done',
  },
  /** Accessible name of the open filter bar's cloud. */
  filterCloudLabel: 'Active filters',
  addFeed: {
    thisSite: 'this site',
    ThisSite: 'This site',

    // Step 1: the address.
    title: 'Add feed',
    fieldLabel: 'Website, feed or YouTube channel',
    placeholder: 'example.com',
    searching: 'Searching…',
    continue: 'Continue',
    hints: [
      'A site or blog: theguardian.com',
      'A feed link, often ending in /feed or .xml',
      'A YouTube channel or @handle',
      'A Medium profile or Substack newsletter',
    ],

    // Step 2a: several feeds, or one that doesn't match the address.
    choose: {
      title: 'Choose a feed',
      single: 'Is this the right feed?',
      singleBody: 'Nothing matched that exact address. This is the closest feed on the site.',
      many: (site: string, count: number) => `${site} has ${count} feeds`,
      manyBody: 'Pick the one you want to follow.',
      untitled: 'Untitled feed',
      loading: 'Loading…',
      subscribe: 'Subscribe',
      subscribeTo: (title: string) => `Subscribe to ${title}`,
    },

    // Step 2b: it didn't work.
    notAdded: {
      title: 'Not added',
      pickAnother: 'Pick another feed',
      tryAnother: 'Try another address',
    },
    errors: {
      enterUrl: 'Enter a feed URL.',
      noFeedsOn: (site: string) => `Couldn't find any feeds on ${site}. The site may not publish one.`,
      addFeed: 'Failed to add feed',
      readPage: "Couldn't read this page.",
      makeWebFeed: "Couldn't make this web feed.",
      undo: "Couldn't undo. Remove the feed in Organize.",
      tagsNotSaved: "Feed added, but tags weren't saved.",
      tagsNotSavedBecause: (reason: string) => `Feed added, but tags weren't saved: ${reason}`,
    },

    // Step 2b without a feed anywhere: offer a web feed.
    noFeed: {
      title: 'No feed here',
      heading: (site: string) => `${site} has no feed Komorebi can read.`,
      body: 'Komorebi can make one from the page itself: a new post for each new item in a list, or each time the page changes.',
      tryAnother: 'Try another address',
      readingPage: 'Reading page…',
      make: 'Make a web feed',
    },

    // Step 2c: what can be followed on a page without a feed.
    webFeed: {
      title: 'Make a web feed',
      whatToFollow: (site: string) => `What to follow on ${site}`,
      whatToFollowBody: 'Each one becomes its own feed. Pick more than one to follow them all.',
      scripted: 'This site is built with JavaScript',
      scriptedBody:
        "Its pages stay empty until a browser runs the site's code, so Komorebi can't read them. Try another page of the site, or ask the site for an RSS feed.",
      nothing: 'Nothing to follow on this page',
      nothingBody: "Komorebi didn't find a list of posts or enough text here. Try another page of the site.",
      pageScripted: ': built with JavaScript, nothing Komorebi can read',
      pageNothing: ': nothing to follow here',
      alsoOn: (site: string) => `Also on ${site}`,
      showPage: (page: string) => `Show what to follow on ${page}`,
      watchDetail: 'A new post each time the page’s text changes',
      listDetail: (count: number) =>
        `${count} ${count === 1 ? 'item' : 'items'} now · a new post for each new one`,
      fromSiteData: ' · from the site’s data',
      loading: 'Loading…',
      follow: 'Follow',
      followCount: (count: number) => `Follow ${count}`,
      readingPage: 'Reading page…',
    },

    // Step 3: subscribed.
    added: {
      title: 'Feed added',
      subscribedTo: (name: string) => `Subscribed to ${name}`,
      thisFeed: 'this feed',
      newPostsShow: 'New posts will show up in your list.',
      /** "~4 posts a year", "~3 posts a week". */
      postingRate: (count: number, per: 'day' | 'week' | 'month' | 'year') =>
        `~${count} ${count === 1 ? 'post' : 'posts'} a ${per}`,
      /** Days since the newest post; `date` is shown after a year. */
      lastPost: (days: number, date: string) => {
        if (days === 0) return 'Last post today';
        if (days === 1) return 'Last post yesterday';
        if (days < 30) return `Last post ${days} days ago`;
        if (days < 365) {
          const months = Math.round(days / 30);
          return `Last post ${months} ${months === 1 ? 'month' : 'months'} ago`;
        }
        return `Last post ${date}`;
      },
      addTags: 'Add tags (optional)',
      noTagsHint: 'Group feeds under a tag, like News or Design, to filter your list later.',
      newTagLabel: 'New tag',
      newTagPlaceholder: 'Tag name',
      cancel: 'Cancel',
      adding: 'Adding…',
      addTag: 'Add tag',
      undo: 'Undo',
      saving: 'Saving…',
      done: 'Done',
    },
  },

  edit: {
    tag: 'Tag',
    feed: 'Feed',
    confirmDeleteTag: 'Delete this tag? Feeds and posts keep existing, they only lose the tag.',
    confirmDeleteFeed: 'Are you sure you want to delete this feed?',
    confirmDeleteNamed: (title: string) => `Delete ${title}?`,
  },

  backup: {
    fileEmpty: 'That backup file is empty.',
    fileTooBig: 'Choose a backup file (.opml) no larger than 5 MB.',
    imported: 'Subscriptions imported. Articles may take a moment to arrive; refresh feeds to check.',
    importFailed: 'Could not import subscriptions.',
    exportFailed: 'Could not export subscriptions.',
  },

  mcp: {
    copied: (what: string) => `${what} copied`,
    copyFailed: 'Could not copy. Select the text and copy it by hand.',
    loadTokenFailed: 'Could not load the token.',
    loadingToken: 'Loading token…',
    regenerated: 'Token regenerated. Update it in your agents.',
    regenerateFailed: 'Could not make a new token.',
  },

  /** The tip form; `landing` is the variant in the landing page's modal. */
  support: {
    paymentFailed: 'Payment failed. Try again.',
    thanksToast: 'Thank you for supporting Komorebi.',
    thanksToastLanding: 'Thank you for your donation.',
    thanks: 'Thank you.',
    processing: 'Your payment is still processing. Nothing more to do here.',
    keepsFree: 'Your support keeps Komorebi free, quiet and without ads.',
    keepsFreeLanding: 'Your donation keeps Komorebi free, quiet and without ads.',
    notSetUp: 'Support isn’t set up yet.',
    notSetUpLanding: 'Donations aren’t set up yet.',
    noWallet: 'Apple Pay or Google Pay isn’t available on this device.',
    oneTime: (amount: string) => `${amount}, one time`,
    enterAmount: 'Enter an amount',
  },

  /** The menu itself: tabs, search row, theme button, open/close. */
  menu: {
    navLabel: 'Main',
    openMenu: 'Open menu',
    closeMenu: 'Close menu',
    addFirstSource: 'Add your first source',
    getStarted: 'Get started',
    organize: 'Organize',
    info: 'Info',
    settings: 'Settings',
    searchPlaceholder: 'Search…',
    searchLabel: 'Search posts',
    clearSearch: 'Clear search',
    switchTheme: (theme: string) => `Theme: ${theme}. Switch theme`,
    back: 'Back',
    edit: 'Edit',
    moreFor: (label: string) => `More for ${label}`,
  },

  search: {
    searching: 'Searching…',
    noResults: 'No posts found.',
  },

  /** Settings tab rows and their option labels. */
  settings: {
    feed: 'Feed',
    typography: 'Typography',
    typeSize: 'Type size',
    menu: 'Menu',
    accent: 'Accent',
    accentLabel: 'Accent colour',
    backup: 'Backup',
    import: 'Import',
    importing: 'Importing…',
    export: 'Export',
    exporting: 'Exporting…',
    mcp: 'MCP',
    account: 'Account',
    chooseBackupFile: 'Choose a feed backup file (.opml)',
    email: 'Email',
    signOut: 'Sign out',
    signingOut: 'Signing out…',
    options: {
      listLayout: { stacked: 'Stacked', chronological: 'Chronological' },
      typeSize: { default: 'Default', larger: 'Larger' },
      navStyle: { glass: 'Glass', dark: 'Dark' },
      fontFamily: { 'sans-serif': 'Sans Serif', serif: 'Serif' },
      theme: { system: 'System', light: 'Light', dark: 'Dark', night: 'Night' },
      accent: {
        blue: 'Blue',
        purple: 'Purple',
        pink: 'Pink',
        orange: 'Orange',
        yellow: 'Yellow',
        green: 'Green',
      },
    },
  },

  /** "Get started" tab, while the account has no feeds. */
  start: {
    importBackup: 'Import a backup (.opml)',
    importing: 'Importing…',
    connectAgent: 'Connect your AI agent',
    howItWorks: 'How Komorebi works',
  },

  /** Info tab. */
  info: {
    updates: 'Updates',
    tips: 'Tips',
    about: 'About',
    feedback: 'Feedback',
    feedbackSent: 'Thanks!',
    contact: 'Contact',
    instagram: 'Instagram',
    donate: 'Donate',
    terms: 'Terms',
    privacy: 'Privacy',
  },

  /** Organize tab (NavTagsPanel). */
  organize: {
    views: { all: 'All', unread: 'Unread', starred: 'Starred' },
    sort: 'Sort',
    sortOptions: { az: 'A–Z', newest: 'Newest' },
    allFeeds: 'All feeds',
    showEveryFeed: 'Show every feed',
    addFeed: 'Add feed',
    showOnly: (feed: string) => `Show only ${feed}`,
    groupWithTags: 'Group your feeds with tags',
    newTag: 'New tag',
    tagName: 'Tag name',
    adding: 'Adding…',
    addTag: 'Add tag',
    untagged: 'Untagged',
    automaticTags: 'Automatic tags',
    inactive: {
      noPostsInMonth: 'No new posts in over a month.',
      noPostsSince: (date: string) => `No new posts since ${date}.`,
      mayHaveStopped: 'It may have stopped, or its address changed.',
      openSite: 'Open site',
      delete: 'Delete',
    },
  },

  /** Edit feed / tag panel labels. */
  editForm: {
    name: 'Name',
    title: 'Title',
    feedUrl: 'Feed URL',
    deleteTag: 'Delete tag',
    deleteFeed: 'Delete feed',
    saving: 'Saving…',
    save: 'Save',
  },

  /** MCP panel labels and the setup prompt pasted into an agent. */
  mcpPanel: {
    title: 'MCP',
    intro: 'Give your AI agent access to add and edit feeds. Paste the setup prompt into your agent.',
    serverUrl: 'Server URL',
    token: 'Token',
    setupPrompt: 'Setup prompt',
    setupPromptValue: 'Paste into your agent',
    copyLabel: (label: string) => `Copy ${label}`,
    regenerating: 'Regenerating…',
    confirmRegenerate: 'Confirm: regenerate',
    regenerate: 'Regenerate token',
    prompt: (serverUrl: string, token: string) =>
      [
        'Connect to my Komorebi Reader (RSS reader) MCP server so you can manage my feeds.',
        `Server URL: ${serverUrl} (remote MCP, Streamable HTTP)`,
        `Auth header: Authorization: Bearer ${token}`,
        `In Claude Code: claude mcp add -s user --transport http komorebi ${serverUrl} --header "Authorization: Bearer ${token}"`,
        'You can add and edit feeds, create and rename tags, star posts and export an OPML backup. You cannot delete anything.',
        'When connected, show me my feeds and tags, then ask what kind of feeds I want you to find.',
      ].join('\n'),
  },

  /** The filter bar at the top of the list. */
  filterBar: {
    filters: 'Filters',
    removeFilter: (label: string) => `Remove filter ${label}`,
    clearAllLabel: 'Clear all filters',
    clear: 'clear',
  },

  /** The card under an open article. */
  articleFooter: {
    tags: 'Tags',
    fetchingSource: 'Fetching source…',
    sourceFetched: 'Source fetched',
    retrySource: 'Retry source',
    fetchSource: 'Fetch source',
    sourceLink: 'Source link',
    markRead: 'Mark as read',
    markUnread: 'Mark as unread',
    prev: 'Prev',
    next: 'Next',
  },

  miniPlayer: {
    label: 'Audio player',
    play: 'Play',
    pause: 'Pause',
    openEpisode: 'Open the episode',
    titleOpenEpisode: (title: string) => `${title}, open the episode`,
    close: 'Close player',
  },

  /** Support form labels (messages are under `support`). */
  supportForm: {
    intro:
      'Komorebi is free, without ads, made by one person. If it gives you calmer reading, you can chip in once. No account, no subscription.',
    amount: 'Amount',
    other: 'Other',
    amountInEuro: (min: number, max: number) => `Amount in euro, €${min} to €${max}`,
    chooseAmount: (min: number, max: number) => `Choose an amount from €${min} to €${max}.`,
  },
} as const;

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
    /** Opens a cloud for picking tags (filter bar, article footer). */
    edit: 'Edit',
    /** Opens the field that creates a tag (Organize, Add feed, Edit feed). */
    newTag: 'New tag',
    tagName: 'Tag name',
    cancel: 'Cancel',
    createTag: 'Create tag',
    creating: 'Creating…',
    done: 'Done',
  },
  /** Accessible name of the open filter bar's cloud. */
  filterCloudLabel: 'Active filters',
  addFeed: {
    thisSite: 'this site',
    ThisSite: 'This site',

    // Step 1: one field for any link, and a list of source types under it.
    title: 'Add feed',
    linkLabel: 'Link',
    linkPlaceholder: 'Paste any link',
    orChoose: 'Or choose',
    /** Rows under the field. Each opens its own step (newsletter: the address). */
    sources: {
      website: {
        title: 'Website or blog',
        fieldLabel: 'Website address',
        placeholder: 'example.com',
        hint: 'We’ll find its RSS feed. No feed? We can make one from the page.',
      },
      youtube: {
        title: 'YouTube channel',
        fieldLabel: 'Channel',
        placeholder: '@handle or channel link',
        hint: 'Copy it from the channel page or its Share button.',
      },
      podcast: {
        title: 'Podcast',
        fieldLabel: 'Podcast',
        placeholder: 'Podcast name or link',
        searching: 'Searching…',
        noResults: 'No podcasts found. Try another name or paste its link.',
        spotify: 'Spotify doesn’t share podcast feeds. Try the show’s name.',
        resultsLabel: 'Podcasts',
        pick: (title: string) => `Follow ${title}`,
      },
      substack: {
        title: 'Substack or Medium',
        fieldLabel: 'Publication or profile',
        placeholder: 'name.substack.com',
        hint: 'Paste the publication or profile link. You follow it like any feed, no email needed.',
      },
      newsletter: {
        title: 'Newsletter',
      },
    },

    // Address step (the "couldn't add" step keeps the help card below).
    fieldLabel: 'Address',
    /** The help mark after the field label; the card lists `hints` under `helpText`. */
    helpLabel: 'What can I add?',
    helpText: 'Paste any of these:',
    placeholder: 'example.com',
    searching: 'Searching…',
    continue: 'Continue',
    hints: ['• A website or blog', '• A feed link', '• A YouTube channel', '• A Substack or Medium page'],

    // Step 2: every real feed on the page and the site, with its activity.
    choose: {
      title: 'Choose a feed',
      heading: (site: string, count: number) =>
        count === 1 ? `1 feed on ${site}` : `${count} feeds on ${site}`,
      body: 'Pick one to follow.',
      none: 'No RSS feed found',
      sectionFound: (path: string) => `RSS for ${path}`,
      sectionNone: 'No RSS feed found',
      blocked: (site: string) => `${site} blocks feed readers`,
      blockedBody: 'Paste a link to one of its feeds instead, if it has one.',
      webFeedChoice: 'Create web feed',
      webFeedTag: 'WEB',
      otherFeeds: (site: string) => `Other feeds on ${site}`,
      wholeSite: 'whole site',
      untitled: 'Untitled feed',
      following: 'Following',
      more: (count: number) => `More (${count})`,
      readingPage: 'Reading page…',
      loading: 'Loading…',
      subscribe: 'Subscribe',
      continue: 'Continue',
    },

    /** A feed's or list's activity before subscribing, on one line: "12 posts last year · Last: 7 Dec ’26". */
    activity: {
      postsLastYear: (count: number, capped: boolean) =>
        count === 0
          ? 'No posts last year'
          : `${count}${capped ? '+' : ''} ${count === 1 && !capped ? 'post' : 'posts'} last year`,
      latest: (date: string) => `Last: ${date}`,
      Latest: (date: string) => `Last: ${date}`,
      unknown: 'Activity unknown: the site didn’t answer',
      blocked: 'The site blocks feed readers, so subscribing may not work',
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
      addFeed: "Couldn't add feed.",
      readPage: "Couldn't read this page.",
      makeWebFeed: "Couldn't make this web feed.",
      undo: "Couldn't undo. Remove the feed in Organize.",
      tagsNotSaved: "Feed added, but tags weren't saved.",
      tagsNotSavedBecause: (reason: string) => `Feed added, but tags weren't saved: ${reason}`,
    },

    // Step 2c: what can be followed on a page without a feed.
    webFeed: {
      title: 'Create a web feed',
      whatToFollow: (site: string) => `What to follow on ${site}`,
      whatToFollowBody: 'Pick one to follow. Each becomes its own feed.',
      scripted: 'This site is built with JavaScript',
      scriptedBody:
        "Its pages load with JavaScript, which Komorebi can't read. Try another page, or ask the site for an RSS feed.",
      nothing: 'Nothing to follow on this page',
      nothingBody: "No list of posts or enough text found. Try another page.",
      pageScripted: ': built with JavaScript, can’t be read',
      pageNothing: ': nothing to follow here',
      alsoOn: (site: string) => `Also on ${site}`,
      showPage: (page: string) => `Show what to follow on ${page}`,
      watchDetail: 'A new post each time the page’s text changes',
      itemsOnPage: (count: number) => `${count} ${count === 1 ? 'item' : 'items'} on the page`,
      fromSiteData: 'From the site’s data',
      loading: 'Loading…',
      subscribe: 'Subscribe',
      readingPage: 'Reading page…',
    },

    // Step 3: subscribed.
    added: {
      title: 'Feed added',
      subscribedTo: (name: string) => `Subscribed to ${name}`,
      thisFeed: 'this feed',
      newPostsShow: 'New posts appear in your list.',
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
      addTags: 'Add tags',
      noTagsHint: 'Use tags like News or Design to filter your list.',
      undo: 'Undo',
      /** Saves the tags, closes the menu and lists only this feed's posts. */
      showPosts: 'Show posts',
      saving: 'Saving…',
      done: 'Done',
    },
  },

  edit: {
    tag: 'Tag',
    feed: 'Feed',
  },

  backup: {
    fileEmpty: 'That backup file is empty.',
    fileTooBig: 'Choose an .opml file under 5 MB.',
    imported: 'Feeds imported. New posts can take a few minutes.',
    importFailed: "Couldn't import feeds.",
    exportFailed: "Couldn't export feeds.",
  },

  mcp: {
    copied: (what: string) => `${what} copied`,
    copyFailed: "Couldn't copy. Select the text and copy it manually.",
    loadTokenFailed: "Couldn't load the token.",
    loadingToken: 'Loading token…',
    regenerated: 'New token made. Update it in your agents.',
    regenerateFailed: "Couldn't make a new token.",
  },

  /** The donation form; `landing` is the variant in the landing page's modal. */
  support: {
    paymentFailed: 'Payment failed. Try again.',
    thanksToast: 'Thank you for your donation.',
    thanksToastLanding: 'Thank you for your donation.',
    thanks: 'Thank you.',
    processing: 'Payment is processing. Nothing else to do.',
    keepsFree: 'Your donation keeps Komorebi free and ad-free.',
    keepsFreeLanding: 'Your donation keeps Komorebi free and ad-free.',
    notSetUp: 'Donations aren’t set up yet.',
    notSetUpLanding: 'Donations aren’t set up yet.',
    /** The button to Stripe's hosted page (cards, Apple Pay, Google Pay…). */
    donateOnStripe: (amount: string | null) => (amount ? `Donate ${amount}` : 'Donate'),
    openingStripe: 'Opening Stripe…',
  },

  /** The menu itself: tabs, search row, theme button, open/close. */
  menu: {
    navLabel: 'Main',
    openMenu: 'Open menu',
    closeMenu: 'Close menu',
    addFirstSource: 'Add your first feed',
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
    backupHelpLabel: 'About Backup',
    backupHelp:
      'Your feed list as an OPML file.\n\nExport saves it. Import adds the feeds from an .opml file, also one from another reader.',
    import: 'Import',
    importing: 'Importing…',
    export: 'Export',
    exporting: 'Exporting…',
    mcp: 'MCP',
    newsletters: 'Newsletters',
    account: 'Account',
    devTools: 'Dev tools',
    chooseBackupFile: 'Choose a feed backup file (.opml)',
    email: 'Email',
    signOut: 'Sign out',
    signingOut: 'Signing out…',
    options: {
      listLayout: { stacked: 'Stacked', chronological: 'Chronological' },
      typeSize: { default: 'Default', larger: 'Larger' },
      navStyle: { glass: 'Glass', dark: 'Dark' },
      fontFamily: { 'sans-serif': 'Sans Serif', serif: 'Serif' },
      theme: { system: 'Auto', light: 'Day', grey: 'Dusk', dark: 'Evening', night: 'Night' },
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
    views: { all: 'All', unread: 'Unread', starred: 'Saved' },
    sort: 'Sort',
    sortOptions: { az: 'A–Z', za: 'Z–A', newest: 'Newest', oldest: 'Oldest' },
    feeds: 'Feeds',
    clearTags: 'Clear',
    clearTagsLabel: 'Clear tag filter, show every feed',
    addFeed: 'Add feed',
    showOnly: (feed: string) => `Show only ${feed}`,
    groupWithTags: 'Group your feeds with tags',
    groupWithTagsHint:
      'Create a tag like News or Design, then add feeds to it from a feed’s Edit. Tap tags here to filter your list.',
    untagged: 'Untagged',
    automaticTags: 'Automatic tags',
    inactive: {
      noPostsYet: 'No posts since you followed it.',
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
    /** Second tap of Delete (no browser dialog). */
    confirmDeleteTag: 'Delete tag?',
    confirmDeleteFeed: 'Delete feed?',
    saving: 'Saving…',
    save: 'Save',
  },

  /** Newsletters panel (Add feed and Settings): the user's private address. */
  newsletters: {
    title: 'Newsletters',
    /** Add feed > Newsletter: under the address. */
    howItWorks: 'Sign up to newsletters with this address. Each sender becomes a feed.',
    /** The "?" after the Newsletter title in Add feed. */
    stepHelpLabel: 'About newsletters',
    stepHelp:
      '• Email subscriptions will show up as a feed in the Organize tab.\n• Getting spam? Make a new address in Settings > Newsletters',
    /** Settings > Newsletters, above New address. */
    newAddressNote: 'A new address keeps your feeds, posts and tags. Only mail to the old address stops.',
    helpLabel: 'About newsletters',
    intro:
      'Subscribe to newsletters with this address. Each sender becomes a feed, with the last 50 emails.\n\nDelete a sender’s feed to stop its emails here. Unsubscribe at the newsletter too.',
    address: 'Your address',
    /** Named in the copied toast: "Address copied". */
    copyName: 'Address',
    loading: 'Loading address…',
    loadFailed: "Couldn't load your address.",
    newAddress: 'New address',
    confirmNewAddress: 'Confirm new address',
    making: 'Making…',
    made: 'New address made. The old one no longer works.',
    makeFailed: "Couldn't make a new address.",
  },

  /** MCP panel labels and the setup prompt pasted into an agent. */
  mcpPanel: {
    title: 'MCP',
    intro: 'Let an AI agent add and edit your feeds. Paste the setup prompt into it.',
    helpLabel: 'About MCP',
    serverUrl: 'Server URL',
    token: 'Token',
    setupPrompt: 'Setup prompt',
    setupPromptValue: 'Paste into your agent',
    copyLabel: (label: string) => `Copy ${label}`,
    regenerating: 'Regenerating…',
    confirmRegenerate: 'Confirm regenerate',
    regenerate: 'Regenerate token',
    prompt: (serverUrl: string, token: string) =>
      [
        'Connect to my Komorebi Reader (RSS reader) MCP server so you can manage my feeds.',
        `Server URL: ${serverUrl} (remote MCP, Streamable HTTP)`,
        `Auth header: Authorization: Bearer ${token}`,
        `In Claude Code: claude mcp add -s user --transport http komorebi ${serverUrl} --header "Authorization: Bearer ${token}"`,
        'You can add and edit feeds (several at once), follow sites without RSS as web feeds (show me the options first), tag many feeds at once, spot quiet or broken feeds, create and rename tags, save posts and export an OPML backup. You cannot delete anything.',
        'When connected, show me my feeds and tags, then ask what kind of feeds I want you to find.',
      ].join('\n'),
  },

  /** The filter bar at the top of the list. */
  filterBar: {
    filters: 'Filters',
    removeFilter: (label: string) => `Remove filter ${label}`,
    clearAllLabel: 'Clear all filters',
    clear: 'Clear',
  },

  /** The card under an open article. */
  articleFooter: {
    tags: 'Tags',
    editTags: 'Edit',
    filterByTag: (tag: string) => `Show only #${tag} in the feed`,
    fetchingSource: 'Loading the full article from the source…',
    sourceFetched: 'Full article loaded from the source',
    retrySource: 'Retry source',
    source: 'Source',
    sourceLink: 'Source link',
    save: 'Save',
    saved: 'Saved',
    markRead: 'Mark as read',
    markUnread: 'Mark as unread',
    unsubscribe: 'Unsubscribe',
    unsubscribing: 'Unsubscribing…',
    confirmUnsubscribe: (title?: string) =>
      title ? `Unsubscribe from ${title}?` : 'Unsubscribe from this feed?',
    prev: 'Prev',
    next: 'Next',
  },

  miniPlayer: {
    label: 'Audio player',
    play: 'Play',
    pause: 'Pause',
    openEpisode: 'Open episode',
    titleOpenEpisode: (title: string) => `${title}, open the episode`,
    close: 'Close player',
  },

  /** YouTube video docked above the menu (components/VideoLayer). */
  videoPlayer: {
    label: 'Video player',
    openArticle: 'Open article',
    titleOpenArticle: (title: string) => `${title}, open the article`,
    close: 'Close video',
  },

  /** Support form labels (messages are under `support`). */
  supportForm: {
    intro:
      'Komorebi is a work in progress that is built by one person. It’s free and ad-free. If you enjoy reading here, support it with a donation.',
    amount: 'Amount',
    other: 'Other',
    currency: 'Currency',
    amountIn: (currency: string, min: string, max: string) => `Amount in ${currency}, ${min} to ${max}`,
    chooseAmount: (min: string, max: string) => `Choose an amount from ${min} to ${max}.`,
    chooseAmountFirst: 'Choose an amount first.',
  },
} as const;

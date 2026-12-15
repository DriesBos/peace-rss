/**
 * Error and status messages the API routes send back, which the app shows
 * in its panels and toasts (and MCP agents read). Listed on /dev/copy (dev
 * only). Text with a value in it is a function. Log-only labels (the
 * `context` of apiErrorResponse, console lines) stay in the routes.
 */
export const apiCopy = {
  generic: {
    internal: 'Something went wrong. Try again.',
    unauthorized: 'Unauthorized',
    notProvisioned: 'Not provisioned. Call /api/bootstrap first.',
    invalidJson: 'Invalid JSON body',
    invalidBody: 'Invalid request body',
    invalid: (label: string) => `Invalid ${label}`,
    tooManyTries: 'Too many tries. Wait a few minutes.',
    enterValidEmail: 'Enter a valid email address.',
  },

  account: {
    createUserFailed: 'Failed to create Miniflux user',
    createKeyFailed: 'Failed to create API key',
    saveTokenFailed: 'Failed to save user token',
  },

  entries: {
    invalidIds: 'Missing or invalid entry_ids',
    invalidStatus: 'Invalid status',
    expectedTagToggle: 'Expected { tag_id, on }',
    notFound: 'Entry not found',
    entryOrTagNotFound: 'Entry or tag not found',
  },

  feeds: {
    invalidId: 'Invalid feed ID',
    invalidCategoryId: 'Invalid category ID',
    categoryManaged: (title: string) => `${title} category is managed automatically.`,
    notFound: 'Feed not found',
  },

  /** POST /api/feeds/create: the Add feed panel shows these. */
  addFeed: {
    urlRequired: 'feed_url or selected_feed_url is required',
    thisSite: 'this site',
    failed: (site: string) => `Couldn't add a feed from ${site}. Try again, or paste the feed's address.`,
    alreadySubscribed: "You're already subscribed to this feed.",
    noFeeds: (site: string) => `Couldn't find any feeds on ${site}. The site may not publish one.`,
    unreachable: (Site: string) =>
      `${Site} didn't respond or blocked the request. Try later, or paste the feed's address.`,
  },

  /** Web feeds: following sites without RSS. */
  podcasts: {
    busy: 'Podcast search is busy. Try again in a minute, or paste the show’s link.',
    searchFailed: "Couldn't search podcasts. Paste the show’s link instead.",
  },

  webFeeds: {
    urlRequired: 'url is required',
    readFailed: "Couldn't read this page. Try again later.",
    ruleRequired: 'page_url and a valid rule are required',
    limit: (max: number) => `You can follow up to ${max} sites without a feed. Delete one to add another.`,
    alreadyFollowing: "You're already following this.",
    nothingToFollow: "Nothing to follow on this page. Try another page.",
    setupFailed: "Couldn't set up this web feed. Try again later.",
    robots: "This site blocks feed readers on this page.",
    blocked: "This address can't be followed.",
    unreachable: "This site didn't respond or blocked the request. Try again later.",
    notAWebPage: "This address isn't a web page Komorebi can read.",
    changesLabel: 'Changes to this page',
    linksLabel: 'Links on this page',
    // Shown on a web feed whose last check failed.
    noTextToWatch: 'The page has no text to watch.',
    listGone: 'The followed list is no longer on the page.',
    unreadable: "Couldn't read the page.",
    tooLarge: 'Page is too large',
    notAWebAddress: 'Not a web address',
    notAllowed: 'This address is not allowed',
    siteAnswered: (status: number) => `The site answered ${status}`,
    tooManyRedirects: 'Too many redirects',
    noResponse: "The site didn't respond",
  },

  tags: {
    nameRequired: 'Tag name is required',
    exists: 'A tag with this name already exists.',
    notFound: 'Tag not found',
    automatic: 'Automatic tags cannot be changed',
  },

  categories: {
    invalidId: 'Invalid category ID',
    managedNoEdit: 'This category is managed automatically and cannot be edited.',
    managedNoDelete: 'This category is managed automatically and cannot be deleted.',
    managed: 'This category is managed automatically.',
    titleRequired: 'title is required',
    reserved: 'This category title is reserved.',
  },

  opml: {
    missingFile: 'Missing OPML file in form field "file".',
    empty: 'OPML file is empty.',
    tooLarge: 'OPML file is too large.',
    imported: 'Feeds imported.',
    importFailed: "Couldn't import the OPML file.",
    exportFailed: "Couldn't export OPML.",
  },

  feedback: {
    rateLimited: 'Too many messages. Try again in an hour.',
    writeMore: 'Message is too short.',
    tooLong: (max: number) => `Keep it under ${max} characters.`,
    notSetUp: 'Feedback isn’t set up yet. Email hello@driesbos.com instead.',
    notSent: 'Your message didn’t send. Try again in a moment.',
  },

  support: {
    chooseAmount: (min: number, max: number) => `Choose an amount from €${min} to €${max}.`,
    startFailed: "Couldn't start the payment. Try again.",
  },

  /** /api/mcp and the agent tools: read by AI agents, not people. */
  mcp: {
    originNotAllowed: 'Origin not allowed',
    missingToken: 'Missing token. Copy yours in Komorebi Reader: Menu > Settings > MCP.',
    invalidToken: 'Invalid token. It may have been replaced: copy the current one from Menu > Settings > MCP.',
    parseError: 'Parse error',
    urlRequired: 'url is required',
    urlScheme: 'url must start with http:// or https://',
    tooManyTags: 'Use at most 20 tags',
    severalFeeds: 'This page has several feeds. Call add_feed again with one of the candidate URLs.',
    noReadableFeed: (url: string) =>
      `No readable RSS or Atom feed at ${url}. Try discover_feed on the site's home page, or look for a /feed, /rss or /atom.xml URL.`,
    noFeedTryWebFeed: (url: string) =>
      `No RSS or Atom feed at ${url}, but it can be followed as a web feed (see web_feed). Show the user the options and call follow_web_feed with the ones they pick. Nothing was added.`,
    webFeedHowTo:
      'Show the user these options (label, examples, activity), then call follow_web_feed with page_url and the option numbers they pick. Never follow options they did not choose. Web feeds count toward the limit.',
    webFeedScripted:
      'This page is built by JavaScript and has nothing to follow. Try one of other_pages, or another page of the site.',
    webFeedNothing: 'Nothing to follow on this page. Try one of other_pages, or another page of the site.',
    webFeedOptions: 'options must be a list of 1 to 5 option numbers from discover_feed',
    webFeedOneTitle: 'title can only be given when following one option',
    webFeedNoOption: (index: number, count: number) =>
      count === 0
        ? `Option ${index} isn't on the page any more: nothing can be followed there now.`
        : `Option ${index} isn't on the page any more. Call discover_feed again: options now go from 0 to ${count - 1}.`,
    fetchFailed: 'The last refresh failed',
    feedIdList: 'feed_ids must be a list of 1 to 200 feed ids from list_feeds',
    feedList: 'feeds must be a list of 1 to 20 items, each with a url',
    addFailed: "Couldn't add this feed. Try again later.",
    titleEmpty: 'title cannot be empty',
    feedUrlScheme: 'feed_url must start with http:// or https://',
    nothingToChange: 'Give a title or a feed_url to change',
    feedUrlTaken: 'Another feed already uses this feed URL',
    minifluxRefused: 'Miniflux refused the change. Check the feed URL.',
    postNotFound: 'Post not found',
    required: (key: string) => `${key} is required`,
    tagList: (key: string) => `${key} must be a list of tag names`,
    mustBeId: (key: string) => `${key} must be an id`,
    mustBeText: (key: string) => `${key} must be text`,
    feedIdInvalid: 'feed_id must be a feed id',
    tagsRequired: 'tags is required',
    savedBoolean: 'saved must be true or false',
  },
} as const;

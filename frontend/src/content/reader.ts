/**
 * Copy for the reader: the post list, its empty states, error fallbacks and
 * toasts. Every string here is listed on /dev/copy (dev only) for QA.
 * Text with a value in it is a function, so the value can't be left out.
 */
export const readerCopy = {
  list: {
    emptyAccountTitle: 'Start building your feed',
    /** Body is split around a button that opens the menu. */
    emptyAccountBodyBefore: 'Add sites, blogs, podcasts or YouTube channels from ',
    emptyAccountBodyLink: 'the menu',
    emptyAccountBodyAfter: '.',
    noResults: 'No results.',
    noEntries: 'No posts.',
    noSaved: 'No saved posts.',
    allCaughtUp: 'All caught up.',
  },

  /** Shown when the server gives no message of its own. */
  errors: {
    loadMore: "Couldn't load more posts.",
    updateStatus: "Couldn't update read status.",
    markPageRead: "Couldn't mark posts as read.",
    toggleSave: "Couldn't update saved post.",
    provisioning: "Couldn't set up your account.",
    updateTags: "Couldn't update tags.",
    tagManaged: 'This tag is managed automatically.',
    createTag: "Couldn't create tag.",
    deleteTag: "Couldn't delete tag.",
    deleteFeed: "Couldn't delete feed.",
    updateTag: "Couldn't update tag.",
    updateFeed: "Couldn't update feed.",
  },

  toasts: {
    themeChanged: (label: string) => `${label} theme set.`,
    saveRemoved: 'Removed from saved.',
    saveRemoveError: "Couldn't update saved post.",
    feedRefreshing: 'Refreshing feeds…',
    feedRefreshed: 'Feeds refreshed.',
    feedRefreshFailed: "Couldn't refresh feeds.",
    articleMarked: 'Marked as read.',
    articleUnmarked: 'Marked as unread.',
    tagUpdated: 'Tag updated.',
    feedUpdated: 'Feed updated.',
    tagDeleted: 'Tag deleted.',
    feedDeleted: 'Feed deleted.',
    unsubscribed: (title?: string) => (title ? `Unsubscribed from ${title}.` : 'Unsubscribed.'),
    tagCreated: 'Tag created.',
    feedAdded: 'Feed added.',
    /** One-time tip once a single source floods the Chronological list. */
    stackedNudge: 'One source has 10+ posts. Switch to Stacked?',
    stackedNudgeAction: 'Switch',
  },

  /** Sample toasts on the /notifications style page. */
  toastDemo: {
    defaultToast: 'Saved to reading list.',
    descriptionTitle: 'Feed refreshed.',
    descriptionBody: 'Fetched 12 new items.',
    successToast: 'Tag renamed.',
    errorTitle: 'Could not save.',
    errorBody: 'Please try again.',
    actionTitle: 'Feed removed.',
    actionUndoLabel: 'Undo',
    actionUndoResult: 'Undo complete.',
    cancelTitle: 'Discard changes?',
    cancelLabel: 'Keep editing',
    cancelResult: 'Kept editing.',
    loadingTitle: 'Refreshing feeds...',
    loadingSuccess: 'Refresh complete.',
    promiseLoading: 'Syncing library...',
    promiseSuccess: 'Sync complete.',
    promiseError: 'Sync failed.',
    customTitle: 'Saved',
    customBody: 'Added to your "Read later" list.',
    buttons: {
      default: 'Default',
      description: 'With description',
      success: 'Success',
      error: 'Error',
      action: 'Action',
      cancel: 'Cancel',
      loading: 'Loading',
      promise: 'Promise',
      custom: 'Custom',
    },
  },

  /** The reader shell (ReaderApp): setup, status lines, filters, back. */
  app: {
    skipToMenu: 'Skip to menu',
    retry: 'Retry',
    settingUp: 'Setting up your account…',
    refreshing: 'Refreshing feeds…',
    offline: 'Offline',
    filterSource: 'Source',
    filterSaved: 'Saved',
    filterTag: 'Tag',
    backToList: 'Back to list',
    backToStacks: 'Back to all stacks',
  },

  /** A row in the post list (EntryItem). */
  entry: {
    read: ', read',
    saved: ', saved',
    by: 'By:',
    stack: (count: number) => `stack (${count})`,
    stackLabel: (count: number, source: string) => `stack (${count}), show all posts from ${source}`,
    thisSource: 'this source',
    /** Screen-reader text for the video/audio mark; length is "52 min" or "1h05". */
    mediaLabel: (kind: 'video' | 'audio', length?: string) =>
      `, ${kind}${length ? ` ${length.replace('min', 'minutes')}` : ''}`,
    /** Pill on posts from a feed added in the last 24 hours. */
    newSource: 'New',
    newSourceLabel: ', from a feed you just added',
    loadingEntries: 'Loading posts',
    loadMore: 'Load more',
  },

  /** An open article (EntryPanel, ArticleView). */
  article: {
    label: 'Article',
    youtubeVideo: 'YouTube video',
    openOnYouTube: 'Open on YouTube',
    /** Under an embedded player (Vimeo, Spotify…). */
    openOnSite: (site: string) => `Open on ${site}`,
    embedPlayer: (site: string) => `${site} player`,
    playVideo: (title: string) => `Play video: ${title}`,
    byAuthor: (author: string) => `By: ${author}, `,
    episode: 'Episode',
    fetchFailed: "Couldn't fetch the full article.",
    noContent: 'No content.',
    openSource: 'Open source',
  },

  /** The audio card in a podcast episode. */
  audio: {
    play: 'Play',
    pause: 'Pause',
    resume: 'Resume',
    position: 'Position',
    loading: 'Loading',
    failed: "Couldn't play this audio.",
    back: (seconds: number) => `Back ${seconds} seconds`,
    forward: (seconds: number) => `Forward ${seconds} seconds`,
  },

  /** Shared bits on text pages. */
  pages: {
    backToHome: 'Back to home',
    loading: 'Loading',
    updatesTitle: 'Updates',
    notificationsTitle: 'Notifications',
    notificationsLead: 'Trigger each toast style to preview how notifications feel in the app.',
  },
} as const;

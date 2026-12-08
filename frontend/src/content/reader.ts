/**
 * Copy for the reader: the post list, its empty states, error fallbacks and
 * toasts. Every string here is listed on /dev/copy (dev only) for QA.
 * Text with a value in it is a function, so the value can't be left out.
 */
export const readerCopy = {
  list: {
    emptyAccountTitle: 'Nothing to read yet.',
    emptyAccountBody:
      'Komorebi collects new posts from the sites, blogs, podcasts and YouTube channels you follow. Open the menu to add your first source.',
    noResults: 'No results found.',
    noEntries: 'No entries.',
    noStarred: 'No starred entries.',
    allCaughtUp: 'All caught up.',
  },

  /** Shown when the server gives no message of its own. */
  errors: {
    loadMore: 'Failed to load more',
    updateStatus: 'Failed to update status',
    markPageRead: 'Failed to mark page as read',
    toggleStar: 'Failed to toggle star',
    provisioning: 'Provisioning failed',
    updateTags: 'Failed to update tags',
    tagManaged: 'This tag is managed automatically.',
    addTag: 'Failed to add tag',
    deleteTag: 'Failed to delete tag',
    deleteFeed: 'Failed to delete feed',
    updateTag: 'Failed to update tag',
    updateFeed: 'Failed to update feed',
  },

  toasts: {
    themeChanged: (label: string) => `${label} theme set.`,
    starRemoved: 'Story removed from starred.',
    starRemoveError: 'Could not update starred entry.',
    feedRefreshing: 'Refreshing feeds...',
    feedRefreshed: 'Feeds refreshed.',
    feedRefreshFailed: 'Could not refresh feeds.',
    articleMarked: 'Article marked',
    articleUnmarked: 'Article unmarked',
    tagUpdated: 'Tag updated.',
    feedUpdated: 'Feed updated.',
    tagDeleted: 'Tag deleted.',
    feedDeleted: 'Feed deleted.',
    tagAdded: 'Tag added.',
    feedAdded: 'Feed added.',
    /** One-time tip once a single source floods the Chronological list. */
    stackedNudge: 'Tip: one source has 10+ items. Try Stacked.',
    stackedNudgeAction: 'Try',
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
    settingUp: 'Setting up your account...',
    refreshing: 'Refreshing feeds...',
    offline: 'Offline',
    filterSource: 'Source',
    filterStarred: 'Starred',
    filterTag: 'Tag',
    backToList: 'Back to list',
    backToStacks: 'Back to all stacks',
  },

  /** A row in the post list (EntryItem). */
  entry: {
    read: ', read',
    starred: ', starred',
    by: 'By:',
    stack: (count: number) => `stack (${count})`,
    stackLabel: (count: number, source: string) => `stack (${count}), show all posts from ${source}`,
    thisSource: 'this source',
    loadingEntries: 'Loading entries',
    loadMore: 'Load more',
  },

  /** An open article (EntryPanel, ArticleView). */
  article: {
    label: 'Article',
    youtubeVideo: 'YouTube video',
    openOnYouTube: 'Open on YouTube',
    byAuthor: (author: string) => `By: ${author}, `,
    episode: 'Episode',
    fetchFailed: 'Could not fetch original content.',
    noContent: 'No content available.',
    openSource: 'Open source',
  },

  /** The audio card in a podcast episode. */
  audio: {
    play: 'Play',
    pause: 'Pause',
    resume: 'Resume',
    position: 'Position',
    loading: 'Loading',
    failed: 'This audio file could not be played.',
    back: (seconds: number) => `Back ${seconds} seconds`,
    forward: (seconds: number) => `Forward ${seconds} seconds`,
  },

  /** Shared bits on text pages. */
  pages: {
    backToHome: 'Back to home',
    loading: 'Loading',
    updatesTitle: 'Update Log',
    notificationsTitle: 'Notifications',
    notificationsLead: 'Trigger each toast style to preview how notifications feel in the app.',
  },
} as const;

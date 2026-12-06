/**
 * Shared classes for the plain text pages (about, tips, updates, notifications).
 */
export const textPage = {
  root: 'relative min-h-full w-full text-fg',
  content:
    'flex min-h-full flex-col gap-section pt-page-top pb-[calc(env(safe-area-inset-bottom)+96px)]',
  textBlock: 'flex w-full flex-col gap-6 px-gutter-story select-text',
  sectionTitle: 'font-normal',
  lead: 'text-fg-muted',
  numberedList:
    'list-outside list-decimal [&>li]:ml-8 [&>li]:list-outside [&>li]:list-decimal',
} as const;

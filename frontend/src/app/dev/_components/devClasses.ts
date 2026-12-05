/* Shared class strings for the dev pages. Literal strings, so Tailwind finds them. */
const mono =
  'font-[family-name:ui-monospace,SFMono-Regular,Menlo,monospace]';

export const dev = {
  muted: 'text-small/[1.45] text-fg-muted',
  code: `${mono} text-[12px] text-fg-muted`,
  rows: 'flex flex-col gap-6',
  row: 'grid grid-cols-[minmax(0,1fr)] gap-2 tablet:grid-cols-[220px_minmax(0,1fr)] tablet:gap-4',
  rowMeta:
    'flex flex-col gap-[2px] [&_span]:text-[12px] [&>span:first-child]:text-small [&>span:first-child]:text-fg',
  preview:
    'flex min-w-0 flex-wrap items-center gap-4 rounded-sm border border-line p-4',
  previewStack: 'flex-col items-stretch',
  tableScroll: 'w-full overflow-x-auto',
  table: 'w-full border-collapse',
  th: 'border-b border-line py-2 pr-4 text-left align-top text-[13px] font-normal text-fg-muted',
  td: 'border-b border-line py-2 pr-4 text-left align-top text-[13px]',
  tdCode: `border-b border-line py-2 pr-4 text-left align-top text-[13px] text-fg-muted ${mono}`,
  sampleText: '[overflow-wrap:anywhere]',
  swatchGrid: 'grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-4',
  swatch: 'flex flex-col gap-2',
  swatchChip: 'h-14 rounded-sm border border-fg/15',
  themeBlock: 'flex flex-col gap-4 rounded-sm p-4',
  themeRow: 'flex flex-wrap gap-4 [&_span]:text-[13px]',
  spaceBar: 'h-3 rounded-[1px] bg-fg',
  radiusBox: 'h-10 w-16 border border-fg',
};

import {
  cellKey,
  cellName,
  gridShapePath,
  parseCellKey,
  shapeBounds,
  type GridShapeSettings,
} from './gridShape';

/** A Tsunagi Grid Tool drawing: the settings plus the filled cells ("col,row", row 0 on top). */
export type GridDoc = {
  version: 1;
  settings: GridShapeSettings;
  cells: string[];
};

export const DEFAULT_SETTINGS: GridShapeSettings = {
  cols: 10,
  rows: 10,
  cell: 40,
  gap: 0,
  merge: true,
  corners: 1,
  innerCorners: 1,
  spread: 0.35,
  radius: 1,
};

export const GRID_LIMITS = { min: 2, max: 24, cellMin: 8, cellMax: 120, gapMax: 40 } as const;

/** A1 to A3 plus B4: a run of cells and one corner-only neighbour. */
export const DEFAULT_DOC: GridDoc = {
  version: 1,
  settings: DEFAULT_SETTINGS,
  cells: [cellKey(0, 9), cellKey(1, 9), cellKey(2, 9), cellKey(3, 8)],
};

const number = (value: unknown, fallback: number, min: number, max: number) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.max(min, Math.min(max, value))
    : fallback;

/** Anything (a saved shape, an imported file) to a valid doc, or null. */
export function normalizeDoc(raw: unknown): GridDoc | null {
  if (!raw || typeof raw !== 'object') return null;
  const input = raw as { settings?: Record<string, unknown>; cells?: unknown };
  const source = input.settings;
  if (!source || typeof source !== 'object' || !Array.isArray(input.cells)) return null;
  const d = DEFAULT_SETTINGS;
  const settings: GridShapeSettings = {
    cols: Math.round(number(source.cols, d.cols, GRID_LIMITS.min, GRID_LIMITS.max)),
    rows: Math.round(number(source.rows, d.rows, GRID_LIMITS.min, GRID_LIMITS.max)),
    cell: number(source.cell, d.cell, GRID_LIMITS.cellMin, GRID_LIMITS.cellMax),
    gap: number(source.gap, d.gap, 0, GRID_LIMITS.gapMax),
    merge: typeof source.merge === 'boolean' ? source.merge : d.merge,
    corners: number(source.corners, d.corners, 0, 1),
    innerCorners: number(source.innerCorners, d.innerCorners, 0, 1),
    spread: number(source.spread, d.spread, 0, 1),
    radius: number(source.radius, d.radius, 0, 1),
  };
  const cells = input.cells.filter(
    (cell): cell is string => typeof cell === 'string' && /^\d{1,2},\d{1,2}$/.test(cell),
  );
  return { version: 1, settings, cells: [...new Set(cells)] };
}

/** The settings the geometry uses: inner corners always take the Corners radius. */
export function effectiveSettings(doc: GridDoc): GridShapeSettings {
  return { ...doc.settings, innerCorners: doc.settings.corners };
}

/**
 * The drawing cropped to its filled cells, as a standalone SVG: path `d`,
 * size, and the full markup. Null when nothing is filled.
 */
export function docToSvg(
  doc: GridDoc,
  fill = '#000',
): { d: string; width: number; height: number; svg: string } | null {
  const settings = effectiveSettings(doc);
  const all = new Set(doc.cells);
  const bounds = shapeBounds(all, settings);
  if (!bounds) return null;
  const pitch = settings.cell + settings.gap;
  const offsetCol = Math.round(bounds.x / pitch);
  const offsetRow = Math.round(bounds.y / pitch);
  const cells = new Set<string>();
  for (const key of all) {
    const [col, row] = parseCellKey(key);
    if (col >= settings.cols || row >= settings.rows) continue;
    cells.add(cellKey(col - offsetCol, row - offsetRow));
  }
  const d = gridShapePath(cells, {
    ...settings,
    cols: settings.cols - offsetCol,
    rows: settings.rows - offsetRow,
  });
  const { width, height } = bounds;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><path fill="${fill}" d="${d}"/></svg>`;
  return { d, width, height, svg };
}

/**
 * The drawing as a prompt for an AI agent: what the shape is, how it was
 * made (grid, cells, settings) and the SVG itself, with rules for using it.
 * Null when nothing is filled.
 */
export function docToPrompt(doc: GridDoc, name = ''): string | null {
  const out = docToSvg(doc, 'currentColor');
  if (!out) return null;
  const settings = effectiveSettings(doc);
  const { cols, rows, cell, gap } = settings;
  const filled = new Set(doc.cells);
  const names: string[] = [];
  const picture: string[] = [];
  // Bottom row first for the names (A1, A2 …), top row first for the picture.
  for (let row = rows - 1; row >= 0; row--) {
    for (let col = 0; col < cols; col++) {
      if (filled.has(cellKey(col, row))) names.push(cellName(col, row, rows));
    }
  }
  for (let row = 0; row < rows; row++) {
    let line = '';
    for (let col = 0; col < cols; col++) line += filled.has(cellKey(col, row)) ? '#' : '.';
    if (line.includes('#') || picture.length > 0) picture.push(line);
  }
  while (picture.length > 0 && !picture[picture.length - 1]?.includes('#')) picture.pop();

  const percent = (value: number) => `${Math.round(value * 100)}%`;
  const radius = Math.round(settings.corners * (cell / 2) * 10) / 10;
  const connections = !settings.merge
    ? 'none (every cell stays a separate shape)'
    : settings.spread === 0
      ? 'off (cells that touch at one corner stay apart)'
      : `cells that touch at one corner are joined by a connector, spread ${percent(settings.spread)}, radius ${percent(settings.radius)} (0% is a straight bridge, 100% a round one)`;

  return [
    `Use this shape in my project${name.trim() ? `. It is called "${name.trim()}"` : ''}. It was drawn in Tsunagi Grid Tool, a tool that fills cells on a grid and rounds the outline.`,
    '',
    'How it was made',
    `- Grid: ${cols} columns by ${rows} rows, cell ${cell} px, gap ${gap} px. Rows are lettered from the bottom (A is the bottom row), columns are numbered from the left.`,
    `- Filled cells: ${names.join(', ')}`,
    `- Corners: ${percent(settings.corners)} of half a cell, a ${radius} px radius on outer and inner corners (0% is square, 100% is a circle).`,
    `- Connections: ${connections}.`,
    `- Size: ${out.width} by ${out.height} px, cropped to the shape.`,
    '',
    'Filled cells as a picture (# is filled, top row first)',
    ...picture,
    '',
    'SVG',
    out.svg,
    '',
    'Rules',
    '- Use the path exactly as given. Do not redraw, simplify or re-round it.',
    '- The fill is currentColor, so set the colour on the parent or swap in my colour token.',
    '- Scale it through the viewBox and keep the aspect ratio.',
    '- If you draw more shapes to go with it, use the same cell size, gap and corner radius so they match.',
  ].join('\n');
}

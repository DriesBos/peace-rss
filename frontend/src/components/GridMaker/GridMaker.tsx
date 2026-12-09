'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useHydrated } from '@/hooks/useHydrated';
import { useKeydown } from '@/hooks/useKeydown';
import { tsunagiCopy } from '@/content/tsunagi';
import { cn } from '@/lib/cn';
import { HelpIcon } from '@/components/HelpIcon/HelpIcon';
import {
  cellKey,
  cellName,
  gridShapePath,
  gridShapePolygons,
  gridSize,
  parseCellKey,
  rowLabel,
  type GridShapeSettings,
} from '@/lib/gridShape/gridShape';
import {
  DEFAULT_DOC,
  docToPrompt,
  docToSvg,
  effectiveSettings,
  GRID_LIMITS,
  normalizeDoc,
  type GridDoc,
} from '@/lib/gridShape/gridDoc';

const STORAGE_KEY = 'komorebi.gridMaker.v1';
const HISTORY_LIMIT = 100;

type View = { outline: boolean; grid: boolean; circles: boolean; labels: boolean };
type SavedShape = { name: string; doc: GridDoc };
type Stored = { doc: GridDoc; view: View; saved: SavedShape[] };

const HINTS = tsunagiCopy.hints;

const DEFAULT_VIEW: View = { outline: false, grid: true, circles: true, labels: true };

function readStored(): Stored {
  const fallback: Stored = { doc: DEFAULT_DOC, view: DEFAULT_VIEW, saved: [] };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<Stored>;
    const saved = Array.isArray(parsed.saved)
      ? parsed.saved.flatMap((item) => {
          const doc = normalizeDoc(item?.doc);
          return doc && typeof item?.name === 'string' ? [{ name: item.name, doc }] : [];
        })
      : [];
    return {
      doc: normalizeDoc(parsed.doc) ?? DEFAULT_DOC,
      view: { ...DEFAULT_VIEW, ...(parsed.view ?? {}) },
      saved,
    };
  } catch {
    return fallback;
  }
}

function download(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Download name: tsunagi-yy-mm-dd-hh-mm in local time, so files made minutes apart sort and don't clash. */
function downloadName(extension: string) {
  const now = new Date();
  const two = (value: number) => String(value).padStart(2, '0');
  const stamp = [now.getFullYear() % 100, now.getMonth() + 1, now.getDate(), now.getHours(), now.getMinutes()]
    .map(two)
    .join('-');
  return `tsunagi-${stamp}.${extension}`;
}

/**
 * Tsunagi Grid Tool (/tools/tsunagi): draw a shape by filling grid cells, soften it
 * with the Corners and Connections sliders, export it. Desktop only.
 */
export function GridMaker() {
  const hydrated = useHydrated();
  if (!hydrated) return null;
  return (
    <>
      <p className="p-4 text-fg tablet:hidden">{tsunagiCopy.tooNarrow}</p>
      <GridMakerTool />
    </>
  );
}

function GridMakerTool() {
  // Only rendered in the browser, so saved work can be read straight away.
  const [initial] = useState(readStored);
  const [doc, setDoc] = useState<GridDoc>(initial.doc);
  const [view, setView] = useState<View>(initial.view);
  const [saved, setSaved] = useState<SavedShape[]>(initial.saved);
  const [history, setHistory] = useState<{ past: string[][]; future: string[][] }>({
    past: [],
    future: [],
  });
  const [hover, setHover] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [status, setStatus] = useState('');
  const [panelOpen, setPanelOpen] = useState(true);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const paintRef = useRef<{ fill: boolean } | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ doc, view, saved } satisfies Stored));
    } catch {
      // Storage full or blocked: the tool still works, it just won't remember.
    }
  }, [doc, view, saved]);

  const settings = useMemo(() => effectiveSettings(doc), [doc]);
  const { cols, rows, cell, gap } = settings;
  const pitch = cell + gap;
  const size = gridSize(settings);
  const cells = useMemo(() => new Set(doc.cells), [doc.cells]);
  const path = useMemo(() => gridShapePath(cells, settings), [cells, settings]);
  const ghostPath = useMemo(() => {
    if (!hover || cells.has(hover)) return '';
    return gridShapePath(new Set([...cells, hover]), settings);
  }, [cells, hover, settings]);
  const visible = doc.cells.filter((key) => {
    const [col, row] = parseCellKey(key);
    return col < cols && row < rows;
  });

  const patchSettings = (patch: Partial<GridShapeSettings>) =>
    setDoc((current) => ({ ...current, settings: { ...current.settings, ...patch } }));

  /** Replace the cells as one undo step. */
  const commitCells = (next: string[]) => {
    setHistory((current) => ({
      past: [...current.past, doc.cells].slice(-HISTORY_LIMIT),
      future: [],
    }));
    setDoc((current) => ({ ...current, cells: next }));
  };

  const undo = () => {
    const previous = history.past[history.past.length - 1];
    if (!previous) return;
    setHistory({ past: history.past.slice(0, -1), future: [doc.cells, ...history.future] });
    setDoc((current) => ({ ...current, cells: previous }));
  };

  const redo = () => {
    const next = history.future[0];
    if (!next) return;
    setHistory({ past: [...history.past, doc.cells], future: history.future.slice(1) });
    setDoc((current) => ({ ...current, cells: next }));
  };

  const mapCells = (map: (col: number, row: number) => [number, number]) =>
    visible.map((key) => {
      const [col, row] = parseCellKey(key);
      return cellKey(...map(col, row));
    });

  const nudge = (dx: number, dy: number) => {
    if (visible.length === 0) return;
    const fits = visible.every((key) => {
      const [col, row] = parseCellKey(key);
      return col + dx >= 0 && col + dx < cols && row + dy >= 0 && row + dy < rows;
    });
    if (fits) commitCells(mapCells((col, row) => [col + dx, row + dy]));
  };

  const rotate = () => {
    const next = mapCells((col, row) => [rows - 1 - row, col]);
    setHistory((current) => ({ past: [...current.past, doc.cells].slice(-HISTORY_LIMIT), future: [] }));
    setDoc((current) => ({
      ...current,
      cells: next,
      settings: { ...current.settings, cols: rows, rows: cols },
    }));
  };

  useKeydown((event) => {
    const target = event.target;
    if (target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      nudge(...move);
    }
  });

  /** The grid cell under the pointer, or null outside the grid. */
  const cellAt = (event: React.PointerEvent): string | null => {
    const svg = svgRef.current;
    const matrix = svg?.getScreenCTM();
    if (!svg || !matrix) return null;
    const local = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const col = Math.floor((local.x + gap / 2) / pitch);
    const row = Math.floor((local.y + gap / 2) / pitch);
    if (col < 0 || row < 0 || col >= cols || row >= rows) return null;
    return cellKey(col, row);
  };

  const paint = (key: string, fill: boolean) => {
    setDoc((current) => {
      const has = current.cells.includes(key);
      if (has === fill) return current;
      return {
        ...current,
        cells: fill ? [...current.cells, key] : current.cells.filter((cellId) => cellId !== key),
      };
    });
  };

  const onPointerDown = (event: React.PointerEvent<SVGRectElement>) => {
    const key = cellAt(event);
    if (!key) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    // Leave a focused slider, so the arrow keys move the shape again.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    // Alt always erases; otherwise the first cell decides: fill or erase.
    const fill = event.altKey ? false : !cells.has(key);
    paintRef.current = { fill };
    setHistory((current) => ({
      past: [...current.past, doc.cells].slice(-HISTORY_LIMIT),
      future: [],
    }));
    paint(key, fill);
  };

  const onPointerMove = (event: React.PointerEvent<SVGRectElement>) => {
    const key = cellAt(event);
    setHover(key);
    if (key && paintRef.current) paint(key, paintRef.current.fill);
  };

  const endPaint = () => {
    paintRef.current = null;
  };

  const flash = (text: string) => {
    setStatus(text);
    window.setTimeout(() => setStatus((current) => (current === text ? '' : current)), 2000);
  };

  const copy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      flash(tsunagiCopy.status.copied(label));
    } catch {
      flash(tsunagiCopy.status.copyBlocked);
    }
  };

  const exported = () => docToSvg(doc);

  const downloadPng = () => {
    const out = exported();
    if (!out) return;
    const image = new Image();
    const url = URL.createObjectURL(new Blob([out.svg], { type: 'image/svg+xml' }));
    image.onload = () => {
      const scale = 4;
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(out.width * scale);
      canvas.height = Math.ceil(out.height * scale);
      canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        if (blob) download(downloadName('png'), blob);
      }, 'image/png');
    };
    image.src = url;
  };

  const importFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const next = normalizeDoc(JSON.parse(await file.text()));
      if (!next) throw new Error('not a shape');
      setHistory({ past: [], future: [] });
      setDoc(next);
      setName(file.name.replace(/\.json$/i, ''));
      flash(tsunagiCopy.status.imported);
    } catch {
      flash(tsunagiCopy.status.notAShape);
    }
  };

  const saveShape = () => {
    const label = name.trim();
    if (!label) return;
    setSaved((current) => [...current.filter((item) => item.name !== label), { name: label, doc }]);
    flash(tsunagiCopy.status.saved(label));
    setName('');
  };

  const margin = Math.max(20, cell * 0.7);
  const labelSize = Math.max(9, Math.min(14, cell * 0.3));
  const half = cell / 2;
  const px = (value: number) => `${Math.round(value * half * 10) / 10}px`;
  const percent = (value: number) => `${Math.round(value * 100)}%`;
  const empty = visible.length === 0;

  return (
    <div className="fixed inset-0 z-10 hidden bg-app text-[12px]/[1.35] text-fg tablet:flex">
      <div className="flex min-w-0 flex-1 items-center justify-center p-6">
        <svg
          ref={svgRef}
          className="size-full touch-none select-none"
          viewBox={`${-margin} ${-margin} ${size.width + margin * 2} ${size.height + margin * 2}`}
          role="img"
          aria-label={
            empty
              ? 'Empty grid'
              : `Shape on cells ${visible.map((key) => cellName(...parseCellKey(key), rows)).join(', ')}`
          }
        >
          {view.grid || view.circles
            ? Array.from({ length: rows * cols }, (_, index) => {
                const col = index % cols;
                const row = Math.floor(index / cols);
                const x = col * pitch;
                const y = row * pitch;
                return (
                  <g key={index} className="fill-none stroke-line" strokeWidth={1} vectorEffect="non-scaling-stroke">
                    {view.grid ? <rect x={x} y={y} width={cell} height={cell} /> : null}
                    {view.circles ? <circle cx={x + half} cy={y + half} r={half} /> : null}
                  </g>
                );
              })
            : null}
          {view.labels ? (
            <g className="fill-fg-muted" fontSize={labelSize} textAnchor="middle" dominantBaseline="central">
              {Array.from({ length: rows }, (_, row) => (
                <text key={`r${row}`} x={-margin / 2} y={row * pitch + half}>
                  {rowLabel(row, rows)}
                </text>
              ))}
              {Array.from({ length: cols }, (_, col) => (
                <text key={`c${col}`} x={col * pitch + half} y={size.height + margin / 2}>
                  {col + 1}
                </text>
              ))}
            </g>
          ) : null}
          {/* Hover preview: the shape as it would be with the hovered cell filled. */}
          {ghostPath ? <path d={ghostPath} className="fill-fg opacity-15" /> : null}
          <path
            d={path}
            className={view.outline ? 'fill-none stroke-fg' : 'fill-fg'}
            strokeWidth={view.outline ? 1.5 : undefined}
            vectorEffect="non-scaling-stroke"
          />
          <rect
            x={-gap / 2}
            y={-gap / 2}
            width={size.width + gap}
            height={size.height + gap}
            fill="transparent"
            className="cursor-crosshair"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endPaint}
            onPointerCancel={endPaint}
            onPointerLeave={() => setHover(null)}
          />
        </svg>
      </div>

      {panelOpen ? null : (
        <button
          type="button"
          aria-label="Open the panel"
          onClick={() => setPanelOpen(true)}
          className={cn(iconButtonClass, 'absolute top-3 right-3')}
        >
          <svg viewBox="0 0 16 16" className="size-4 fill-none stroke-current" strokeWidth={1.5} aria-hidden="true">
            <path d="M2 4.5h12M2 8h12M2 11.5h12" />
          </svg>
        </button>
      )}

      {/* The panel slides out to the right; the canvas takes the freed space. */}
      <div
        className={cn(
          'shrink-0 overflow-hidden transition-[width] duration-300 ease-out motion-reduce:transition-none',
          panelOpen ? 'w-80' : 'w-0',
        )}
      >
      <aside
        inert={!panelOpen}
        className="flex h-full w-80 flex-col gap-6 overflow-y-auto border-l border-line p-4 select-text"
      >
        <header className="flex items-center justify-between">
          <h1 className="text-small font-normal">{tsunagiCopy.name}</h1>
          <button
            type="button"
            aria-label="Close the panel"
            onClick={() => setPanelOpen(false)}
            className={cn(iconButtonClass, '-mr-2')}
          >
            <svg viewBox="0 0 16 16" className="size-4 fill-none stroke-current" strokeWidth={1.5} aria-hidden="true">
              <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
            </svg>
          </button>
        </header>

        <Section title="Corners">
          <Slider
            label="Corners" hint={HINTS.corners}
            value={doc.settings.corners}
            note={px(doc.settings.corners)}
            display={percent(doc.settings.corners)}
            onChange={(corners) => patchSettings({ corners })}
          />
        </Section>

        <Section title="Connections" hint={HINTS.connections}>
          <Slider
            label="Spread" hint={HINTS.spread}
            value={doc.settings.spread}
            display={doc.settings.spread === 0 ? 'Off' : percent(doc.settings.spread)}
            disabled={!doc.settings.merge}
            onChange={(spread) => patchSettings({ spread })}
          />
          <Slider
            label="Radius" hint={HINTS.radius}
            value={doc.settings.radius}
            display={percent(doc.settings.radius)}
            disabled={!doc.settings.merge || doc.settings.spread === 0}
            onChange={(radius) => patchSettings({ radius })}
          />
        </Section>

        <Section title="Grid">
          <Slider label="Columns" hint={HINTS.columns} value={cols} min={GRID_LIMITS.min} max={GRID_LIMITS.max} step={1} display={String(cols)} onChange={(value) => patchSettings({ cols: value })} />
          <Slider label="Rows" hint={HINTS.rows} value={rows} min={GRID_LIMITS.min} max={GRID_LIMITS.max} step={1} display={String(rows)} onChange={(value) => patchSettings({ rows: value })} />
          <Slider label="Cell" hint={HINTS.cell} value={cell} min={GRID_LIMITS.cellMin} max={GRID_LIMITS.cellMax} step={1} display={String(cell)} onChange={(value) => patchSettings({ cell: value })} />
          <Slider label="Gap" hint={HINTS.gap} value={gap} min={0} max={GRID_LIMITS.gapMax} step={1} display={String(gap)} onChange={(value) => patchSettings({ gap: value })} />
          <Check
            label="Neighbours fuse across the gap" hint={HINTS.merge}
            checked={doc.settings.merge}
            onChange={(merge) => patchSettings({ merge })}
          />
          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
            <Action hint={HINTS.menuPreset} onClick={() => patchSettings({ cell: 40, gap: 4, merge: true, corners: 1 })}>
              Menu preset
            </Action>
          </div>
        </Section>

        <Section title="View">
          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
            <Check label="Outline" hint={HINTS.outline} checked={view.outline} onChange={(outline) => setView({ ...view, outline })} />
            <Check label="Grid" hint={HINTS.grid} checked={view.grid} onChange={(grid) => setView({ ...view, grid })} />
            <Check label="Circles" hint={HINTS.circles} checked={view.circles} onChange={(circles) => setView({ ...view, circles })} />
            <Check label="Labels" hint={HINTS.labels} checked={view.labels} onChange={(labels) => setView({ ...view, labels })} />
          </div>
        </Section>

        <Section title="Edit" hint={HINTS.edit}>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
            <Action onClick={undo} disabled={history.past.length === 0}>Undo</Action>
            <Action onClick={redo} disabled={history.future.length === 0}>Redo</Action>
            <Action hint={HINTS.clear} onClick={() => commitCells([])} disabled={empty}>Clear</Action>
            <Action hint={HINTS.mirrorX} onClick={() => commitCells(mapCells((col, row) => [cols - 1 - col, row]))} disabled={empty}>
              Mirror ↔
            </Action>
            <Action hint={HINTS.mirrorY} onClick={() => commitCells(mapCells((col, row) => [col, rows - 1 - row]))} disabled={empty}>
              Mirror ↕
            </Action>
            <Action hint={HINTS.rotate} onClick={rotate} disabled={empty}>Rotate</Action>
          </div>
        </Section>

        <Section title="Saved shapes" hint={HINTS.saved}>
          <div className="flex items-center gap-3">
            <input
              id="grid-maker-name"
              aria-label="Shape name"
              placeholder="Shape name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={fieldClass}
            />
            <Action hint={HINTS.save} onClick={saveShape} disabled={!name.trim()}>Save</Action>
          </div>
          {saved.length > 0 ? (
            <ul className="flex flex-col">
              {saved.map((item) => (
                <li key={item.name} className="flex items-center gap-3 border-t border-line py-1.5">
                  <span className="min-w-0 flex-1 truncate text-[length:inherit]">{item.name}</span>
                  <Action
                    onClick={() => {
                      setHistory({ past: [], future: [] });
                      setDoc(item.doc);
                      setName(item.name);
                    }}
                  >
                    Load
                  </Action>
                  <Action onClick={() => setSaved(saved.filter((other) => other.name !== item.name))}>
                    Delete
                  </Action>
                </li>
              ))}
            </ul>
          ) : null}
        </Section>

        <Section title="Export" hint={HINTS.export}>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
            <Action hint={HINTS.copySvg} disabled={empty} onClick={() => void copy('SVG markup', exported()?.svg ?? '')}>
              Copy SVG markup
            </Action>
            <Action hint={HINTS.copyPrompt} disabled={empty} onClick={() => void copy('AI prompt', docToPrompt(doc, name) ?? '')}>
              Generate AI prompt
            </Action>
            <Action
              hint={HINTS.svgFile}
              disabled={empty}
              onClick={() => {
                const out = exported();
                if (out) download(downloadName('svg'), new Blob([out.svg], { type: 'image/svg+xml' }));
              }}
            >
              Download SVG
            </Action>
            <Action hint={HINTS.pngFile} disabled={empty} onClick={downloadPng}>Download PNG</Action>
            <Action
              hint={HINTS.jsonFile}
              onClick={() =>
                download(downloadName('json'), new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }))
              }
            >
              Download JSON
            </Action>
            <Action hint={HINTS.importJson} onClick={() => importRef.current?.click()}>Import JSON</Action>
            <Action
              hint={HINTS.navPoints}
              disabled={empty}
              onClick={() => void copy('Nav points', JSON.stringify(gridShapePolygons(cells, settings)))}
            >
              Copy nav points
            </Action>
          </div>
          <p className="min-h-5" role="status">
            {status}
          </p>
          <input
            ref={importRef}
            type="file"
            hidden
            aria-label="Choose a Tsunagi JSON file"
            accept=".json,application/json"
            onChange={(event) => void importFile(event)}
          />
        </Section>
      </aside>
      </div>
      <HintCard />
    </div>
  );
}

/**
 * The helper card: follows the cursor over anything with `data-hint` after a
 * short pause, and sits next to a control that has keyboard focus
 * (`data-hint` or `data-focus-hint`). Hides on press, so it never covers a drag.
 */
function HintCard() {
  const [text, setText] = useState('');
  const cardRef = useRef<HTMLDivElement | null>(null);
  const pointRef = useRef({ x: 0, y: 0 });

  const place = () => {
    const card = cardRef.current;
    if (!card) return;
    const { x, y } = pointRef.current;
    const width = card.offsetWidth;
    const height = card.offsetHeight;
    let left = x + 14;
    let top = y + 18;
    if (left + width > window.innerWidth - 8) left = x - 14 - width;
    if (top + height > window.innerHeight - 8) top = y - 14 - height;
    card.style.transform = `translate(${Math.max(8, left)}px, ${Math.max(8, top)}px)`;
  };

  // The card's size changes with its text, so place it again before paint.
  useLayoutEffect(place, [text]);

  useEffect(() => {
    let timer = 0;
    let current: Element | null = null;
    // The element pressed last: its hint stays away until the pointer leaves it.
    let muted: Element | null = null;
    let pressed = false;

    const hide = () => {
      window.clearTimeout(timer);
      current = null;
      setText('');
    };
    const onMove = (event: PointerEvent) => {
      pointRef.current = { x: event.clientX, y: event.clientY };
      if (pressed) return;
      const target = event.target instanceof Element ? event.target.closest('[data-hint]') : null;
      if (target !== muted) muted = null;
      if (target !== current) {
        hide();
        current = target;
        const hint = target?.getAttribute('data-hint');
        if (hint && target !== muted) timer = window.setTimeout(() => setText(hint), 300);
      }
      place();
    };
    const onDown = () => {
      pressed = true;
      muted = current;
      hide();
    };
    const onUp = () => {
      pressed = false;
    };
    const onFocus = (event: FocusEvent) => {
      const element = event.target;
      if (!(element instanceof Element) || !element.matches(':focus-visible')) return;
      const target = element.closest('[data-hint], [data-focus-hint]');
      const hint = target?.getAttribute('data-hint') ?? target?.getAttribute('data-focus-hint');
      if (!target || !hint) return;
      const box = element.getBoundingClientRect();
      pointRef.current = { x: box.left - 14, y: box.bottom - 12 };
      window.clearTimeout(timer);
      current = target;
      setText(hint);
    };

    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('pointerup', onUp, true);
    document.addEventListener('focusin', onFocus);
    document.addEventListener('focusout', hide);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('pointerup', onUp, true);
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('focusout', hide);
    };
  }, []);

  return (
    <div
      ref={cardRef}
      role="tooltip"
      className={cn(
        'pointer-events-none fixed top-0 left-0 z-20 max-w-55 rounded-[8px] bg-fg px-2.5 py-1.5 text-app',
        !text && 'invisible',
      )}
    >
      {text}
    </div>
  );
}

const iconButtonClass =
  'flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-fg hover:bg-surface';

const fieldClass =
  'h-8 w-full min-w-0 rounded-sm border border-line bg-transparent px-2 text-fg placeholder:text-fg-faint';

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-1.5 self-start">
        <h2 data-hint={hint} className="text-micro font-normal tracking-[0.12em] text-fg-muted uppercase">
          {title}
        </h2>
        {hint ? <TouchHelp label={title} text={hint} /> : null}
      </div>
      {children}
    </section>
  );
}

/**
 * The help mark after a label, on touch screens only: with a mouse the
 * cursor-following HintCard shows the same text.
 */
function TouchHelp({ label, text }: { label: string; text: string }) {
  return <HelpIcon label={tsunagiCopy.about(label)} text={text} className="hidden pointer-coarse:grid" />;
}

/**
 * A line with a pill on it; the pill shows the value. A native range input
 * lies invisibly on top, so dragging, arrow keys and screen readers work.
 */
function Slider({
  label,
  hint,
  note,
  value,
  min = 0,
  max = 1,
  step = 0.01,
  display,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  /** Extra reading next to the label, e.g. the radius in px. */
  note?: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  /** The text in the pill. */
  display: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  const id = `grid-maker-${label.toLowerCase().replace(/\s+/g, '-')}`;
  const percent = max > min ? ((Math.max(min, Math.min(max, value)) - min) / (max - min)) * 100 : 0;
  return (
    <div className={cn('flex flex-col gap-1', disabled && 'opacity-40')}>
      <div className="flex items-center gap-1.5">
        <label htmlFor={id} data-hint={hint}>
          {label}
        </label>
        {hint ? <TouchHelp label={label} text={hint} /> : null}
        {note ? <span className="ml-auto text-[length:inherit] text-fg-muted tabular-nums">{note}</span> : null}
      </div>
      <div className="relative h-6">
        <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-fg-faint" />
        <div
          className="absolute left-0 top-1/2 h-px -translate-y-1/2 bg-fg"
          style={{ width: `${percent}%` }}
        />
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          aria-valuetext={display}
          data-focus-hint={hint}
          onChange={(event) => onChange(Number(event.target.value))}
          className="peer absolute inset-0 m-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 flex h-6 w-11 items-center justify-center rounded-full bg-fg text-micro text-app tabular-nums outline-offset-2 outline-fg peer-focus-visible:outline-1"
          style={{ left: `calc((100% - 44px) * ${percent / 100})` }}
        >
          {display}
        </span>
      </div>
    </div>
  );
}

/** A text toggle: underlined when on. */
function Check({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      data-hint={hint}
      onClick={() => onChange(!checked)}
      className={cn(
        'cursor-pointer self-start text-left text-fg underline-offset-4',
        checked && 'underline',
      )}
    >
      {label}
    </button>
  );
}

function Action({
  children,
  hint,
  disabled,
  onClick,
}: {
  children: React.ReactNode;
  hint?: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      data-hint={hint}
      className="shrink-0 cursor-pointer text-left whitespace-nowrap text-fg underline-offset-4 hover:underline active:underline disabled:cursor-not-allowed disabled:no-underline disabled:opacity-40"
    >
      {children}
    </button>
  );
}

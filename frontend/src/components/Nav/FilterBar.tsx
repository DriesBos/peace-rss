'use client';

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { IconWrapper } from '@/components/icons/IconWrapper/IconWrapper';
import { IconClose } from '@/components/icons/IconClose';
import { roundedPolygonPath, stepRowsPath } from '@/lib/nav/shapePath';
import { Chip, LabelCount } from './navUi';
import { GridOverlay } from './GridOverlay';

// 40px items with 8px padding to the card edge.
const PAD = 8;
const PILL_W = 100; // 2 modules (84) + padding
const ROW = 56;

export type FilterItem = { key: string; label: string; onRemove: () => void };

/**
 * Active filters at the top of the feed, styled like the article footer.
 * Closed: a "Filters N" text button. Open: it merges into a panel listing
 * every filter (× removes one) and Clear all. Hidden when nothing filters.
 */
export function FilterBar({
  items,
  onClearAll,
}: {
  items: FilterItem[];
  onClearAll: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(364);
  const [panelHeight, setPanelHeight] = useState(40);

  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const update = () => {
      // Fill the row (inside the page gutter).
      const style = window.getComputedStyle(wrap);
      const inner =
        wrap.clientWidth -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight);
      setWidth(Math.max(200, Math.floor(inner)));
      if (panelRef.current) setPanelHeight(panelRef.current.offsetHeight);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(wrap);
    if (panelRef.current) observer.observe(panelRef.current);
    return () => observer.disconnect();
  }, [isOpen, items.length]);

  const shape = useMemo(() => {
    if (!isOpen) {
      return {
        d: roundedPolygonPath([
          [0, 0],
          [PILL_W, 0],
          [PILL_W, ROW],
          [0, ROW],
        ]),
        width: PILL_W,
        height: ROW,
      };
    }
    return stepRowsPath(
      [
        // Row 1 ends at the pill's bottom; the panel sits 8px below it.
        { w: PILL_W, h: ROW - PAD },
        { w: width, h: panelHeight + PAD * 2 },
      ],
      'left',
    );
  }, [isOpen, panelHeight, width]);

  if (items.length === 0) return null;

  return (
    <div ref={wrapRef} className="px-gutter">
      <div className="relative text-fg" style={{ width: shape.width, height: shape.height }}>
        <svg
          aria-hidden
          className="pointer-events-none absolute inset-0"
          width={shape.width}
          height={shape.height}
          viewBox={`0 0 ${shape.width} ${shape.height}`}
        >
          <path d={shape.d} fill="var(--card-fill)" />
        </svg>
        <GridOverlay width={shape.width} height={shape.height} />

        <button
          type="button"
          onClick={() => setIsOpen((open) => !open)}
          aria-expanded={isOpen}
          className="absolute top-2 left-2 flex h-10 w-[84px] cursor-pointer items-center rounded-[20px] px-3.5 text-body/[1.25]"
        >
          <LabelCount label="Filters" count={items.length} />
        </button>

        {isOpen ? (
          <div
            ref={panelRef}
            className="absolute top-14 left-2 flex flex-wrap items-center gap-1"
            style={{ width: width - PAD * 2 }}
          >
            {items.map((item) => (
              <Chip
                key={item.key}
                label={item.label}
                on
                onClick={item.onRemove}
                trailing={
                  <IconWrapper variant="small">
                    <IconClose />
                  </IconWrapper>
                }
              />
            ))}
            <button
              type="button"
              onClick={() => {
                onClearAll();
                setIsOpen(false);
              }}
              className="ml-auto flex h-8 cursor-pointer items-center px-3 text-body/[1.25] underline underline-offset-2"
            >
              Clear all
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

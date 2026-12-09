'use client';

import { useState } from 'react';
import { navCopy } from '@/content/nav';
import { cn } from '@/lib/cn';
import { SlidingPill, useSlidingPill } from './SlidingPill';
import {
  ACCENT_COLOR_LABELS,
  ACCENT_COLOR_VALUES,
  getAppliedAccentColor,
  setAccentColor,
  type AccentColor,
} from '@/lib/accentColor';

// Each dot shows the value the accent will take here: the light one on
// light surfaces, the dark one on dark themes and the Dark menu.
const DARK_CONTEXT =
  'in-data-[theme=dark]:bg-(--dot-dark) in-data-[theme=night]:bg-(--dot-dark) in-data-[nav-style=dark]:bg-(--dot-dark)';

const DOT_CLASS: Record<AccentColor, string> = {
  blue: '[--dot-dark:var(--accent-blue-dark)] bg-(--accent-blue-light)',
  purple: '[--dot-dark:var(--accent-purple-dark)] bg-(--accent-purple-light)',
  pink: '[--dot-dark:var(--accent-pink-dark)] bg-(--accent-pink-light)',
  orange: '[--dot-dark:var(--accent-orange-dark)] bg-(--accent-orange-light)',
  yellow: '[--dot-dark:var(--accent-yellow-dark)] bg-(--accent-yellow-light)',
  green: '[--dot-dark:var(--accent-green-dark)] bg-(--accent-green-light)',
};

/** Settings row: the accent colour as a row of dots (macOS style). */
export function NavAccentRow() {
  const [accent, setAccent] = useState<AccentColor>(getAppliedAccentColor);
  const { groupRef: pillGroupRef, box: pillBox } = useSlidingPill<HTMLDivElement>(accent);

  return (
    <div
      role="radiogroup"
      aria-label={navCopy.settings.accentLabel}
      className="flex h-10 shrink-0 items-center gap-4 rounded-(--nav-radius-item) pr-1"
    >
      <span className="shrink-0 pl-2.5 text-body/[1.25] text-(--nav-fg)">
        {navCopy.settings.accent}
      </span>
      <div
        ref={pillGroupRef}
        className="relative flex min-w-0 flex-1 items-center justify-between"
      >
        <SlidingPill box={pillBox} />
        {ACCENT_COLOR_VALUES.map((value) => {
          const active = value === accent;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={active}
              data-pill-active={active || undefined}
              aria-label={ACCENT_COLOR_LABELS[value]}
              title={ACCENT_COLOR_LABELS[value]}
              onClick={() => {
                setAccent(value);
                setAccentColor(value);
              }}
              className={cn(
                'relative flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full',
                'transition-[background-color] duration-(--duration-fast)',
                active ? null : 'hover:bg-(--nav-selected)',
              )}
            >
              <span
                className={cn('size-4 rounded-full', DOT_CLASS[value], DARK_CONTEXT)}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}

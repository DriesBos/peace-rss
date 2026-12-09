'use client';

import { useState } from 'react';
import {
  LOGO_MORPH_DEFAULTS as SUN_SPOTS_DEFAULTS,
  type LogoMorphSettings as SunSpotsSettings,
} from '@/lib/logoMorph/logoMorph';

/** Dev builds only: the logo intro's settings survive a reload, to judge it on a real page load. */
export const SUN_SPOTS_STORAGE_KEY = 'komorebi.sunSpotsLogo.v2';

export function loadSunSpotsSettings(): SunSpotsSettings {
  try {
    const raw = window.localStorage.getItem(SUN_SPOTS_STORAGE_KEY);
    if (raw) return { ...SUN_SPOTS_DEFAULTS, ...(JSON.parse(raw) as Partial<SunSpotsSettings>) };
  } catch {
    // Unreadable or blocked storage: use the defaults.
  }
  return SUN_SPOTS_DEFAULTS;
}

type NumberKey = Exclude<keyof SunSpotsSettings, 'ease'>;
const SLIDERS: { key: NumberKey; label: string; min: number; max: number; step: number; unit?: string }[] = [
  { key: 'startFrom', label: 'Start from (of effect)', min: 0, max: 0.95, step: 0.05 },
  { key: 'playFor', label: 'Visible duration', min: 0.2, max: 6, step: 0.05, unit: 's' },
  { key: 'spots', label: 'Spots', min: 4, max: 90, step: 1 },
  { key: 'startSize', label: 'Start size', min: 2, max: 24, step: 1, unit: 'px' },
  { key: 'grow', label: 'Swell by', min: 0, max: 40, step: 1, unit: 'px' },
  { key: 'pause', label: 'Pause', min: 0, max: 2, step: 0.05, unit: 's' },
  { key: 'swell', label: 'Swell duration', min: 0.2, max: 5, step: 0.05, unit: 's' },
  { key: 'morphDelay', label: 'Morph starts after', min: 0, max: 4, step: 0.05, unit: 's' },
  { key: 'morph', label: 'Morph duration', min: 0.2, max: 6, step: 0.05, unit: 's' },
  { key: 'stagger', label: 'Stagger', min: 0, max: 3, step: 0.05, unit: 's' },
  { key: 'leftToRight', label: 'Left to right', min: 0, max: 1, step: 0.05 },
  { key: 'merge', label: 'Merge (neck width)', min: 0, max: 60, step: 1, unit: 'px' },
  { key: 'wobble', label: 'Wobble', min: 0, max: 12, step: 0.5, unit: 'px' },
  { key: 'soften', label: 'Soft edge at start', min: 0, max: 30, step: 1, unit: 'px' },
  { key: 'inkAt', label: 'Fully black at (of morph)', min: 0.05, max: 1, step: 0.05 },
];

const small = 'inline-flex h-8 cursor-pointer items-center rounded-full px-3 text-[13px] whitespace-nowrap';
const lightButton = `${small} border border-[rgb(35_35_35/0.15)] bg-[rgb(255_255_255/0.7)] text-[#1f2124]`;
const darkButton = `${small} bg-[#1f2124] text-[#fff]`;

/**
 * Dev-only panel to tune the logo intro live: every change replays it, and
 * the values are kept in localStorage so a reload shows them as a visitor
 * would. "Copy values" puts them on the clipboard for the defaults.
 */
export function SunSpotsTuner({
  settings,
  onChange,
  onReplay,
  onClose,
}: {
  settings: SunSpotsSettings;
  onChange: (next: SunSpotsSettings) => void;
  onReplay: () => void;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const update = (next: SunSpotsSettings) => {
    onChange(next);
    try {
      window.localStorage.setItem(SUN_SPOTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage blocked: the values still apply until reload.
    }
  };
  const total = settings.playFor;

  return (
    <div
      role="dialog"
      aria-label="Logo intro dev tool"
      className="fixed bottom-4 left-4 z-50 flex max-h-[calc(100svh-32px)] w-[300px] flex-col gap-3 overflow-y-auto rounded-[24px] border border-[rgb(255_255_255/0.6)] bg-[rgb(255_255_255/0.8)] p-4 text-left text-[13px] text-[#1f2124] backdrop-blur-[24px]"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium">Logo intro (dev)</span>
        <span className="text-[#4b4f54] tabular-nums">{total.toFixed(2)} s</span>
      </div>
      {SLIDERS.map((s) => (
        <label key={s.key} className="flex flex-col gap-1">
          <span className="flex justify-between">
            {s.label}
            <span className="text-[#4b4f54] tabular-nums">
              {settings[s.key]}
              {s.unit ? ` ${s.unit}` : ''}
            </span>
          </span>
          <input
            type="range"
            min={s.min}
            max={s.max}
            step={s.step}
            value={settings[s.key]}
            onChange={(e) => update({ ...settings, [s.key]: Number(e.target.value) })}
            className="w-full accent-[#1f2124]"
          />
        </label>
      ))}
      <label className="flex flex-col gap-1">
        Ease
        <select
          value={settings.ease}
          onChange={(e) => update({ ...settings, ease: e.target.value as SunSpotsSettings['ease'] })}
          className="h-8 rounded-[10px] border border-[rgb(35_35_35/0.15)] bg-white px-2"
        >
          <option value="inout">Smooth in-out</option>
          <option value="menu">Menu spring (navMorphEase)</option>
          <option value="out">Soft out, no overshoot</option>
        </select>
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={darkButton} onClick={onReplay}>
          Replay
        </button>
        <button type="button" className={lightButton} onClick={() => update({ ...settings, seed: settings.seed + 1 })}>
          Shuffle spots
        </button>
        <button type="button" className={lightButton} onClick={() => update(SUN_SPOTS_DEFAULTS)}>
          Reset
        </button>
        <button
          type="button"
          className={lightButton}
          onClick={() => {
            void navigator.clipboard?.writeText(JSON.stringify(settings, null, 2)).then(() => {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1500);
            });
          }}
        >
          {copied ? 'Copied' : 'Copy values'}
        </button>
        <button type="button" className={lightButton} onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}

import { DevShell, DevSection } from '../_components/DevShell';
import { dev } from '../_components/devClasses';
import { cn } from '@/lib/cn';

export const metadata = { title: 'Style system · Dev' };

// Snapshot of the tokens in styles/app.css.

const THEMES = {
  light: {
    '--color-app': 'hsla(0, 0%, 100%, 1)',
    '--color-surface': 'hsla(0, 0%, 96%, 1)',
    '--color-fg': 'hsla(0, 0%, 15%, 1)',
    '--color-fg-muted': 'hsla(0, 0%, 15%, 0.5)',
    '--color-fg-faint': 'hsla(0, 0%, 15%, 0.3)',
  },
  dark: {
    '--color-app': 'hsla(0, 0%, 0%, 1)',
    '--color-surface': 'hsla(0, 0%, 4%, 1)',
    '--color-fg': 'hsla(0, 0%, 85%, 1)',
    '--color-fg-muted': 'hsla(0, 0%, 85%, 0.5)',
    '--color-fg-faint': 'hsla(0, 0%, 85%, 0.3)',
  },
  night: {
    '--color-app': 'hsla(0, 0%, 0%, 1)',
    '--color-surface': 'hsla(0, 100%, 46%, 0.1)',
    '--color-fg': 'hsla(0, 100%, 46%, 1)',
    '--color-fg-muted': 'hsla(0, 100%, 46%, 0.5)',
    '--color-fg-faint': 'hsla(0, 100%, 46%, 0.3)',
  },
} as const;

const LIVE_COLORS = [
  '--color-app',
  '--color-surface',
  '--color-fg',
  '--color-fg-muted',
  '--color-fg-faint',
  '--color-line',
  '--color-scrim',
];

// Utility, size in px. The bar is drawn at that width.
const SPACING_SCALE = [
  ['p-1', '4px'],
  ['p-2', '8px'],
  ['p-4', '16px'],
  ['p-6', '24px'],
  ['p-8', '32px'],
  ['p-12', '48px'],
];

const SPACING_LAYOUT = [
  ['--spacing-indent', '8px, 16px from 745px'],
  ['--spacing-gutter', '8px, 16px from 745px, 2px with Wide spacing (portrait)'],
  ['--spacing-indent-story', '16px, 32px from 745px'],
  ['--spacing-gutter-story', '16px, 32px from 745px, 8px with Wide spacing (portrait)'],
  ['--spacing-page-top', '128px'],
  ['--spacing-page-bottom', '64px'],
  ['--spacing-section', '64px'],
  ['--spacing-gutter-modal', '16px, 2px with Wide spacing (portrait)'],
  ['--spacing-modal-y', '48px (top and bottom)'],
  ['gap-1', '4px, between a title and its meta line'],
  ['gap-2', '8px, between buttons and between icons'],
];

const BORDERS = [
  ['--radius-image', '0'],
  ['--radius-sm (rounded-sm)', '4px, containers and buttons'],
  ['border border-fg', '1px solid --color-fg, containers'],
  ['border border-fg-muted', '1px solid --color-fg-muted, inactive buttons'],
  ['border border-line', '1px solid --color-line (fg at 10%), header and dividers'],
];

const MISC = [
  ['--opacity-disabled', '0.33'],
  ['--opacity-hover', '0.7'],
  ['--size-icon', '16px (18px larger)'],
  ['--size-icon-sm', '12px (14px larger)'],
  ['--size-icon-lg', '32px (36px larger)'],
  ['--duration-slow', '330ms, theme change and header toggle'],
  ['--duration-base', '250ms, buttons'],
  ['--duration-fast', '165ms, header border'],
  ['--z-komorebi', '0'],
  ['--z-feed', '100'],
  ['--z-panel', '500'],
  ['--z-modal', '600'],
  ['--breakpoint-tablet (tablet:)', '745px, the only breakpoint'],
];

function TokenTable({ rows }: { rows: string[][] }) {
  return (
    <div className={dev.tableScroll}>
      <table className={dev.table}>
        <thead>
          <tr>
            <th className={dev.th}>Token</th>
            <th className={dev.th}>Value</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([token, value]) => (
            <tr key={token}>
              <td className={dev.tdCode}>{token}</td>
              <td className={dev.td}>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function StyleSystemPage() {
  return (
    <DevShell
      current="/dev/styles"
      intro="Colors, spacing, borders, motion and layers, from styles/app.css. Themes are set on html with data-theme."
    >
      <DevSection
        title="Colors in the current theme"
        note="Live values. Switch theme in Settings to compare."
      >
        <div className={dev.swatchGrid}>
          {LIVE_COLORS.map((token) => (
            <div key={token} className={dev.swatch}>
              <div
                className={dev.swatchChip}
                style={{ background: `var(${token})` }}
              />
              <span className={dev.code}>{token}</span>
            </div>
          ))}
        </div>
      </DevSection>

      <DevSection title="Theme palettes" note="Values per data-theme.">
        <div className={dev.rows}>
          {Object.entries(THEMES).map(([theme, colors]) => (
            <div
              key={theme}
              className={dev.themeBlock}
              style={{
                background: colors['--color-app'],
                color: colors['--color-fg'],
                border: `1px solid ${colors['--color-fg-faint']}`,
              }}
            >
              <span style={{ color: colors['--color-fg'] }}>{theme}</span>
              <div className={dev.themeRow}>
                {Object.entries(colors).map(([token, value]) => (
                  <div key={token} className={dev.swatch}>
                    <div
                      className={cn(dev.swatchChip, 'w-30')}
                      style={{
                        background: value,
                        borderColor: colors['--color-fg-faint'],
                      }}
                    />
                    <span style={{ color: colors['--color-fg'] }}>
                      {token.replace('--color-', '')}
                    </span>
                    <span style={{ color: colors['--color-fg-muted'] }}>
                      {value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </DevSection>

      <DevSection
        title="Spacing scale"
        note="Base unit --spacing is 4px, so p-1 is 4px, gap-4 is 16px, and so on."
      >
        <div className={dev.rows}>
          {SPACING_SCALE.map(([token, value]) => (
            <div key={token} className={dev.row}>
              <div className={dev.rowMeta}>
                <span className={dev.code}>{token}</span>
                <span className={dev.muted}>{value}</span>
              </div>
              <div className={dev.spaceBar} style={{ width: value }} />
            </div>
          ))}
        </div>
      </DevSection>

      <DevSection
        title="Layout spacing"
        note="Named spacing, used as px-gutter, pt-page-top, gap-section and so on. Some change at 745px or with the Wide spacing setting."
      >
        <TokenTable rows={SPACING_LAYOUT} />
      </DevSection>

      <DevSection title="Radii and borders">
        <div className={dev.preview}>
          <div className={cn(dev.radiusBox, 'rounded-sm')} />
          <div className={cn(dev.radiusBox, 'border-line')} />
          <div className={cn(dev.radiusBox, 'border-fg-muted')} />
        </div>
        <TokenTable rows={BORDERS} />
      </DevSection>

      <DevSection title="Sizes, motion and layers">
        <TokenTable rows={MISC} />
      </DevSection>
    </DevShell>
  );
}

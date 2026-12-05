import { DevShell, DevSection } from '../_components/DevShell';
import { dev } from '../_components/devClasses';
import { cn } from '@/lib/cn';

export const metadata = { title: 'Type system · Dev' };

// Snapshot of the type tokens in styles/app.css and the Tailwind text utilities.
// Samples use the real classes, so they follow the Type size and Font family
// settings in the menu. Class names are literal strings so Tailwind generates them.
const TYPE_STYLES = [
  {
    utility: 'text-title',
    token: '--text-title',
    size: '20px / 22px',
    lineHeight: '1.45',
    letterSpacing: 'normal',
    usedIn: 'EntryPanel; also h1/h2 in app.css and page section titles',
    className: 'text-title font-display font-(weight:--display-weight)',
    sample: 'The pattern of sunlight filtering through the leaves',
  },
  {
    utility: 'text-body',
    token: '--text-body',
    size: '16px / 18px',
    lineHeight: '1.54',
    letterSpacing: '0.02em',
    usedIn:
      'AddModal, EntryList, EntryPanel, LabeledInput, LabeledSelect, MenuModal, app page; p/span default in app.css',
    className: 'text-body',
    sample:
      'Reading should give energy. In the right space, reading becomes a joyful habit.',
  },
  {
    utility: 'text-body/[1.25]',
    token: '--text-body',
    size: '16px / 18px',
    lineHeight: '1.25',
    letterSpacing: 'normal',
    usedIn: 'BackButton, Button (nav), Footer, MenuModal, TheHeader',
    className: 'text-body/[1.25]',
    sample: 'Organise  Settings  Info',
  },
  {
    utility: 'text-body/[1.25]',
    token: '--text-body',
    size: '16px / 18px',
    lineHeight: '1.25',
    letterSpacing: 'normal',
    usedIn: 'Button (primary)',
    className: 'text-body/[1.25]',
    sample: 'Add feed',
  },
  {
    utility: 'text-small/[1.45]',
    token: '--text-small',
    size: '14px / 16px',
    lineHeight: '1.45',
    letterSpacing: 'normal',
    usedIn: 'app page',
    className: 'text-small/[1.45]',
    sample: 'Caption text under an image',
  },
  {
    utility: 'text-small',
    token: '--text-small',
    size: '14px / 16px',
    lineHeight: '1.25',
    letterSpacing: 'normal',
    usedIn: 'EntryItem, EntryPanel, app page',
    className: 'text-small',
    sample: '12.11.26 — By: The Guardian',
  },
  {
    utility: 'text-small',
    token: '--text-small',
    size: '14px / 16px',
    lineHeight: '1.25',
    letterSpacing: 'normal',
    usedIn: 'EntryItem (preview)',
    className: 'text-small',
    sample: 'A short preview of the article, cut after a few lines.',
  },
  {
    utility: 'text-micro',
    token: '--text-micro',
    size: '10px / 11px',
    lineHeight: '1',
    letterSpacing: 'normal',
    usedIn: 'Button (count), LabelWithCount',
    className: 'text-micro',
    sample: '128',
  },
];

const OTHER_TOKENS = [
  {
    token: '--text-label',
    size: '14px / 16px',
    note: 'text-label: line-height 1.25, tracking 0.2em',
  },
  { token: '--text-body', size: '16px / 18px', note: 'Form inputs use text-body' },
];

const FAMILIES = [
  {
    name: 'Untitled Sans',
    token: '--font-untitled-sans',
    role: 'Body and display in the Sans setting (400, 400 italic, 700, 700 italic)',
    family: 'var(--font-untitled-sans), Helvetica, sans-serif',
    weight: 400,
  },
  {
    name: 'Imperial',
    token: '--font-imperial',
    role: 'Body in the Serif setting (400)',
    family: "var(--font-imperial), Georgia, 'Times New Roman', serif",
    weight: 400,
  },
  {
    name: 'Cheltenham',
    token: '--font-cheltenham',
    role: 'Display (h1, h2) in the Serif setting (700)',
    family: "var(--font-cheltenham), Georgia, 'Times New Roman', serif",
    weight: 700,
  },
  {
    name: 'Soul Sister',
    token: '--font-soul-sister',
    role: 'LandingPage wordmark only',
    family: 'var(--font-soul-sister), serif',
    weight: 400,
  },
];

const ONE_OFFS = [
  'LandingPage: font-size 3.5rem / 15vw / 16px, letter-spacing -0.02em',
  'AddModal, EditModal: font-size 13px',
  'app page: font-size 13px and 14px, letter-spacing 0.24em and 0.18em',
  'TheHeader: line-height 1',
  'EntryPanel article content: line-height 1.1 !important on headings',
  'about, updates, tips, notifications: section titles at --text-title, weight 400',
];

export default function TypeSystemPage() {
  return (
    <DevShell
      current="/dev/type"
      intro="Every typography style in the app today, from styles/app.css. Sizes read default / larger type size."
    >
      <DevSection
        title="Type styles"
        note="Tailwind text utilities, each set by a --text-* token. Each sample uses the real classes."
      >
        <div className={dev.rows}>
          {TYPE_STYLES.map((style) => (
            <div key={style.utility + style.usedIn} className={dev.row}>
              <div className={dev.rowMeta}>
                <span>{style.utility}</span>
                <span className={dev.code}>
                  {style.token} · {style.size}
                </span>
                <span className={dev.code}>
                  line-height {style.lineHeight} · tracking{' '}
                  {style.letterSpacing}
                </span>
                <span className={dev.muted}>{style.usedIn}</span>
              </div>
              <div className={cn(style.className, dev.sampleText)}>
                {style.sample}
              </div>
            </div>
          ))}
        </div>
      </DevSection>

      <DevSection title="Other type tokens" note="Sizes outside the style rows above.">
        <div className={dev.tableScroll}>
          <table className={dev.table}>
            <thead>
              <tr>
                <th className={dev.th}>Token</th>
                <th className={dev.th}>Size</th>
                <th className={dev.th}>Use</th>
              </tr>
            </thead>
            <tbody>
              {OTHER_TOKENS.map((token) => (
                <tr key={token.token}>
                  <td className={dev.tdCode}>{token.token}</td>
                  <td className={dev.td}>{token.size}</td>
                  <td className={dev.td}>{token.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DevSection>

      <DevSection
        title="Font families"
        note="Loaded with next/font/local in app/layout.tsx. The menu's Font setting swaps --font-sans, --font-display and --display-weight."
      >
        <div className={dev.rows}>
          {FAMILIES.map((family) => (
            <div key={family.token} className={dev.row}>
              <div className={dev.rowMeta}>
                <span>{family.name}</span>
                <span className={dev.code}>{family.token}</span>
                <span className={dev.muted}>{family.role}</span>
              </div>
              <div
                className={dev.sampleText}
                style={{
                  fontFamily: family.family,
                  fontWeight: family.weight,
                  fontSize: 28,
                  lineHeight: 1.2,
                }}
              >
                Komorebi 木漏れ日 Aa Bb 0123
              </div>
            </div>
          ))}
        </div>
      </DevSection>

      <DevSection
        title="One-off values"
        note="Hardcoded type values outside the text-* utilities. Candidates to fold into tokens."
      >
        <ul className={dev.rows}>
          {ONE_OFFS.map((item) => (
            <li key={item} className={dev.code}>
              {item}
            </li>
          ))}
        </ul>
      </DevSection>
    </DevShell>
  );
}

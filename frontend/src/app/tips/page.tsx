import { textPage } from '@/lib/textPage';
import { EscapeToHome } from '@/components/EscapeToHome/EscapeToHome';
import { BackButton } from '@/components/BackButton/BackButton';
import { PageShell } from '@/components/PageShell/PageShell';

type TipSection = { title: string; tips: string[] };

const SECTIONS: TipSection[] = [
  {
    title: 'Podcasts & audio',
    tips: [
      'Add a podcast by its RSS feed, like any other feed (Menu > Organize > Add feed, or press "+").',
      'Episodes play right in the article: skip back 15s, forward 30s, and play at 1x, 1.25x or 1.5x.',
      'Keep browsing while you listen. A mini player sits above the menu, with a shortcut back to the episode.',
    ],
  },
  {
    title: 'Sites without a feed',
    tips: [
      'Paste the site into Add feed. If it has no feed, tap "Make a web feed" and pick what to follow: a list on the page (like Works or Blog), or changes to the page.',
      'Add more pages of the same site with the + chips, and follow several at once.',
      'Komorebi checks these pages every few hours, so new items can take a little longer to show up.',
      'A red "!" in Organize marks a feed with no new posts for over a month. Tap it to open the site or delete the feed.',
    ],
  },
  {
    title: 'Video & YouTube',
    tips: [
      'Follow a YouTube channel by pasting its link or @handle into Add feed.',
      'New videos arrive in your list like articles and play inside the article.',
    ],
  },
  {
    title: 'Let your AI agent organise for you',
    tips: [
      'Connect an AI agent (Claude Code, Cursor, Codex and other MCP clients) under Menu > Settings (cog) > MCP.',
      'Ask it to find feeds on a topic, add the ones you pick and tag them, e.g. "Find 10 independent type design blogs and add the ones I choose with the tag Type."',
      'Agents can list, add and tag feeds. They can’t delete anything, read your posts or change your settings.',
      'Regenerate the token at any time to disconnect an agent.',
    ],
  },
  {
    title: 'Gestures',
    tips: [
      'Pull down on the list — refresh feeds',
      'Swipe left or right on an open article — next/previous article',
      'Back (button, browser or iOS back swipe) — close the article and return to the list',
    ],
  },
  {
    title: 'Keyboard shortcuts',
    tips: [
      '"r" — refresh feeds',
      '"+" — add a feed',
      '"a" — mark everything in the current view as read',
      '"j / n / ↓" — next article',
      '"k / p / ↑" — previous article',
      '"← →" — previous/next article (while reading)',
      '"m" — toggle the open article read/unread',
      '"f" — star or unstar the open article',
      '"d" — fetch the full original text of the open article',
      '"esc" — close the menu or the filter list. On pages like this one, back to the reader.',
    ],
  },
];

export default function TipsPage() {
  return (
    <PageShell>
      <div className={textPage.root}>
        <EscapeToHome />
        <div className={textPage.content}>
          <BackButton />

          {SECTIONS.map((section) => (
            <div key={section.title} className={textPage.textBlock}>
              <h2 className={textPage.sectionTitle}>{section.title}</h2>
              <ol className={textPage.numberedList}>
                {section.tips.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </div>
    </PageShell>
  );
}

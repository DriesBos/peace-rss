import { textPage } from '@/lib/textPage';
import { EscapeToHome } from '@/components/EscapeToHome/EscapeToHome';
import { BackButton } from '@/components/BackButton/BackButton';

const UPDATE_ITEMS = [
  {
    date: '07.12.2026',
    title: 'MCP for AI agents',
    items: [
      'Let your AI agent (Claude Code, Cursor, Codex) find feeds, add them and tag them for you',
      'Copy the server URL and your token under Menu > Settings > MCP',
      'Agents can add and tag feeds but never delete anything',
    ],
  },
  {
    date: '05.12.2026',
    title: 'Stacked list and simpler background',
    items: [
      'New stacked list: one card per source with its newest post, so busy feeds no longer bury quieter ones',
      'Tap "stack (N)" to see all posts from that source',
      'Switch between Stacked and Chronological under Menu > Theme',
      'Sign in with a link sent to your email',
      'Removed the komorebi background effect',
      'General optimizations and refactoring',
    ],
  },
    {
    date: '21.03.2026',
    title: 'Theming and minor fixes',
    items: [
      'Added komorebi effect as an option',
      'Improved menu and page animation effect', 
      'Increased touch surface of buttons'
    ],
  },
  {
    date: '20.03.2026',
    title: 'Caching fixes and new options',
    items: [
      'Resolved issues with caching.',
      'Added type family "Newspaper"',
      'Added font sizing option',
      '"Dark" theme shows wider content on mobile, using screen border as padding',
    ],
  },
  {
    date: '01.02.2026',
    title: 'Application launch',
    items: [
      'Application launch.',
    ],
  },
];

export default function UpdatesPage() {
  return (
    <div className={textPage.root}>
      <EscapeToHome />
      <div className={textPage.content}>
        <BackButton />

        <div className={textPage.textBlock}>
          <h2 className={textPage.sectionTitle}>Update Log</h2>
          <div className="flex flex-col gap-6">
            {UPDATE_ITEMS.map((update, index) => (
              <article
                className="flex flex-col gap-2"
                key={`${update.title}-${index}`}
              >
                <div className="flex items-center gap-1">
                  <span className="text-fg-muted">{update.date}</span>
                  <span className="text-fg-muted">—</span>
                  <span className="text-body">{update.title}</span>
                </div>
                <ol className="ml-8 flex list-outside list-decimal flex-col gap-[2px] [&>li]:list-outside [&>li]:list-decimal">
                  {update.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ol>
              </article>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

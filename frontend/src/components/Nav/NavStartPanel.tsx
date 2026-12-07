'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { NavLinkRow } from './navUi';
import { NavMcpPanel } from './NavMcpPanel';
import { useOpml } from './NavSettingsPanel';

export type NavStartPanelProps = {
  /** Feeds or a backup import is loading. */
  isLoading: boolean;
};

/**
 * "Get started" tab: shown in place of Organize while the account has no
 * feeds. "Add your first source" sits in the search row's place; this panel
 * holds the other ways in: a backup import, the MCP setup for an AI agent
 * and the Tips page.
 */
export function NavStartPanel({ isLoading }: NavStartPanelProps) {
  const [view, setView] = useState<'mcp' | null>(null);
  const opmlInputRef = useRef<HTMLInputElement | null>(null);
  const opml = useOpml(() => opmlInputRef.current?.click());

  if (view === 'mcp') {
    return <NavMcpPanel onBack={() => setView(null)} />;
  }

  return (
    <>
      <NavLinkRow
        label={opml.importing ? 'Importing…' : 'Import a backup (.opml)'}
        onClick={opml.chooseFile}
        disabled={isLoading || opml.busy}
      />
      <input
        ref={opmlInputRef}
        type="file"
        hidden
        aria-label="Choose a feed backup file (.opml)"
        accept=".opml,.xml,text/xml,application/xml"
        onChange={(event) => void opml.importFile(event)}
      />
      <NavLinkRow label="Connect your AI agent" onClick={() => setView('mcp')} />
      <Link
        href="/tips"
        className="flex h-10 w-full shrink-0 items-center rounded-(--nav-radius-item) px-2.5 text-body/[1.25] text-(--nav-fg-muted)"
      >
        How Komorebi works
      </Link>
    </>
  );
}

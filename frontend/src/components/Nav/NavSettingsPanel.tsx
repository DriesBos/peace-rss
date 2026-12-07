'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { authClient } from '@/lib/authClient';
import { fetchJson } from '@/app/_lib/fetchJson';
import { readerQueryKeys } from '@/lib/readerQueryKeys';
import {
  getAppliedTypeSize,
  setTypeSize,
  TYPE_SIZE_LABELS,
  TYPE_SIZE_VALUES,
  type TypeSize,
} from '@/lib/typeSize';
import {
  FONT_FAMILY_LABELS,
  FONT_FAMILY_VALUES,
  getAppliedFontFamily,
  setFontFamily,
  type FontFamilyPreference,
} from '@/lib/fontFamily';
import {
  LIST_LAYOUT_LABELS,
  LIST_LAYOUT_VALUES,
  type ListLayout,
} from '@/lib/listLayout';
import {
  getAppliedNavStyle,
  NAV_STYLE_LABELS,
  NAV_STYLE_VALUES,
  setNavStyle,
  type NavStyle,
} from '@/lib/navStyle';
import { NavLinkRow, NavRow, Note, PanelHeader } from './navUi';
import { NavMcpPanel } from './NavMcpPanel';
import { NAV_GRID_AVAILABLE, setNavGrid, useNavGrid } from './GridOverlay';

export type NavSettingsPanelProps = {
  listLayout: ListLayout;
  onListLayoutChange: (layout: ListLayout) => void;
  isLoading: boolean;
};

type SettingsView =
  | 'list'
  | 'account'
  | 'mcp'
  | 'typeSize'
  | 'typography'
  | 'menuStyle';

const MAX_OPML_FILE_SIZE_BYTES = 5 * 1024 * 1024;

/** Settings tab: rows that push a sub-panel with ← back; OPML rows act directly. */
export function NavSettingsPanel({
  listLayout,
  onListLayoutChange,
  isLoading,
}: NavSettingsPanelProps) {
  const [view, setView] = useState<SettingsView | null>(null);
  const [typeSize, setTypeSizeChoice] = useState<TypeSize>('default');
  const [fontFamily, setFontFamilyChoice] =
    useState<FontFamilyPreference>('sans-serif');
  const [navStyle, setNavStyleChoice] = useState<NavStyle>('glass');
  const gridOn = useNavGrid();

  useEffect(() => {
    setTypeSizeChoice(getAppliedTypeSize());
    setFontFamilyChoice(getAppliedFontFamily());
    setNavStyleChoice(getAppliedNavStyle());
  }, []);

  const opmlInputRef = useRef<HTMLInputElement | null>(null);
  const opml = useOpml(() => opmlInputRef.current?.click());
  const back = () => setView(null);

  if (view === 'list') {
    return (
      <>
        <PanelHeader title="List" onBack={back} />
        {LIST_LAYOUT_VALUES.map((value) => (
          <NavRow
            key={value}
            label={LIST_LAYOUT_LABELS[value]}
            selected={listLayout === value}
            muted
            ariaPressed={listLayout === value}
            onClick={() => onListLayoutChange(value)}
          />
        ))}
        <Note>Stacked shows one card per source with its newest post on top.</Note>
      </>
    );
  }

  if (view === 'typeSize') {
    return (
      <>
        <PanelHeader title="Type size" onBack={back} />
        {TYPE_SIZE_VALUES.map((value) => (
          <NavRow
            key={value}
            label={TYPE_SIZE_LABELS[value]}
            selected={typeSize === value}
            muted
            ariaPressed={typeSize === value}
            onClick={() => {
              setTypeSizeChoice(value);
              setTypeSize(value);
            }}
          />
        ))}
      </>
    );
  }

  if (view === 'typography') {
    return (
      <>
        <PanelHeader title="Typography" onBack={back} />
        {FONT_FAMILY_VALUES.map((value) => (
          <NavRow
            key={value}
            label={FONT_FAMILY_LABELS[value]}
            selected={fontFamily === value}
            muted
            ariaPressed={fontFamily === value}
            onClick={() => {
              setFontFamilyChoice(value);
              setFontFamily(value);
            }}
          />
        ))}
      </>
    );
  }

  if (view === 'menuStyle') {
    return (
      <>
        <PanelHeader title="Menu" onBack={back} />
        {NAV_STYLE_VALUES.map((value) => (
          <NavRow
            key={value}
            label={NAV_STYLE_LABELS[value]}
            selected={navStyle === value}
            muted
            ariaPressed={navStyle === value}
            onClick={() => {
              setNavStyleChoice(value);
              setNavStyle(value);
            }}
          />
        ))}
      </>
    );
  }

  if (view === 'account') {
    return <AccountPanel onBack={back} />;
  }

  if (view === 'mcp') {
    return <NavMcpPanel onBack={back} />;
  }

  return (
    <>
      <NavLinkRow label="Account" onClick={() => setView('account')} />
      <NavLinkRow label="MCP" onClick={() => setView('mcp')} />
      <NavLinkRow
        label="List"
        value={LIST_LAYOUT_LABELS[listLayout]}
        onClick={() => setView('list')}
      />
      <NavLinkRow
        label="Type size"
        value={TYPE_SIZE_LABELS[typeSize]}
        onClick={() => setView('typeSize')}
      />
      <NavLinkRow
        label="Typography"
        value={FONT_FAMILY_LABELS[fontFamily]}
        onClick={() => setView('typography')}
      />
      <NavLinkRow
        label="Menu"
        value={NAV_STYLE_LABELS[navStyle]}
        onClick={() => setView('menuStyle')}
      />
      <NavLinkRow
        label={opml.importing ? 'Importing…' : 'Import OPML'}
        onClick={opml.chooseFile}
        disabled={isLoading || opml.busy}
      />
      <NavLinkRow
        label={opml.exporting ? 'Exporting…' : 'Export OPML'}
        onClick={() => void opml.exportFile()}
        disabled={isLoading || opml.busy}
      />
      <input
        ref={opmlInputRef}
        type="file"
        hidden
        aria-label="Choose OPML subscriptions file"
        accept=".opml,.xml,text/xml,application/xml"
        onChange={(event) => void opml.importFile(event)}
      />
      {NAV_GRID_AVAILABLE ? (
        <NavRow
          label="Grid (dev)"
          count={gridOn ? 'On' : 'Off'}
          selected={gridOn}
          ariaPressed={gridOn}
          onClick={() => setNavGrid(!gridOn)}
        />
      ) : null}
    </>
  );
}

function AccountPanel({ onBack }: { onBack: () => void }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();
  const [signingOut, setSigningOut] = useState(false);

  const signOut = async () => {
    setSigningOut(true);
    try {
      await authClient.signOut();
      // Drop the previous user's cached feeds and entries.
      queryClient.clear();
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <>
      <PanelHeader title="Account" onBack={onBack} />
      {session?.user.email ? (
        <div className="flex flex-col gap-1 px-2.5 py-1">
          <span className="text-small text-(--nav-fg-muted)">Email</span>
          <span className="truncate text-body/[1.25] text-(--nav-fg)">
            {session.user.email}
          </span>
        </div>
      ) : null}
      <Note>Signed in with a magic link.</Note>
      <NavRow
        label={signingOut ? 'Signing out…' : 'Sign out'}
        onClick={() => void signOut()}
        disabled={signingOut}
      />
    </>
  );
}

function useOpml(chooseFile: () => void) {
  const queryClient = useQueryClient();
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);

  const importFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (!file) return;
    if (file.size === 0 || file.size > MAX_OPML_FILE_SIZE_BYTES) {
      toast.error(
        file.size === 0
          ? 'OPML file is empty.'
          : 'Choose an OPML file no larger than 5 MB.',
      );
      return;
    }
    setImporting(true);
    try {
      const body = new FormData();
      body.append('file', file);
      await fetchJson('/api/opml/import', { method: 'POST', body });
      await queryClient.invalidateQueries({ queryKey: readerQueryKeys.all });
      toast.success(
        'Subscriptions imported. Articles may take a moment to arrive; refresh feeds to check.',
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Could not import subscriptions.',
      );
    } finally {
      setImporting(false);
    }
  };

  const exportFile = async () => {
    setExporting(true);
    try {
      const response = await fetch('/api/opml/export', { cache: 'no-store' });
      if (!response.ok) throw new Error('Could not export subscriptions.');
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = 'feeds.opml';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Could not export subscriptions.',
      );
    } finally {
      setExporting(false);
    }
  };

  return {
    importing,
    exporting,
    busy: importing || exporting,
    chooseFile,
    importFile,
    exportFile,
  };
}

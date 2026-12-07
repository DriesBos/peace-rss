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
import {
  NavActionsRow,
  NavLinkRow,
  NavRow,
  NavToggleRow,
  Note,
  PanelHeader,
} from './navUi';
import { NavMcpPanel } from './NavMcpPanel';
import { NAV_GRID_AVAILABLE, setNavGrid, useNavGrid } from './GridOverlay';

export type NavSettingsPanelProps = {
  listLayout: ListLayout;
  onListLayoutChange: (layout: ListLayout) => void;
  isLoading: boolean;
};

type SettingsView = 'account' | 'mcp';

const GRID_OPTIONS = [
  { value: 'off', label: 'Off' },
  { value: 'on', label: 'On' },
] as const;

function toOptions<T extends string>(
  values: readonly T[],
  labels: Record<T, string>,
) {
  return values.map((value) => ({ value, label: labels[value] }));
}

const MAX_OPML_FILE_SIZE_BYTES = 5 * 1024 * 1024;

/**
 * Settings tab: Account and MCP push a sub-panel with ← back; short choices
 * (list, type size, typography, menu) switch in place; Backup imports or
 * exports the feed list (an OPML file).
 */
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
      <NavToggleRow
        label="List"
        options={toOptions(LIST_LAYOUT_VALUES, LIST_LAYOUT_LABELS)}
        value={listLayout}
        onChange={onListLayoutChange}
      />
      <NavToggleRow
        label="Type size"
        options={toOptions(TYPE_SIZE_VALUES, TYPE_SIZE_LABELS)}
        value={typeSize}
        onChange={(value) => {
          setTypeSizeChoice(value);
          setTypeSize(value);
        }}
      />
      <NavToggleRow
        label="Typography"
        options={toOptions(FONT_FAMILY_VALUES, FONT_FAMILY_LABELS)}
        value={fontFamily}
        onChange={(value) => {
          setFontFamilyChoice(value);
          setFontFamily(value);
        }}
      />
      <NavToggleRow
        label="Menu"
        options={toOptions(NAV_STYLE_VALUES, NAV_STYLE_LABELS)}
        value={navStyle}
        onChange={(value) => {
          setNavStyleChoice(value);
          setNavStyle(value);
        }}
      />
      <NavActionsRow
        label="Backup"
        actions={[
          {
            key: 'import',
            label: opml.importing ? 'Importing…' : 'Import',
            onClick: opml.chooseFile,
            disabled: isLoading || opml.busy,
          },
          {
            key: 'export',
            label: opml.exporting ? 'Exporting…' : 'Export',
            onClick: () => void opml.exportFile(),
            disabled: isLoading || opml.busy,
          },
        ]}
      />
      <input
        ref={opmlInputRef}
        type="file"
        hidden
        aria-label="Choose a feed backup file (.opml)"
        accept=".opml,.xml,text/xml,application/xml"
        onChange={(event) => void opml.importFile(event)}
      />
      {NAV_GRID_AVAILABLE ? (
        <NavToggleRow
          label="Grid (dev)"
          options={GRID_OPTIONS}
          value={gridOn ? 'on' : 'off'}
          onChange={(value) => setNavGrid(value === 'on')}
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
          ? 'That backup file is empty.'
          : 'Choose a backup file (.opml) no larger than 5 MB.',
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

'use client';

import { useRef, useState } from 'react';
import { navCopy } from '@/content/nav';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { authClient } from '@/lib/authClient';
import { clearDeviceData } from '@/lib/deviceCache';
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
  NotchDivider,
  NavActionsRow,
  NavLinkRow,
  NavToggleRow,
  PanelHeader,
  PanelActions,
  PrimaryButton,
} from './navUi';
import { NavMcpPanel } from './NavMcpPanel';
import { NavNewslettersPanel } from './NavNewslettersPanel';
import { NavAccentRow } from './NavAccentRow';
import { opmlFilename } from '@/lib/opmlFilename';

export type NavSettingsPanelProps = {
  listLayout: ListLayout;
  onListLayoutChange: (layout: ListLayout) => void;
  isLoading: boolean;
};

type SettingsView = 'account' | 'mcp' | 'newsletters';

function toOptions<T extends string>(
  values: readonly T[],
  labels: Record<T, string>,
) {
  return values.map((value) => ({ value, label: labels[value] }));
}

const MAX_OPML_FILE_SIZE_BYTES = 5 * 1024 * 1024;

/**
 * Settings tab: Account, Newsletters and MCP push a sub-panel with ← back; short choices
 * (feed, typography, type size, menu, accent) switch in place; Backup imports or
 * exports the feed list (an OPML file).
 */
export function NavSettingsPanel({
  listLayout,
  onListLayoutChange,
  isLoading,
}: NavSettingsPanelProps) {
  const [view, setView] = useState<SettingsView | null>(null);
  // The panel only renders in the browser (the nav is portalled after
  // hydration), so read the applied settings straight away.
  const [typeSize, setTypeSizeChoice] = useState<TypeSize>(getAppliedTypeSize);
  const [fontFamily, setFontFamilyChoice] =
    useState<FontFamilyPreference>(getAppliedFontFamily);
  const [navStyle, setNavStyleChoice] = useState<NavStyle>(getAppliedNavStyle);

  const router = useRouter();
  const opmlInputRef = useRef<HTMLInputElement | null>(null);
  const opml = useOpml(() => opmlInputRef.current?.click());
  const back = () => setView(null);

  if (view === 'account') {
    return <AccountPanel onBack={back} />;
  }

  if (view === 'mcp') {
    return <NavMcpPanel onBack={back} />;
  }

  if (view === 'newsletters') {
    return <NavNewslettersPanel onBack={back} />;
  }

  return (
    <>
      <NavToggleRow
        label={navCopy.settings.feed}
        options={toOptions(LIST_LAYOUT_VALUES, LIST_LAYOUT_LABELS)}
        value={listLayout}
        onChange={onListLayoutChange}
      />
      <NavToggleRow
        label={navCopy.settings.typography}
        options={toOptions(FONT_FAMILY_VALUES, FONT_FAMILY_LABELS)}
        value={fontFamily}
        onChange={(value) => {
          setFontFamilyChoice(value);
          setFontFamily(value);
        }}
      />
      <NavToggleRow
        label={navCopy.settings.typeSize}
        options={toOptions(TYPE_SIZE_VALUES, TYPE_SIZE_LABELS)}
        value={typeSize}
        onChange={(value) => {
          setTypeSizeChoice(value);
          setTypeSize(value);
        }}
      />
      <NotchDivider />
      <NavToggleRow
        label={navCopy.settings.menu}
        options={toOptions(NAV_STYLE_VALUES, NAV_STYLE_LABELS)}
        value={navStyle}
        onChange={(value) => {
          setNavStyleChoice(value);
          setNavStyle(value);
        }}
      />
      <NavAccentRow />
      <NotchDivider />
      <NavActionsRow
        label={navCopy.settings.backup}
        help={{ label: navCopy.settings.backupHelpLabel, text: navCopy.settings.backupHelp }}
        actions={[
          {
            key: 'import',
            label: opml.importing ? navCopy.settings.importing : navCopy.settings.import,
            onClick: opml.chooseFile,
            disabled: isLoading || opml.busy,
          },
          {
            key: 'export',
            label: opml.exporting ? navCopy.settings.exporting : navCopy.settings.export,
            onClick: () => void opml.exportFile(),
            disabled: isLoading || opml.busy,
          },
        ]}
      />
      <NavLinkRow label={navCopy.settings.newsletters} onClick={() => setView('newsletters')} />
      <NavLinkRow label={navCopy.settings.mcp} onClick={() => setView('mcp')} />
      <NotchDivider />
      <NavLinkRow label={navCopy.settings.account} onClick={() => setView('account')} />
      {/* Development only: the /dev pages return 404 in production. */}
      {process.env.NODE_ENV !== 'production' ? (
        <NavLinkRow label={navCopy.settings.devTools} onClick={() => router.push('/dev')} />
      ) : null}
      <input
        ref={opmlInputRef}
        type="file"
        hidden
        aria-label={navCopy.settings.chooseBackupFile}
        accept=".opml,.xml,text/xml,application/xml"
        onChange={(event) => void opml.importFile(event)}
      />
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
      // Drop the previous user's cached feeds and entries, in memory and
      // on this device.
      queryClient.clear();
      await clearDeviceData();
      // Land on the plain home page (the landing), not the feed's current URL.
      router.replace('/', { scroll: true });
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  // Extra bottom padding (8px with the panel's 4px) shows the panel ends here.
  return (
    <div className="flex flex-col gap-1 pb-1">
      <PanelHeader title={navCopy.settings.account} onBack={onBack} />
      {session?.user.email ? (
        <div className="flex flex-col gap-1 px-2.5 py-1">
          <span className="text-small text-(--nav-fg-muted)">{navCopy.settings.email}</span>
          <span className="truncate text-body/[1.25] text-(--nav-fg)">
            {session.user.email}
          </span>
        </div>
      ) : null}
      <NotchDivider />
      <PanelActions
        primary={
          <PrimaryButton type="button" onClick={() => void signOut()} disabled={signingOut}>
            {signingOut ? navCopy.settings.signingOut : navCopy.settings.signOut}
          </PrimaryButton>
        }
      />
    </div>
  );
}

export function useOpml(chooseFile: () => void) {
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
          ? navCopy.backup.fileEmpty
          : navCopy.backup.fileTooBig,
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
        navCopy.backup.imported,
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : navCopy.backup.importFailed,
      );
    } finally {
      setImporting(false);
    }
  };

  const exportFile = async () => {
    setExporting(true);
    try {
      const response = await fetch('/api/opml/export', { cache: 'no-store' });
      if (!response.ok) throw new Error(navCopy.backup.exportFailed);
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = opmlFilename();
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : navCopy.backup.exportFailed,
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

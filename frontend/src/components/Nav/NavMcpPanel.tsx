'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { fetchJson } from '@/app/_lib/fetchJson';
import { IconCopy } from '@/components/icons/IconCopy';
import { cn } from '@/lib/cn';
import { Note, PanelHeader, pillClass, RowIconButton } from './navUi';
import { useHydrated } from '@/hooks/useHydrated';

/**
 * The Clipboard API only exists on https and localhost, so `pnpm dev` opened
 * from a phone over plain http has none. Fall back to a selected textarea
 * and execCommand('copy'), which still works there.
 */
function copyWithTextarea(text: string): boolean {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.top = '0';
  area.style.left = '0';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.focus();
  area.select();
  area.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  area.remove();
  return ok;
}

async function copy(text: string, what: string) {
  let ok = false;
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      ok = false;
    }
  }
  if (!ok) ok = copyWithTextarea(text);
  if (ok) toast.success(`${what} copied`);
  else toast.error('Could not copy. Select the text and copy it by hand.');
}

/** A label, a value on one line, and a copy button. */
function CopyRow({ label, value, copyText }: { label: string; value: string; copyText: string }) {
  return (
    <div className="flex items-center gap-1 pl-2.5">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 py-1">
        <span className="text-small text-(--nav-fg-muted)">{label}</span>
        <span className="truncate text-body/[1.25] text-(--nav-fg)">{value}</span>
      </div>
      <RowIconButton aria-label={`Copy ${label.toLowerCase()}`} onClick={() => void copy(copyText, label)}>
        <IconCopy />
      </RowIconButton>
    </div>
  );
}

/**
 * Settings > MCP: the server URL and the user's one token, so their AI
 * agent (Claude Code, Cursor, Codex…) can find, add and tag feeds.
 */
export function NavMcpPanel({ onBack }: { onBack: () => void }) {
  const hydrated = useHydrated();
  const serverUrl = hydrated ? `${window.location.origin}/api/mcp` : '/api/mcp';
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [rotating, setRotating] = useState(false);

  useEffect(() => {
    fetchJson<{ token: string }>('/api/mcp-token')
      .then((data) => setToken(data.token))
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : 'Could not load the token.'),
      );
  }, []);

  const rotate = async () => {
    setConfirming(false);
    setRotating(true);
    try {
      const data = await fetchJson<{ token: string }>('/api/mcp-token', { method: 'POST' });
      setToken(data.token);
      toast.success('Token regenerated. Update it in your agents.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not make a new token.');
    } finally {
      setRotating(false);
    }
  };

  // Pasted into any agent: it connects itself, then knows what it can do.
  const setupPrompt = token
    ? [
        'Connect to my Komorebi Reader (RSS reader) MCP server so you can manage my feeds.',
        `Server URL: ${serverUrl} (remote MCP, Streamable HTTP)`,
        `Auth header: Authorization: Bearer ${token}`,
        `In Claude Code: claude mcp add -s user --transport http komorebi ${serverUrl} --header "Authorization: Bearer ${token}"`,
        'Tools: list_feeds, list_tags, discover_feed, add_feed, set_feed_tags. You can add and tag feeds, not delete them.',
        'When connected, show me my feeds and tags, then ask what kind of feeds I want you to find.',
      ].join('\n')
    : '';

  // Extra bottom padding (8px with the panel's 4px) shows the panel ends here.
  return (
    <div className="flex flex-col gap-1 pb-1">
      <PanelHeader title="MCP" onBack={onBack} />
      <Note>
        Let your AI agent find feeds, add them and tag them for you. It can&apos;t delete
        anything. Copy the setup prompt into Claude Code, Cursor or Codex.
      </Note>
      <CopyRow label="Server URL" value={serverUrl} copyText={serverUrl} />
      {token ? (
        <>
          <CopyRow label="Token" value={`${token.slice(0, 8)}…${token.slice(-4)}`} copyText={token} />
          <CopyRow label="Setup prompt" value="Paste into your agent" copyText={setupPrompt} />
        </>
      ) : (
        <Note>{error ?? 'Loading token…'}</Note>
      )}
      <div className="flex justify-end">
        <button
          type="button"
          className={cn(pillClass, 'bg-(--nav-tab)')}
          disabled={!token || rotating}
          onClick={() => (confirming ? void rotate() : setConfirming(true))}
        >
          {rotating ? 'Regenerating…' : confirming ? 'Confirm: regenerate' : 'Regenerate token'}
        </button>
      </div>
    </div>
  );
}

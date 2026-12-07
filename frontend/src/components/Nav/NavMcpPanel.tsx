'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { fetchJson } from '@/app/_lib/fetchJson';
import { IconCopy } from '@/components/icons/IconCopy';
import { cn } from '@/lib/cn';
import { Note, PanelHeader, pillClass, RowIconButton } from './navUi';
import { useHydrated } from '@/hooks/useHydrated';

async function copy(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${what} copied`);
  } catch {
    toast.error('Could not copy. Select the text and copy it by hand.');
  }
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

  const command = token
    ? `claude mcp add --transport http komorebi ${serverUrl} --header "Authorization: Bearer ${token}"`
    : '';

  return (
    <div className="flex flex-col gap-1">
      <PanelHeader title="MCP" onBack={onBack} />
      <Note>
        Let your AI agent find feeds, add them and tag them for you. It can&apos;t delete
        anything. Add this server to Claude Code, Cursor or Codex with the token as a Bearer
        header.
      </Note>
      <CopyRow label="Server URL" value={serverUrl} copyText={serverUrl} />
      {token ? (
        <>
          <CopyRow label="Token" value={`${token.slice(0, 8)}…${token.slice(-4)}`} copyText={token} />
          <CopyRow label="Claude Code command" value="claude mcp add …" copyText={command} />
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

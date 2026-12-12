'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { navCopy } from '@/content/nav';
import { cn } from '@/lib/cn';
import { toast } from 'sonner';
import { fetchJson } from '@/app/_lib/fetchJson';
import { IconCopy } from '@/components/icons/IconCopy';
import { Note, NotchDivider, PanelActions, PanelHeader, PrimaryButton, RowIconButton } from './navUi';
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
  if (ok) toast.success(navCopy.mcp.copied(what));
  else toast.error(navCopy.mcp.copyFailed);
}

/** A label, a value on one line, and a copy button. `what` names it in the toast (default: the label). */
export function CopyRow({
  label,
  value,
  copyText,
  what = label,
  wrap = false,
}: {
  label: string;
  value: ReactNode;
  copyText: string;
  what?: string;
  /** Let the value wrap instead of cutting it off. */
  wrap?: boolean;
}) {
  return (
    <div className="flex items-center gap-1 pl-2.5">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 py-1">
        <span className="text-small text-(--nav-fg-muted)">{label}</span>
        <span className={cn('text-body/[1.25] text-(--nav-fg)', !wrap && 'truncate')}>{value}</span>
      </div>
      <RowIconButton aria-label={navCopy.mcpPanel.copyLabel(label.toLowerCase())} onClick={() => void copy(copyText, what)}>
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
        setError(err instanceof Error ? err.message : navCopy.mcp.loadTokenFailed),
      );
  }, []);

  const rotate = async () => {
    setConfirming(false);
    setRotating(true);
    try {
      const data = await fetchJson<{ token: string }>('/api/mcp-token', { method: 'POST' });
      setToken(data.token);
      toast.success(navCopy.mcp.regenerated);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : navCopy.mcp.regenerateFailed);
    } finally {
      setRotating(false);
    }
  };

  // Pasted into any agent: it connects itself, then knows what it can do.
  const setupPrompt = token
    ? navCopy.mcpPanel.prompt(serverUrl, token)
    : '';

  // Extra bottom padding (8px with the panel's 4px) shows the panel ends here.
  return (
    <div className="flex flex-col gap-1 pb-1">
      <PanelHeader
        title={navCopy.mcpPanel.title}
        onBack={onBack}
        help={{ label: navCopy.mcpPanel.helpLabel, text: navCopy.mcpPanel.intro }}
      />
      {/* The setup prompt first: it's what most people need. */}
      {token ? (
        <CopyRow label={navCopy.mcpPanel.setupPrompt} value={navCopy.mcpPanel.setupPromptValue} copyText={setupPrompt} />
      ) : null}
      <CopyRow label={navCopy.mcpPanel.serverUrl} value={serverUrl} copyText={serverUrl} />
      {token ? (
        <CopyRow label={navCopy.mcpPanel.token} value={`${token.slice(0, 8)}…${token.slice(-4)}`} copyText={token} />
      ) : (
        <Note>{error ?? navCopy.mcp.loadingToken}</Note>
      )}
      <NotchDivider />
      <PanelActions
        primary={
          <PrimaryButton
            type="button"
            disabled={!token || rotating}
            onClick={() => (confirming ? void rotate() : setConfirming(true))}
          >
            {rotating ? navCopy.mcpPanel.regenerating : confirming ? navCopy.mcpPanel.confirmRegenerate : navCopy.mcpPanel.regenerate}
          </PrimaryButton>
        }
      />
    </div>
  );
}

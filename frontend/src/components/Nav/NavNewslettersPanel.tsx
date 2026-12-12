'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { navCopy } from '@/content/nav';
import { fetchJson } from '@/app/_lib/fetchJson';
import { CopyRow } from './NavMcpPanel';
import { Note, NotchDivider, PanelActions, PanelHeader, PrimaryButton } from './navUi';

function useNewsletterAddress() {
  const [address, setAddress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetchJson<{ address: string }>('/api/newsletters/address')
      .then((data) => setAddress(data.address))
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : navCopy.newsletters.loadFailed),
      );
  }, []);
  return { address, setAddress, error };
}

/** The newsletter address with a copy button (Add feed > Newsletter). */
export function NewsletterAddressRow() {
  const { address, error } = useNewsletterAddress();
  const copy = navCopy.newsletters;
  if (!address) return <Note>{error ?? copy.loading}</Note>;
  return <AddressCopyRow address={address} />;
}

/** On a narrow panel the domain wraps as a whole, never inside the words. */
function AddressCopyRow({ address }: { address: string }) {
  const at = address.indexOf('@');
  const value = (
    <>
      <span className="whitespace-nowrap">{address.slice(0, at)}</span>
      <wbr />
      <span className="whitespace-nowrap">{address.slice(at)}</span>
    </>
  );
  return (
    <CopyRow
      label={navCopy.newsletters.address}
      value={value}
      copyText={address}
      what={navCopy.newsletters.copyName}
      wrap
    />
  );
}

/**
 * Settings > Newsletters: the user's private address,
 * e.g. palm-orange-bike@in.komorebi-reader.com. Each sender that writes to
 * it becomes a feed. "New address" replaces it after a confirm.
 */
export function NavNewslettersPanel({ onBack }: { onBack: () => void }) {
  const { address, setAddress, error } = useNewsletterAddress();
  const [confirming, setConfirming] = useState(false);
  const [rotating, setRotating] = useState(false);
  const copy = navCopy.newsletters;

  const rotate = async () => {
    setConfirming(false);
    setRotating(true);
    try {
      const data = await fetchJson<{ address: string }>('/api/newsletters/address', { method: 'POST' });
      setAddress(data.address);
      toast.success(copy.made);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : copy.makeFailed);
    } finally {
      setRotating(false);
    }
  };

  return (
    <div className="flex flex-col gap-1 pb-1">
      <PanelHeader title={copy.title} onBack={onBack} help={{ label: copy.helpLabel, text: copy.intro }} />
      {address ? (
        <AddressCopyRow address={address} />
      ) : (
        <Note>{error ?? copy.loading}</Note>
      )}
      <Note>{copy.newAddressNote}</Note>
      <NotchDivider />
      <PanelActions
        primary={
          <PrimaryButton
            type="button"
            disabled={!address || rotating}
            onClick={() => (confirming ? void rotate() : setConfirming(true))}
          >
            {rotating ? copy.making : confirming ? copy.confirmNewAddress : copy.newAddress}
          </PrimaryButton>
        }
      />
    </div>
  );
}

'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/Button/Button';
import { LabeledInput } from '@/components/LabeledInput/LabeledInput';
import { authClient } from '@/lib/authClient';

type Mode = 'form' | 'verifying';

const EXPIRED = 'That link has expired or was already used. Request a new one.';

// Sign-in tokens are 32 letters (Better Auth's default generator).
const BARE_TOKEN = /^[A-Za-z0-9]{32}$/;
const TOKEN_PARAM = /[?&]token=([A-Za-z0-9%_-]+)/;

/**
 * The token of a pasted sign-in link, or null if the text isn't one. People
 * paste more than the bare link: surrounding words, angle brackets, a whole
 * copied email, an HTML-escaped `&amp;`, or a link broken over lines. So look
 * for the `token=` parameter anywhere in the text, and also accept the token
 * on its own. Email addresses never match, so typing one is unaffected.
 */
function linkToken(text: string): string | null {
  const trimmed = text.trim();
  if (BARE_TOKEN.test(trimmed)) return trimmed;
  const normalized = trimmed.replace(/&amp;/gi, '&');
  const match = normalized.match(TOKEN_PARAM) ?? normalized.replace(/\s+/g, '').match(TOKEN_PARAM);
  if (!match) return null;
  try {
    const token = decodeURIComponent(match[1] ?? '');
    return BARE_TOKEN.test(token) ? token : null;
  } catch {
    return null;
  }
}

/**
 * Sign-in by email link. The same form signs up new users and signs in
 * existing ones: enter an email, open the link, done. The field also takes a
 * pasted sign-in link, which is how the iOS home-screen app signs in: the
 * link itself opens in Safari, whose cookies the app doesn't share.
 */
export function LandingPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('form');
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const verifying = useRef(false);

  const verifyToken = useCallback(
    async (token: string) => {
      if (verifying.current) return;
      verifying.current = true;
      setMode('verifying');
      setError(null);
      try {
        const { error: authError } = await authClient.magicLink.verify({ query: { token } });
        const { data } = authError ? { data: null } : await authClient.getSession();
        if (data?.session) {
          router.replace('/');
          router.refresh();
          return;
        }
      } catch {
        // Fall through to the error below.
      }
      verifying.current = false;
      setMode('form');
      setError(EXPIRED);
    },
    [router],
  );

  // The emailed link lands here as /?mode=magic&token=...
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    if (params.get('mode') !== 'magic' || !token) return;
    // Drop the token from the address bar before using it.
    window.history.replaceState(null, '', '/');
    // Reads the address bar (outside React) once on load.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void verifyToken(token);
  }, [verifyToken]);

  function handleChange(value: string) {
    const token = linkToken(value);
    if (token) {
      setEmail('');
      void verifyToken(token);
      return;
    }
    setEmail(value);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    const token = linkToken(email);
    if (token) {
      void verifyToken(token);
      return;
    }
    if (!email.includes('@')) {
      setError('Enter your email address.');
      return;
    }

    setPending(true);
    setError(null);
    try {
      const { error: authError } = await authClient.signIn.magicLink({
        email: email.trim(),
        callbackURL: '/',
      });
      if (authError) {
        setError(authError.message ?? 'Something went wrong. Try again.');
        return;
      }
      setSentTo(email.trim());
      setEmail('');
    } catch {
      setError('Something went wrong. Try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <div className="relative z-1 flex size-full min-h-lvh flex-col items-center justify-center">
        <div className="flex flex-col items-center justify-center gap-16">
          <div className="flex flex-col items-center gap-4">
            <h1 className="text-center font-logo text-[3.5rem] tracking-[-0.02em] [@media(max-width:768px)]:text-[15vw]">Komorebi</h1>
            <p className="text-center text-[16px] text-fg-muted">Enjoy your reading</p>
          </div>

          {mode === 'verifying' && (
            <div className="flex w-[min(320px,calc(100vw-2rem))] flex-col items-center gap-6">
              <p className="text-center text-[14px] text-fg-muted">Signing you in…</p>
            </div>
          )}

          {mode === 'form' && (
            <form className="flex w-[min(320px,calc(100vw-2rem))] flex-col items-center gap-6" onSubmit={handleSubmit} noValidate>
              <LabeledInput
                id="auth-email"
                label="Email"
                type="email"
                value={email}
                onChange={handleChange}
                disabled={pending}
              />

              {sentTo && !error && (
                <p className="text-center text-[14px] text-fg-muted" role="status">
                  We sent a sign-in link to {sentTo}. Open it, or paste it above. It expires in 15 minutes.
                </p>
              )}

              {error && (
                <p className="text-center text-[14px] text-fg opacity-85" role="alert">
                  {error}
                </p>
              )}

              <ul className="flex justify-center">
                <li>
                  <Button variant="primary" type="submit" disabled={pending}>
                    <span>{pending ? 'One moment…' : 'Send sign-in link'}</span>
                  </Button>
                </li>
              </ul>
            </form>
          )}
        </div>
      </div>
    </>
  );
}

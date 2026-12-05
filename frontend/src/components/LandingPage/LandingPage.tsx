'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/Button/Button';
import KomorebiShader from '@/components/KomorebiShader/KomorebiShader';
import { LabeledInput } from '@/components/LabeledInput/LabeledInput';
import { authClient } from '@/lib/authClient';

type Mode = 'form' | 'check-email' | 'verifying';

const EXPIRED = 'That link has expired or was already used. Request a new one.';

/**
 * Sign-in by email link. The same form signs up new users and signs in
 * existing ones: enter an email, open the link, done.
 */
export function LandingPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('form');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const verifying = useRef(false);

  // The emailed link lands here as /?mode=magic&token=...
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    if (params.get('mode') !== 'magic' || !token || verifying.current) return;
    verifying.current = true;
    window.history.replaceState(null, '', '/');
    setMode('verifying');

    (async () => {
      try {
        await authClient.magicLink.verify({ query: { token } });
        const { data } = await authClient.getSession();
        if (data?.session) {
          // Drop the used token from the address bar and load the reader.
          router.replace('/');
          router.refresh();
          return;
        }
      } catch {
        // Fall through to the error below.
      }
      setMode('form');
      setError(EXPIRED);
    })();
  }, [router]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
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
      setMode('check-email');
    } catch {
      setError('Something went wrong. Try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <KomorebiShader opacity={0.1} />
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

          {mode === 'check-email' && (
            <div className="flex w-[min(320px,calc(100vw-2rem))] flex-col items-center gap-6">
              <p className="text-center text-[14px] text-fg">We sent a sign-in link to {email}.</p>
              <p className="text-center text-[14px] text-fg-muted">
                Open it on this device. It expires in 15 minutes.
              </p>
              <ul className="flex flex-col items-center gap-2">
                <li>
                  <button
                    type="button"
                    className="cursor-pointer text-[14px] text-fg-muted transition-colors duration-(--duration-fast) ease-[ease] hover:text-fg"
                    onClick={() => setMode('form')}
                  >
                    Use a different email
                  </button>
                </li>
              </ul>
            </div>
          )}

          {mode === 'form' && (
            <form className="flex w-[min(320px,calc(100vw-2rem))] flex-col items-center gap-6" onSubmit={handleSubmit} noValidate>
              <LabeledInput
                id="auth-email"
                label="Email"
                type="email"
                value={email}
                onChange={setEmail}
                disabled={pending}
              />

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

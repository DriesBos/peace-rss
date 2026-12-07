'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { authClient } from '@/lib/authClient';

export type AuthMode = 'signin' | 'signup';
type Step = 'form' | 'verifying';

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

const COPY: Record<AuthMode, { title: string; text: string; swap: string; swapAction: string }> = {
  signup: {
    title: 'Start reading',
    text: 'No password. Enter your email and we send you a link that makes your account.',
    swap: 'Already have an account?',
    swapAction: 'Sign in',
  },
  signin: {
    title: 'Welcome back',
    text: 'Enter your email and we send you a sign-in link.',
    swap: 'New here?',
    swapAction: 'Sign up',
  },
};

type SignInModalProps = {
  open: boolean;
  mode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
  /** Opens the modal without a button (an emailed link landing on the page). */
  onOpen: (mode: AuthMode) => void;
  onClose: () => void;
};

/**
 * Sign-in by email link, in a modal over the landing page. Sign up and sign in
 * are the same flow: enter an email, open the link, done; the mode only
 * changes the words. The field also takes a pasted sign-in link, which is how
 * the iOS home-screen app signs in: the link itself opens in Safari, whose
 * cookies the app doesn't share.
 */
export function SignInModal({ open, mode, onModeChange, onOpen, onClose }: SignInModalProps) {
  const router = useRouter();
  const [step, setStep] = useState<Step>('form');
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [newsletter, setNewsletter] = useState(false);
  const verifying = useRef(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const verifyToken = useCallback(
    async (token: string) => {
      if (verifying.current) return;
      verifying.current = true;
      setStep('verifying');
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
      setStep('form');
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
    onOpen('signin');
    // Reads the address bar (outside React) once on load.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void verifyToken(token);
  }, [onOpen, verifyToken]);

  // While open: focus the field, keep Tab inside, close on Escape, lock page scroll.
  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), a[href]',
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      root.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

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
      if (mode === 'signup' && newsletter) {
        // Fire and forget: never blocks or fails the sign-in.
        void fetch('/api/newsletter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim() }),
        }).catch(() => {});
      }
      setSentTo(email.trim());
      setEmail('');
    } catch {
      setError('Something went wrong. Try again.');
    } finally {
      setPending(false);
    }
  }

  if (!open) return null;
  const copy = COPY[mode];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2">
      {/* Scrim: a light veil; clicking it closes the modal. */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-[rgb(205_209_213/0.35)] motion-safe:transition-opacity motion-safe:duration-300 motion-safe:starting:opacity-0"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-title"
        aria-describedby="auth-text"
        className={[
          'relative flex w-[min(420px,calc(100vw-16px))] flex-col gap-4 rounded-[32px] p-8 text-[#1f2124]',
          'border border-[rgb(255_255_255/0.6)] bg-[rgb(255_255_255/0.7)] backdrop-blur-[30px]',
          'motion-safe:transition-[opacity,translate] motion-safe:duration-300 motion-safe:ease-out',
          'motion-safe:starting:translate-y-2 motion-safe:starting:opacity-0',
        ].join(' ')}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="auth-title" className="font-headline text-[36px]/[1.05] font-normal tracking-[-0.01em]">
            {step === 'verifying' ? 'Signing you in' : copy.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[rgb(255_255_255/0.95)] text-[#1f2124]"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {step === 'verifying' ? (
          <p id="auth-text" className="text-[15px]/[1.4] text-[#4b4f54]" role="status">
            One moment…
          </p>
        ) : (
          <>
            <p id="auth-text" className="text-[15px]/[1.4] text-[#4b4f54]">
              {copy.text}
            </p>

            <form className="flex flex-col gap-3" onSubmit={handleSubmit} noValidate>
              <label htmlFor="auth-email" className="text-[13px]/[1.3] text-[#4b4f54]">
                Email, or paste your sign-in link
              </label>
              <div className="field-ring rounded-full">
                <input
                  ref={inputRef}
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => handleChange(event.target.value)}
                  disabled={pending}
                  className={[
                    'h-12 w-full appearance-none rounded-full border border-[rgb(31_33_36/0.7)] bg-[rgb(255_255_255/0.5)] px-4',
                    'text-[16px] text-[#1f2124] placeholder:text-[rgb(31_33_36/0.4)]',
                    'disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled)',
                  ].join(' ')}
                />
              </div>
              {mode === 'signup' && (
                <label className="group flex w-fit cursor-pointer items-center gap-2.5 text-[14px]/[1.3] text-[#1f2124]">
                  <input
                    type="checkbox"
                    checked={newsletter}
                    onChange={(event) => setNewsletter(event.target.checked)}
                    disabled={pending}
                    className="peer sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className="flex size-5 shrink-0 items-center justify-center rounded-full border border-[rgb(31_33_36/0.7)] bg-[rgb(255_255_255/0.5)] text-transparent peer-checked:bg-[#1f2124] peer-checked:text-[#fff] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#1f2124] peer-disabled:opacity-(--opacity-disabled)"
                  >
                    <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
                      <path d="M1 4l2.5 2.5L9 1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                  Subscribe to newsletter
                </label>
              )}
              <button
                type="submit"
                disabled={pending}
                className="flex h-12 w-full cursor-pointer items-center justify-center rounded-full bg-[#1f2124] text-[15px] text-[#fff] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {pending ? 'One moment…' : 'Send link'}
              </button>

              {sentTo && !error && (
                <p className="text-[14px]/[1.4] text-[#4b4f54]" role="status">
                  We sent a link to {sentTo}. Open it, or paste it above. It expires in 15 minutes.
                </p>
              )}
              {error && (
                <p className="text-[14px]/[1.4] text-[#1f2124]" role="alert">
                  {error}
                </p>
              )}
            </form>

            <p className="text-center text-[13px] text-[#4b4f54]">
              {copy.swap}{' '}
              <button
                type="button"
                onClick={() => onModeChange(mode === 'signup' ? 'signin' : 'signup')}
                className="cursor-pointer text-[13px] text-[#1f2124] underline underline-offset-4"
              >
                {copy.swapAction}
              </button>
            </p>
          </>
        )}
      </div>
    </div>
  );
}

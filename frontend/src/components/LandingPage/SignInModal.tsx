'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { authClient } from '@/lib/authClient';
import { EMAIL, suggestEmail } from './emailTypos';
import { landingCopy } from '@/content/landing';
import { LandingModal } from './LandingModal';

export type AuthMode = 'signin' | 'signup';
type Step = 'form' | 'sent' | 'verifying';

const EXPIRED = landingCopy.signIn.errors.expired;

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

const COPY: Record<AuthMode, { title: string; swap: string; swapAction: string }> = {
  signup: landingCopy.signIn.signup,
  signin: landingCopy.signIn.signin,
};

const LAST_EMAIL_KEY = 'komorebi:last-email';
const RESEND_SECONDS = 30;

function storedEmail(): string {
  try {
    return window.localStorage.getItem(LAST_EMAIL_KEY) ?? '';
  } catch {
    return '';
  }
}

type SignInModalProps = {
  open: boolean;
  mode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
  /** Opens the modal without a button (an emailed link landing on the page). */
  onOpen: (mode: AuthMode) => void;
  onClose: () => void;
};

/** A small arc that turns while something sends (still with reduced motion). */
function Spinner() {
  return (
    <svg
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      aria-hidden="true"
      className="motion-safe:animate-spin"
    >
      <path stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" d="M8 1.5a6.5 6.5 0 1 1-6.5 6.5" />
    </svg>
  );
}

/**
 * Sign-in by email link, in a modal over the landing page. Sign up and sign in
 * are the same flow: enter an email, open the link, done; the mode only
 * changes the words. After sending, the modal shows a "Check your inbox" step
 * with a resend. Both steps take a pasted sign-in link, which is how the iOS
 * home-screen app signs in: the link itself opens in Safari, whose cookies
 * the app doesn't share.
 */
export function SignInModal({ open, mode, onModeChange, onOpen, onClose }: SignInModalProps) {
  const router = useRouter();
  const [step, setStep] = useState<Step>('form');
  // The last address used on this device, filled in for the next visit.
  const [email, setEmail] = useState(() => (typeof window === 'undefined' ? '' : storedEmail()));
  const [pasted, setPasted] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The error is about what's in the field (shown under it), not the server. */
  const [fieldError, setFieldError] = useState<string | null>(null);
  /** Offer a typo fix once the person has left the field or tried to send. */
  const [checked, setChecked] = useState(false);
  const [pending, setPending] = useState(false);
  const [newsletter, setNewsletter] = useState(false);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(0);
  const verifying = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const pasteRef = useRef<HTMLInputElement>(null);
  const sentRef = useRef<HTMLParagraphElement>(null);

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

  // Count down to "Resend link" while the inbox step shows.
  const waiting = step === 'sent' && now < resendAt;
  useEffect(() => {
    if (!waiting) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [waiting]);
  const secondsLeft = Math.max(0, Math.ceil((resendAt - now) / 1000));

  // Move focus with the step: the field on the form, the message on the inbox step.
  useEffect(() => {
    if (!open) return;
    if (step === 'form') inputRef.current?.focus();
    if (step === 'sent') sentRef.current?.focus();
  }, [open, step]);

  /** Closing forgets the inbox step and any error; the next open starts fresh. */
  const handleClose = useCallback(() => {
    if (!verifying.current) setStep('form');
    setSentTo(null);
    setResent(false);
    setPasted('');
    setError(null);
    setFieldError(null);
    setChecked(false);
    setEmail(storedEmail());
    onClose();
  }, [onClose]);

  function handleChange(value: string) {
    const token = linkToken(value);
    if (token) {
      setEmail('');
      void verifyToken(token);
      return;
    }
    setEmail(value);
    setFieldError(null);
  }

  function handlePaste(value: string) {
    const token = linkToken(value);
    setPasted(value);
    setError(null);
    if (token) void verifyToken(token);
  }

  /** Sends the sign-in email; false (with the error shown) when it fails. */
  async function sendLink(address: string): Promise<boolean> {
    setPending(true);
    setError(null);
    try {
      const { error: authError } = await authClient.signIn.magicLink({ email: address, callbackURL: '/' });
      if (authError) {
        setError(authError.message ?? landingCopy.signIn.errors.generic);
        return false;
      }
      try {
        window.localStorage.setItem(LAST_EMAIL_KEY, address);
      } catch {
        // Private mode: nothing to remember, that's fine.
      }
      const sentAt = Date.now();
      setNow(sentAt);
      setResendAt(sentAt + RESEND_SECONDS * 1000);
      return true;
    } catch {
      setError(landingCopy.signIn.errors.generic);
      return false;
    } finally {
      setPending(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    const token = linkToken(email);
    if (token) {
      void verifyToken(token);
      return;
    }
    const address = email.trim();
    setChecked(true);
    if (!address) {
      setFieldError(landingCopy.signIn.errors.enterEmail);
      return;
    }
    if (!EMAIL.test(address)) {
      setFieldError(landingCopy.signIn.errors.badEmail);
      return;
    }
    setFieldError(null);
    if (!(await sendLink(address))) return;
    if (newsletter) {
      // Fire and forget: never blocks or fails the sign-in.
      void fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: address }),
      }).catch(() => {});
    }
    setSentTo(address);
    setResent(false);
    setStep('sent');
  }

  async function handleResend() {
    if (!sentTo || pending || waiting) return;
    if (await sendLink(sentTo)) setResent(true);
  }

  function switchEmail() {
    setStep('form');
    setSentTo(null);
    setPasted('');
    setError(null);
    setChecked(false);
    setEmail('');
  }

  const copy = COPY[mode];
  const suggestion = checked && !fieldError ? suggestEmail(email) : null;
  const title = step === 'verifying' ? landingCopy.signIn.verifyingTitle : step === 'sent' ? landingCopy.signIn.sentTitle : copy.title;

  return (
    <LandingModal open={open} onClose={handleClose} title={title} initialFocus={inputRef}>
      {step === 'verifying' ? (
        <p className="text-[15px]/[1.4] text-[#4b4f54]" role="status">
          {landingCopy.signIn.oneMoment}
        </p>
      ) : step === 'sent' ? (
        <>
          <div className="flex flex-col gap-5">
            <p ref={sentRef} tabIndex={-1} role="status" className="text-[15px]/[1.45] text-[#4b4f54] outline-none">
              {resent ? landingCopy.signIn.resentTo : landingCopy.signIn.sentTo}
              <span className="text-[#1f2124]">{sentTo}</span>
              {landingCopy.signIn.expiresIn}
            </p>
            {/* For the home-screen app: the link opens in Safari, so paste it here. */}
            <div className="flex flex-col gap-2">
              <label htmlFor="auth-paste" className="sr-only">
                {landingCopy.signIn.pasteLabel}
              </label>
              <div className="field-ring rounded-full">
                <input
                  ref={pasteRef}
                  id="auth-paste"
                  type="text"
                  inputMode="url"
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder={landingCopy.signIn.pastePlaceholder}
                  aria-describedby="auth-paste-hint"
                  value={pasted}
                  onChange={(event) => handlePaste(event.target.value)}
                  className={[
                    'h-12 w-full appearance-none rounded-full border border-[rgb(31_33_36/0.7)] bg-[rgb(255_255_255/0.5)] px-5',
                    'text-[16px] text-[#1f2124] placeholder:text-[rgb(31_33_36/0.4)]',
                  ].join(' ')}
                />
              </div>
              <p id="auth-paste-hint" className="px-5 text-[13px]/[1.3] text-[#4b4f54]">
                {pasted && !linkToken(pasted) ? landingCopy.signIn.notALink : landingCopy.signIn.pasteHint}
              </p>
            </div>
            <button
              type="button"
              onClick={handleResend}
              disabled={pending || waiting}
              className="mt-1 flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[#1f2124] text-[15px] text-[#1f2124] tabular-nums disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled)"
            >
              {pending ? (
                <>
                  <Spinner />
                  {landingCopy.signIn.sending}
                </>
              ) : waiting ? (
                landingCopy.signIn.resendIn(secondsLeft)
              ) : (
                landingCopy.signIn.resend
              )}
            </button>
            {error && (
              <p className="-mt-1 px-1 text-[14px]/[1.4] text-[#1f2124]" role="alert">
                {error}
              </p>
            )}
          </div>
          <p className="text-center text-[13px]">
            <button
              type="button"
              onClick={switchEmail}
              className="cursor-pointer text-[13px] text-[#1f2124] underline underline-offset-4"
            >
              {landingCopy.signIn.differentEmail}
            </button>
          </p>
        </>
      ) : (
        <>
          {/* Spacing on a 4px grid, grouped by closeness: hint 8px under its
              field, 20px to the option, 24px to the action, then server
              errors, which open their space smoothly. */}
          <form className="flex flex-col gap-5" onSubmit={handleSubmit} noValidate>
            <label htmlFor="auth-email" className="sr-only">
              {landingCopy.signIn.emailLabel}
            </label>
            {/* Under the field, in one line: its error, a typo fix, or the hint. */}
            <div className="flex flex-col gap-2">
              <div className="field-ring rounded-full">
                <input
                  ref={inputRef}
                  id="auth-email"
                  aria-describedby="auth-email-hint"
                  aria-invalid={fieldError ? true : undefined}
                  // Text, not email: the field also takes a pasted sign-in link.
                  type="text"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="send"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => handleChange(event.target.value)}
                  onBlur={() => setChecked(true)}
                  disabled={pending}
                  className={[
                    'h-12 w-full appearance-none rounded-full border bg-[rgb(255_255_255/0.5)] px-5',
                    fieldError ? 'border-[#1f2124] border-[1.5px]' : 'border-[rgb(31_33_36/0.7)]',
                    'text-[16px] text-[#1f2124] placeholder:text-[rgb(31_33_36/0.4)]',
                    'disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled)',
                  ].join(' ')}
                />
              </div>
              <p
                id="auth-email-hint"
                role={fieldError ? 'alert' : undefined}
                className={`min-h-[1.3em] px-5 text-[13px]/[1.3] ${fieldError ? 'text-[#1f2124]' : 'text-[#4b4f54]'}`}
              >
                {fieldError ??
                  (suggestion ? (
                    <>
                      {landingCopy.signIn.didYouMean}{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setEmail(suggestion);
                          inputRef.current?.focus();
                        }}
                        className="cursor-pointer text-[#1f2124] underline underline-offset-4"
                      >
                        {suggestion}
                      </button>
                      ?
                    </>
                  ) : (
                    landingCopy.signIn.emailHint
                  ))}
              </p>
            </div>
            {/* In both modes: existing readers can subscribe when they sign in. */}
            <label className="group -my-3 flex min-h-11 w-fit cursor-pointer items-center gap-3 pl-1 text-[14px]/[1.3] text-[#1f2124]">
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
              {landingCopy.signIn.newsletter}
            </label>
            <button
              type="submit"
              disabled={pending}
              className="mt-1 flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#1f2124] text-[15px] text-[#fff] disabled:cursor-not-allowed disabled:opacity-80"
            >
              {pending ? (
                <>
                  <Spinner />
                  {landingCopy.signIn.sending}
                </>
              ) : (
                landingCopy.signIn.sendLink
              )}
            </button>

            {/* Opens its space smoothly, so the card grows instead of jumping. */}
            <div
              className={`-mt-5 grid motion-safe:transition-[grid-template-rows] motion-safe:duration-300 ${
                error ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
              }`}
            >
              <div className="overflow-hidden">
                {error && (
                  <p className="px-1 pt-4 text-[14px]/[1.4] text-[#1f2124]" role="alert">
                    {error}
                  </p>
                )}
              </div>
            </div>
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
    </LandingModal>
  );
}
